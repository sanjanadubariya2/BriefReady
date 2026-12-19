"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { copyText } from "@/lib/clipboard";
import { displayName } from "@/lib/notes";
import type { TeamState } from "@/lib/team";
import { useAuth } from "../AuthProvider";
import { formatUpdated } from "@/lib/time";
import { inkBtn, lineBtn, popoverBtn, popoverPanel, usePopover } from "./usePopover";

/**
 * "Team" button: the owner invites teammates by email (they get a link that only works
 * for that email) and removes people; members see who's on the project and can leave.
 */
export function TeamPanel({
  briefId,
  team,
  onChange,
  showToast,
}: {
  briefId: string;
  team: TeamState;
  onChange: (t: TeamState) => void;
  showToast: (m: string) => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { open, setOpen, wrap } = usePopover();
  const panelId = useId();
  const emailId = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const owner = team.role === "owner";

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/briefs/${briefId}/team`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? "Couldn't create the invite. Try again.");
      const url = `${window.location.origin}/invite/${data.token}`;
      setLink({ email: data.invite.email, url });
      onChange({ ...team, invites: [...team.invites.filter((i) => i.email !== data.invite.email), data.invite] });
      setEmail("");
      showToast((await copyText(url)) ? "Invite link copied" : "Invite created");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (kind: "member" | "invite", id: string, self = false) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/briefs/${briefId}/team?${kind}=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      if (self) {
        showToast("You left the project");
        router.push("/history");
        return;
      }
      onChange(
        kind === "member"
          ? { ...team, members: team.members.filter((m) => m.userId !== id) }
          : { ...team, invites: team.invites.filter((i) => i.id !== id) },
      );
    } catch {
      setError("Couldn't update the team. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const count = team.members.length;
  return (
    <div ref={wrap} className="relative">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)} className={popoverBtn}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5M16 5.5a3 3 0 0 1 0 5.8M17.5 14c1.6.6 2.7 2.4 3 5" strokeLinecap="round" />
        </svg>
        Team{count ? ` · ${count + 1}` : ""}
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-label="Project team" className={popoverPanel}>
          <p className="font-serif text-xl">Project team</p>
          <p className="mt-0.5 text-xs text-ink-3">
            {owner
              ? "Teammates see the brief, the conversation and every note from the first message on. They can edit and add notes."
              : "You can see and edit this project and add notes. Only the owner can share it or invite people."}
          </p>

          <ul className="mt-3 space-y-1.5 text-sm">
            <li className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Avatar name={owner ? "You" : "Owner"} dark />
                {owner ? "You" : "Project owner"}
              </span>
              <span className="text-xs text-ink-3">Owner</span>
            </li>
            {team.members.map((m) => (
              <li key={m.userId} className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <Avatar name={displayName(m.email)} />
                  <span className="truncate" title={m.email}>
                    {m.email}
                  </span>
                </span>
                {owner && (
                  <button type="button" disabled={busy} onClick={() => void remove("member", m.userId)} className="text-xs text-brick hover:underline">
                    Remove
                  </button>
                )}
              </li>
            ))}
            {owner &&
              team.invites.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 text-ink-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-line-2 text-xs">?</span>
                    <span className="truncate" title={i.email}>
                      {i.email} <span className="text-xs">· invited {formatUpdated(i.createdAt)}</span>
                    </span>
                  </span>
                  <button type="button" disabled={busy} onClick={() => void remove("invite", i.id)} className="text-xs hover:underline">
                    Cancel
                  </button>
                </li>
              ))}
          </ul>

          {owner ? (
            <form onSubmit={(e) => void invite(e)} className="mt-4 flex gap-2">
              <label htmlFor={emailId} className="sr-only">
                Teammate&apos;s email
              </label>
              <input
                id={emailId}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@studio.com"
                className="min-w-0 flex-1 rounded-xl border border-line-2 bg-white px-3 py-2 text-sm focus:border-ink focus:outline-none"
              />
              <button type="submit" disabled={busy || !email.trim()} className={inkBtn}>
                Invite
              </button>
            </form>
          ) : (
            <button type="button" disabled={busy} onClick={() => user && void remove("member", user.id, true)} className={`${lineBtn} mt-4 w-full`}>
              Leave project
            </button>
          )}

          {link && (
            <div className="mt-3 rounded-xl bg-highlight/60 p-3 text-xs">
              <p className="font-medium text-ink">Send this link to {link.email}</p>
              <p className="mt-0.5 text-ink-2">It works once, only for that email, for 14 days.</p>
              <div className="mt-2 flex gap-2">
                <input readOnly value={link.url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-lg border border-line bg-white px-2 py-1" aria-label="Invite link" />
                <button type="button" className={lineBtn} onClick={async () => showToast((await copyText(link.url)) ? "Link copied" : "Copy failed")}>
                  Copy
                </button>
              </div>
              <a
                className="mt-2 inline-block font-medium text-forest hover:underline"
                href={`mailto:${encodeURIComponent(link.email)}?subject=${encodeURIComponent("Join my project on BriefReady")}&body=${encodeURIComponent(
                  `I've added you to a project on BriefReady. Open this link and sign in with ${link.email} to see the brief and notes:\n\n${link.url}`,
                )}`}
              >
                Email the invite ↗
              </a>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-2 text-xs text-brick">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Avatar({ name, dark = false }: { name: string; dark?: boolean }) {
  return (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold uppercase ${dark ? "bg-ink text-paper" : "bg-marigold text-ink"}`}
      aria-hidden="true"
    >
      {name.slice(0, 2)}
    </span>
  );
}
