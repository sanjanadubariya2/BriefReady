"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "../AuthProvider";
import { inkBtn } from "./usePopover";

/** Join a project from an invite link. The link only works for the invited email. */
export function InviteAccept() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { enabled, loading, user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const here = `/invite/${encodeURIComponent(token)}`;

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? "Couldn't join the project. Please try again.");
      router.push(`/briefs/${data.briefId}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg animate-rise rounded-3xl border border-line bg-sheet p-8 text-center shadow-[0_24px_50px_-30px_rgba(31,26,20,0.4)]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-marigold" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5M18 8v6M15 11h6" strokeLinecap="round" />
        </svg>
      </div>
      <h1 className="mt-4 font-serif text-3xl tracking-tight">You&apos;re invited to a project</h1>
      <p className="mt-2 text-ink-2">
        Join to see the brief, the client conversation and every note from the first message on.
      </p>

      {!enabled && <p className="mt-6 text-sm text-brick">Accounts aren&apos;t turned on for this site, so invites can&apos;t be used.</p>}
      {enabled && loading && <div className="mx-auto mt-6 h-10 w-40 animate-pulse rounded-xl bg-panel" aria-hidden="true" />}
      {enabled && !loading && !user && (
        <>
          <Link href={`/signin?next=${encodeURIComponent(here)}`} className={`${inkBtn} mt-6 px-5 py-2.5`}>
            Sign in to join
          </Link>
          <p className="mt-3 text-xs text-ink-3">Use the email address the invite was sent to.</p>
        </>
      )}
      {enabled && !loading && user && (
        <>
          <button type="button" onClick={() => void join()} disabled={busy} className={`${inkBtn} mt-6 px-5 py-2.5`}>
            {busy ? "Joining…" : "Join the project"}
          </button>
          <p className="mt-3 text-xs text-ink-3">Signed in as {user.email}</p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-brick-soft px-4 py-3 text-sm text-brick">
          {error}
        </p>
      )}
    </div>
  );
}
