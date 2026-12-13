import { errors, isUuid, json, logDbError, readJson, requireUser, requireUserForWrite } from "@/lib/api";
import { cleanTitle, DETAIL_COLUMNS, toInsertRow, toUpdateRow, type BriefRow } from "@/lib/persist";
import { updateBriefSchema, withinSizeLimit } from "@/lib/persist-schemas";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/briefs/:id -> full brief (RLS: only the owner's row is visible).
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();

  const { data, error } = await auth.ctx.supabase.from("briefs").select(DETAIL_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    logDbError("get brief", error);
    return errors.server();
  }
  if (!data) return errors.notFound();
  return json(data as BriefRow);
}

// PATCH /api/briefs/:id { edits } (autosave), { title } (rename) or { result, edits } (client replied).
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();

  const body = await readJson(req, 520 * 1024);
  if (!body.ok) return body.response;
  const parsed = updateBriefSchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid();

  let patch: Record<string, unknown>;
  if (parsed.data.result && parsed.data.edits) {
    // The client replied: the project keeps its id and gets the new analysis.
    patch = toInsertRow(parsed.data.result, parsed.data.edits);
    if (!withinSizeLimit(parsed.data.result) || !withinSizeLimit(parsed.data.edits)) return errors.tooLarge();
  } else if (parsed.data.edits) {
    patch = toUpdateRow(parsed.data.edits);
    if (!withinSizeLimit(parsed.data.edits)) return errors.tooLarge();
  } else {
    patch = { title: cleanTitle(parsed.data.title ?? "") };
  }

  const { data, error } = await auth.ctx.supabase
    .from("briefs")
    .update(patch)
    .eq("id", id)
    .select("id,title,updated_at")
    .maybeSingle();
  if (error) {
    logDbError("update brief", error);
    return errors.server();
  }
  if (!data) return errors.notFound();
  return json({ id: data.id, title: data.title, updatedAt: data.updated_at });
}

// DELETE /api/briefs/:id
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();

  const { data, error } = await auth.ctx.supabase.from("briefs").delete().eq("id", id).select("id");
  if (error) {
    logDbError("delete brief", error);
    return errors.server();
  }
  if (!data?.length) return errors.notFound();
  return json({ ok: true });
}
