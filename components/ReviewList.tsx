"use client";

import type { Item, Status } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

const GROUPS: { status: Status; title: string; help: string }[] = [
  { status: "confirmed", title: "Confirmed", help: "Stated clearly by the client, with their exact words." },
  { status: "unclear", title: "Unclear", help: "Mentioned, but open to interpretation." },
  { status: "missing", title: "Missing", help: "Decisions the request does not cover yet." },
];

export function ReviewList({
  items,
  activeItem,
  onSelect,
}: {
  items: Item[];
  activeItem: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <section aria-labelledby="review-heading" className="rounded-3xl border border-line bg-sheet p-5">
      <h2 id="review-heading" className="sr-only">
        Review
      </h2>
      <div className="space-y-6">
        {GROUPS.map((g) => {
          const list = items.filter((i) => i.status === g.status);
          return (
            <div key={g.status}>
              <div className="flex items-center gap-2">
                <StatusBadge status={g.status} count={list.length} />
                <span className="text-xs text-stone-500">{g.help}</span>
              </div>
              {list.length === 0 ? (
                <p className="mt-2 text-sm text-stone-400">None</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {list.map((i, n) => {
                    const active = activeItem === i.id;
                    const clickable = !!i.span;
                    const body = (
                      <>
                        <span className="font-medium text-stone-900">{i.label}</span>
                        {i.value && i.status === "confirmed" && (
                          <span className="text-stone-700">: {i.value}</span>
                        )}
                        {i.quote && (
                          <span className="mt-0.5 block text-sm text-stone-600">
                            <q className="font-serif text-[15px] italic text-stone-800">{i.quote}</q>
                          </span>
                        )}
                        <span className="mt-0.5 block text-xs text-stone-500">{i.reason}</span>
                      </>
                    );
                    return (
                      <li key={i.id} id={`review-${i.id}`} className="animate-rise" style={{ animationDelay: `${Math.min(n, 8) * 45}ms` }}>
                        {clickable ? (
                          <button
                            type="button"
                            onClick={() => onSelect(i.id)}
                            className={`block w-full rounded-2xl px-3.5 py-2.5 text-left text-sm transition-all duration-200 hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                              active ? "bg-highlight/50 ring-2 ring-marigold" : ""
                            }`}
                          >
                            {body}
                          </button>
                        ) : (
                          <div className="rounded-2xl px-3.5 py-2.5 text-sm">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
