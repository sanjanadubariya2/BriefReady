import "server-only";
import { getAdminClient } from "./supabase/admin";

export type IntegrationsStatus = {
  notion: { available: boolean; connected: boolean; workspaceName: string | null; parentId: string | null };
  email: { available: boolean; address: string | null };
  transcription: boolean;
};

export function emailInboxConfigured(): boolean {
  // Either a shared secret (Postmark or a generic JSON sender) or a signed Resend webhook.
  const resend = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_WEBHOOK_SECRET);
  return Boolean(process.env.INBOUND_EMAIL_ADDRESS && (process.env.INBOUND_EMAIL_SECRET || resend) && getAdminClient());
}

// Server-side access to the integrations table (tokens never reach the browser).
// Every call is scoped to the signed-in user's id, which the caller has already verified.

export type NotionRow = {
  access_token: string;
  workspace_name: string | null;
  default_parent_id: string | null;
};

export async function getNotion(userId: string): Promise<NotionRow | null> {
  const admin = getAdminClient();
  if (!admin) return null;
  const { data, error } = await admin
    .from("integrations")
    .select("access_token,workspace_name,default_parent_id")
    .eq("user_id", userId)
    .eq("provider", "notion")
    .maybeSingle();
  if (error) throw error;
  return (data as NotionRow | null) ?? null;
}

export async function saveNotion(userId: string, row: { access_token: string; workspace_name: string | null; workspace_id: string | null }) {
  const admin = getAdminClient();
  if (!admin) throw new Error("no_admin");
  const { error } = await admin.from("integrations").upsert(
    { user_id: userId, provider: "notion", ...row, default_parent_id: null, updated_at: new Date().toISOString() },
    { onConflict: "user_id,provider" },
  );
  if (error) throw error;
}

export async function setNotionParent(userId: string, parentId: string | null) {
  const admin = getAdminClient();
  if (!admin) throw new Error("no_admin");
  const { error } = await admin
    .from("integrations")
    .update({ default_parent_id: parentId, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("provider", "notion");
  if (error) throw error;
}

export async function deleteNotion(userId: string) {
  const admin = getAdminClient();
  if (!admin) return;
  const { error } = await admin.from("integrations").delete().eq("user_id", userId).eq("provider", "notion");
  if (error) throw error;
}
