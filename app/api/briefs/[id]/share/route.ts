import { z } from "zod";
import { errors, isUuid, json, logDbError, readJson, requireUserForWrite } from "@/lib/api";
import { generateShareSlug } from "@/lib/share";

const bodySchema = z.object({ enabled: z.boolean() });

// POST /api/briefs/:id/share { enabled } -> turn the read-only link on (new random slug) or off (revoked).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const body = await readJson(req, 1024);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid();
  const { supabase } = auth.ctx;

  if (!parsed.data.enabled) {
    const { data, error } = await supabase.from("briefs").update({ share_slug: null }).eq("id", id).select("id");
    if (error) {
      logDbError("revoke share", error);
      return errors.server();
    }
    if (!data?.length) return errors.notFound();
    return json({ slug: null });
  }

  // Keep an existing link; otherwise create one (retry on the astronomically unlikely collision).
  const { data: cur, error: curErr } = await supabase.from("briefs").select("share_slug").eq("id", id).maybeSingle();
  if (curErr) {
    logDbError("read share", curErr);
    return errors.server();
  }
  if (!cur) return errors.notFound();
  if (cur.share_slug) return json({ slug: cur.share_slug });

  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = generateShareSlug();
    const { data, error } = await supabase.from("briefs").update({ share_slug: slug }).eq("id", id).select("share_slug");
    if (!error && data?.length) return json({ slug: data[0].share_slug });
    if (error && error.code !== "23505") {
      logDbError("create share", error);
      return errors.server();
    }
    if (!error) return errors.notFound();
  }
  return errors.server();
}
