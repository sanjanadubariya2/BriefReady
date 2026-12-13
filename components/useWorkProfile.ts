"use client";

// The work profile from onboarding, wherever it lives:
//   signed in -> the account (profiles.work_profile), loaded by AuthProvider;
//   guest     -> this browser only (localStorage). Nothing about the guest is sent
//                anywhere except with an analysis request, and it is not stored there.
// When a guest who answered the questions signs in, their answers move to the account.
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { parseWorkProfile, type WorkProfile } from "@/lib/work-profile";
import { useAuth } from "./AuthProvider";

const KEY = "briefready.work-profile";
const EVENT = "briefready:work-profile";

function readLocal(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

function writeLocal(p: WorkProfile | null) {
  try {
    if (p) window.localStorage.setItem(KEY, JSON.stringify(p));
    else window.localStorage.removeItem(KEY);
  } catch {
    // private mode or storage full: the profile just won't persist on this device
  }
  window.dispatchEvent(new Event(EVENT));
}

async function saveRemote(p: WorkProfile | null): Promise<boolean> {
  try {
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ work_profile: p }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type WorkProfileState = {
  profile: WorkProfile | null;
  /** false while a signed-in user's profile is still loading. */
  ready: boolean;
  signedIn: boolean;
  save: (p: WorkProfile | null) => Promise<boolean>;
};

export function useWorkProfile(): WorkProfileState {
  const { enabled, loading, user, profile: account, setProfile } = useAuth();
  const raw = useSyncExternalStore(subscribe, readLocal, () => null);
  const local = raw ? parseWorkProfile(safeJson(raw)) : null;

  const signedIn = enabled && !!user;
  const accountLoaded = signedIn && account !== null;
  const ready = !loading && (!signedIn || accountLoaded);
  const profile = signedIn ? (account?.work ?? (accountLoaded ? local : null)) : local;

  // A guest's answers follow them into their new account.
  const needsUpload = accountLoaded && !account?.work && !!local;
  useEffect(() => {
    if (!needsUpload || !local) return;
    let alive = true;
    void saveRemote(local).then((ok) => {
      if (ok && alive) setProfile({ work: local });
    });
    return () => {
      alive = false;
    };
    // local is derived from raw; depend on the string so this runs once per change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsUpload, raw, setProfile]);

  const save = useCallback(
    async (p: WorkProfile | null) => {
      writeLocal(p);
      if (!signedIn) return true;
      const ok = await saveRemote(p);
      if (ok) setProfile({ work: p });
      return ok;
    },
    [signedIn, setProfile],
  );

  return { profile, ready, signedIn, save };
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
