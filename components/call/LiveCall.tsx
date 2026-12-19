"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  agendaFrom,
  callAnalysisText,
  callSummary,
  clientSpeech,
  formatClock,
  mergeAgenda,
  settledOnCall,
  settledValue,
  type AgendaItem,
} from "@/lib/call";
import { copyText, downloadText } from "@/lib/clipboard";
import { editsFromResult, fromRow, type BriefEdits, type BriefRow } from "@/lib/persist";
import { readiness } from "@/lib/readiness";
import type { AnalyzeResponse } from "@/lib/types";
import { requestAnalysis } from "../analyzeClient";
import { useAuth } from "../AuthProvider";
import { Toast, useToast } from "../Toast";
import { useWorkProfile } from "../useWorkProfile";
import { CallPreview } from "../workspace/CallPreview";
import { useCallRecorder, type CaptureMode } from "./useCallRecorder";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Re-check the project at most this often while people talk (it is an AI call each time). */
const ANALYSE_EVERY_MS = 40_000;
const MIN_NEW_CHARS = 60;

const ink =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-paper transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 disabled:hover:translate-y-0";
const line =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-line-2 bg-sheet px-4 py-2.5 text-sm font-medium text-ink transition hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50";

type Base = { result: AnalyzeResponse; edits: BriefEdits };

/**
 * The live call assistant. It follows a Google Meet or Zoom call running in another browser
 * tab (the client's voice) and your microphone (yours), transcribes both, re-checks the
 * project as the client answers, suggests the next question, and saves the call to the project.
 */
