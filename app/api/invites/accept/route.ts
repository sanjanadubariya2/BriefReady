import { z } from "zod";
import { json, logDbError, readJson, requireUserForWrite } from "@/lib/api";
import { INVITE_TOKEN, inviteErrorMessage } from "@/lib/team";

const bodySchema = z.object({ token: z.string().regex(INVITE_TOKEN) });

// POST /api/invites/accept { token } -> join the project. The database checks the token,
// its expiry and that the signed-in email matches the invited email.
export async function POST(req: Request) {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  const body = await readJson(req, 1024);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.body);
  if (!parsed.success) return json({ error: "invalid_invite", message: inviteErrorMessage("P0002").message }, 404);

  const { supabase, userId, email } = auth.ctx;
  const { data, error } = await supabase.rpc("accept_project_invite", { p_token: parsed.data.token });
  if (error || typeof data !== "string") {
    const known = ["P0002", "P0003", "P0004", "28000"].includes(error?.code ?? "");
    if (!known) logDbError("accept invite", error);
    const m = inviteErrorMessage(error?.code);
    return json({ error: "invite_failed", message: m.message }, m.status);
  }

  // Say so on the project timeline, once (ignore failures: joining already worked).
  const { data: brief } = await supabase.from("briefs").select("user_id").eq("id", data).maybeSingle();
  if (!brief || brief.user_id === userId) return json({ briefId: data });
  const { data: existing } = await supabase
    .from("project_notes")
    .select("id")
    .eq("brief_id", data)
    .eq("author_id", userId)
    .eq("kind", "note")
    .eq("body", "Joined the project.")
    .limit(1);
  if (!existing?.length) {
    await supabase.from("project_notes").insert({ brief_id: data, author_id: userId, author_name: email, kind: "note", body: "Joined the project." });
  }
  return json({ briefId: data });
}
