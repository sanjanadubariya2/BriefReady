"use client";

import { MAX_CHARS, MIN_CHARS } from "@/lib/analyze-limits";
import type { Channel } from "@/lib/reply";
import Link from "next/link";
import { ROLE_SAMPLES, SAMPLES } from "@/lib/samples";
import { PROJECT_TYPE_LABELS, PROJECT_TYPES, type ProjectType } from "@/lib/types";
import { ROLES, wording, type WorkProfile } from "@/lib/work-profile";
import { RoleIcon } from "./onboarding/RoleIcon";
import { PRIVACY_NOTE } from "./SiteChrome";

type Props = {
  text: string;
  projectType: ProjectType | "auto";
  source: Channel;
  error: string | null;
  loading: boolean;
  onText: (t: string) => void;
  onType: (t: ProjectType | "auto") => void;
  onSource: (c: Channel) => void;
  onSubmit: (text?: string) => void;
  /** The user's work profile, or null (not set up yet). undefined while loading. */
  work?: WorkProfile | null;
};

const SOURCES: { key: Channel; label: string; icon: React.ReactNode }[] = [
  {
    key: "chat",
    label: "Chat message",
    icon: <path d="M4 18l1.3-3.6A7.5 7.5 0 1 1 8 17.4L4 18z" strokeLinejoin="round" />,
  },
  {
    key: "email",
    label: "Email",
    icon: (
      <>
        <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
        <path d="M4 7l8 6 8-6" />
      </>
    ),
  },
  {
    key: "copy",
    label: "Call notes or other",
    icon: <path d="M6 4h9l3 3v13H6zM9 10h6M9 14h6" strokeLinejoin="round" />,
  },
];

