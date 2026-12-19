"use client";

import { useCallback, useEffect, useRef, useState, useTransition, ViewTransition, type Dispatch, type ReactNode } from "react";
import { countStatuses, fileNameFor, toMarkdown } from "@/lib/brief";
import { copyText, downloadText } from "@/lib/clipboard";
import type { Channel } from "@/lib/reply";
import { PROJECT_TYPE_LABELS } from "@/lib/types";
import { BriefEditor, ChecklistEditor, QuestionsEditor } from "./Editors";
import { OriginalRequest } from "./OriginalRequest";
import { ReviewList } from "./ReviewList";
import type { Action, State } from "./state";
import { StatusBadge } from "./StatusBadge";
import { FlagsPanel } from "./workspace/FlagsPanel";
import { ReadinessMeter } from "./workspace/ReadinessMeter";
import { ReplyComposer, type SendEmail } from "./workspace/ReplyComposer";
import { ScopeSheet } from "./workspace/ScopeSheet";

type Tab = "review" | "reply" | "brief" | "checklist";

const ghostBtn =
  "inline-flex items-center gap-2 rounded-xl border border-line-2 bg-sheet px-3.5 py-2 text-sm font-medium text-ink transition hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

/**
 * The project workspace: header, ready-to-quote meter, the conversation with highlights,
 * and tabs for the review, the reply to send, the brief and the checklist.
 * Shared by the new-brief page and saved projects.
 */
