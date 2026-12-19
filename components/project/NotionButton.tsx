"use client";

import Link from "next/link";
import { useState } from "react";
import { popoverBtn, popoverPanel, usePopover, inkBtn } from "./usePopover";

type Page = { id: string; title: string };

/** "Send to Notion": creates a Notion page with the brief, questions, conversation and notes. */
export function NotionButton({ briefId, showToast, onSent }: { briefId: string; showToast: (m: string) => void; onSent?: () => void }) {
  const { open, setOpen, wrap } = usePopover();
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "busy" }
    | { kind: "connect"; message: string }
    | { kind: "pick"; pages: Page[] | null; error?: string }
    | { kind: "done"; url: string }
  >({ kind: "idle" });

  const send = async (parentId?: string) => {
    setOpen(true);
    setState({ kind: "busy" });
    try {
      const res = await fetch(`/api/briefs/${briefId}/notion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parentId ? { parentId } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setState({ kind: "done", url: data.url });
        showToast("Sent to Notion");
        onSent?.();
        return;
      }
      if (data.error === "notion_no_page") return void pickPage(data.message);
      if (data.error === "notion_not_connected" || res.status === 404) {
        setState({ kind: "connect", message: data.message ?? "Connect Notion in your account first." });
        return;
      }
      throw new Error(data.message);
    } catch (e) {
      setState({ kind: "connect", message: (e as Error).message || "Couldn't reach Notion. Try again." });
    }
  };

  const pickPage = async (error?: string) => {
    setState({ kind: "pick", pages: null, error });
    try {
      const res = await fetch("/api/integrations/notion/pages");
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setState({ kind: "pick", pages: data.pages, error });
    } catch (e) {
      setState({ kind: "connect", message: (e as Error).message || "Couldn't load your Notion pages." });
    }
  };

  const choose = async (page: Page) => {
    // Remember it for next time, then send.
    await fetch("/api/integrations/notion", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parentId: page.id }),
    }).catch(() => {});
    await send(page.id);
  };

  return (
    <div ref={wrap} className="relative">
      <button type="button" onClick={() => void send()} disabled={state.kind === "busy"} className={popoverBtn} title="Create a Notion page for this project">
        <span className="flex h-4 w-4 items-center justify-center rounded-[4px] border border-current font-serif text-[10px] font-bold" aria-hidden="true">
          N
        </span>
        {state.kind === "busy" ? "Sending…" : "Send to Notion"}
      </button>
      {open && state.kind !== "idle" && state.kind !== "busy" && (
        <div role="dialog" aria-label="Send to Notion" className={popoverPanel}>
          {state.kind === "done" && (
            <>
              <p className="font-serif text-xl">In Notion ✓</p>
              <p className="mt-1 text-sm text-ink-2">A new page with the brief, questions, conversation and notes.</p>
              <a href={state.url} target="_blank" rel="noopener noreferrer" className={`${inkBtn} mt-3`}>
                Open the page ↗
              </a>
            </>
          )}
          {state.kind === "connect" && (
            <>
              <p className="text-sm text-ink-2">{state.message}</p>
              <Link href="/account#connections" className={`${inkBtn} mt-3`}>
                Go to connections
              </Link>
            </>
          )}
          {state.kind === "pick" && (
            <>
              <p className="font-serif text-xl">Which page should projects go under?</p>
              {state.error && <p className="mt-1 text-xs text-ochre">{state.error}</p>}
              {!state.pages && <div className="mt-3 h-20 animate-pulse rounded-xl bg-panel" aria-hidden="true" />}
              {state.pages && !state.pages.length && (
                <p className="mt-2 text-sm text-ink-2">
                  No pages are shared with BriefReady yet. In Notion, open a page, choose ••• → Connections, and add BriefReady. Then try again.
                </p>
              )}
              {!!state.pages?.length && (
                <ul className="mt-3 max-h-64 space-y-1 overflow-auto">
                  {state.pages.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => void choose(p)} className="w-full truncate rounded-lg px-2.5 py-2 text-left text-sm hover:bg-panel">
                        📄 {p.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
