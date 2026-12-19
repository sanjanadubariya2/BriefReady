"use client";

import { useEffect, useState } from "react";
import { copyText } from "@/lib/clipboard";
import type { IntegrationsStatus } from "@/lib/integrations";
import { inkBtn, lineBtn } from "./usePopover";

type Page = { id: string; title: string };

const NOTION_MESSAGES: Record<string, string> = {
  connected: "Notion is connected. Pick the page new projects go under.",
  cancelled: "Notion wasn't connected.",
  error: "Couldn't connect Notion. Try again.",
  unavailable: "Notion isn't set up on this server yet.",
};

const GMAIL_MESSAGES: Record<string, string> = {
  connected: "Gmail is connected. You can send approved replies from your projects.",
  cancelled: "Gmail wasn't connected.",
  scope: "Gmail wasn't connected: BriefReady needs the permission to send email. Try again and leave it ticked.",
  error: "Couldn't connect Gmail. Try again.",
  unavailable: "Sending from Gmail isn't set up on this server yet.",
};

/** Account page: incoming client emails, sending from Gmail, Notion, and calls. */
export function ConnectionsCard({ showToast }: { showToast: (m: string) => void }) {
  const [status, setStatus] = useState<IntegrationsStatus | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [notice] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const n = q.get("notion");
    const g = q.get("gmail");
    return (n && NOTION_MESSAGES[n]) || (g && GMAIL_MESSAGES[g]) || null;
  });

  useEffect(() => {
    const c = new AbortController();
    fetch("/api/integrations", { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((s: IntegrationsStatus) => setStatus(s))
      .catch((e: Error) => e.name !== "AbortError" && setError(true));
    return () => c.abort();
  }, []);

  const inbox = async (method: "POST" | "DELETE") => {
    if (!status) return;
    setBusy(true);
    try {
      const res = await fetch("/api/inbox", { method });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setStatus({ ...status, email: { ...status.email, address: method === "POST" ? data.address : null } });
      if (method === "POST") showToast((await copyText(data.address)) ? "Address created and copied" : "Address created");
      else showToast("Forwarding address turned off");
    } catch (e) {
      showToast((e as Error).message || "Couldn't update the address.");
    } finally {
      setBusy(false);
    }
  };

  const disconnectGmail = async () => {
    if (!status) return;
    setBusy(true);
    try {
      const res = await fetch("/api/integrations/gmail", { method: "DELETE" });
      if (!res.ok) throw new Error();
      setStatus({ ...status, gmail: { ...status.gmail, connected: false, email: null } });
      showToast("Gmail disconnected and access revoked");
    } catch {
      showToast("Couldn't disconnect Gmail. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const loadPages = async () => {
    setPages(null);
    const res = await fetch("/api/integrations/notion/pages").catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) {
      showToast(data?.message ?? "Couldn't load your Notion pages.");
      return;
    }
    setPages(data.pages);
  };

  const notion = async (method: "PATCH" | "DELETE", parentId?: string | null) => {
    if (!status) return;
    setBusy(true);
    try {
      const res = await fetch("/api/integrations/notion", {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "PATCH" ? JSON.stringify({ parentId }) : undefined,
      });
      if (!res.ok) throw new Error();
      setStatus({
        ...status,
        notion: method === "DELETE" ? { ...status.notion, connected: false, workspaceName: null, parentId: null } : { ...status.notion, parentId: parentId ?? null },
      });
      setPages(null);
      showToast(method === "DELETE" ? "Notion disconnected" : "Saved");
    } catch {
      showToast("Couldn't update Notion. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="connections" aria-labelledby="acc-conn" className="scroll-mt-24 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 id="acc-conn" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
        Connections
      </h2>
      {notice && <p className="mt-3 rounded-xl bg-highlight/60 px-3 py-2 text-sm">{notice}</p>}
      {error && <p className="mt-3 text-sm text-brick">Couldn&apos;t load your connections. Refresh to try again.</p>}
      {!status && !error && <div className="mt-3 h-24 animate-pulse rounded-xl bg-panel" aria-hidden="true" />}

      {status && (
        <div className="mt-4 divide-y divide-line">
          {/* Email */}
          <div className="pb-5">
            <p className="font-medium">Client emails</p>
            {!status.email.available ? (
              <p className="mt-1 text-sm text-ink-3">Email forwarding isn&apos;t set up on this server yet.</p>
            ) : status.email.address ? (
              <>
                <p className="mt-1 text-sm text-ink-2">
                  Forward a client&apos;s email to this address, or add a filter in Gmail or Outlook that forwards their emails. A new
                  email starts a project. A reply in the same thread goes to that project, with the proposed changes waiting for your
                  approval.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    readOnly
                    value={status.email.address}
                    onFocus={(e) => e.target.select()}
                    aria-label="Your forwarding address"
                    className="min-w-0 flex-1 rounded-xl border border-line-2 bg-paper px-3 py-2 font-mono text-xs"
                  />
                  <button type="button" className={lineBtn} onClick={async () => showToast((await copyText(status.email.address!)) ? "Copied" : "Copy failed")}>
                    Copy
                  </button>
                </div>
                <p className="mt-2 text-xs text-ink-3">
                  Keep it private: anything sent to it lands in your projects.{" "}
                  <button type="button" disabled={busy} onClick={() => void inbox("POST")} className="font-medium text-forest hover:underline">
                    Replace the address
                  </button>{" "}
                  ·{" "}
                  <button type="button" disabled={busy} onClick={() => void inbox("DELETE")} className="font-medium text-brick hover:underline">
                    Turn off
                  </button>
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-ink-2">Get a private address. Emails you forward to it become projects, checked with your rules.</p>
                <button type="button" disabled={busy} onClick={() => void inbox("POST")} className={`${inkBtn} mt-3`}>
                  Create my forwarding address
                </button>
              </>
            )}
          </div>

          {/* Gmail: sending */}
          <div className="py-5">
            <p className="font-medium">Send replies from Gmail</p>
            {!status.gmail.available ? (
              <p className="mt-1 text-sm text-ink-3">Sending from Gmail isn&apos;t set up on this server yet.</p>
            ) : !status.gmail.connected ? (
              <>
                <p className="mt-1 text-sm text-ink-2">
                  Send the replies you approve straight from a project, in the client&apos;s email thread. BriefReady asks only for
                  permission to send: it can&apos;t read, search or delete your email.
                </p>
                <a href="/api/integrations/gmail/start" className={`${inkBtn} mt-3`}>
                  Connect Gmail
                </a>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-ink-2">
                  Connected as <span className="font-medium text-ink">{status.gmail.email}</span>. Replies are sent only when you press
                  Send, and appear in your Sent folder. Permission: send email only.
                </p>
                <button type="button" disabled={busy} onClick={() => void disconnectGmail()} className={`${lineBtn} mt-3 text-brick`}>
                  Disconnect and revoke access
                </button>
              </>
            )}
          </div>

          {/* Notion */}
          <div className="py-5">
            <p className="font-medium">Notion</p>
            {!status.notion.available ? (
              <p className="mt-1 text-sm text-ink-3">Notion isn&apos;t set up on this server yet.</p>
            ) : !status.notion.connected ? (
              <>
                <p className="mt-1 text-sm text-ink-2">
                  Keep each project as a Notion page: brief, questions, conversation and team notes, updated in place when you sync
                  again. BriefReady can only see the pages you choose to share with it.
                </p>
                <a href="/api/integrations/notion/start" className={`${inkBtn} mt-3`}>
                  Connect Notion
                </a>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-ink-2">
                  Connected{status.notion.workspaceName ? ` to ${status.notion.workspaceName}` : ""}.{" "}
                  {status.notion.parentId ? "New pages go under your chosen page." : "Choose the page new projects go under."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => void loadPages()} className={lineBtn}>
                    {status.notion.parentId ? "Change page" : "Choose a page"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => void notion("DELETE")} className={`${lineBtn} text-brick`}>
                    Disconnect
                  </button>
                </div>
                {pages && (
                  <ul className="mt-3 max-h-56 space-y-1 overflow-auto rounded-xl border border-line p-1.5">
                    {!pages.length && (
                      <li className="p-2 text-sm text-ink-3">No pages shared yet. In Notion, open a page → ••• → Connections → add BriefReady.</li>
                    )}
                    {pages.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => void notion("PATCH", p.id)}
                          className={`w-full truncate rounded-lg px-2.5 py-2 text-left text-sm hover:bg-panel ${p.id === status.notion.parentId ? "bg-highlight/60 font-medium" : ""}`}
                        >
                          📄 {p.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          {/* Calls */}
          <div className="pt-5">
            <p className="font-medium">Google Meet and Zoom calls</p>
            <p className="mt-1 text-sm text-ink-2">
              {status.transcription
                ? "Ready. Open a project and press Start a call, then share the meeting tab with its audio."
                : "Live transcription needs a Gemini, Groq or OpenAI key on the server. You can still type notes during a call."}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
