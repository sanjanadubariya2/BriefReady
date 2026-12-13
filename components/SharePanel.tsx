"use client";

import { useEffect, useId, useRef, useState } from "react";
import { copyText } from "@/lib/clipboard";
import { sharePath } from "@/lib/share";

/** "Share" button with a popover: toggle a read-only link on/off and copy it. */
export function SharePanel({
  briefId,
  slug,
  onSlug,
  showToast,
}: {
  briefId: string;
  slug: string | null;
  onSlug: (slug: string | null) => void;
  showToast: (m: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const switchId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const url = slug ? `${typeof window === "undefined" ? "" : window.location.origin}${sharePath(slug)}` : "";

  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/briefs/${briefId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !slug }),
      });
      if (!res.ok) throw new Error();
      const { slug: next } = (await res.json()) as { slug: string | null };
      onSlug(next);
      showToast(next ? "Share link created" : "Share link turned off");
    } catch {
      setError("Couldn't update the share link. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <span aria-hidden="true">🔗</span> Share
        {slug && <span className="rounded-full bg-indigo-100 px-1.5 text-[11px] font-semibold text-indigo-800">On</span>}
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Share a read-only link"
          className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-stone-200 bg-white p-4 shadow-lg"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <label htmlFor={switchId} className="text-sm font-semibold text-stone-900">
                Read-only link
              </label>
              <p className="mt-0.5 text-xs text-stone-600">
                Anyone with the link can view this brief. They can&apos;t edit it or see your account.
              </p>
            </div>
            <button
              id={switchId}
              type="button"
              role="switch"
              aria-checked={Boolean(slug)}
              disabled={busy}
              onClick={() => void toggle()}
              className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:opacity-60 ${
                slug ? "bg-indigo-600" : "bg-stone-300"
              }`}
            >
              <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${slug ? "translate-x-5" : "translate-x-0.5"}`} />
            </button>
          </div>
          {slug && (
            <div className="mt-3 flex gap-2">
              <label className="sr-only" htmlFor={`${switchId}-url`}>
                Share link
              </label>
              <input
                id={`${switchId}-url`}
                readOnly
                value={url}
                onFocus={(e) => e.target.select()}
                className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-700"
              />
              <button
                type="button"
                onClick={async () => showToast((await copyText(url)) ? "Link copied" : "Copy failed")}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                Copy
              </button>
            </div>
          )}
          {slug && <p className="mt-2 text-xs text-stone-500">Turning it off revokes the link immediately.</p>}
          {error && (
            <p role="alert" className="mt-2 text-xs text-rose-700">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
