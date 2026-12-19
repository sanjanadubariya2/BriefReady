"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MAX_TEAM_NOTE_CHARS, NOTE_LABEL, displayName, preview, type NoteKind, type ProjectNote } from "@/lib/notes";
import { formatFull, formatUpdated } from "@/lib/time";
import { useAuth } from "../AuthProvider";
import { inkBtn } from "./usePopover";

const DOT: Record<NoteKind, string> = {
  created: "bg-ink",
  reply: "bg-forest",
  email: "bg-forest",
  call: "bg-marigold",
  note: "bg-line-2",
  export: "bg-ink-3",
  sent: "bg-marigold",
};

/**
 * Everything that happened on the project, oldest first: when it started, client replies,
 * emails, calls (with transcript), team notes and exports. Everyone on the project sees it.
 */
export function ProjectTimeline({
  briefId,
  createdAt,
  isOwner,
  refreshKey,
  showToast,
  onNotes,
}: {
  briefId: string;
  createdAt: string;
  isOwner: boolean;
  /** Bump to reload (after a client reply, a call or an email). */
  refreshKey: number;
  showToast: (m: string) => void;
  /** Called with every loaded list (the page uses the last client email for replies). */
  onNotes?: (notes: ProjectNote[]) => void;
}) {
  const { user } = useAuth();
  const [notes, setNotes] = useState<ProjectNote[] | null>(null);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const fieldId = useId();
  const onNotesRef = useRef(onNotes);
  useEffect(() => {
    onNotesRef.current = onNotes;
  });

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch(`/api/briefs/${briefId}/notes`, { signal });
        if (!res.ok) throw new Error();
        const list = ((await res.json()) as { notes: ProjectNote[] }).notes;
        setNotes(list);
        onNotesRef.current?.(list);
        setError(false);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError(true);
      }
    },
    [briefId],
  );

  useEffect(() => {
    const c = new AbortController();
    const first = setTimeout(() => void load(c.signal), 0);
    // Teammates' notes and new emails show up when you come back to the tab, and every minute.
    const onFocus = () => document.visibilityState === "visible" && void load();
    const t = setInterval(onFocus, 60_000);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      c.abort();
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [load, refreshKey]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/briefs/${briefId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "note", body }),
      });
      if (!res.ok) throw new Error();
      const { note } = (await res.json()) as { note: ProjectNote };
      setNotes((n) => [...(n ?? []), note]);
      setDraft("");
    } catch {
      showToast("Couldn't add the note. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    const before = notes;
    setNotes((n) => n?.filter((x) => x.id !== id) ?? null);
    const res = await fetch(`/api/briefs/${briefId}/notes/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      setNotes(before);
      showToast("Couldn't delete the note.");
    }
  };

  const hasStart = notes?.some((n) => n.kind === "created");
  return (
    <section aria-labelledby="timeline-h" className="mt-8 rounded-3xl border border-line bg-sheet p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="timeline-h" className="font-serif text-2xl">
          Project notes
        </h2>
        <p className="text-xs text-ink-3">Everyone on the project sees these, from the first message on.</p>
      </div>

      {error && !notes && <p className="mt-4 text-sm text-brick">Couldn&apos;t load the notes. They&apos;ll retry when you come back to this tab.</p>}
      {!notes && !error && <div className="mt-4 h-16 animate-pulse rounded-2xl bg-panel" aria-hidden="true" />}

      {notes && (
        <ol className="mt-5 space-y-4 border-l border-line-2 pl-5">
          {!hasStart && (
            <Entry kind="created" title="Project started" when={createdAt}>
              <p className="text-sm text-ink-2">The first message was saved.</p>
            </Entry>
          )}
          {notes.map((n) => (
            <Entry
              key={n.id}
              kind={n.kind}
              title={`${NOTE_LABEL[n.kind]}${n.author_name ? ` · ${n.kind === "email" || !n.author_id ? n.author_name : displayName(n.author_name)}` : ""}`}
              when={n.created_at}
              onDelete={n.kind === "note" || n.kind === "call" ? (isOwner || n.author_id === user?.id ? () => void remove(n.id) : undefined) : undefined}
            >
              <NoteBody note={n} />
            </Entry>
          ))}
        </ol>
      )}

      <form onSubmit={(e) => void add(e)} className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={fieldId} className="text-sm font-medium">
            Add a note
          </label>
          <textarea
            id={fieldId}
            rows={2}
            value={draft}
            maxLength={MAX_TEAM_NOTE_CHARS}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") void add(e);
            }}
            placeholder="e.g. Spoke to Ravi: they're fine with a 2-week first draft."
            className="mt-1 w-full resize-y rounded-2xl border border-line-2 bg-white p-3 text-sm focus:border-ink focus:outline-none"
          />
        </div>
        <button type="submit" disabled={busy || !draft.trim()} className={inkBtn}>
          {busy ? "Adding…" : "Add note"}
        </button>
      </form>
    </section>
  );
}

function Entry({
  kind,
  title,
  when,
  onDelete,
  children,
}: {
  kind: NoteKind;
  title: string;
  when: string;
  onDelete?: () => void;
  children: React.ReactNode;
}) {
  return (
    <li className="relative animate-rise">
      <span className={`absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-sheet ${DOT[kind]}`} aria-hidden="true" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-ink-3" title={formatFull(when)}>
          {formatUpdated(when)}
          {onDelete && (
            <button type="button" onClick={onDelete} className="ml-2 text-ink-3 hover:text-brick hover:underline">
              Delete
            </button>
          )}
        </p>
      </div>
      <div className="mt-1">{children}</div>
    </li>
  );
}

function NoteBody({ note }: { note: ProjectNote }) {
  const [open, setOpen] = useState(false);
  const meta = note.meta as {
    url?: string;
    settled?: string[];
    open?: string[];
    minutes?: number;
    subject?: string;
    analysed?: boolean;
    proposed?: boolean;
    to?: string;
    from?: string;
  };
  if (note.kind === "export") {
    return (
      <p className="text-sm text-ink-2">
        {note.body}{" "}
        {typeof meta.url === "string" && meta.url.startsWith("https://") && (
          <a href={meta.url} target="_blank" rel="noopener noreferrer" className="font-medium text-forest hover:underline">
            Open in Notion ↗
          </a>
        )}
      </p>
    );
  }
  const p = preview(note.body, note.kind === "note" ? 600 : 220);
  return (
    <div className="text-sm text-ink-2">
      {note.kind === "email" && meta.subject && <p className="text-xs text-ink-3">Subject: {meta.subject}</p>}
      {note.kind === "sent" && (
        <p className="text-xs text-ink-3">
          From {meta.from} to {meta.to}
          {meta.subject ? ` · ${meta.subject}` : ""}
        </p>
      )}
      {note.kind === "call" && (meta.settled?.length || meta.open?.length) ? (
        <div className="mb-2 grid gap-2 sm:grid-cols-2">
          {!!meta.settled?.length && (
            <div className="rounded-xl bg-forest-soft/60 p-2.5">
              <p className="text-xs font-semibold text-forest">Settled on the call{meta.minutes ? ` · ${meta.minutes} min` : ""}</p>
              <ul className="mt-1 list-disc pl-4 text-xs">{meta.settled.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
          {!!meta.open?.length && (
            <div className="rounded-xl bg-highlight/60 p-2.5">
              <p className="text-xs font-semibold text-ochre">Still open</p>
              <ul className="mt-1 list-disc pl-4 text-xs">{meta.open.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
        </div>
      ) : null}
      <p className={`whitespace-pre-wrap ${note.kind === "email" ? "font-serif text-[15px] text-ink" : ""}`}>{open ? note.body : p.text}</p>
      {p.truncated && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="mt-1 text-xs font-medium text-forest hover:underline">
          {open ? "Show less" : note.kind === "call" ? "Show the full transcript" : "Show all"}
        </button>
      )}
      {note.kind === "email" && meta.analysed === false && (
        <p className="mt-1 text-xs text-ochre">Not added to the analysis: the conversation is at its length limit.</p>
      )}
    </div>
  );
}
