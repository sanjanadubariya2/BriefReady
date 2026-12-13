"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { accountsEnabled } from "@/lib/supabase/config";
import { getBrowserClient } from "@/lib/supabase/client";
import { isProjectType } from "@/lib/persist";
import type { ProjectType } from "@/lib/types";
import { parseWorkProfile, type WorkProfile } from "@/lib/work-profile";

export type AccountUser = {
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
};

export type Profile = { defaultProjectType: ProjectType | null; work: WorkProfile | null };

type AuthState = {
  /** false when Supabase env vars are missing: hide all account UI. */
  enabled: boolean;
  /** true until the first session check finishes. */
  loading: boolean;
  user: AccountUser | null;
  profile: Profile | null;
  /** Merge a change into the loaded profile (after the server accepted it). */
  setProfile: (patch: Partial<Profile>) => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  enabled: false,
  loading: false,
  user: null,
  profile: null,
  setProfile: () => {},
  signOut: async () => {},
});

function toAccountUser(u: User | null | undefined): AccountUser | null {
  if (!u) return null;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  return {
    id: u.id,
    email: u.email ?? null,
    name: str(meta.full_name) ?? str(meta.name),
    avatarUrl: str(meta.avatar_url) ?? str(meta.picture),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(accountsEnabled);
  const [user, setUser] = useState<AccountUser | null>(null);
  // Profile is stored with the user id it belongs to, so a sign-out or user switch never shows a stale one.
  const [profileFor, setProfileFor] = useState<{ userId: string; profile: Profile } | null>(null);

  useEffect(() => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    let alive = true;

    supabase.auth
      .getUser()
      .then(({ data }) => alive && setUser(toAccountUser(data.user)))
      .catch(() => alive && setUser(null))
      .finally(() => alive && setLoading(false));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      setUser((prev) => {
        const next = toAccountUser(session?.user);
        return prev?.id === next?.id && prev?.avatarUrl === next?.avatarUrl ? prev : next;
      });
      setLoading(false);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Load the profile (default project type) once per signed-in user.
  const userId = user?.id ?? null;
  useEffect(() => {
    const supabase = getBrowserClient();
    if (!supabase || !userId) return;
    let alive = true;
    supabase
      .from("profiles")
      .select("default_project_type,work_profile")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        const t = data?.default_project_type;
        setProfileFor({
          userId,
          profile: { defaultProjectType: isProjectType(t) ? t : null, work: parseWorkProfile(data?.work_profile) },
        });
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const signOut = useCallback(async () => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    try {
      await supabase.auth.signOut();
    } finally {
      setUser(null);
    }
  }, []);

  const profile = userId && profileFor?.userId === userId ? profileFor.profile : null;
  const setProfile = useCallback(
    (patch: Partial<Profile>) => {
      if (!userId) return;
      setProfileFor((prev) => ({
        userId,
        profile: { defaultProjectType: null, work: null, ...(prev?.userId === userId ? prev.profile : {}), ...patch },
      }));
    },
    [userId],
  );

  const value = useMemo<AuthState>(
    () => ({ enabled: accountsEnabled, loading, user, profile, setProfile, signOut }),
    [loading, user, profile, setProfile, signOut],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
