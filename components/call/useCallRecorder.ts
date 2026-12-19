"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CHUNK_SECONDS, encodeWav, rms, SAMPLE_RATE, SILENCE_RMS } from "@/lib/audio";

export type Speaker = "you" | "client" | "call";
export type Line = { id: number; speaker: Speaker; text: string; at: number };
export type RecorderStatus = "idle" | "starting" | "live" | "stopped";
export type CaptureMode = "tab" | "mic";

// Copies each audio frame to the main thread. Loaded from a Blob URL, so no extra file.
const WORKLET = `class BrTap extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
}
registerProcessor("br-tap", BrTap);`;

/** Average down to 16 kHz (speech models don't need more, and the upload stays small). */
function downsample(input: Float32Array, from: number, to = SAMPLE_RATE): Float32Array {
  if (from === to) return input;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

const concat = (parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

export class CaptureError extends Error {
  constructor(public code: "no_tab_audio" | "denied" | "unsupported" | "failed") {
    super(code);
  }
}

/**
 * Records the meeting tab (the client) and the microphone (you) as two separate streams,
 * cuts each into ~10 s WAV chunks, skips silence, and sends chunks to /api/call/transcribe.
 * Audio never leaves memory except as those chunks, and nothing is kept after the call.
 */
export function useCallRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [levels, setLevels] = useState<Record<"you" | "client" | "call", number>>({ you: 0, client: 0, call: 0 });
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const buffers = useRef(new Map<Speaker, { parts: Float32Array[]; startedAt: number }>());
  const levelRef = useRef<Record<Speaker, number>>({ you: 0, client: 0, call: 0 });
  const timers = useRef<number[]>([]);
  const seq = useRef(0);
  const t0 = useRef(0);
  const failures = useRef(0);

  const send = useCallback(async (speaker: Speaker, samples: Float32Array, at: number) => {
    if (samples.length < SAMPLE_RATE * 1.5 || rms(samples) < SILENCE_RMS) return; // silence or a blip
    const id = ++seq.current;
    const form = new FormData();
    form.append("audio", new Blob([encodeWav(samples, SAMPLE_RATE) as BlobPart], { type: "audio/wav" }), "chunk.wav");
    setPending((n) => n + 1);
    try {
      const res = await fetch("/api/call/transcribe", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { text?: string; message?: string; error?: string; retryAfter?: number };
      if (!res.ok) {
        failures.current++;
        if (res.status === 503) setProblem(data.message ?? "Live transcription isn't available. You can still type notes.");
        else if (res.status === 429) setProblem(`Transcription is busy. It will continue in about ${data.retryAfter ?? 60} seconds.`);
        else if (failures.current >= 3) setProblem("Some of the call couldn't be transcribed. Check your connection.");
        return;
      }
      failures.current = 0;
      setProblem(null);
      const text = data.text?.trim();
      if (text) setLines((l) => [...l, { id, speaker, text, at }].sort((a, b) => a.at - b.at || a.id - b.id));
    } catch {
      failures.current++;
      if (failures.current >= 3) setProblem("Some of the call couldn't be transcribed. Check your connection.");
    } finally {
      setPending((n) => n - 1);
    }
  }, []);

  /** Send what's buffered for one speaker (on the chunk timer, and when the call ends). */
  const flush = useCallback(
    (speaker: Speaker) => {
      const ctx = ctxRef.current;
      const buf = buffers.current.get(speaker);
      if (!ctx || !buf || !buf.parts.length) return;
      const samples = downsample(concat(buf.parts), ctx.sampleRate);
      const at = buf.startedAt;
      buffers.current.set(speaker, { parts: [], startedAt: (Date.now() - t0.current) / 1000 });
      void send(speaker, samples, at);
    },
    [send],
  );

  const teardown = useCallback(() => {
    for (const t of timers.current) window.clearInterval(t);
    timers.current = [];
    for (const s of streamsRef.current) for (const track of s.getTracks()) track.stop();
    streamsRef.current = [];
    void ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
  }, []);

  const stop = useCallback(() => {
    if (!ctxRef.current) return;
    for (const speaker of buffers.current.keys()) flush(speaker);
    teardown();
    setStatus("stopped");
    setLevels({ you: 0, client: 0, call: 0 });
  }, [flush, teardown]);

  const start = useCallback(
    async (mode: CaptureMode) => {
      setProblem(null);
      setStatus("starting");
      try {
        if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") throw new CaptureError("unsupported");
        const sources: { speaker: Speaker; stream: MediaStream }[] = [];
        if (mode === "tab") {
          if (!navigator.mediaDevices.getDisplayMedia) throw new CaptureError("unsupported");
          const display = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
            // Chrome hints: offer tabs first, keep this tab out of the list, keep tab audio playing for you.
            ...({ preferCurrentTab: false, selfBrowserSurface: "exclude", systemAudio: "include", suppressLocalAudioPlayback: false } as object),
          } as DisplayMediaStreamOptions);
          if (!display.getAudioTracks().length) {
            for (const t of display.getTracks()) t.stop();
            throw new CaptureError("no_tab_audio");
          }
          streamsRef.current.push(display);
          sources.push({ speaker: "client", stream: new MediaStream(display.getAudioTracks()) });
        }
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        streamsRef.current.push(mic);
        sources.push({ speaker: mode === "tab" ? "you" : "call", stream: mic });

        const ctx = new AudioContext();
        ctxRef.current = ctx;
        const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
        await ctx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        const mute = ctx.createGain();
        mute.gain.value = 0;
        mute.connect(ctx.destination);

        t0.current = Date.now();
        buffers.current = new Map();
        for (const { speaker, stream } of sources) {
          buffers.current.set(speaker, { parts: [], startedAt: 0 });
          const node = new AudioWorkletNode(ctx, "br-tap");
          node.port.onmessage = (e: MessageEvent<Float32Array>) => {
            buffers.current.get(speaker)?.parts.push(e.data);
            levelRef.current[speaker] = Math.max(levelRef.current[speaker] * 0.85, rms(e.data));
          };
          ctx.createMediaStreamSource(stream).connect(node);
          node.connect(mute);
          // Stagger the two speakers so their requests don't land together.
          const offset = speaker === "you" ? CHUNK_SECONDS * 500 : 0;
          window.setTimeout(() => {
            if (ctxRef.current !== ctx) return;
            timers.current.push(window.setInterval(() => flush(speaker), CHUNK_SECONDS * 1000));
          }, offset);
          // "Stop sharing" in the browser ends the call.
          for (const track of stream.getAudioTracks()) track.addEventListener("ended", () => stop());
        }
        timers.current.push(
          window.setInterval(() => {
            const l = levelRef.current;
            setLevels({ you: l.you, client: l.client, call: l.call });
          }, 200),
        );
        setLines([]);
        setStartedAt(Date.now());
        setStatus("live");
      } catch (err) {
        teardown();
        setStatus("idle");
        const e = err as Error;
        const code =
          err instanceof CaptureError ? err.code : e.name === "NotAllowedError" || e.name === "SecurityError" ? "denied" : "failed";
        setProblem(
          {
            no_tab_audio: "No meeting audio was shared. Pick the Meet or Zoom tab and switch on “Also share tab audio”.",
            denied: "The browser didn't allow it. Allow the microphone (and tab sharing), then try again.",
            unsupported: "This browser can't capture meeting audio. Use Chrome or Edge on a computer, or choose “Microphone only”.",
            failed: "Couldn't start the recording. Try again.",
          }[code],
        );
      }
    },
    [flush, stop, teardown],
  );

  useEffect(() => teardown, [teardown]);

  return { status, lines, levels, problem, pending, startedAt, start, stop };
}
