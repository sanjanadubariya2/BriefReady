import { errors, isUuid, json, logDbError, requireUserForWrite } from "@/lib/api";
import { MAX_TITLE_CHARS } from "@/lib/persist";

// POST /api/briefs/:id/duplicate -> a private copy (never copies the share link).
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const { supabase } = auth.ctx;

  const { data: src, error } = await supabase
    .from("briefs")
    .select("title,project_type,engine,original_text,result,edits,confirmed_count,unclear_count,missing_count")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    logDbError("read brief for duplicate", error);
    return errors.server();
  }
  if (!src) return errors.notFound();

  const title = `Copy of ${src.title}`.slice(0, MAX_TITLE_CHARS);
  const { data, error: insErr } = await supabase
    .from("briefs")
    .insert({ ...src, title, edits: { ...(src.edits as object), title } })
    .select("id")
    .single();
  if (insErr || !data) {
    logDbError("duplicate brief", insErr);
    return errors.server();
  }
  return json({ id: data.id }, 201);
}
