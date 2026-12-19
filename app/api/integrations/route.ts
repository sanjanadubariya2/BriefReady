import { json, logDbError, requireUser } from "@/lib/api";
import { inboxAddress } from "@/lib/inbound-email";
import { gmailConfigured } from "@/lib/gmail";
import { emailInboxConfigured, getGmail, getNotion, type IntegrationsStatus } from "@/lib/integrations";
import { notionConfigured } from "@/lib/notion-api";
import { getAdminClient } from "@/lib/supabase/admin";
import { transcriptionConfigured } from "@/lib/transcribe";

// GET /api/integrations -> what's connected for the signed-in user.
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, userId } = auth.ctx;

  const notionAvailable = notionConfigured() && getAdminClient() !== null;
  let notion: IntegrationsStatus["notion"] = { available: notionAvailable, connected: false, workspaceName: null, parentId: null };
  try {
    const row = notionAvailable ? await getNotion(userId) : null;
    if (row) notion = { available: true, connected: true, workspaceName: row.workspace_name, parentId: row.default_parent_id };
  } catch (err) {
    logDbError("read notion", err as { code?: string });
  }

  let address: string | null = null;
  const emailAvailable = emailInboxConfigured();
  if (emailAvailable) {
    const { data } = await supabase.from("profiles").select("inbox_token").eq("id", userId).maybeSingle();
    if (data?.inbox_token) address = inboxAddress(process.env.INBOUND_EMAIL_ADDRESS!, data.inbox_token);
  }

  const gmailAvailable = gmailConfigured() && getAdminClient() !== null;
  let gmail: IntegrationsStatus["gmail"] = { available: gmailAvailable, connected: false, email: null };
  try {
    const row = gmailAvailable ? await getGmail(userId) : null;
    if (row?.account_email) gmail = { available: true, connected: true, email: row.account_email };
  } catch (err) {
    logDbError("read gmail", err as { code?: string });
  }

  return json({ notion, email: { available: emailAvailable, address }, gmail, transcription: transcriptionConfigured() } satisfies IntegrationsStatus);
}