export function ResultView({
  state,
  dispatch,
  showToast,
  saveSlot,
  extraActions,
  banner,
  onClientReply,
  defaultChannel,
  replyEmail,
  sendEmail,
}: {
  state: State;
  dispatch: Dispatch<Action>;
  showToast: (msg: string) => void;
  /** Save button + status (accounts only). */
  saveSlot?: ReactNode;
  /** Page-specific actions in the header menu row (Edit request, Start over, Share, ...). */
  extraActions?: ReactNode;
  /** Shown under the meter: the client-reply panel or "what changed". */
  banner?: ReactNode;
  /** Opens the client-reply panel. */
  onClientReply?: () => void;
  defaultChannel?: Channel;
  /** The client's last email on a saved project, so the reply can go to the same thread. */
  replyEmail?: { to: string | null; subject: string } | null;
  /** Send approved replies from the connected Gmail (saved projects only). */
  sendEmail?: SendEmail;
}) {
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [tab, setTab] = useState<Tab>("review");
  const [, startTransition] = useTransition();
  const go = useCallback((t: Tab) => startTransition(() => setTab(t)), []);
  const tabsRef = useRef<HTMLDivElement>(null);
  const openReply = useCallback(() => {
    go("reply");
    setTimeout(() => tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }, [go]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    resultHeading.current?.focus();
  }, []);

  const select = useCallback(
    (id: string) => {
      dispatch({ type: "setActive", id });
      go("review");
      // After the tab switch renders, bring whichever of the pair is off-screen into view.
      setTimeout(() => {
        const mark = document.querySelector<HTMLElement>(`[data-items~="${id}"]`);
        const review = document.getElementById(`review-${id}`);
        for (const el of [mark, review]) {
          if (!el) continue;
          const r = el.getBoundingClientRect();
          if (r.top < 90 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 60);
    },
    [dispatch, go],
  );

  const result = state.result;
  if (!result) return null;
  const c = countStatuses(result.items);
  const exportState = {
    projectTitle: state.title,
    originalText: result.originalText,
    items: result.items,
    brief: state.brief,
    checklist: state.checklist,
    questions: state.questions,
    engine: result.engine,
  };
  const copyBrief = async () =>
    showToast((await copyText(toMarkdown(exportState))) ? "Brief copied as Markdown" : "Copy failed. Try Download .md");

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "review", label: "Review", count: result.items.length },
    { key: "reply", label: "Reply", count: state.questions.filter((q) => q.text.trim()).length },
    { key: "brief", label: "Brief" },
    { key: "checklist", label: "Checklist" },
  ];

  return (
    <>
      <div className="print:hidden">
        {/* Project header */}
        <div className="flex flex-col gap-4 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 animate-rise">
            <p className="text-sm text-ink-3">
              {PROJECT_TYPE_LABELS[result.projectType]} ·{" "}
              {result.engine === "ai" ? "AI-read, checked against the client's words" : "Basic analysis (rules only)"}
            </p>
            <h2
              ref={resultHeading}
              tabIndex={-1}
              className="mt-1 truncate font-serif text-[clamp(30px,4vw,44px)] leading-tight tracking-tight focus:outline-none"
            >
              {state.title.trim() || "Untitled project"}
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <StatusBadge status="confirmed" count={c.confirmed} />
              <StatusBadge status="unclear" count={c.unclear} />
              <StatusBadge status="missing" count={c.missing} />
            </div>
          </div>
          <div className="flex animate-rise flex-wrap items-center gap-2 [animation-delay:80ms]">
            {saveSlot}
            {onClientReply && (
              <button
                type="button"
                onClick={onClientReply}
                className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2 text-sm font-medium text-paper transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span aria-hidden="true">＋</span> Client replied
              </button>
            )}
            <button type="button" onClick={openReply} className={ghostBtn}>
              Draft reply
            </button>
            <details className="group relative">
              <summary className={`${ghostBtn} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                Export
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <div className="absolute right-0 z-30 mt-2 w-60 animate-pop rounded-2xl border border-line bg-sheet p-1.5 shadow-[0_20px_40px_-20px_rgba(31,26,20,0.45)]">
                {[
                  { label: "Scope sheet (PDF)", hint: "Print or save as PDF", run: () => window.print() },
                  { label: "Copy brief", hint: "Markdown, for docs or chat", run: copyBrief },
                  {
                    label: "Download .md",
                    hint: "Markdown file",
                    run: () => {
                      downloadText(fileNameFor(state.title), toMarkdown(exportState));
                      showToast("Downloaded");
                    },
                  },
                ].map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={(e) => {
                      (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
                      void a.run();
                    }}
                    className="block w-full rounded-xl px-3 py-2 text-left hover:bg-panel focus:bg-panel focus:outline-none"
                  >
                    <span className="block text-sm font-medium">{a.label}</span>
                    <span className="block text-xs text-ink-3">{a.hint}</span>
                  </button>
                ))}
              </div>
            </details>
            {extraActions}
          </div>
        </div>

        <div className="space-y-4">
          {result.engine === "basic" && (
            <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200" role="note">
              <strong>Basic analysis:</strong> the AI is unavailable right now, so this comes from our rules only and may
              miss details. Everything shown still quotes the client&apos;s words.
            </p>
          )}
          {result.notes.map((n) => (
            <p key={n} className="rounded-2xl bg-panel px-4 py-3 text-sm text-ink-2" role="note">
              {n}
            </p>
          ))}
          <ReadinessMeter items={result.items} />
          {result.flags && <FlagsPanel flags={result.flags} onSelect={select} />}
          {banner}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
            <OriginalRequest text={result.originalText} items={result.items} activeItem={state.activeItem} onSelect={select} />
          </div>

          <div className="min-w-0">
            <div ref={tabsRef} role="tablist" aria-label="Project sections" className="scroll-mt-24 flex gap-1 overflow-x-auto rounded-2xl bg-panel p-1">
              {tabs.map((t) => {
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    role="tab"
                    type="button"
                    id={`tab-${t.key}`}
                    aria-selected={active}
                    aria-controls={`panel-${t.key}`}
                    onClick={() => go(t.key)}
                    className={`relative isolate flex-1 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      active ? "text-paper" : "text-ink-2 hover:text-ink"
                    }`}
                  >
                    {active && (
                      <ViewTransition name="tab-pill" share="tab-pill" default="none">
                        <span className="absolute inset-0 -z-10 rounded-xl bg-ink shadow-sm" aria-hidden="true" />
                      </ViewTransition>
                    )}
                    {t.label}
                    {t.count !== undefined && <span className={`ml-1.5 tabular-nums ${active ? "text-marigold" : "text-ink-3"}`}>{t.count}</span>}
                  </button>
                );
              })}
            </div>

            <ViewTransition key={tab} enter="tab" exit="tab" default="none">
              <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="mt-4">
                {tab === "review" && <ReviewList items={result.items} activeItem={state.activeItem} onSelect={select} />}
                {tab === "reply" && (
                  <div className="space-y-4">
                    <ReplyComposer
                      items={result.items}
                      questions={state.questions}
                      title={state.title}
                      defaultChannel={replyEmail?.to ? "email" : defaultChannel}
                      replyEmail={replyEmail}
                      sendEmail={sendEmail}
                      showToast={showToast}
                    />
                    <details className="group rounded-3xl border border-line bg-sheet">
                      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
                        Edit the questions behind this reply
                        <svg viewBox="0 0 16 16" className="h-4 w-4 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </summary>
                      <div className="px-2 pb-2">
                        <QuestionsEditor
                          questions={state.questions}
                          onEdit={(id, text) => dispatch({ type: "editQuestion", id, text })}
                          onPriority={(id, priority) => dispatch({ type: "setPriority", id, priority })}
                          onAdd={() => dispatch({ type: "addQuestion" })}
                          onRemove={(id) => dispatch({ type: "removeQuestion", id })}
                        />
                      </div>
                    </details>
                  </div>
                )}
                {tab === "brief" && (
                  <BriefEditor
                    title={state.title}
                    sections={state.brief}
                    onTitle={(title) => dispatch({ type: "editTitle", title })}
                    onSection={(key, content) => dispatch({ type: "editSection", key, content })}
                  />
                )}
                {tab === "checklist" && (
                  <ChecklistEditor
                    entries={state.checklist}
                    onToggle={(id) => dispatch({ type: "toggleCheck", id })}
                    onEdit={(id, text) => dispatch({ type: "editCheck", id, text })}
                    onAdd={() => dispatch({ type: "addCheck" })}
                    onRemove={(id) => dispatch({ type: "removeCheck", id })}
                  />
                )}
              </div>
            </ViewTransition>
          </div>
        </div>

        {/* Phones: the two most-used actions within thumb reach */}
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-line bg-paper/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={openReply}
            className="flex-1 rounded-xl bg-ink px-3 py-2.5 text-sm font-medium text-paper"
          >
            Draft reply
          </button>
          {onClientReply ? (
            <button type="button" onClick={onClientReply} className="flex-1 rounded-xl bg-forest px-3 py-2.5 text-sm font-medium text-paper">
              Client replied
            </button>
          ) : (
            <button type="button" onClick={copyBrief} className="flex-1 rounded-xl border border-line-2 bg-sheet px-3 py-2.5 text-sm font-medium">
              Copy brief
            </button>
          )}
        </div>
      </div>

      <ScopeSheet title={state.title} items={result.items} brief={state.brief} checklist={state.checklist} />
    </>
  );
}
