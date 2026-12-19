// Audio helpers for the live call assistant, shared by the browser recorder and the server.
// Pure functions: no DOM, no network.

/** Root-mean-square level of a chunk (0..1). Used to skip silence before paying to transcribe it. */
export function rms(samples: Float32Array): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/** Mono 16-bit PCM WAV. Every speech model accepts it, and each chunk is a complete file. */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const write = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return bytes;
}

/** Check a WAV header before spending money transcribing it. */
export function looksLikeWav(bytes: Uint8Array): boolean {
  const tag = (o: number) => String.fromCharCode(...bytes.slice(o, o + 4));
  return bytes.length > 44 && tag(0) === "RIFF" && tag(8) === "WAVE";
}

// Speech models sometimes "hear" these in silence or noise.
const PHANTOMS = [
  /^(thank you|thanks)( so much)?( for watching| for listening)?[.!]?$/i,
  /^(please )?subscribe.*$/i,
  /^subtitles? (by|from) .*$/i,
  /^\[?(music|silence|inaudible|no speech|blank_audio)\]?\.?$/i,
  /^(you|bye|okay|ok)[.!]?$/i,
];

/** Drop empty and phantom transcripts; tidy whitespace. */
export function cleanTranscript(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  if ((t.match(/\p{L}/gu) ?? []).length < 2) return "";
  if (PHANTOMS.some((p) => p.test(t))) return "";
  return t.slice(0, 4000);
}

/** Chunk length and the level below which a chunk counts as silence. */
export const CHUNK_SECONDS = 10;
export const SAMPLE_RATE = 16000;
export const SILENCE_RMS = 0.006;
export const MAX_CHUNK_BYTES = 2 * 1024 * 1024;
