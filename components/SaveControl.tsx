"use client";

import Link from "next/link";
import type { SaveStatus } from "./useSavedBrief";

const btn =
  "inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60";

function BookmarkIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
      <path d="M5 3a2 2 0 0 0-2 2v12.5a.5.5 0 0 0 .8.4L10 13.5l6.2 4.4a.5.5 0 0 0 .8-.4V5a2 2 0 0 0-2-2H5z" />
    </svg>
  );
}

/** Text + icon status, never colour alone. Announced politely to screen readers. */
function Status({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const base = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1";
  switch (status) {
    case "saving":
      return (
        <span className={`${base} bg-white text-stone-600 ring-stone-200`}>
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-stone-300 border-t-stone-600" aria-hidden="true" />
          Saving…
        </span>
      );
    case "saved":
      return (
        <span className={`${base} bg-emerald-50 text-emerald-800 ring-emerald-200`}>
          <span aria-hidden="true">✓</span> Saved
        </span>
      );
    case "offline":
      return (
        <span className={`${base} bg-amber-50 text-amber-900 ring-amber-200`} title="Your edits are kept here and will save when you're back online.">
          <span aria-hidden="true">⚠</span> Offline · will save when reconnected
        </span>
      );
    case "error":
      return (
        <span className={`${base} bg-rose-50 text-rose-800 ring-rose-200`}>
          <span aria-hidden="true">!</span> Not saved
          <button type="button" onClick={onRetry} className="ml-1 underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
            Retry
          </button>
        </span>
      );
    case "too_large":
      return (
        <span className={`${base} bg-rose-50 text-rose-800 ring-rose-200`}>
          <span aria-hidden="true">!</span> Too large to save
        </span>
      );
    case "gone":
      return (
        <span className={`${base} bg-rose-50 text-rose-800 ring-rose-200`}>
          <span aria-hidden="true">!</span> This brief was deleted
        </span>
      );
    default:
      return null;
  }
}

export function SaveControl({
  status,
  savedId,
  createFailed,
  showOpenLink = false,
  onSave,
  onRetry,
}: {
  status: SaveStatus;
  savedId: string | null;
  createFailed: boolean;
  showOpenLink?: boolean;
  onSave: () => void;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!savedId && (
        <button type="button" onClick={onSave} disabled={status === "saving"} className={btn}>
          <BookmarkIcon />
          {status === "saving" ? "Saving…" : "Save"}
        </button>
      )}
      <span aria-live="polite" className="inline-flex items-center gap-2">
        <Status status={savedId ? status : status === "too_large" ? status : "unsaved"} onRetry={onRetry} />
        {createFailed && (
          <span className="text-xs text-rose-700">Couldn&apos;t save. Check your connection and try again.</span>
        )}
      </span>
      {savedId && showOpenLink && status === "saved" && (
        <Link href="/history" className="text-xs font-medium text-indigo-700 underline underline-offset-2 hover:no-underline">
          View history
        </Link>
      )}
    </div>
  );
}
