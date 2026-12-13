import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { accountsEnabled, SUPABASE_KEY, SUPABASE_URL } from "./config";

/** Server Supabase client bound to the request cookies (RLS applies as the signed-in user). */
export async function createServerSupabase(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: cookies are read-only there; proxy.ts refreshes them.
        }
      },
    },
  });
}

export type AuthedContext = { supabase: SupabaseClient; userId: string; email: string | null };

/**
 * The signed-in user for a route handler, or null if accounts are disabled,
 * the visitor is signed out, or Supabase can't be reached.
 */
export async function getAuthedContext(): Promise<AuthedContext | null> {
  if (!accountsEnabled) return null;
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.getClaims();
    const sub = data?.claims?.sub;
    if (error || !sub) return null;
    const email = typeof data.claims.email === "string" ? data.claims.email : null;
    return { supabase, userId: sub, email };
  } catch {
    return null;
  }
}
