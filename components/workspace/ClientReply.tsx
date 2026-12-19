"use client";

import { useState } from "react";
import type { Change, ChangeKind } from "@/lib/changes";
import type { Status } from "@/lib/types";

/** Paste the client's answer; the project is re-read with it. */
export function ClientReplyPanel({
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  busy: boolean;
  error: string | null;
  onSubmit: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const ok = text.trim().length >= 2 && !busy;
  return (
    <section aria-labelledby="reply-in-heading" className="animate-rise rounded-3xl border border-forest/30 bg-sheet p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-chat text-forest" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M4 18l1.3-3.6A7.5 7.5 0 1 1 8 17.4L4 18z" strokeLinejoin="round" />
          </svg>
        </span>
        <div>
          <h2 id="reply-in-heading" className="font-serif text-xl">
            The client replied
          </h2>
          <p className="text-sm text-ink-3">Paste their answer. You&apos;ll see exactly what it settled.</p>
        </div>
      </div>
      <label htmlFor="client-reply" className="sr-only">
        Client reply
      </label>
      <textarea
        id="client-reply"
        autoFocus
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && ok) onSubmit(text);
        }}
        rows={4}
        placeholder="e.g. Just order requests, I'll call them back. Before 20 Jan. Around 30k."
        className="mt-4 w-full resize-y rounded-2xl border border-line-2 bg-chat/60 p-3.5 font-serif text-[17px] leading-relaxed text-ink placeholder:text-ink-3/70 focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/25 disabled:opacity-60"
      />
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={!ok}
          onClick={() => onSubmit(text)}
          className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-medium text-paper transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-paper/40 border-t-paper" aria-hidden="true" />
              Reading the reply…
            </>
          ) : (
            "Update the brief"
          )}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-xl px-3 py-2.5 text-sm text-ink-2 hover:bg-panel">
          Cancel
        </button>
      </div>
    </section>
  );
}

const STATUS_WORD: Record<Status, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };
const STATUS_CLS: Record<Status, string> = {
  confirmed: "bg-forest-soft text-forest",
  unclear: "bg-highlight text-ochre",
  missing: "bg-brick-soft text-brick",
};
const KIND: Record<ChangeKind, { label: string; cls: string }> = {
  settled: { label: "Settled", cls: "text-forest" },
  added: { label: "New detail", cls: "text-forest" },
  updated: { label: "Updated", cls: "text-forest" },
  reopened: { label: "Now unclear", cls: "text-brick" },
  shifted: { label: "Changed", cls: "text-ochre" },
  open: { label: "Still open", cls: "text-ink-3" },
};

/** What the client's reply settled, opened up or left open. */
export function WhatChanged({ changes, onClose }: { changes: Change[]; onClose: () => void }) {
  const settled = changes.filter((c) => c.kind === "settled" || c.kind === "added" || c.kind === "updated").length;
  return (
    <section aria-labelledby="changed-heading" className="animate-rise rounded-3xl border border-line bg-sheet p-5" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="changed-heading" className="font-serif text-2xl">
            What changed
          </h2>
          <p className="text-sm text-ink-3">
            {settled ? `The reply settled ${settled} ${settled === 1 ? "point" : "points"}.` : "The reply didn't settle anything new."}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close what changed" className="rounded-lg p-2 text-ink-3 hover:bg-panel hover:text-ink">
          <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <ChangeList changes={changes} />
    </section>
  );
}

/** Each decision that changed, with its old and new status. */
export function ChangeList({ changes }: { changes: Change[] }) {
  return (
  <ul className="mt-4 divide-y divide-line">
    {changes.map((c, i) => (
      <li key={c.slot} className="flex animate-rise flex-wrap items-center gap-x-4 gap-y-1 py-3" style={{ animationDelay: `${120 + i * 90}ms` }}>
        <span className={`w-24 shrink-0 text-xs font-semibold uppercase tracking-wider ${KIND[c.kind].cls}`}>{KIND[c.kind].label}</span>
        <span className="min-w-0 flex-1">
          <span className="font-medium">{c.label}</span>
          {c.value && c.to === "confirmed" && <span className="text-ink-2">: {c.value}</span>}
          {c.quote && c.to === "confirmed" && (
            <span className="block font-serif text-sm italic text-ink-3">“{c.quote}”</span>
          )}
        </span>
        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
          {c.from && c.from !== c.to && (
            <>
              <span className={`rounded-full px-2 py-0.5 line-through opacity-70 ${STATUS_CLS[c.from]}`}>{STATUS_WORD[c.from]}</span>
              <span className="text-ink-3" aria-hidden="true">
                →
              </span>
            </>
          )}
          <span className={`animate-pop rounded-full px-2 py-0.5 ${STATUS_CLS[c.to]}`} style={{ animationDelay: `${400 + i * 90}ms` }}>
            {STATUS_WORD[c.to]}
          </span>
        </span>
      </li>
    ))}
  </ul>
  );
}
