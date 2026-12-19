"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ROLES, SETUPS } from "@/lib/work-profile";
import { RoleIcon } from "./onboarding/RoleIcon";
import { useWorkProfile } from "./useWorkProfile";
import { formatFull } from "@/lib/time";
import { PROJECT_TYPE_LABELS, PROJECT_TYPES, type ProjectType } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { ConfirmDialog } from "./ConfirmDialog";
import { ConnectionsCard } from "./project/ConnectionsCard";
import { ErrorState, PageSkeleton } from "./PageShell";
import { Toast, useToast } from "./Toast";

type Account = { email: string | null; defaultProjectType: ProjectType | null; createdAt: string | null };

const card = "rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6";
const outlineBtn =
  "inline-flex items-center justify-center rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60";
const dangerBtn =
  "inline-flex items-center justify-center rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-60";

export function AccountView() {
  const router = useRouter();
  const { setProfile, signOut } = useAuth();
  const { toast, showToast } = useToast();
  const [account, setAccount] = useState<Account | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [typeStatus, setTypeStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [exporting, setExporting] = useState(false);
  const [dialog, setDialog] = useState<"briefs" | "account" | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/account", { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/signin?next=/account");
          return;
        }
        if (!res.ok) throw new Error();
        setAccount((await res.json()) as Account);
        setLoadError(false);
      })
      .catch((e: unknown) => {
        if ((e as Error).name !== "AbortError") setLoadError(true);
      });
    return () => controller.abort();
  }, [attempt, router]);

  const changeType = async (value: string) => {
    if (!account) return;
    const next = value === "auto" ? null : (value as ProjectType);
    const prev = account.defaultProjectType;
    setAccount({ ...account, defaultProjectType: next });
    setTypeStatus("saving");
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ default_project_type: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setAccount((a) => a && { ...a, defaultProjectType: prev });
      setTypeStatus("error");
      return;
    }
    setProfile({ defaultProjectType: next });
    setTypeStatus("saved");
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const res = await fetch("/api/account/export");
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const name =
        /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "briefready-export.json";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Export downloaded");
    } catch {
      showToast("Export failed. Try again.");
    } finally {
      setExporting(false);
    }
  };

  const deleteAllBriefs = async () => {
    setBusy(true);
    setDialogError(null);
    const res = await fetch("/api/account/briefs", { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setDialogError("Couldn't delete your briefs. Try again.");
      return;
    }
    const { deleted } = (await res.json()) as { deleted: number };
    setDialog(null);
    showToast(deleted === 1 ? "1 brief deleted" : `${deleted} briefs deleted`);
  };

  const deleteAccount = async () => {
    setBusy(true);
    setDialogError(null);
    const res = await fetch("/api/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: "DELETE" }),
    }).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      const body = await res?.json().catch(() => null);
      setDialogError(body?.message ?? "Couldn't delete your account. Try again.");
      return;
    }
    await signOut().catch(() => {});
    router.replace("/");
    router.refresh();
  };

  if (loadError) {
    return (
      <ErrorState
        title="Couldn't load your account"
        message="Check your connection and try again."
        onRetry={() => {
          setLoadError(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (!account) return <PageSkeleton rows={3} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Account</h1>
        <p className="mt-1 text-sm text-stone-600">Your sign-in, preferences and data.</p>
      </div>

      <section aria-labelledby="acc-profile" className={card}>
        <h2 id="acc-profile" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
          Signed in as
        </h2>
        <p className="mt-2 break-all text-base font-semibold text-stone-900">{account.email ?? "Unknown email"}</p>
        {account.createdAt && <p className="mt-1 text-xs text-stone-500">Member since {formatFull(account.createdAt)}</p>}
        <button
          type="button"
          className={`${outlineBtn} mt-4`}
          onClick={async () => {
            await signOut();
            router.push("/");
            router.refresh();
          }}
        >
          Sign out
        </button>
      </section>

      <WorkProfileCard />

      <ConnectionsCard showToast={showToast} />

      <section aria-labelledby="acc-prefs" className={card}>
        <h2 id="acc-prefs" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
          Preferences
        </h2>
        <label htmlFor="default-type" className="mt-3 block text-sm font-medium text-stone-800">
          Default project type
        </label>
        <p id="default-type-help" className="text-xs text-stone-500">
          Pre-selected when you paste a new request. You can still change it each time.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <select
            id="default-type"
            aria-describedby="default-type-help"
            value={account.defaultProjectType ?? "auto"}
            onChange={(e) => void changeType(e.target.value)}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="auto">Auto-detect</option>
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {PROJECT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <span aria-live="polite" className="text-xs">
            {typeStatus === "saving" && <span className="text-stone-500">Saving…</span>}
            {typeStatus === "saved" && <span className="text-emerald-700">✓ Saved</span>}
            {typeStatus === "error" && <span className="text-rose-700">! Couldn&apos;t save. Try again.</span>}
          </span>
        </div>
      </section>

      <section aria-labelledby="acc-data" className={card}>
        <h2 id="acc-data" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
          Your data
        </h2>
        <p className="mt-2 text-sm text-stone-600">
          Guest analyses are never stored. Briefs you save are kept in your account until you delete them.
        </p>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium text-stone-800">Export my data</p>
            <p className="text-xs text-stone-500">Download every saved brief, with your edits, as a JSON file.</p>
          </div>
          <button type="button" onClick={() => void exportData()} disabled={exporting} className={outlineBtn}>
            {exporting ? "Preparing…" : "Export (.json)"}
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-4 border-t border-stone-100 pt-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium text-stone-800">Delete all my briefs</p>
            <p className="text-xs text-stone-500">Removes every saved brief and share link. Your account stays.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDialogError(null);
              setDialog("briefs");
            }}
            className={dangerBtn}
          >
            Delete all briefs
          </button>
        </div>
      </section>

      <section aria-labelledby="acc-danger" className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5 sm:p-6">
        <h2 id="acc-danger" className="text-sm font-semibold uppercase tracking-wide text-rose-700">
          Danger zone
        </h2>
        <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium text-stone-800">Delete account</p>
            <p className="text-xs text-stone-600">
              Permanently deletes your account, every saved brief and every share link. This can&apos;t be undone.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDialogError(null);
              setDialog("account");
            }}
            className="inline-flex items-center justify-center rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
          >
            Delete account
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={dialog === "briefs"}
        title="Delete all your briefs?"
        body="Every saved brief in this account will be deleted, and any shared links will stop working. This can't be undone."
        confirmLabel="Delete all briefs"
        busyLabel="Deleting…"
        danger
        busy={busy}
        error={dialogError}
        onConfirm={() => void deleteAllBriefs()}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === "account"}
        title="Delete your account?"
        body={
          <>
            This permanently deletes <strong className="text-stone-900">{account.email}</strong>, all saved briefs and all
            share links. You can still use BriefReady as a guest afterwards.
          </>
        }
        confirmLabel="Delete my account"
        busyLabel="Deleting…"
        danger
        typeToConfirm="DELETE"
        busy={busy}
        error={dialogError}
        onConfirm={() => void deleteAccount()}
        onCancel={() => setDialog(null)}
      />
      <Toast message={toast} />
    </div>
  );
}

/** The onboarding answers, with a link to change them. */
function WorkProfileCard() {
  const { profile } = useWorkProfile();
  return (
    <section aria-labelledby="acc-work" className="rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {profile && (
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-paper">
              <RoleIcon role={profile.role} className="h-5 w-5" />
            </span>
          )}
          <div>
            <h2 id="acc-work" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
              Your work
            </h2>
            <p className="mt-0.5 text-base font-semibold text-stone-900">
              {profile ? `${ROLES[profile.role].label} · ${SETUPS[profile.setup].label}` : "Not set up yet"}
            </p>
          </div>
        </div>
        <Link
          href="/welcome?next=/account"
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-800 hover:border-stone-500"
        >
          {profile ? "Edit" : "Set up"}
        </Link>
      </div>
      <p className="mt-3 text-sm text-stone-600">
        Shapes your checklists, the flags from your rules, and how replies are written.
      </p>
    </section>
  );
}