export function InputPanel({ text, projectType, source, error, loading, onText, onType, onSource, onSubmit, work }: Props) {
  const samples = work ? ROLE_SAMPLES[work.role] : SAMPLES;
  // The user's own project types first, then the rest.
  const types = work ? [...work.types, ...PROJECT_TYPES.filter((t) => !work.types.includes(t))] : PROJECT_TYPES;
  const len = text.trim().length;
  const tooShort = len > 0 && len < MIN_CHARS;
  const canSubmit = len >= MIN_CHARS && len <= MAX_CHARS && !loading;

  return (
    <section aria-labelledby="input-heading" className="mx-auto w-full max-w-3xl">
      <div className="animate-rise text-center">
        {work ? (
          <Link
            href="/welcome?next=/app"
            className="group inline-flex animate-pop items-center gap-2 rounded-full border border-line bg-sheet py-1 pl-1 pr-3 text-[13px] text-ink-2 transition hover:border-ink hover:text-ink"
            title="Change how BriefReady is set up for you"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-paper">
              <RoleIcon role={work.role} className="h-3.5 w-3.5" />
            </span>
            Set up for <span className="font-medium text-ink">{ROLES[work.role].label}</span>
            <span className="text-ink-3 transition group-hover:text-ochre">· edit</span>
          </Link>
        ) : (
          <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-ink-3">New brief</p>
        )}
        <h1 id="input-heading" className="mt-2 font-serif text-[clamp(36px,5vw,56px)] leading-[1.05] tracking-tight">
          What did the {wording(work ?? null).client} <em className="hl hl-draw">say</em>?
        </h1>
        <p className="mt-3 text-ink-2">Paste their message exactly as it was sent.</p>
      </div>

      <div className="mt-8 animate-rise [animation-delay:100ms]">
        <div role="radiogroup" aria-label="Where the message came in" className="mb-3 flex flex-wrap justify-center gap-2">
          {SOURCES.map((s) => {
            const on = source === s.key;
            return (
              <button
                key={s.key}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={loading}
                onClick={() => onSource(s.key)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  on ? "border-ink bg-ink text-paper" : "border-line-2 bg-sheet text-ink-2 hover:border-ink hover:text-ink"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  {s.icon}
                </svg>
                {s.label}
              </button>
            );
          })}
        </div>

        <div
          className={`rounded-[28px] border bg-sheet p-2 shadow-[0_30px_60px_-40px_rgba(31,26,20,0.5)] transition-colors duration-300 focus-within:border-ink/40 ${
            error ? "border-rose-300" : "border-line"
          }`}
        >
          <label htmlFor="request" className="sr-only">
            Client message
          </label>
          <textarea
            id="request"
            value={text}
            maxLength={MAX_CHARS}
            rows={7}
            disabled={loading}
            onChange={(e) => onText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && canSubmit) {
                e.preventDefault();
                onSubmit();
              }
            }}
            placeholder={`e.g. ${samples[0].text}`}
            className={`w-full resize-y rounded-[22px] p-4 font-serif text-[19px] leading-relaxed text-ink placeholder:text-ink-3/60 focus:outline-none disabled:opacity-60 ${
              source === "chat" ? "bg-chat/50" : "bg-transparent"
            }`}
            aria-describedby="request-help request-count"
          />
          <div className="flex flex-col gap-3 px-2 pb-1 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 text-xs text-ink-3">
              <label htmlFor="ptype" className="sr-only">
                Project type
              </label>
              <select
                id="ptype"
                value={projectType}
                disabled={loading}
                onChange={(e) => onType(e.target.value as ProjectType | "auto")}
                className="rounded-xl border border-line-2 bg-paper px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="auto">Any project type</option>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {PROJECT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              <span id="request-count" className="tabular-nums">
                {text.length.toLocaleString("en-IN")} / {MAX_CHARS.toLocaleString("en-IN")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSubmit()}
              disabled={!canSubmit}
              className="group inline-flex items-center justify-center gap-2 rounded-2xl bg-ink px-6 py-3 font-medium text-paper transition hover:-translate-y-px hover:shadow-[0_10px_24px_-10px_rgba(31,26,20,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-ink-3 disabled:shadow-none"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-paper/40 border-t-paper" aria-hidden="true" />
                  Reading…
                </>
              ) : (
                <>
                  Read the brief
                  <span className="text-marigold transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true">
                    ↗
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
        <p id="request-help" className="mt-2 text-center text-xs text-ink-3">
          {tooShort ? "Paste the full message (at least 20 characters)." : "Ctrl / ⌘ + Enter to read it"}
        </p>
      </div>

      {error && (
        <p role="alert" className="mx-auto mt-4 max-w-xl animate-pop rounded-2xl bg-rose-50 px-4 py-3 text-center text-sm text-rose-800 ring-1 ring-rose-200">
          {error}
        </p>
      )}

      {work === null && !loading && (
        <Link
          href="/welcome?next=/app"
          className="group mx-auto mt-6 flex max-w-xl animate-rise items-center gap-4 rounded-2xl border border-dashed border-ink/40 bg-highlight/40 px-4 py-3 text-left transition hover:border-ink hover:bg-highlight/70 [animation-delay:150ms]"
        >
          <span className="flex -space-x-2" aria-hidden="true">
            {(["video", "developer", "writer"] as const).map((r, i) => (
              <span
                key={r}
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-paper bg-ink text-paper transition-transform group-hover:-translate-y-0.5"
                style={{ transitionDelay: `${i * 40}ms` }}
              >
                <RoleIcon role={r} className="h-4 w-4" />
              </span>
            ))}
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium text-ink">Make it yours in a minute</span>
            <span className="block text-ink-3">Checklists, flags and replies for what you do.</span>
          </span>
          <span className="text-ochre transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span>
        </Link>
      )}

      {!loading && (
        <div className="mt-8 animate-rise text-center [animation-delay:200ms]">
          <p className="font-hand text-2xl text-ochre">no message handy? try one</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {samples.map((s, i) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  onText(s.text);
                  onSubmit(s.text);
                }}
                className="animate-pop rounded-full border border-line-2 bg-sheet px-4 py-2 text-sm text-ink transition hover:-translate-y-0.5 hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                style={{ animationDelay: `${250 + i * 70}ms` }}
                title={s.text}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mx-auto mt-10 flex max-w-xl items-start justify-center gap-2 text-center text-xs text-ink-3">
        <svg viewBox="0 0 24 24" className="mt-px h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <rect x="5" y="10.5" width="14" height="9" rx="2" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
        </svg>
        <span>
          {PRIVACY_NOTE} Don&apos;t paste passwords or personal data.
        </span>
      </p>
    </section>
  );
}
