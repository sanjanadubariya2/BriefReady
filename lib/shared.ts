import "server-only";
import { createClient } from "@supabase/supabase-js";
import { fromRow, type BriefEdits, type StoredResult } from "./persist";
import { isValidShareSlug } from "./share";
import { accountsEnabled, SUPABASE_KEY, SUPABASE_URL } from "./supabase/config";
import type { AnalyzeResponse } from "./types";

export type SharedBrief = { result: AnalyzeResponse; edits: BriefEdits; updatedAt: string };

/**
 * Look up a shared brief by slug through the get_shared_brief() database function,
 * which returns only brief content (never user_id or email). Anonymous client, no cookies.
 */
export async function getSharedBrief(slug: string): Promise<SharedBrief | null> {
  if (!accountsEnabled || !isValidShareSlug(slug)) return null;
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.rpc("get_shared_brief", { p_slug: slug });
    if (error) {
      console.error("[briefready] shared brief lookup failed:", error.code ?? "unknown");
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    const { result, edits } = fromRow({
      title: row.title as string,
      original_text: row.original_text as string,
      result: row.result as StoredResult,
      edits: row.edits as BriefEdits,
    });
    return { result, edits, updatedAt: row.updated_at as string };
  } catch {
    return null;
  }
}
