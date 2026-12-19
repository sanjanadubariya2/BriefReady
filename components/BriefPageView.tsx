"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { MAX_PROJECT_CHARS } from "@/lib/analyze-limits";
import { appendReply, diffItems, type Change } from "@/lib/changes";
import type { ProjectNote } from "@/lib/notes";
import { editsFromResult, fromRow, type BriefRow } from "@/lib/persist";
import type { TeamState } from "@/lib/team";
import { formatFull } from "@/lib/time";
import { requestAnalysis } from "./analyzeClient";
import { useWorkProfile } from "./useWorkProfile";
import { ErrorState, PageSkeleton } from "./PageShell";
import { ResultView } from "./ResultView";
import { SaveControl } from "./SaveControl";
import type { IntegrationsStatus } from "@/lib/integrations";
import { NotionButton } from "./project/NotionButton";
import { PendingUpdate, type ProposedUpdate } from "./project/PendingUpdate";
import { ProjectTimeline } from "./project/ProjectTimeline";
import { TeamPanel } from "./project/TeamPanel";
import { SharePanel } from "./SharePanel";
import { editsOf, initialState, reducer } from "./state";
import { Toast, useToast } from "./Toast";
import { useSavedBrief } from "./useSavedBrief";
import { ClientReplyPanel, WhatChanged } from "./workspace/ClientReply";
import type { SendEmail } from "./workspace/ReplyComposer";

type Load =
  | { kind: "loading" }
  | { kind: "ready"; createdAt: string; updatedAt: string }
  | { kind: "missing" }
  | { kind: "error" };

const secondaryBtn =
  "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-2 transition hover:bg-panel hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60";

type ReplyUi = { kind: "closed" } | { kind: "open"; busy: boolean; error: string | null } | { kind: "changes"; changes: Change[] };

