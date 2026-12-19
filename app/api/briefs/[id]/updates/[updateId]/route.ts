import { z } from "zod";
import { errors, isUuid, json, logDbError, readJson, requireUserForWrite } from "@/lib/api";
import { DETAIL_COLUMNS, editsFromResult, fromRow, toInsertRow, type BriefRow, type StoredResult } from "@/lib/persist";
import type { AnalyzeResponse } from "@/lib/types";

const bodySchema = z.object({ action: z.enum(["apply", "dismiss"]) });

// POST /api/briefs/:id/updates/:updateId { action } -> apply a proposed update to the project
// (the email joins the conversation and the review is replaced) or dismiss it.
export async function POST(req: Request, { params }: { params: Promise<{ id: string; updateId: string }> }) {
  const { id, updateId } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id) || !isUuid(updateId)) return errors.notFound();
  const body = await readJson(req, 256);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid();
  const { supabase, userId } = auth.ctx;
  const action = parsed.data.action;

  // Claim it first, so two people can't apply the same update twice.
  const { data: claimed, error: cErr } = await supabase
    .from("project_updates")
    .update({ status: action === "apply" ? "applied" : "dismissed", resolved_at: new Date().toISOString(), resolved_by: userId })
    .eq("id", updateId)
    .eq("brief_id", id)
    .eq("status", "pending")
    .select("id,original_text,result")
    .maybeSingle();
  if (cErr) {
    logDbError("resolve update", cErr);
    return errors.server();
  }
  if (!claimed) return json({ error: "already_resolved", message: "Someone already handled this update." }, 409);
  if (action === "dismiss") return json({ ok: true });

  try {
    const { data: row, error: rErr } = await supabase.from("briefs").select(DETAIL_COLUMNS).eq("id", id).maybeSingle();
    if (rErr || !row) throw rErr ?? new Error("missing");
    const current = fromRow(row as BriefRow);
    const next: AnalyzeResponse = { ...(claimed.result as StoredResult), originalText: claimed.original_text as string };
    const edits = { ...editsFromResult(next), title: current.edits.title };
    const { data: updated, error: uErr } = await supabase
      .from("briefs")
      .update(toInsertRow(next, edits))
      .eq("id", id)
      .select(DETAIL_COLUMNS)
      .single();
    if (uErr || !updated) throw uErr ?? new Error("update");
    return json({ ok: true, brief: updated });
  } catch (err) {
    // Put it back so it can be tried again.
    await supabase.from("project_updates").update({ status: "pending", resolved_at: null, resolved_by: null }).eq("id", updateId);
    logDbError("apply update", err as { code?: string; name?: string });
    return errors.server();
  }
}
