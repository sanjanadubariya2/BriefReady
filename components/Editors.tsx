"use client";

import type { BriefSection, BriefSectionKey, ChecklistEntry, Priority, Question } from "@/lib/types";
import { TO_BE_CONFIRMED } from "@/lib/types";

const fieldBase =
  "w-full rounded-lg border bg-white px-3 py-2 text-[15px] leading-relaxed text-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 [field-sizing:content]";

const rowsFor = (text: string) => Math.max(2, text.split("\n").length + 1);

export function BriefEditor({
  title,
  sections,
  onTitle,
  onSection,
}: {
  title: string;
  sections: BriefSection[];
  onTitle: (t: string) => void;
  onSection: (key: BriefSectionKey, content: string) => void;
}) {
  return (
    <section aria-labelledby="brief-heading" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 id="brief-heading" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
        Draft brief <span className="font-normal normal-case tracking-normal">· every field is editable</span>
      </h2>
      <label htmlFor="brief-title" className="mt-3 block text-xs font-medium text-stone-500">
        Project title
      </label>
      <input
        id="brief-title"
        value={title}
        onChange={(e) => onTitle(e.target.value)}
        className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-lg font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
      />
      <div className="mt-4 space-y-4">
        {sections.map((s) => {
          const open = s.content.includes(TO_BE_CONFIRMED) || !s.content.trim();
          return (
            <div key={s.key}>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`sec-${s.key}`} className="text-sm font-semibold text-stone-800">
                  {s.title}
                </label>
                {open && s.key !== "summary" && (
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-amber-200">
                    Needs client input
                  </span>
                )}
              </div>
              <textarea
                id={`sec-${s.key}`}
                value={s.content}
                rows={rowsFor(s.content)}
                onChange={(e) => onSection(s.key, e.target.value)}
                className={`${fieldBase} mt-1 ${
                  open && s.key !== "summary" ? "border-dashed border-amber-400 bg-amber-50/40" : "border-stone-200"
                }`}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ChecklistEditor({
  entries,
  onToggle,
  onEdit,
  onAdd,
  onRemove,
}: {
  entries: ChecklistEntry[];
  onToggle: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  return (
    <section aria-labelledby="check-heading" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 id="check-heading" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
        Deliverables checklist
      </h2>
      {entries.length === 0 && (
        <p className="mt-2 text-sm text-stone-500">No confirmed deliverables yet. Add one when the client confirms.</p>
      )}
      <ul className="mt-3 space-y-2">
        {entries.map((e, idx) => (
          <li key={e.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={e.done}
              onChange={() => onToggle(e.id)}
              aria-label={`Mark "${e.text || `item ${idx + 1}`}" done`}
              className="h-4 w-4 shrink-0 accent-indigo-600"
            />
            <input
              value={e.text}
              onChange={(ev) => onEdit(e.id, ev.target.value)}
              placeholder="Describe a deliverable"
              aria-label={`Checklist item ${idx + 1}`}
              className={`min-w-0 flex-1 rounded-md border border-stone-200 px-2 py-1.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                e.done ? "text-stone-400 line-through" : "text-stone-900"
              }`}
            />
            <button
              type="button"
              onClick={() => onRemove(e.id)}
              aria-label={`Remove checklist item ${idx + 1}`}
              className="rounded-md px-2 py-1 text-stone-400 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onAdd}
        className="mt-3 text-sm font-medium text-indigo-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        + Add item
      </button>
    </section>
  );
}

const PRIORITY_HELP: Record<Priority, string> = {
  1: "P1 · needed to quote",
  2: "P2 · needed to start",
  3: "P3 · can wait",
};

export function QuestionsEditor({
  questions,
  onEdit,
  onPriority,
  onAdd,
  onRemove,
}: {
  questions: Question[];
  onEdit: (id: string, text: string) => void;
  onPriority: (id: string, p: Priority) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  return (
    <section aria-labelledby="q-heading" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 id="q-heading" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
        Questions for the client
      </h2>
      <p className="mt-1 text-xs text-stone-500">One per open decision, most important first. Edit them before sending.</p>
      {questions.length === 0 && <p className="mt-2 text-sm text-stone-500">No open questions.</p>}
      <ol className="mt-3 space-y-3">
        {questions.map((q, idx) => (
          <li key={q.id} className="flex gap-2">
            <span className="mt-2 w-5 shrink-0 text-right text-sm font-semibold tabular-nums text-stone-500">{idx + 1}.</span>
            <div className="min-w-0 flex-1">
              <textarea
                value={q.text}
                rows={rowsFor(q.text) - 1}
                onChange={(e) => onEdit(q.id, e.target.value)}
                aria-label={`Question ${idx + 1}`}
                placeholder="Write a question for the client"
                className={`${fieldBase} border-stone-200`}
              />
              <div className="mt-1 flex items-center justify-between">
                <label className="text-xs text-stone-500">
                  <span className="sr-only">Priority for question {idx + 1}</span>
                  <select
                    value={q.priority}
                    onChange={(e) => onPriority(q.id, Number(e.target.value) as Priority)}
                    className={`rounded-md border px-1.5 py-0.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      q.priority === 1
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : q.priority === 2
                          ? "border-amber-200 bg-amber-50 text-amber-900"
                          : "border-stone-200 bg-stone-50 text-stone-700"
                    }`}
                  >
                    {([1, 2, 3] as Priority[]).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_HELP[p]}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => onRemove(q.id)}
                  aria-label={`Remove question ${idx + 1}`}
                  className="rounded-md px-2 py-0.5 text-xs text-stone-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onAdd}
        className="mt-3 text-sm font-medium text-indigo-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        + Add question
      </button>
    </section>
  );
}