/** A saved brief, reopened in the same result editor as the home page. */
export function BriefPageView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [state, dispatch] = useReducer(reducer, initialState);
  const { toast, showToast } = useToast();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [slug, setSlug] = useState<string | null>(null);
  const [reanalysing, setReanalysing] = useState(false);
  const [reanalyseError, setReanalyseError] = useState<string | null>(null);
  const [replyUi, setReplyUi] = useState<ReplyUi>({ kind: "closed" });
  const { profile: work } = useWorkProfile();
  const [team, setTeam] = useState<TeamState | null>(null);
  const [notesKey, setNotesKey] = useState(0);
  const [replyEmail, setReplyEmail] = useState<{ to: string | null; subject: string } | null>(null);
  const [gmail, setGmail] = useState<IntegrationsStatus["gmail"] | null>(null);
  const [pending, setPending] = useState<ProposedUpdate | null>(null);
  const isOwner = team?.role !== "member";

  const edits = useMemo(() => editsOf(state), [state]);
  const saver = useSavedBrief({ result: state.result, edits, dispatch });
  const { adopt } = saver;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/briefs/${id}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace(`/signin?next=${encodeURIComponent(`/briefs/${id}`)}`);
          return;
        }
        if (res.status === 404) {
          setLoad({ kind: "missing" });
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const row = (await res.json()) as BriefRow;
        const { result, edits } = fromRow(row);
        dispatch({ type: "load", result, edits });
        adopt(row.id, result, edits);
        setSlug(row.share_slug);
        setLoad({ kind: "ready", createdAt: row.created_at, updatedAt: row.updated_at });
        // Who's on the project (and whether you own it). Failing quietly keeps the editor usable.
        fetch(`/api/briefs/${id}/team`, { signal: controller.signal })
          .then((r) => (r.ok ? (r.json() as Promise<TeamState>) : null))
          .then((t) => t && setTeam(t))
          .catch(() => {});
        // Whether replies can be sent from a connected Gmail.
        fetch("/api/integrations", { signal: controller.signal })
          .then((r) => (r.ok ? (r.json() as Promise<IntegrationsStatus>) : null))
          .then((s) => s && setGmail(s.gmail))
          .catch(() => {});
      })
      .catch((e: unknown) => {
        if ((e as Error).name !== "AbortError") setLoad({ kind: "error" });
      });
    return () => controller.abort();
  }, [id, attempt, router, adopt]);

  // Warn only if an autosave hasn't gone through yet.
  useEffect(() => {
    if (!state.dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state.dirty]);

  /** A client email waiting for review (checked on load and whenever the timeline refreshes). */
  const loadPending = useCallback(() => {
    fetch(`/api/briefs/${id}/updates`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ update: ProposedUpdate | null }>) : null))
      .then((d) => d && setPending(d.update))
      .catch(() => {});
  }, [id]);

  const resolvePending = async (action: "apply" | "dismiss") => {
    if (!pending || !state.result) return;
    const before = state.result.items;
    if (action === "apply") await saver.flush();
    const res = await fetch(`/api/briefs/${id}/updates/${pending.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) {
      showToast(data?.message ?? "Couldn't update the project. Try again.");
      if (res?.status === 409) setPending(null);
      return;
    }
    setPending(null);
    if (action === "dismiss") {
      showToast("Update dismissed. The email stays on the timeline.");
      return;
    }
    const row = data.brief as BriefRow;
    const next = fromRow(row);
    dispatch({ type: "load", result: next.result, edits: next.edits });
    adopt(row.id, next.result, next.edits);
    setReplyUi({ kind: "changes", changes: diffItems(before, next.result.items) });
    setNotesKey((k) => k + 1);
  };

  const sendEmail: SendEmail | undefined = gmail?.available
    ? {
        from: gmail.connected ? gmail.email : null,
        send: async (m) => {
          const res = await fetch(`/api/briefs/${id}/send`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(m),
          }).catch(() => null);
          if (res?.ok) {
            setNotesKey((k) => k + 1);
            return null;
          }
          const data = await res?.json().catch(() => null);
          if (data?.error === "gmail_not_connected" || data?.error === "gmail_reconnect") setGmail((g) => (g ? { ...g, connected: false, email: null } : g));
          return data?.message ?? "Couldn't send. Check your connection and try again.";
        },
      }
    : undefined;

  /** The client answered: re-read the whole conversation and keep it on this project. */
  const clientReplied = async (reply: string) => {
    const result = state.result;
    if (!result) return;
    const combined = appendReply(result.originalText, reply);
    if (combined.length > MAX_PROJECT_CHARS) {
      setReplyUi({ kind: "open", busy: false, error: "The conversation is getting long. Paste only the new part of the reply." });
      return;
    }
    setReplyUi({ kind: "open", busy: true, error: null });
    await saver.flush();
    const outcome = await requestAnalysis(combined, result.projectType, work);
    if (!outcome.ok) {
      setReplyUi({ kind: "open", busy: false, error: outcome.error });
      return;
    }
    const next = outcome.result;
    const nextEdits = { ...editsFromResult(next), title: state.title.trim() ? state.title : next.projectTitle };
    void saver.replace(next, nextEdits);
    dispatch({ type: "load", result: next, edits: nextEdits });
    setReplyUi({ kind: "changes", changes: diffItems(result.items, next.items) });
    // On the project timeline, for teammates.
    void fetch(`/api/briefs/${id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "reply", body: reply.trim().slice(0, 4000) }),
    }).then(() => setNotesKey((k) => k + 1));
  };

  const reanalyse = async () => {
    const result = state.result;
    if (!result) return;
    setReanalysing(true);
    setReanalyseError(null);
    await saver.flush();
    const outcome = await requestAnalysis(result.originalText, result.projectType, work);
    if (!outcome.ok) {
      setReanalysing(false);
      setReanalyseError(outcome.error);
      return;
    }
    try {
      const res = await fetch("/api/briefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ result: outcome.result, edits: editsFromResult(outcome.result) }),
      });
      if (!res.ok) throw new Error();
      const { id: newId } = (await res.json()) as { id: string };
      router.push(`/briefs/${newId}`);
    } catch {
      setReanalysing(false);
      setReanalyseError("The new analysis worked but couldn't be saved. Try again.");
    }
  };

  if (load.kind === "loading") return <PageSkeleton rows={3} />;
  if (load.kind === "missing") {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <h1 className="font-serif text-2xl text-stone-900">Project not found</h1>
        <p className="mt-1 text-sm text-stone-600">It may have been deleted, or it belongs to a different account.</p>
        <Link href="/history" className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
          Back to projects
        </Link>
      </div>
    );
  }
  if (load.kind === "error") {
    return (
      <ErrorState
        title="Couldn't open this project"
        message="Check your connection and try again."
        onRetry={() => {
          setLoad({ kind: "loading" });
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  return (
    <div className="pb-20 lg:pb-0">
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link href="/history" className="rounded font-medium text-ink-2 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          ← All projects
        </Link>
        <span className="text-xs text-stone-500">Saved {formatFull(load.createdAt)}</span>
      </nav>

      {reanalyseError && (
        <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200">
          {reanalyseError}
        </p>
      )}

      {state.result && (
        <ResultView
          state={state}
          dispatch={dispatch}
          showToast={showToast}
          onClientReply={() => setReplyUi({ kind: "open", busy: false, error: null })}
          replyEmail={replyEmail}
          sendEmail={sendEmail}
          banner={
            replyUi.kind === "closed" && pending ? (
              <PendingUpdate
                update={pending}
                currentItems={state.result.items}
                onApply={() => resolvePending("apply")}
                onDismiss={() => resolvePending("dismiss")}
              />
            ) : replyUi.kind === "open" ? (
              <ClientReplyPanel
                busy={replyUi.busy}
                error={replyUi.error}
                onSubmit={(t) => void clientReplied(t)}
                onCancel={() => setReplyUi({ kind: "closed" })}
              />
            ) : replyUi.kind === "changes" ? (
              <WhatChanged changes={replyUi.changes} onClose={() => setReplyUi({ kind: "closed" })} />
            ) : null
          }
          saveSlot={
            <SaveControl
              status={saver.status}
              savedId={saver.savedId}
              createFailed={false}
              showOpenLink={false}
              onSave={() => void saver.save()}
              onRetry={() => void saver.flush()}
            />
          }
          extraActions={
            <>
              {isOwner && <SharePanel briefId={id} slug={slug} onSlug={setSlug} showToast={showToast} />}
              {team && <TeamPanel briefId={id} team={team} onChange={setTeam} showToast={showToast} />}
              <NotionButton briefId={id} showToast={showToast} onSent={() => setNotesKey((k) => k + 1)} />
              <Link href={`/app/call?project=${id}`} className={secondaryBtn} title="Follow a Google Meet or Zoom call for this project">
                <span className="h-2 w-2 rounded-full bg-brick" aria-hidden="true" /> Start a call
              </Link>
              <button
                type="button"
                onClick={() => void reanalyse()}
                disabled={reanalysing}
                className={secondaryBtn}
                title="Read the conversation again and save it as a new project"
              >
                {reanalysing ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-stone-300 border-t-stone-700" aria-hidden="true" />
                    Re-analysing…
                  </>
                ) : (
                  "Re-analyse"
                )}
              </button>
            </>
          }
        />
      )}
      {state.result && load.kind === "ready" && (
        <ProjectTimeline
          briefId={id}
          createdAt={load.createdAt}
          isOwner={isOwner}
          refreshKey={notesKey}
          showToast={showToast}
          onNotes={(notes: ProjectNote[]) => {
            loadPending();
            const last = [...notes].reverse().find((n) => n.kind === "email");
            const meta = (last?.meta ?? {}) as { from?: string; subject?: string };
            setReplyEmail(last ? { to: meta.from ?? null, subject: meta.subject ?? "" } : null);
          }}
        />
      )}
      <Toast message={toast} />
    </div>
  );
}
