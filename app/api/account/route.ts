import { z } from "zod";
import { errors, json, logDbError, readJson, requireUser, requireUserForWrite } from "@/lib/api";
import { profilePatchSchema } from "@/lib/persist-schemas";
import { getAdminClient } from "@/lib/supabase/admin";
import { parseWorkProfile } from "@/lib/work-profile";

// GET /api/account -> email + profile.
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, userId, email } = auth.ctx;
  const { data, error } = await supabase
    .from("profiles")
    .select("default_project_type,work_profile,created_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    logDbError("get profile", error);
    return errors.server();
  }
  return json({
    email,
    defaultProjectType: data?.default_project_type ?? null,
    workProfile: parseWorkProfile(data?.work_profile),
    createdAt: data?.created_at ?? null,
  });
}

// PATCH /api/account { default_project_type?, work_profile? }
export async function PATCH(req: Request) {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  const body = await readJson(req, 4096);
  if (!body.ok) return body.response;
  const parsed = profilePatchSchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid();
  const { supabase, userId } = auth.ctx;
  const row: { id: string; default_project_type?: string | null; work_profile?: unknown } = { id: userId };
  if (parsed.data.default_project_type !== undefined) row.default_project_type = parsed.data.default_project_type;
  if (parsed.data.work_profile !== undefined) row.work_profile = parsed.data.work_profile;
  const { error } = await supabase.from("profiles").upsert(row, { onConflict: "id" });
  if (error) {
    logDbError("update profile", error);
    return errors.server();
  }
  return json({ ok: true });
}

const deleteSchema = z.object({ confirm: z.literal("DELETE") });

// DELETE /api/account { confirm: "DELETE" } -> delete all briefs, then the auth user (service role, server only).
export async function DELETE(req: Request) {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  const body = await readJson(req, 1024);
  if (!body.ok) return body.response;
  if (!deleteSchema.safeParse(body.body).success) return errors.invalid("Type DELETE to confirm.");

  const admin = getAdminClient();
  if (!admin) {
    return json({ error: "not_configured", message: "Account deletion isn't configured on this server." }, 503);
  }
  const { supabase, userId } = auth.ctx;

  const { error: delBriefs } = await supabase.from("briefs").delete().eq("user_id", userId);
  if (delBriefs) {
    logDbError("delete briefs for account", delBriefs);
    return errors.server();
  }
  // Cascades to profiles (and any remaining briefs) via foreign keys.
  const { error: delUser } = await admin.auth.admin.deleteUser(userId);
  if (delUser) {
    logDbError("delete auth user", delUser);
    return errors.server();
  }
  try {
    await supabase.auth.signOut({ scope: "local" }); // clear the session cookies
  } catch {
    // the user no longer exists; cookies are cleared client-side too
  }
  return json({ ok: true });
}
