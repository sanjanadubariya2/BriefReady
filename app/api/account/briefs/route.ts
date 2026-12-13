import { errors, json, logDbError, requireUserForWrite } from "@/lib/api";

// DELETE /api/account/briefs -> delete every brief in the account (keeps the account).
export async function DELETE() {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  const { supabase, userId } = auth.ctx;
  const { data, error } = await supabase.from("briefs").delete().eq("user_id", userId).select("id");
  if (error) {
    logDbError("delete all briefs", error);
    return errors.server();
  }
  return json({ deleted: data?.length ?? 0 });
}
