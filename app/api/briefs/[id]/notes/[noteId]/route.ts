import { errors, isUuid, json, logDbError, requireUserForWrite } from "@/lib/api";

// DELETE /api/briefs/:id/notes/:noteId -> authors delete their own notes; the owner can delete any.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; noteId: string }> }) {
  const { id, noteId } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id) || !isUuid(noteId)) return errors.notFound();
  const { data, error } = await auth.ctx.supabase
    .from("project_notes")
    .delete()
    .eq("id", noteId)
    .eq("brief_id", id)
    .select("id");
  if (error) {
    logDbError("delete note", error);
    return errors.server();
  }
  if (!data?.length) return errors.notFound();
  return json({ ok: true });
}
