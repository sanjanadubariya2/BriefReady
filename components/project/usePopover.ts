"use client";

import { useEffect, useRef, useState } from "react";

/** Open/close state for a small popover: closes on outside click and Escape. */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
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
  return { open, setOpen, wrap };
}

export const popoverBtn =
  "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-2 transition hover:bg-panel hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60";
export const popoverPanel =
  "absolute right-0 z-40 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-line bg-sheet p-4 text-left shadow-[0_24px_50px_-24px_rgba(31,26,20,0.45)] animate-rise";
export const inkBtn =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink px-3.5 py-2 text-sm font-medium text-paper transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60 disabled:hover:translate-y-0";
export const lineBtn =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-line-2 bg-sheet px-3 py-2 text-sm font-medium text-ink transition hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60";
