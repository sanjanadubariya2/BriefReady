import "server-only";
import { GmailError, refreshGmail } from "./gmail";
import { getAdminClient } from "./supabase/admin";

export type IntegrationsStatus = {
  notion: { available: boolean; connected: boolean; workspaceName: string | null; parentId: string | null };
  email: { available: boolean; address: string | null };
  gmail: { available: boolean; connected: boolean; email: string | null };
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

// ---------------------------------------------------------------------------
// Gmail (send only)
// ---------------------------------------------------------------------------

export type GmailRow = {
  access_token: string;
  refresh_token: string | null;
  account_email: string | null;
  token_expires_at: string | null;
};

export async function getGmail(userId: string): Promise<GmailRow | null> {
  const admin = getAdminClient();
  if (!admin) return null;
  const { data, error } = await admin
    .from("integrations")
    .select("access_token,refresh_token,account_email,token_expires_at")
    .eq("user_id", userId)
    .eq("provider", "gmail")
    .maybeSingle();
  if (error) throw error;
  return (data as GmailRow | null) ?? null;
}

export async function saveGmail(userId: string, g: { accessToken: string; refreshToken: string; expiresAt: string; scope: string; email: string }) {
  const admin = getAdminClient();
  if (!admin) throw new Error("no_admin");
  const { error } = await admin.from("integrations").upsert(
    {
      user_id: userId,
      provider: "gmail",
      access_token: g.accessToken,
      refresh_token: g.refreshToken,
      token_expires_at: g.expiresAt,
      scope: g.scope,
      account_email: g.email,
      workspace_name: g.email,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,provider" },
  );
  if (error) throw error;
}

export async function deleteGmail(userId: string) {
  const admin = getAdminClient();
  if (!admin) return;
  const { error } = await admin.from("integrations").delete().eq("user_id", userId).eq("provider", "gmail");
  if (error) throw error;
}

/** A usable access token for the user's Gmail, refreshed if it's about to expire. */
export async function gmailAccess(userId: string): Promise<{ token: string; email: string } | null> {
  const row = await getGmail(userId);
  if (!row?.account_email) return null;
  const fresh = row.token_expires_at && new Date(row.token_expires_at).getTime() - Date.now() > 60_000;
  if (fresh) return { token: row.access_token, email: row.account_email };
  if (!row.refresh_token) return null;
  try {
    const next = await refreshGmail(row.refresh_token);
    const admin = getAdminClient()!;
    await admin
      .from("integrations")
      .update({ access_token: next.accessToken, token_expires_at: next.expiresAt, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("provider", "gmail");
    return { token: next.accessToken, email: row.account_email };
  } catch (e) {
    if (e instanceof GmailError && e.code === "revoked") {
      await deleteGmail(userId); // access was removed in Google: show "Connect Gmail" again
      return null;
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Notion pages: one page per project and user, so re-syncing updates it.
// ---------------------------------------------------------------------------

export type NotionPageRow = { page_id: string; parent_id: string; url: string | null; synced_at: string };

export async function getNotionPage(userId: string, briefId: string): Promise<NotionPageRow | null> {
  const admin = getAdminClient();
  if (!admin) return null;
  const { data, error } = await admin
    .from("notion_pages")
    .select("page_id,parent_id,url,synced_at")
    .eq("user_id", userId)
    .eq("brief_id", briefId)
    .maybeSingle();
  if (error) throw error;
  return (data as NotionPageRow | null) ?? null;
}

export async function saveNotionPage(userId: string, briefId: string, page: { page_id: string; parent_id: string; url: string | null }) {
  const admin = getAdminClient();
  if (!admin) throw new Error("no_admin");
  const { error } = await admin
    .from("notion_pages")
    .upsert({ user_id: userId, brief_id: briefId, ...page, synced_at: new Date().toISOString() }, { onConflict: "brief_id,user_id" });
  if (error) throw error;
}