export function LiveCall() {
  const params = useSearchParams();
  const raw = params.get("project");
  const projectId = raw && UUID.test(raw) ? raw : null;
  const router = useRouter();
  const { enabled, user } = useAuth();
  const { profile: work } = useWorkProfile();
  const { toast, showToast } = useToast();
  const rec = useCallRecorder();

  const [demo, setDemo] = useState(false);
  const [mode, setMode] = useState<CaptureMode>("tab");
  const [consent, setConsent] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [base, setBase] = useState<Base | null>(null);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [latest, setLatest] = useState<AnalyzeResponse | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const lastRun = useRef({ at: 0, len: 0 });

  useEffect(() => {
    fetch("/api/call/transcribe")
      .then((r) => r.json())
      .then((d: { available: boolean }) => setAvailable(Boolean(d.available)))
      .catch(() => setAvailable(false));
  }, []);

  // The project this call is for: its open questions become the agenda.
  useEffect(() => {
    if (!projectId) return;
    const c = new AbortController();
    fetch(`/api/briefs/${projectId}`, { signal: c.signal })
      .then(async (r) => {
        if (r.status === 401) throw new Error("Sign in to follow a call for this project.");
        if (!r.ok) throw new Error("Couldn't open the project. You can still run the call and save it as a new project.");
        const { result, edits } = fromRow((await r.json()) as BriefRow);
        setBase({ result, edits });
        setAgenda(agendaFrom({ items: result.items, questions: edits.questions }));
      })
      .catch((e: Error) => e.name !== "AbortError" && setBaseError(e.message));
    return () => c.abort();
  }, [projectId]);

  // Clock while live.
  useEffect(() => {
    if (rec.status !== "live") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [rec.status]);

  const speech = useMemo(() => clientSpeech(rec.lines), [rec.lines]);

  const analyse = useCallback(
    async (said: string) => {
      const text = callAnalysisText(base?.result.originalText ?? null, said);
      if (!text) return;
      lastRun.current = { at: Date.now(), len: said.length };
      setAnalysing(true);
      const outcome = await requestAnalysis(text, base?.result.projectType ?? "auto", work);
      setAnalysing(false);
      if (!outcome.ok) return; // keep the last good analysis; the next one will try again
      setLatest(outcome.result);
      setAgenda((a) => mergeAgenda(a, agendaFrom(outcome.result)));
    },
    [base, work],
  );

  // While live: re-check when the client has said something new, at most every 40 s.
  useEffect(() => {
    if (rec.status !== "live" || speech.length - lastRun.current.len < MIN_NEW_CHARS) return;
    const wait = Math.max(0, lastRun.current.at + ANALYSE_EVERY_MS - Date.now());
    const t = setTimeout(() => void analyse(speech), wait);
    return () => clearTimeout(t);
  }, [speech, rec.status, analyse]);

  // After the call: one last check once every chunk is transcribed.
  useEffect(() => {
    if (rec.status !== "stopped" || rec.pending > 0 || speech.length <= lastRun.current.len) return;
    const t = setTimeout(() => void analyse(speech), 0);
    return () => clearTimeout(t);
  }, [rec.status, rec.pending, speech, analyse]);

  const items = latest?.items ?? base?.result.items ?? [];
  const r = readiness(items);
  const next = agenda.find((a) => !settledValue(latest?.items, a.slot)) ?? null;
  const settled = latest ? settledOnCall(base?.result.items ?? [], latest.items) : [];
  const open = agenda.filter((a) => !settledValue(latest?.items, a.slot)).map((a) => a.question);
  const elapsed = rec.startedAt ? ((rec.status === "live" ? now : (rec.lines.at(-1) ? rec.startedAt + rec.lines.at(-1)!.at * 1000 : now)) - rec.startedAt) / 1000 : 0;
  const minutes = Math.max(1, Math.round(elapsed / 60));
  const summary = () => callSummary({ lines: rec.lines, notes, settled, open, minutes });

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      let id = base && projectId ? projectId : null;
      if (id && base && latest) {
        const res = await fetch(`/api/briefs/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ result: latest, edits: { ...editsFromResult(latest), title: base.edits.title } }),
        });
        if (!res.ok) throw new Error("Couldn't update the project.");
      }
      if (!id) {
        if (!latest) throw new Error("The client hasn't said enough yet to start a project. Copy the notes instead.");
        const res = await fetch("/api/briefs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ result: latest, edits: editsFromResult(latest) }),
        });
        if (!res.ok) throw new Error("Couldn't create the project.");
        id = ((await res.json()) as { id: string }).id;
      }
      const res = await fetch(`/api/briefs/${id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "call", body: summary(), meta: { minutes, settled: settled.slice(0, 60), open: open.slice(0, 60).map((q) => q.slice(0, 300)) } }),
      });
      if (!res.ok) throw new Error("The project was updated, but the call notes couldn't be saved.");
      router.push(`/briefs/${id}`);
    } catch (e) {
      setSaveError((e as Error).message);
      setSaving(false);
    }
  };

  if (demo) {
    return (
      <div>
        <button type="button" onClick={() => setDemo(false)} className="mb-4 text-sm font-medium text-ink-2 hover:text-ink hover:underline">
          ← Back to your call
        </button>
        <CallPreview />
      </div>
    );
  }

  const title = base?.edits.title || (projectId && !baseError ? "Loading project…" : "New project");
  const live = rec.status === "live";
  const ended = rec.status === "stopped";

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col gap-4 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="animate-rise">
          <p className="text-sm text-ink-3">
            {projectId ? (
              <Link href={`/briefs/${projectId}`} className="hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}{" "}
            · Google Meet or Zoom
          </p>
          <h1 className="mt-1 font-serif text-[clamp(32px,4.4vw,48px)] leading-tight tracking-tight">
            Live call <em className="hl hl-draw">assistant</em>
          </h1>
          <p className="mt-1 max-w-xl text-ink-2">The next question while you talk. Notes go straight into the project.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(live || ended) && (
            <span className="inline-flex items-center gap-2 rounded-full bg-ink px-3.5 py-2 text-sm font-medium text-paper" aria-live="polite">
              <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-[#e5533d]" : "bg-ink-3"}`} aria-hidden="true" />
              {live ? "Live" : "Ended"} · {formatClock(elapsed)}
            </span>
          )}
          {live && (
            <button type="button" onClick={rec.stop} className={ink}>
              End call
            </button>
          )}
        </div>
      </div>

      {baseError && <p className="mb-4 rounded-2xl bg-highlight/60 px-4 py-3 text-sm">{baseError}</p>}
      {rec.problem && (
        <p role="alert" className="mb-4 rounded-2xl bg-brick-soft px-4 py-3 text-sm text-brick">
          {rec.problem}
        </p>
      )}

      {/* Setup */}
      {(rec.status === "idle" || rec.status === "starting") && (
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <section className="rounded-3xl border border-line bg-sheet p-6" aria-labelledby="setup-h">
            <h2 id="setup-h" className="font-serif text-2xl">
              Before you start
            </h2>
            <div role="radiogroup" aria-label="What to listen to" className="mt-4 grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["tab", "Meeting tab + my microphone", "Google Meet, or Zoom in the browser. Knows who said what.", "Recommended"],
                  ["mic", "Microphone only", "In person, or a phone on speaker. Can't tell who's speaking.", ""],
                ] as const
              ).map(([key, label, hint, badge]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={mode === key}
                  onClick={() => setMode(key)}
                  className={`rounded-2xl border p-4 text-left transition ${mode === key ? "border-ink bg-white shadow-sm" : "border-line-2 hover:border-ink-3"}`}
                >
                  <span className="flex items-center justify-between gap-2 font-medium">
                    {label}
                    {badge && <span className="rounded-full bg-marigold px-2 py-0.5 text-[11px] font-semibold">{badge}</span>}
                  </span>
                  <span className="mt-1 block text-sm text-ink-3">{hint}</span>
                </button>
              ))}
            </div>
            {mode === "tab" && (
              <ol className="mt-5 space-y-2 text-sm text-ink-2">
                <li>
                  <b className="text-ink">1.</b> Join the call in another tab: Google Meet, or Zoom at <span className="font-mono text-xs">app.zoom.us/wc</span>.
                </li>
                <li>
                  <b className="text-ink">2.</b> Press Start, choose that tab, and switch on <b className="text-ink">Also share tab audio</b>.
                </li>
                <li>
                  <b className="text-ink">3.</b> Wear headphones, so your microphone only hears you.
                </li>
              </ol>
            )}
            <label className="mt-5 flex items-start gap-3 rounded-2xl bg-panel p-3 text-sm">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-ink" />
              <span>
                I&apos;ve told everyone on the call that I&apos;m taking notes with an AI assistant.
                <span className="block text-xs text-ink-3">Audio is transcribed in 10-second pieces and never stored. Only the text is kept, if you save it.</span>
              </span>
            </label>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="button" disabled={!consent || rec.status === "starting"} onClick={() => void rec.start(mode)} className={ink}>
                {rec.status === "starting" ? "Starting…" : "Start"}
                <span className="h-2 w-2 rounded-full bg-[#e5533d]" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setDemo(true)} className="text-sm font-medium text-forest hover:underline">
                Watch a sample call first
              </button>
            </div>
            {available === false && (
              <p className="mt-4 text-sm text-ochre">
                Live transcription isn&apos;t set up on this server, so the transcript will stay empty. You can still type notes during the
                call and save them.
              </p>
            )}
            {enabled && !user && (
              <p className="mt-2 text-sm text-ink-3">
                <Link href={`/signin?next=${encodeURIComponent(`/app/call${projectId ? `?project=${projectId}` : ""}`)}`} className="font-medium text-forest hover:underline">
                  Sign in
                </Link>{" "}
                to save the call to a project.
              </p>
            )}
          </section>
          <AgendaCard agenda={agenda} latest={latest} next={next} empty="Your open questions from the project appear here. For a new project, they appear once the client starts talking." />
        </div>
      )}

      {/* Live and after */}
      {(live || ended) && (
        <>
          {ended && (
            <section className="mb-4 animate-rise rounded-3xl bg-ink p-5 text-paper sm:p-6" aria-labelledby="end-h">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 id="end-h" className="font-serif text-2xl">
                    Call ended · {minutes} min
                  </h2>
                  <p className="text-sm text-paper/70">
                    {rec.pending > 0 || analysing
                      ? "Finishing the transcript and checking the project…"
                      : `${settled.length} point${settled.length === 1 ? "" : "s"} settled · ${open.length} still open`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {user ? (
                    <button type="button" onClick={() => void save()} disabled={saving || rec.pending > 0 || analysing} className="rounded-xl bg-marigold px-4 py-2.5 text-sm font-medium text-ink disabled:opacity-60">
                      {saving ? "Saving…" : base ? "Save to the project" : "Save as a new project"}
                    </button>
                  ) : enabled ? (
                    <Link href={`/signin?next=${encodeURIComponent("/app/call")}`} className="rounded-xl bg-marigold px-4 py-2.5 text-sm font-medium text-ink">
                      Sign in to save
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    onClick={async () => showToast((await copyText(summary())) ? "Call notes copied" : "Copy failed")}
                    className="rounded-xl border border-paper/30 px-4 py-2.5 text-sm font-medium"
                  >
                    Copy notes
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadText(`call-${new Date().toISOString().slice(0, 10)}.txt`, summary())}
                    className="rounded-xl border border-paper/30 px-4 py-2.5 text-sm font-medium"
                  >
                    Download
                  </button>
                </div>
              </div>
              {!user && enabled && <p className="mt-3 text-xs text-paper/70">Signing in leaves this page, so copy or download the notes first.</p>}
              {saveError && <p className="mt-3 rounded-xl bg-brick px-3 py-2 text-sm">{saveError}</p>}
            </section>
          )}

          <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr_0.9fr]">
            {/* Transcript */}
            <section aria-label="Transcript" className="rounded-3xl border border-line bg-sheet p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-3">Transcript</h2>
                <span className="flex items-center gap-3 text-[11px] text-ink-3" aria-hidden="true">
                  {(mode === "tab" ? (["client", "you"] as const) : (["call"] as const)).map((s) => (
                    <span key={s} className="flex items-center gap-1">
                      {s === "client" ? "Client" : s === "you" ? "You" : "Mic"}
                      <span className="flex h-3 w-10 items-center overflow-hidden rounded-full bg-panel">
                        <span className="h-full rounded-full bg-forest transition-[width] duration-200" style={{ width: `${Math.min(100, rec.levels[s] * 900)}%` }} />
                      </span>
                    </span>
                  ))}
                </span>
              </div>
              <ol className="mt-4 max-h-[60vh] space-y-4 overflow-auto" aria-live="polite">
                {rec.lines.map((l) => (
                  <li key={l.id} className="animate-rise">
                    <p className="text-xs text-ink-3">
                      {l.speaker === "you" ? "You" : l.speaker === "client" ? "Client" : "Call"} · {formatClock(l.at)}
                    </p>
                    <p className={l.speaker === "you" ? "text-[15px] text-ink-2" : "font-serif text-[17px]"}>{l.text}</p>
                  </li>
                ))}
                {!rec.lines.length && (
                  <li className="text-sm text-ink-3">{live ? "Listening. Lines appear about 10 seconds after they're said." : "Nothing was transcribed."}</li>
                )}
                {rec.pending > 0 && (
                  <li className="flex gap-1 pt-1" aria-hidden="true">
                    {[0, 150, 300].map((d) => (
                      <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-3" style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </li>
                )}
              </ol>
            </section>

            {/* Ask next + agenda */}
            <div className="flex flex-col gap-4">
              <section aria-label="Ask next" className="rounded-3xl bg-highlight p-5">
                <h2 className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-amber-900">
                  Ask next
                  {analysing && <span className="normal-case tracking-normal text-amber-900/70">checking…</span>}
                </h2>
                <p key={next?.slot ?? "none"} className="mt-2 animate-rise font-serif text-2xl leading-snug">
                  {next ? `“${next.question}”` : agenda.length ? "Everything on the list is answered. Wrap up the call." : "Ask what they need, by when, and their budget range."}
                </p>
                {r.total > 0 && (
                  <p className="mt-2 text-sm text-amber-900">
                    {r.ready ? "Ready to quote." : `${r.settled} of ${r.total} must-haves settled.`}
                  </p>
                )}
              </section>
              <AgendaCard agenda={agenda} latest={latest} next={next} empty="Open questions appear once the client starts talking." />
            </div>

            {/* Notes */}
            <section aria-label="Notes" className="rounded-3xl border border-line bg-sheet p-5">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-3">Notes, writing themselves</h2>
              <ul className="mt-4 space-y-2">
                {settled.map((s) => (
                  <li key={s} className="animate-rise rounded-2xl bg-forest-soft/60 p-3 text-sm">
                    {s}
                  </li>
                ))}
                {!settled.length && <li className="text-sm text-ink-3">Points the client settles appear here.</li>}
              </ul>
              <label htmlFor="call-notes" className="mt-5 block text-sm font-medium">
                Your notes
              </label>
              <textarea
                id="call-notes"
                rows={6}
                value={notes}
                maxLength={8000}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anything you want to remember. Saved with the call."
                className="mt-1 w-full resize-y rounded-2xl border border-line-2 bg-white p-3 text-sm focus:border-ink focus:outline-none"
              />
            </section>
          </div>
        </>
      )}

      {ended && (
        <button type="button" onClick={() => window.location.reload()} className={`${line} mt-6`}>
          Start another call
        </button>
      )}
      <Toast message={toast} />
    </div>
  );
}

function AgendaCard({ agenda, latest, next, empty }: { agenda: AgendaItem[]; latest: AnalyzeResponse | null; next: AgendaItem | null; empty: string }) {
  const done = agenda.filter((a) => settledValue(latest?.items, a.slot)).length;
  return (
    <section aria-label="Agenda" className="rounded-3xl border border-line bg-sheet p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-3">Agenda</h2>
        {agenda.length > 0 && (
          <span className="text-xs font-semibold text-forest">
            {done} of {agenda.length} answered
          </span>
        )}
      </div>
      {!agenda.length && <p className="mt-3 text-sm text-ink-3">{empty}</p>}
      <ul className="mt-3 space-y-2.5">
        {agenda.map((a) => {
          const value = settledValue(latest?.items, a.slot);
          const isNext = next?.slot === a.slot;
          return (
            <li key={a.slot} className="flex items-start gap-3">
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-all duration-300 ${
                  value ? "bg-forest" : isNext ? "border-2 border-ochre" : "border-2 border-line-2"
                }`}
                aria-hidden="true"
              >
                {value && (
                  <svg viewBox="0 0 16 16" className="h-3 w-3 animate-pop text-paper" fill="none" stroke="currentColor" strokeWidth="2.8">
                    <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
              <span className="text-sm">
                <span className={value ? "text-ink-3 line-through" : isNext ? "font-medium" : ""}>{a.label}</span>
                {value ? <span className="block animate-fade text-forest">{value.value ?? value.quote}</span> : <span className="block text-xs text-ink-3">{a.question}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
