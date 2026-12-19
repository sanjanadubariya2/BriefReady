import { z } from "zod";
import { errors, isUuid, json, logDbError, readJson, requireUserForWrite } from "@/lib/api";
import { deleteNotion, getNotion } from "@/lib/integrations";
import { createProjectPage, NotionError } from "@/lib/notion-api";
import { NOTE_COLUMNS, type ProjectNote } from "@/lib/notes";
import { DETAIL_COLUMNS, fromRow, type BriefRow } from "@/lib/persist";
import { checkLimit } from "@/lib/ratelimit";

export const maxDuration = 30;

const bodySchema = z.object({ parentId: z.string().regex(/^[0-9a-f]{32}$/).optional() });

// POST /api/briefs/:id/notion { parentId? } -> create a Notion page with the brief, questions,
// conversation and team notes, under the chosen page (or the saved default).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const body = await readJson(req, 1024);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid();
  const { supabase, userId, email } = auth.ctx;

  const limit = await checkLimit("notion", userId, 10, 60);
  if (!limit.ok) return errors.rateLimited(limit.retryAfter);

  try {
    const row = await getNotion(userId);
    if (!row) return json({ error: "notion_not_connected", message: "Connect Notion in your account first." }, 409);
    const parentId = parsed.data.parentId ?? row.default_parent_id;
    if (!parentId) return json({ error: "notion_no_page", message: "Choose a Notion page to put projects under." }, 409);

    // RLS: owners and members can read the project and its notes.
    const [{ data: brief, error: bErr }, { data: notes, error: nErr }] = await Promise.all([
      supabase.from("briefs").select(DETAIL_COLUMNS).eq("id", id).maybeSingle(),
      supabase.from("project_notes").select(NOTE_COLUMNS).eq("brief_id", id).order("created_at").limit(200),
    ]);
    if (bErr || nErr) throw bErr ?? nErr;
    if (!brief) return errors.notFound();

    const { result, edits } = fromRow(brief as BriefRow);
    const origin = new URL(req.url).origin;
    const page = await createProjectPage(row.access_token, parentId, {
      result,
      edits,
      notes: (notes ?? []) as ProjectNote[],
      url: `${origin}/briefs/${id}`,
    });
    await supabase.from("project_notes").insert({
      brief_id: id,
      author_id: userId,
      author_name: email,
      kind: "export",
      body: "Sent the project to Notion.",
      meta: { url: page.url },
    });
    return json({ url: page.url });
  } catch (err) {
    if (err instanceof NotionError) {
      if (err.status === 401) {
        await deleteNotion(userId).catch(() => {});
        return json({ error: "notion_not_connected", message: "Notion access was removed. Connect it again." }, 409);
      }
      if (err.status === 404 || err.code === "object_not_found") {
        return json({ error: "notion_no_page", message: "That Notion page isn't shared with BriefReady any more. Pick another." }, 409);
      }
    }
    logDbError("export to notion", err as { code?: string; name?: string });
    return errors.server();
  }
}
