"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Soon } from "../Soon";

type Line = { who: "You" | "Client"; text: string; settles?: number; at: string };

const SCRIPT: Line[] = [
  { who: "You", text: "Should customers pay on the website, or just send an order request?", at: "02:10" },
  { who: "Client", text: "No no, just order requests. I'll call them back.", settles: 0, at: "02:18" },
  { who: "You", text: "Got it. Is there a date you need it live by?", at: "02:31" },
  { who: "Client", text: "Before 20th January. We're opening a second branch.", settles: 1, at: "02:40" },
  { who: "You", text: "What budget range works for you?", at: "02:58" },
  { who: "Client", text: "Around thirty thousand.", settles: 2, at: "03:06" },
];

const AGENDA = [
  { q: "Online orders: payments or requests?", a: "Order requests only" },
  { q: "Date it must be live", a: "Before 20 Jan" },
  { q: "Budget range", a: "Around ₹30,000" },
  { q: "A site they like the look of", a: "" },
];

const NOTES: { after: number; title: string; text: string }[] = [
  { after: 1, title: "Features", text: "Order request form. Payment at the shop, so no payment gateway." },
  { after: 3, title: "Deadline", text: "Live before 20 Jan, for the second branch opening." },
  { after: 3, title: "New detail", text: "Two branches: show both addresses and timings?" },
  { after: 5, title: "Budget", text: "Around ₹30,000." },
];

/**
 * A scripted preview of the live call assistant: transcript, the next question to ask,
 * the agenda ticking off and notes writing themselves. Nothing here listens to a microphone.
 */
export function CallPreview() {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setTimeout(() => setShown(SCRIPT.length), 0);
      return () => clearTimeout(t);
    }
    const t = setInterval(() => setShown((n) => (n >= SCRIPT.length + 2 ? 0 : n + 1)), 2400);
    return () => clearInterval(t);
  }, []);

  const lines = SCRIPT.slice(0, Math.min(shown, SCRIPT.length));
  const settled = new Set(lines.filter((l) => l.settles !== undefined).map((l) => l.settles!));
  const next = AGENDA.findIndex((_, i) => !settled.has(i));
  const notes = NOTES.filter((n) => n.after < shown);
  const clock = lines.at(-1)?.at ?? "02:02";

  return (
    <div>
      <div className="flex flex-col gap-4 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="animate-rise">
          <div className="flex items-center gap-3">
            <p className="text-sm text-ink-3">Bakery website · call with Sweet Crumbs</p>
            <Soon />
          </div>
          <h1 className="mt-1 font-serif text-[clamp(32px,4.4vw,48px)] leading-tight tracking-tight">
            Live call <em className="hl hl-draw">assistant</em>
          </h1>
          <p className="mt-1 max-w-xl text-ink-2">Works alongside your Google Meet or Zoom call: the next question while you talk, notes straight into the project.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-ink px-3.5 py-2 text-sm font-medium text-paper">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#e5533d]" aria-hidden="true" />
            Preview · {clock}
          </span>
          <button type="button" disabled className="cursor-not-allowed rounded-xl border border-line-2 bg-sheet px-4 py-2 text-sm font-medium text-ink-3">
            Connect Meet or Zoom
          </button>
        </div>
      </div>

      <p className="mb-6 rounded-2xl bg-panel px-4 py-3 text-sm text-ink-2" role="note">
        This is a preview with a sample call. Nothing is listening to your microphone. When it launches, it will follow your
        Google Meet or Zoom call. The client will be told before anything is transcribed, no audio will be kept, and teammates
        on the project will see the notes.
      </p>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr_0.9fr]">
        {/* Transcript */}
        <section aria-label="Transcript" className="rounded-3xl border border-line bg-sheet p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-3">Transcript</h2>
            <span className="flex h-5 items-end gap-0.5" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className="h-full w-1 origin-bottom animate-wave rounded-full bg-forest" style={{ animationDelay: `${i * 0.12}s` }} />
              ))}
            </span>
          </div>
          <ol className="mt-4 space-y-4" aria-live="polite">
            {lines.map((l, i) => (
              <li key={i} className="animate-rise">
                <p className="text-xs text-ink-3">
                  {l.who} · {l.at}
                </p>
                <p className={l.who === "Client" ? "font-serif text-[17px]" : "text-[15px] text-ink-2"}>
                  {l.settles !== undefined ? <span className="rounded bg-forest-soft px-0.5">{l.text}</span> : l.text}
                </p>
              </li>
            ))}
            {shown < SCRIPT.length && (
              <li className="flex gap-1 pt-1" aria-hidden="true">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-3" style={{ animationDelay: `${d}ms` }} />
                ))}
              </li>
            )}
          </ol>
        </section>

        {/* Ask next + agenda */}
        <div className="flex flex-col gap-4">
          <section aria-label="Ask next" className="rounded-3xl bg-highlight p-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-900">Ask next</h2>
            <p key={next} className="mt-2 animate-rise font-serif text-2xl leading-snug">
              {next === -1 ? "All four answered. Wrap up the call." : `“${AGENDA[next].q}”`}
            </p>
            <p className="mt-2 text-sm text-amber-900">
              {next === -1 ? "Ready to quote once the style is agreed." : "This is what's blocking your quote right now."}
            </p>
          </section>
          <section aria-label="Agenda" className="rounded-3xl border border-line bg-sheet p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-3">Agenda</h2>
              <span className="text-xs font-semibold text-forest">
                {settled.size} of {AGENDA.length} answered
              </span>
            </div>
            <ul className="mt-3 space-y-2.5">
              {AGENDA.map((a, i) => {
                const done = settled.has(i);
                return (
                  <li key={a.q} className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-all duration-300 ${
                        done ? "bg-forest" : i === next ? "border-2 border-ochre" : "border-2 border-line-2"
                      }`}
                      aria-hidden="true"
                    >
                      {done && (
                        <svg viewBox="0 0 16 16" className="h-3 w-3 animate-pop text-paper" fill="none" stroke="currentColor" strokeWidth="2.8">
                          <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span className="text-sm">
                      <span className={done ? "text-ink-3 line-through" : i === next ? "font-medium" : ""}>{a.q}</span>
                      {done && <span className="block animate-fade text-forest">{a.a}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* Notes */}
        <section aria-label="Notes" className="rounded-3xl border border-line bg-sheet p-5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-3">Notes, writing themselves</h2>
          <ul className="mt-4 space-y-3">
            {notes.map((n) => (
              <li key={n.title + n.text} className="animate-rise rounded-2xl bg-paper p-3">
                <p className="text-sm font-medium">{n.title}</p>
                <p className="text-sm text-ink-2">{n.text}</p>
              </li>
            ))}
            {!notes.length && <li className="text-sm text-ink-3">Notes appear as the client answers.</li>}
          </ul>
        </section>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-ink px-6 py-5 text-paper">
        <p className="font-serif text-xl">Prefer to send questions in writing today?</p>
        <Link href="/app" className="rounded-xl bg-marigold px-5 py-2.5 font-medium text-ink transition hover:-translate-y-px">
          Draft a reply instead ↗
        </Link>
      </div>
    </div>
  );
}
