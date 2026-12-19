import { errors, isUuid, json, logDbError, requireUser } from "@/lib/api";

// GET /api/briefs/:id/updates -> the newest proposed update waiting for approval, if any.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const { supabase } = auth.ctx;

  const { data, error } = await supabase
    .from("project_updates")
    .select("id,note_id,original_text,result,created_at")
    .eq("brief_id", id)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logDbError("read update", error);
    return errors.server();
  }
  if (!data) return json({ update: null });

  let from: string | null = null;
  let subject: string | null = null;
  if (data.note_id) {
    const { data: note } = await supabase.from("project_notes").select("meta").eq("id", data.note_id).maybeSingle();
    const meta = (note?.meta ?? {}) as { from?: string; subject?: string };
    from = meta.from ?? null;
    subject = meta.subject ?? null;
  }
  return json({
    update: {
      id: data.id,
      createdAt: data.created_at,
      from,
      subject,
      result: { ...(data.result as object), originalText: data.original_text },
    },
  });
}
