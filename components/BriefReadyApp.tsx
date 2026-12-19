"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { MAX_PROJECT_CHARS } from "@/lib/analyze-limits";
import { appendReply, diffItems, type Change } from "@/lib/changes";
import { editsFromResult } from "@/lib/persist";
import type { Channel } from "@/lib/reply";
import { SAMPLES } from "@/lib/samples";
import type { ProjectType } from "@/lib/types";
import { requestAnalysis } from "./analyzeClient";
import { useWorkProfile } from "./useWorkProfile";
import { useAuth } from "./AuthProvider";
import { InputPanel } from "./InputPanel";
import { LoadingSteps } from "./LoadingSteps";
import { ResultView } from "./ResultView";
import { SaveControl } from "./SaveControl";
import { PageTransition, SiteFooter, SiteHeader } from "./SiteChrome";
import { editsOf, initialState, reducer } from "./state";
import { Toast, useToast } from "./Toast";
import { useSavedBrief } from "./useSavedBrief";
import { ClientReplyPanel, WhatChanged } from "./workspace/ClientReply";

const menuBtn =
  "rounded-xl px-3 py-2 text-sm font-medium text-ink-2 transition hover:bg-panel hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

type ReplyUi = { kind: "closed" } | { kind: "open"; busy: boolean; error: string | null } | { kind: "changes"; changes: Change[] };

export function BriefReadyApp() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { toast, showToast } = useToast();
  const { profile } = useAuth();
  const { profile: work, ready: workReady } = useWorkProfile();
  // Where the message came in: the user's pick, else their main channel from onboarding.
  const [sourcePick, setSource] = useState<Channel | null>(null);
  const first = work?.channels[0];
  const source: Channel = sourcePick ?? (first === "email" ? "email" : first === "calls" || first === "notion" ? "copy" : "chat");
  const [replyUi, setReplyUi] = useState<ReplyUi>({ kind: "closed" });

  const edits = useMemo(() => editsOf(state), [state]);
  const saver = useSavedBrief({ result: state.result, edits, dispatch, resumePending: true });

  // Signed in with a default project type: preselect it, unless the user already picked one.
  const typeTouched = useRef(false);
  const defaultType = profile?.defaultProjectType ?? null;
  useEffect(() => {
    if (defaultType && !typeTouched.current) dispatch({ type: "setProjectType", projectType: defaultType });
  }, [defaultType]);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!(state.phase === "result" && state.dirty)) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state.phase, state.dirty]);

  const submit = useCallback(
    async (override?: string) => {
      const text = (override ?? state.text).trim();
      if (!text) return;
      setReplyUi({ kind: "closed" });
      dispatch({ type: "submit" });
      const outcome = await requestAnalysis(text, state.projectType, work);
      if (outcome.ok) dispatch({ type: "success", result: outcome.result });
      else dispatch({ type: "failure", error: outcome.error });
    },
    [state.text, state.projectType, work],
  );

  // /app?sample=1 (from the landing page): run the bakery example once.
  const sampled = useRef(false);
  useEffect(() => {
    if (sampled.current || !new URLSearchParams(window.location.search).has("sample")) return;
    sampled.current = true;
    window.history.replaceState(null, "", "/app");
    setTimeout(() => {
      dispatch({ type: "setText", text: SAMPLES[0].text });
      void submit(SAMPLES[0].text);
    }, 0);
  }, [submit]);

  /** The client answered: read the whole conversation again and show what it settled. */
  const clientReplied = async (reply: string) => {
    const result = state.result;
    if (!result) return;
    const combined = appendReply(result.originalText, reply);
    if (combined.length > MAX_PROJECT_CHARS) {
      setReplyUi({
        kind: "open",
        busy: false,
        error: `The conversation would be over ${MAX_PROJECT_CHARS.toLocaleString("en-IN")} characters. Paste only the new part of the reply.`,
      });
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
    // Keep the project's name; the rest of the brief is rebuilt from the whole conversation.
    const nextEdits = { ...editsFromResult(next), title: state.title.trim() ? state.title : next.projectTitle };
    if (saver.savedId) void saver.replace(next, nextEdits);
    dispatch({ type: "load", result: next, edits: nextEdits });
    setReplyUi({ kind: "changes", changes: diffItems(result.items, next.items) });
  };

  // A saved brief keeps autosaving, so leaving it loses nothing: save now instead of asking.
  const confirmDiscard = () => {
    if (saver.savedId) {
      void saver.flush();
      return true;
    }
    return !state.dirty || window.confirm("Your edits will be lost. Continue?");
  };

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <PageTransition>
        <main
          className={`mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10 ${state.phase === "result" ? "pb-24 lg:pb-10" : ""}`}
        >
          {state.phase !== "result" && (
            <>
              <InputPanel
                text={state.text}
                projectType={state.projectType}
                source={source}
                error={state.error}
                loading={state.phase === "loading"}
                onText={(text) => dispatch({ type: "setText", text })}
                onType={(projectType: ProjectType | "auto") => {
                  typeTouched.current = true;
                  dispatch({ type: "setProjectType", projectType });
                }}
                onSource={setSource}
                onSubmit={submit}
                work={workReady ? work : undefined}
              />
              {state.phase === "loading" && <LoadingSteps />}
            </>
          )}

          {state.phase === "result" && state.result && (
            <ResultView
              state={state}
              dispatch={dispatch}
              showToast={showToast}
              defaultChannel={source}
              onClientReply={() => setReplyUi({ kind: "open", busy: false, error: null })}
              banner={
                replyUi.kind === "open" ? (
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
                saver.enabled ? (
                  <SaveControl
                    status={saver.status}
                    savedId={saver.savedId}
                    createFailed={saver.createFailed}
                    onSave={async () => {
                      if (await saver.save()) showToast("Saved to your projects");
                    }}
                    onRetry={() => void saver.flush()}
                  />
                ) : null
              }
              extraActions={
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmDiscard()) return;
                      setReplyUi({ kind: "closed" });
                      dispatch({ type: "editRequest" });
                    }}
                    className={menuBtn}
                  >
                    Edit message
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmDiscard()) return;
                      setReplyUi({ kind: "closed" });
                      dispatch({ type: "startOver" });
                      if (defaultType && !typeTouched.current) dispatch({ type: "setProjectType", projectType: defaultType });
                    }}
                    className={menuBtn}
                  >
                    New brief
                  </button>
                </>
              }
            />
          )}
        </main>
      </PageTransition>

      <div className="print:hidden">
        <SiteFooter />
      </div>
      <Toast message={toast} />
    </div>
  );
}
