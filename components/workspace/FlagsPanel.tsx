"use client";

import Link from "next/link";
import type { Flag } from "@/lib/types";

/** Warnings from the user's own rules (budget, notice, revisions). Tap one to see the client's words. */
export function FlagsPanel({ flags, onSelect }: { flags: Flag[]; onSelect: (itemId: string) => void }) {
  if (!flags.length) return null;
  return (
    <section aria-labelledby="flags-title" className="rounded-3xl border border-brick/25 bg-brick-soft/40 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 id="flags-title" className="flex items-center gap-2 text-sm font-semibold text-brick">
          <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brick opacity-40" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brick" />
          </span>
          Breaks your rules · {flags.length}
        </h3>
        <Link href="/welcome?next=/app" className="text-xs text-ink-3 underline-offset-4 hover:text-ink hover:underline">
          Edit rules
        </Link>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {flags.map((f, i) => (
          <li key={f.id} className="animate-rise" style={{ animationDelay: `${i * 80}ms` }}>
            <button
              type="button"
              disabled={!f.itemId}
              onClick={() => f.itemId && onSelect(f.itemId)}
              className="flex w-full items-start gap-3 rounded-2xl bg-sheet p-3 text-left shadow-sm ring-1 ring-brick/10 transition hover:-translate-y-0.5 hover:ring-brick/30 disabled:hover:translate-y-0"
            >
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brick text-xs font-bold text-paper" aria-hidden="true">
                !
              </span>
              <span>
                <span className="block text-sm font-medium text-ink">{f.title}</span>
                <span className="block text-sm text-ink-2">{f.detail}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
