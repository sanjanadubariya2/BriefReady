"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useAuth } from "./AuthProvider";

const itemClass =
  "block w-full rounded-lg px-3 py-2 text-left text-sm text-stone-800 hover:bg-stone-100 focus:bg-stone-100 focus:outline-none";

/** "Sign in" link or avatar menu. Renders nothing when accounts are disabled. */
export function AccountMenu() {
  const { enabled, loading, user, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    // Focus the first item when the menu opens.
    wrap.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!enabled) return null;
  if (loading) return <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-stone-200" aria-hidden="true" />;

  if (!user) {
    if (pathname === "/signin") return null;
    const next = pathname && pathname !== "/signin" ? pathname : "/";
    return (
      <Link
        href={`/signin?next=${encodeURIComponent(next)}`}
        className="shrink-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        Sign in
      </Link>
    );
  }

  const label = user.name ?? user.email ?? "Account";
  const initial = (user.name ?? user.email ?? "?").trim().charAt(0).toUpperCase();

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const items = [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${label}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-forest text-sm font-semibold text-white ring-offset-2 hover:ring-2 hover:ring-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote avatar, tiny, no optimisation needed
          <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        ) : (
          <span aria-hidden="true">{initial}</span>
        )}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          onKeyDown={onMenuKey}
          className="absolute right-0 z-40 mt-2 w-56 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-lg"
        >
          <p className="truncate px-3 py-2 text-xs text-stone-500" title={user.email ?? undefined}>
            Signed in as <span className="font-medium text-stone-700">{user.email ?? label}</span>
          </p>
          <div className="my-1 border-t border-stone-100" />
          <Link role="menuitem" href="/history" onClick={() => setOpen(false)} className={itemClass}>
            Projects
          </Link>
          <Link role="menuitem" href="/account" onClick={() => setOpen(false)} className={itemClass}>
            Account
          </Link>
          <button
            role="menuitem"
            type="button"
            className={itemClass}
            onClick={async () => {
              setOpen(false);
              await signOut();
              router.push("/");
              router.refresh();
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
