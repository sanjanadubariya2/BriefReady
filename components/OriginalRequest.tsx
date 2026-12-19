"use client";

import { Fragment, useMemo } from "react";
import { TURN_MARK, turnKindOfMark } from "@/lib/changes";
import type { Item } from "@/lib/types";

const TURN_LABEL = { reply: "Client replied", email: "Client emailed", call: "From the call" } as const;

/** Plain text, with each turn marker (client reply, email, call) drawn as a divider in the conversation. */
function Plain({ text }: { text: string }) {
  const parts = text.split(TURN_MARK);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
        const day = /\(([^)]*)\)/.exec(p)?.[1];
        return (
          <span key={i} className="my-4 flex items-center gap-3 font-sans text-xs font-medium uppercase tracking-wider text-ink-3">
            <span className="h-px flex-1 bg-line" />
            <span className="rounded-full bg-chat px-2.5 py-1 normal-case tracking-normal text-forest">
              {TURN_LABEL[turnKindOfMark(p)]}{day ? ` · ${day}` : ""}
            </span>
            <span className="h-px flex-1 bg-line" />
          </span>
        );
      })}
    </>
  );
}

type Segment = { start: number; end: number; ids: string[]; status: "confirmed" | "unclear" | null };

/** Split the text into segments so overlapping quotes can all be highlighted. */
function segments(text: string, items: Item[]): Segment[] {
  const spans = items.filter((i) => i.span && i.status !== "missing");
  const cuts = new Set<number>([0, text.length]);
  for (const i of spans) {
    cuts.add(i.span![0]);
    cuts.add(i.span![1]);
  }
  const points = [...cuts].filter((p) => p >= 0 && p <= text.length).sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let k = 0; k < points.length - 1; k++) {
    const start = points[k];
    const end = points[k + 1];
    if (start === end) continue;
    const covering = spans.filter((i) => i.span![0] <= start && i.span![1] >= end);
    const status = covering.some((i) => i.status === "unclear")
      ? "unclear"
      : covering.length
        ? "confirmed"
        : null;
    // unclear items first, so a click picks the most important one
    covering.sort((a, b) => (a.status === b.status ? 0 : a.status === "unclear" ? -1 : 1));
    out.push({ start, end, ids: covering.map((i) => i.id), status });
  }
  return out;
}

export function OriginalRequest({
  text,
  items,
  activeItem,
  onSelect,
}: {
  text: string;
  items: Item[];
  activeItem: string | null;
  onSelect: (id: string) => void;
}) {
  const segs = useMemo(() => segments(text, items), [text, items]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  return (
    <section aria-labelledby="orig-heading" className="rounded-3xl border border-line bg-sheet p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="orig-heading" className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-3">
          Conversation
        </h2>
        <span className="text-xs text-stone-500">
          <span className="rounded bg-forest-soft px-1">confirmed</span>{" "}
          <span className="rounded bg-highlight px-1">unclear</span>
        </span>
      </div>
      <blockquote className="mt-3 whitespace-pre-wrap break-words font-serif text-[17px] leading-8 text-ink">
        {segs.map((s) => {
          const t = text.slice(s.start, s.end);
          if (!s.status) return <Plain key={s.start} text={t} />;
          const primary = byId.get(s.ids[0]);
          const active = activeItem !== null && s.ids.includes(activeItem);
          const label = s.ids
            .map((id) => byId.get(id))
            .filter(Boolean)
            .map((i) => `${i!.status === "unclear" ? "Unclear" : "Confirmed"}: ${i!.label}`)
            .join("; ");
          return (
            <button
              key={s.start}
              type="button"
              data-items={s.ids.join(" ")}
              title={label}
              aria-label={`${t} — ${label}`}
              onClick={() => primary && onSelect(primary.id)}
              className={`inline cursor-pointer rounded-sm px-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                s.status === "unclear"
                  ? "bg-highlight text-ink transition-colors hover:bg-amber-200"
                  : "bg-forest-soft/70 transition-colors hover:bg-forest-soft"
              } ${active ? "ring-2 ring-indigo-500 ring-offset-1" : ""}`}
            >
              {t}
            </button>
          );
        })}
      </blockquote>
      <p className="mt-3 text-xs text-stone-500">Tap a highlight to jump to its point.</p>
    </section>
  );
}
