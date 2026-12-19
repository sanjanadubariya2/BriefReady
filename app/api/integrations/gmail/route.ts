import { errors, json, logDbError, requireUserForWrite } from "@/lib/api";
import { revokeGmail } from "@/lib/gmail";
import { deleteGmail, getGmail } from "@/lib/integrations";

// DELETE /api/integrations/gmail -> revoke BriefReady's access at Google and forget the tokens.
export async function DELETE() {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  try {
    const row = await getGmail(auth.ctx.userId);
    if (row) await revokeGmail(row.refresh_token ?? row.access_token);
    await deleteGmail(auth.ctx.userId);
    return json({ ok: true });
  } catch (err) {
    logDbError("disconnect gmail", err as { code?: string });
    return errors.server();
  }
}
