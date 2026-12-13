"use client";

import { useMemo } from "react";
import { readiness } from "@/lib/readiness";
import type { Item } from "@/lib/types";
import { wording } from "@/lib/work-profile";
import { useWorkProfile } from "../useWorkProfile";

const SEG = { confirmed: "bg-forest", unclear: "bg-amber-400", missing: "bg-brick/70" } as const;
const WORD = { confirmed: "Settled", unclear: "Unclear", missing: "Missing" } as const;

/** One bar that answers "can I price this yet?", with one segment per blocking decision. */
export function ReadinessMeter({ items }: { items: Item[] }) {
  const r = useMemo(() => readiness(items), [items]);
  const w = wording(useWorkProfile().profile);
  if (!r.total) return null;
  const open = r.decisions.filter((d) => d.status !== "confirmed");

  return (
    <section
      aria-label={w.readyLabel}
      className={`relative overflow-hidden rounded-3xl border p-5 transition-colors duration-700 ${
        r.ready ? "border-forest bg-forest text-paper" : "border-line bg-sheet"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-3">
          <span
            key={r.ready ? "ready" : "not"}
            className={`flex h-11 w-11 animate-pop items-center justify-center rounded-full ${r.ready ? "bg-marigold text-ink" : "bg-panel text-ink"}`}
            aria-hidden="true"
          >
            {r.ready ? (
              <svg viewBox="0 0 16 16" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <span className="font-serif text-lg tabular-nums">
                {r.settled}/{r.total}
              </span>
            )}
          </span>
          <div>
            <p className="font-serif text-2xl leading-tight">{r.ready ? w.readyLabel : w.notReadyLabel}</p>
            <p className={`text-sm ${r.ready ? "text-forest-soft" : "text-ink-3"}`}>
              {r.settled} of {r.total} must-know decisions settled
              {!r.ready && open.length > 0 && <> · open: {open.map((d) => d.label.toLowerCase()).join(", ")}</>}
            </p>
          </div>
        </div>

        <ol className="grid min-w-[240px] flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${r.total}, minmax(0, 1fr))` }}>
          {r.decisions.map((d, i) => (
            <li key={d.id} className="min-w-0" title={`${d.label}: ${WORD[d.status]}`}>
              <div className={`h-2.5 overflow-hidden rounded-full ${r.ready ? "bg-white/20" : "bg-panel"}`}>
                <div
                  className={`h-full origin-left animate-[grow_700ms_cubic-bezier(0.2,0.8,0.2,1)_both] rounded-full ${r.ready ? "bg-marigold" : SEG[d.status]}`}
                  style={{ animationDelay: `${150 + i * 90}ms` }}
                />
              </div>
              <p className={`mt-1.5 truncate text-[11px] ${r.ready ? "text-forest-soft" : "text-ink-3"}`}>
                <span className="sr-only">{WORD[d.status]}: </span>
                {d.label}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
