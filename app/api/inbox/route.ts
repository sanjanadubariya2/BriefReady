import { randomBytes } from "node:crypto";
import { errors, json, logDbError, requireUserForWrite } from "@/lib/api";
import { inboxAddress } from "@/lib/inbound-email";
import { emailInboxConfigured } from "@/lib/integrations";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const newToken = () => Array.from(randomBytes(16), (b) => ALPHABET[b % 36]).join("");

// POST /api/inbox -> create (or replace) the user's private forwarding address.
// Replacing it stops the old address working at once.
export async function POST() {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!emailInboxConfigured()) return json({ error: "unavailable", message: "Email forwarding isn't set up on this server." }, 404);
  const token = newToken();
  const { error } = await auth.ctx.supabase.from("profiles").update({ inbox_token: token }).eq("id", auth.ctx.userId);
  if (error) {
    logDbError("create inbox", error);
    return errors.server();
  }
  return json({ address: inboxAddress(process.env.INBOUND_EMAIL_ADDRESS!, token) });
}

// DELETE /api/inbox -> turn the forwarding address off.
export async function DELETE() {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  const { error } = await auth.ctx.supabase.from("profiles").update({ inbox_token: null }).eq("id", auth.ctx.userId);
  if (error) {
    logDbError("delete inbox", error);
    return errors.server();
  }
  return json({ ok: true });
}
