"use client";

import { useMemo, useState } from "react";
import { diffItems } from "@/lib/changes";
import type { AnalyzeResponse, Item } from "@/lib/types";
import { ChangeList } from "../workspace/ClientReply";
import { inkBtn, lineBtn } from "./usePopover";

export type ProposedUpdate = {
  id: string;
  createdAt: string;
  from: string | null;
  subject: string | null;
  result: AnalyzeResponse;
};

/**
 * A client email arrived for this project. BriefReady has re-read the conversation with it,
 * but nothing changes until someone on the project reviews and applies the update.
 */
export function PendingUpdate({
  update,
  currentItems,
  onApply,
  onDismiss,
}: {
  update: ProposedUpdate;
  currentItems: Item[];
  onApply: () => Promise<void>;
  onDismiss: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"apply" | "dismiss" | null>(null);
  const changes = useMemo(() => diffItems(currentItems, update.result.items), [currentItems, update.result.items]);
  const settled = changes.filter((c) => c.to === "confirmed" && c.from !== "confirmed").length;
  const opened = changes.length - settled;

  const run = async (kind: "apply" | "dismiss") => {
    setBusy(kind);
    try {
      await (kind === "apply" ? onApply() : onDismiss());
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="pending-heading" className="animate-rise rounded-3xl border border-marigold/60 bg-highlight/40 p-5" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-ochre">New email · waiting for your review</p>
          <h2 id="pending-heading" className="mt-1 font-serif text-2xl">
            {update.from ? `${update.from} wrote back` : "The client wrote back"}
          </h2>
          {update.subject && <p className="truncate text-sm text-ink-3">Subject: {update.subject}</p>}
          <p className="mt-1 text-sm text-ink-2">
            {changes.length
              ? `Applying it would settle ${settled} ${settled === 1 ? "point" : "points"}${opened ? ` and change ${opened} more` : ""}.`
              : "It doesn't change any decisions, but applying it adds the email to the conversation."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!!changes.length && (
            <button type="button" onClick={() => setOpen((o) => !o)} className={lineBtn} aria-expanded={open}>
              {open ? "Hide changes" : "Review changes"}
            </button>
          )}
          <button type="button" disabled={!!busy} onClick={() => void run("apply")} className={inkBtn}>
            {busy === "apply" ? "Applying…" : "Apply update"}
          </button>
          <button type="button" disabled={!!busy} onClick={() => void run("dismiss")} className={`${lineBtn} text-ink-3`}>
            {busy === "dismiss" ? "Dismissing…" : "Dismiss"}
          </button>
        </div>
      </div>
      {open && <ChangeList changes={changes} />}
      <p className="mt-3 text-xs text-ink-3">The email itself is on the project timeline below either way.</p>
    </section>
  );
}
