import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./config";

// Service-role client: bypasses RLS. Server-only. Used for exactly three things:
// deleting an auth user (account deletion), the inbound email webhook (no user session),
// and reading or writing Notion tokens (the integrations table has no client access).
// Every use is scoped to a user id the server has already verified. Never import this from client code.
export function getAdminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !key) return null;
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
