"use client";

import { useEffect, useState } from "react";
import { Blobs } from "./Blobs";

type Kind = "confirmed" | "unclear" | null;
const MESSAGE: { t: string; k: Kind }[] = [
  { t: "Need a ", k: null },
  { t: "modern", k: "unclear" },
  { t: " website for my ", k: null },
  { t: "bakery", k: "confirmed" },
  { t: ". Simple, ", k: null },
  { t: "4–5 pages", k: "confirmed" },
  { t: ", ", k: null },
  { t: "online orders maybe", k: "unclear" },
  { t: ". Need it ", k: null },
  { t: "ASAP", k: "unclear" },
  { t: ". Will send photos later.", k: null },
];
const TOTAL = MESSAGE.reduce((n, s) => n + s.t.length, 0);
/** Where each segment starts in the full message. */
const OFFSETS = MESSAGE.map((_, i) => MESSAGE.slice(0, i).reduce((n, s) => n + s.t.length, 0));

const PILLS = [
  { s: "confirmed", t: "Bakery website" },
  { s: "confirmed", t: "4–5 pages" },
  { s: "unclear", t: "Online orders" },
  { s: "unclear", t: "“Modern”" },
  { s: "missing", t: "Deadline" },
  { s: "missing", t: "Budget" },
] as const;

const PILL_CLS = {
  confirmed: "bg-forest-soft text-forest",
  unclear: "bg-highlight text-ochre",
  missing: "bg-brick-soft text-brick",
};
const SEG_CLS = ["bg-forest", "bg-forest", "bg-amber-400", "bg-amber-400", "bg-line", "bg-line"];

/**
 * The hero's living example: the client's message types in, vague words get highlighted,
 * the review card rises with its meter and labels, then a drafted question appears. Loops.
 * phase: 0 typing, 1 highlights, 2 card, 3 labels, 4 reply.
 */
export function HeroDemo() {
  const [typed, setTyped] = useState(0);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let typer: ReturnType<typeof setInterval> | undefined;
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));

    if (reduce) {
      at(0, () => {
        setTyped(TOTAL);
        setPhase(4);
      });
      return () => timers.forEach(clearTimeout);
    }

    const run = () => {
      setTyped(0);
      setPhase(0);
      let n = 0;
      at(500, () => {
        typer = setInterval(() => {
          n += 2;
          setTyped(Math.min(n, TOTAL));
          if (n >= TOTAL) clearInterval(typer);
        }, 32);
      });
      const typedAt = 500 + (TOTAL / 2) * 32;
      at(typedAt + 300, () => setPhase(1));
      at(typedAt + 1100, () => setPhase(2));
      at(typedAt + 1700, () => setPhase(3));
      at(typedAt + 3300, () => setPhase(4));
      at(typedAt + 9000, run);
    };
    at(0, run);
    return () => {
      timers.forEach(clearTimeout);
      if (typer) clearInterval(typer);
    };
  }, []);

  const shown = MESSAGE.map((seg, i) => {
    const before = OFFSETS[i];
    return { ...seg, t: seg.t.slice(0, Math.max(0, typed - before)) };
  });

  return (
    <div className="relative mx-auto w-full max-w-[520px] select-none py-6" aria-hidden="true">
      <Blobs />

      <div className="relative z-10 flex flex-col gap-4">
        {/* Client's chat message */}
        <div className="max-w-[400px] animate-[float_8s_ease-in-out_infinite] rounded-[22px] rounded-bl-md bg-chat px-4 py-3 text-[15px] leading-relaxed text-ink shadow-[0_18px_40px_-24px_rgba(31,26,20,0.45)]">
          <p className="min-h-[3.2em]">
            {shown.map((s, i) =>
              s.k ? (
                <span
                  key={i}
                  className={`rounded px-0.5 transition-[background-color] duration-500 ${
                    phase >= 1 ? (s.k === "unclear" ? "bg-highlight" : "bg-forest-soft") : "bg-transparent"
                  }`}
                  style={{ transitionDelay: `${i * 70}ms` }}
                >
                  {s.t}
                </span>
              ) : (
                <span key={i}>{s.t}</span>
              ),
            )}
            {typed < TOTAL && <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-blink bg-ink" />}
          </p>
          <p className="mt-1 text-right text-[11px] text-ink-3">Message · 11:40 pm</p>
        </div>

        {/* BriefReady card */}
        <div
          className={`ml-auto w-[92%] rounded-3xl border border-line bg-sheet p-5 shadow-[0_30px_60px_-30px_rgba(31,26,20,0.45)] transition-all duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
            phase >= 2 ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
          }`}
        >
          <div className="flex items-baseline justify-between">
            <p className="font-serif text-xl">Bakery website</p>
            <p className="text-xs text-ink-3">
              <span className="font-semibold text-ink tabular-nums">{phase >= 3 ? 2 : 0}</span> of 6 settled
            </p>
          </div>
          <div className="mt-3 grid grid-cols-6 gap-1.5">
            {SEG_CLS.map((c, i) => (
              <div key={i} className="h-2 overflow-hidden rounded-full bg-panel">
                <div
                  className={`h-full rounded-full ${c} transition-[width] duration-500 ease-out`}
                  style={{ width: phase >= 2 ? "100%" : "0%", transitionDelay: `${300 + i * 110}ms` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-4 flex min-h-[64px] flex-wrap gap-1.5">
            {phase >= 3 &&
              PILLS.map((p, i) => (
                <span
                  key={p.t}
                  className={`animate-pop rounded-full px-2.5 py-1 text-xs font-medium ${PILL_CLS[p.s]}`}
                  style={{ animationDelay: `${i * 120}ms` }}
                >
                  {p.s === "confirmed" ? "✓" : p.s === "unclear" ? "?" : "!"} {p.t}
                </span>
              ))}
          </div>
        </div>

        {/* Drafted reply */}
        <div
          className={`ml-auto max-w-[360px] rounded-[22px] rounded-br-md bg-ink px-4 py-3 text-[14px] leading-relaxed text-paper shadow-lg transition-all duration-700 ${
            phase >= 4 ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
          }`}
        >
          <p className="mb-1 text-[11px] uppercase tracking-wider text-marigold">Reply drafted</p>
          Should customers pay on the site, or send an order request you confirm by phone?
        </div>
      </div>
    </div>
  );
}
