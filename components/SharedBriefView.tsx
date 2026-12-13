"use client";

import Link from "next/link";
import { useState } from "react";
import { countStatuses, fileNameFor, toMarkdown } from "@/lib/brief";
import { downloadText } from "@/lib/clipboard";
import type { SharedBrief } from "@/lib/shared";
import { formatFull } from "@/lib/time";
import { PROJECT_TYPE_LABELS, TO_BE_CONFIRMED } from "@/lib/types";
import { OriginalRequest } from "./OriginalRequest";
import { ReviewList } from "./ReviewList";
import { StatusBadge } from "./StatusBadge";

/** Read-only view of a shared brief. */
export function SharedBriefView({ brief }: { brief: SharedBrief }) {
  const { result, edits } = brief;
  const [active, setActive] = useState<string | null>(null);
  const c = countStatuses(result.items);
  const questions = edits.questions.filter((q) => q.text.trim());
  const checklist = edits.checklist.filter((e) => e.text.trim());

  const select = (id: string) => {
    setActive(id);
    document.getElementById(`review-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="text-lg font-bold tracking-tight text-stone-900">
            Brief<span className="text-indigo-600">Ready</span>
          </Link>
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">Read-only shared brief</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-stone-500">{PROJECT_TYPE_LABELS[result.projectType]} brief</p>
            <h1 className="mt-0.5 break-words text-2xl font-bold tracking-tight text-stone-900">{edits.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status="confirmed" count={c.confirmed} />
              <StatusBadge status="unclear" count={c.unclear} />
              <StatusBadge status="missing" count={c.missing} />
              <span className="text-xs text-stone-500">Updated {formatFull(brief.updatedAt)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadText(
                fileNameFor(edits.title),
                toMarkdown({
                  projectTitle: edits.title,
                  originalText: result.originalText,
                  items: result.items,
                  brief: edits.brief,
                  checklist: edits.checklist,
                  questions: edits.questions,
                  engine: result.engine,
                }),
              )
            }
            className="shrink-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Download .md
          </button>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
            <OriginalRequest text={result.originalText} items={result.items} activeItem={active} onSelect={select} />
            <ReviewList items={result.items} activeItem={active} onSelect={select} />
          </div>

          <div className="space-y-4">
            <section aria-labelledby="sb-brief" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 id="sb-brief" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
                Brief
              </h2>
              <dl className="mt-3 space-y-4">
                {edits.brief.map((s) => {
                  const open = !s.content.trim() || s.content.includes(TO_BE_CONFIRMED);
                  return (
                    <div key={s.key}>
                      <dt className="flex items-center gap-2 text-sm font-semibold text-stone-800">
                        {s.title}
                        {open && s.key !== "summary" && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-amber-200">
                            Needs client input
                          </span>
                        )}
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed text-stone-900">
                        {s.content.trim() || TO_BE_CONFIRMED}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>

            <section aria-labelledby="sb-check" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 id="sb-check" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
                Deliverables checklist
              </h2>
              {checklist.length ? (
                <ul className="mt-3 space-y-2">
                  {checklist.map((e) => (
                    <li key={e.id} className="flex items-start gap-2 text-[15px] text-stone-900">
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                          e.done ? "border-indigo-600 bg-indigo-600 text-white" : "border-stone-300"
                        }`}
                      >
                        {e.done ? "✓" : ""}
                      </span>
                      <span className={e.done ? "text-stone-500 line-through" : ""}>
                        <span className="sr-only">{e.done ? "Done: " : "To do: "}</span>
                        {e.text}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-stone-500">Deliverables to be confirmed.</p>
              )}
            </section>

            <section aria-labelledby="sb-q" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 id="sb-q" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
                Questions for the client
              </h2>
              {questions.length ? (
                <ol className="mt-3 space-y-2">
                  {questions.map((q, i) => (
                    <li key={q.id} className="flex items-start gap-2 text-[15px] text-stone-900">
                      <span className="w-5 shrink-0 text-right tabular-nums text-stone-500">{i + 1}.</span>
                      <span
                        className={`mt-0.5 shrink-0 rounded px-1.5 text-[11px] font-semibold ring-1 ${
                          q.priority === 1
                            ? "bg-rose-50 text-rose-800 ring-rose-200"
                            : q.priority === 2
                              ? "bg-amber-50 text-amber-900 ring-amber-200"
                              : "bg-stone-50 text-stone-700 ring-stone-200"
                        }`}
                        title={q.priority === 1 ? "Needed to quote" : q.priority === 2 ? "Needed to start" : "Can wait"}
                      >
                        P{q.priority}
                      </span>
                      <span>{q.text}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-stone-500">No open questions.</p>
              )}
            </section>
          </div>
        </div>
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>
            Made with{" "}
            <Link href="/" className="font-semibold text-indigo-700 hover:underline">
              BriefReady
            </Link>{" "}
            · turn a vague client request into a brief you can trust.
          </span>
          <span>Shared read-only. Every confirmed item quotes the client&apos;s own words.</span>
        </div>
      </footer>
    </div>
  );
}
