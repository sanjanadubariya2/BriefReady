import { json, logDbError, requireUser } from "@/lib/api";
import { inboxAddress } from "@/lib/inbound-email";
import { emailInboxConfigured, getNotion, type IntegrationsStatus } from "@/lib/integrations";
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

  return json({ notion, email: { available: emailAvailable, address }, transcription: transcriptionConfigured() } satisfies IntegrationsStatus);
}
