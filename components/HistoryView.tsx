"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BriefListItem } from "@/lib/persist";
import { formatFull, formatUpdated } from "@/lib/time";
import { PROJECT_TYPE_LABELS, type ProjectType } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { ConfirmDialog } from "./ConfirmDialog";
import { ErrorState, PageSkeleton } from "./PageShell";
import { StatusBadge } from "./StatusBadge";
import { Toast, useToast } from "./Toast";

type ListResponse = { items: BriefListItem[]; total: number; page: number; pageCount: number };
type Sort = "updated_desc" | "updated_asc";

const smallBtn =
  "rounded-lg px-2.5 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50";

export function HistoryView() {
  const router = useRouter();
  const { user } = useAuth();
  const { toast, showToast } = useToast();
  const [query, setQuery] = useState("");
  const [q, setQ] = useState(""); // debounced
  const [sort, setSort] = useState<Sort>("updated_desc");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<BriefListItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ sort, page: String(page) });
    if (q) params.set("q", q);
    fetch(`/api/briefs?${params}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/signin?next=/history");
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as ListResponse;
        // Deleted the last item on a page: step back.
        if (body.items.length === 0 && body.page > 1 && body.total > 0) setPage(body.pageCount);
        setData(body);
        setError(null);
      })
      .catch((e: unknown) => {
        if ((e as Error).name === "AbortError") return;
        setError("We couldn't load your briefs. Check your connection and try again.");
      });
    return () => controller.abort();
  }, [q, sort, page, reload, router]);

  const refresh = useCallback(() => setReload((n) => n + 1), []);

  const rename = async (item: BriefListItem, title: string) => {
    setRenaming(null);
    const clean = title.trim();
    if (!clean || clean === item.title) return;
    // Optimistic: show the new name at once, roll back on failure.
    setData((d) => d && { ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, title: clean } : i)) });
    const res = await fetch(`/api/briefs/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: clean }),
    }).catch(() => null);
    if (!res?.ok) {
      setData((d) => d && { ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, title: item.title } : i)) });
      showToast("Rename failed. Try again.");
      return;
    }
    showToast("Renamed");
  };

  const duplicate = async (item: BriefListItem) => {
    setBusyId(item.id);
    const res = await fetch(`/api/briefs/${item.id}/duplicate`, { method: "POST" }).catch(() => null);
    setBusyId(null);
    if (!res?.ok) {
      showToast("Couldn't duplicate. Try again.");
      return;
    }
    showToast("Duplicated");
    if (sort === "updated_desc" && page === 1) refresh();
    else {
      setSort("updated_desc");
      setPage(1);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setBusyId(toDelete.id);
    setDeleteError(null);
    const res = await fetch(`/api/briefs/${toDelete.id}`, { method: "DELETE" }).catch(() => null);
    setBusyId(null);
    if (!res?.ok && res?.status !== 404) {
      setDeleteError("Couldn't delete this brief. Try again.");
      return;
    }
    const gone = toDelete.id;
    setToDelete(null);
    setData((d) => d && { ...d, items: d.items.filter((i) => i.id !== gone), total: Math.max(0, d.total - 1) });
    showToast("Brief deleted");
    refresh();
  };

  const searching = q.length > 0;

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-[clamp(32px,4vw,44px)] leading-tight tracking-tight text-ink">Your projects</h1>
          <p className="mt-1 text-sm text-stone-600">
            One per client conversation, newest first. Edits save automatically.
            {data && data.total > 0 && (
              <span className="ml-1 tabular-nums text-stone-500">
                {data.total} {data.total === 1 ? "project" : "projects"}
                {searching ? " found" : ""}
              </span>
            )}
          </p>
        </div>
        <Link
          href="/app"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        >
          <span aria-hidden="true">+</span> New brief
        </Link>
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <label htmlFor="history-search" className="sr-only">
            Search by title
          </label>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400">
            <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 3.4 9.8l3.6 3.6a.75.75 0 1 0 1.1-1.1l-3.6-3.6A5.5 5.5 0 0 0 9 3.5zM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0z" clipRule="evenodd" />
          </svg>
          <input
            id="history-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title"
            maxLength={100}
            className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
        <div>
          <label htmlFor="history-sort" className="sr-only">
            Sort
          </label>
          <select
            id="history-sort"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as Sort);
              setPage(1);
            }}
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:w-auto"
          >
            <option value="updated_desc">Recently updated</option>
            <option value="updated_asc">Least recently updated</option>
          </select>
        </div>
      </div>

      <div className="mt-5">
        {error ? (
          <ErrorState title="Couldn't load your history" message={error} onRetry={refresh} />
        ) : !data ? (
          <PageSkeleton rows={4} />
        ) : data.items.length === 0 ? (
          searching ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
              <p className="font-semibold text-stone-900">No briefs match &ldquo;{q}&rdquo;</p>
              <p className="mt-1 text-sm text-stone-600">Search looks at brief titles. Try a shorter word.</p>
              <button type="button" onClick={() => setQuery("")} className={`${smallBtn} mt-3 text-indigo-700`}>
                Clear search
              </button>
            </div>
          ) : (
            <EmptyHistory />
          )
        ) : (
          <ul className="space-y-3" aria-label="Saved briefs">
            {data.items.map((item) => (
              <li key={item.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    {renaming === item.id ? (
                      <RenameField initial={item.title} onDone={(t) => void rename(item, t)} onCancel={() => setRenaming(null)} />
                    ) : (
                      <Link
                        href={`/briefs/${item.id}`}
                        className="block truncate rounded text-base font-semibold text-stone-900 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        {item.title}
                      </Link>
                    )}
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
                      <span className="rounded-md bg-stone-100 px-1.5 py-0.5 font-medium text-stone-700">
                        {PROJECT_TYPE_LABELS[item.project_type as ProjectType] ?? "Other"}
                      </span>
                      <span title={formatFull(item.updated_at)}>Updated {formatUpdated(item.updated_at)}</span>
                      {item.engine === "basic" && <span>· Basic analysis</span>}
                      {user && item.user_id !== user.id && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-forest-soft px-1.5 py-0.5 font-medium text-forest">
                          Shared with you
                        </span>
                      )}
                      {item.share_slug && (
                        <span className="inline-flex items-center gap-1 text-indigo-700">
                          <span aria-hidden="true">🔗</span> Shared link on
                        </span>
                      )}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <StatusBadge status="confirmed" count={item.confirmed_count} />
                      <StatusBadge status="unclear" count={item.unclear_count} />
                      <StatusBadge status="missing" count={item.missing_count} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 sm:justify-end" aria-label={`Actions for ${item.title}`}>
                    <Link href={`/briefs/${item.id}`} className={`${smallBtn} text-indigo-700`}>
                      Open
                    </Link>
                    <button type="button" className={smallBtn} onClick={() => setRenaming(item.id)}>
                      Rename
                    </button>
                    <button type="button" className={smallBtn} disabled={busyId === item.id} onClick={() => void duplicate(item)}>
                      {busyId === item.id && !toDelete ? "Duplicating…" : "Duplicate"}
                    </button>
                    {(!user || item.user_id === user.id) && (
                      <button
                        type="button"
                        className={`${smallBtn} text-rose-700 hover:bg-rose-50`}
                        onClick={() => {
                          setDeleteError(null);
                          setToDelete(item);
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {data && data.pageCount > 1 && (
          <nav aria-label="Pagination" className="mt-6 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-40"
            >
              ← Previous
            </button>
            <span className="text-sm tabular-nums text-stone-600">
              Page {data.page} of {data.pageCount}
            </span>
            <button
              type="button"
              disabled={page >= data.pageCount}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-40"
            >
              Next →
            </button>
          </nav>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this brief?"
        body={
          <>
            <strong className="text-stone-900">{toDelete?.title}</strong> will be deleted from your account
            {toDelete?.share_slug ? " and its shared link will stop working" : ""}. This can&apos;t be undone.
          </>
        }
        confirmLabel="Delete brief"
        busyLabel="Deleting…"
        danger
        busy={busyId !== null && toDelete !== null && busyId === toDelete.id}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setToDelete(null)}
      />
      <Toast message={toast} />
    </div>
  );
}

function RenameField({ initial, onDone, onCancel }: { initial: string; onDone: (t: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.select();
  }, []);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onDone(value);
      }}
      className="flex gap-2"
    >
      <label className="sr-only" htmlFor="rename-input">
        New title
      </label>
      <input
        id="rename-input"
        ref={input}
        autoFocus
        value={value}
        maxLength={200}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        onBlur={() => onDone(value)}
        className="min-w-0 flex-1 rounded-lg border border-indigo-300 px-2.5 py-1.5 text-base font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
      />
      <button type="submit" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
        Save
      </button>
    </form>
  );
}

function EmptyHistory() {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center sm:p-10">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-highlight text-ochre" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M6 4h9l3 3v13H6zM9 10h6M9 14h6" strokeLinejoin="round" />
        </svg>
      </div>
      <h2 className="mt-3 font-serif text-2xl text-ink">No projects yet</h2>
      <ol className="mx-auto mt-3 max-w-sm space-y-1 text-left text-sm text-stone-600">
        <li>1. Paste a client message and read the brief.</li>
        <li>
          2. Click <strong className="text-stone-800">Save</strong> in the bar above the result.
        </li>
        <li>3. It appears here, and every edit you make saves automatically.</li>
      </ol>
      <Link
        href="/app"
        className="mt-5 inline-flex rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
      >
        Start a brief
      </Link>
    </div>
  );
}
