import { errors, json, logDbError, requireUser } from "@/lib/api";
import { deleteNotion, getNotion } from "@/lib/integrations";
import { listPages, NotionError } from "@/lib/notion-api";

// GET /api/integrations/notion/pages -> pages the user shared with BriefReady.
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  try {
    const row = await getNotion(auth.ctx.userId);
    if (!row) return json({ error: "notion_not_connected", message: "Connect Notion first." }, 409);
    return json({ pages: await listPages(row.access_token) });
  } catch (err) {
    if (err instanceof NotionError && err.status === 401) {
      await deleteNotion(auth.ctx.userId).catch(() => {});
      return json({ error: "notion_not_connected", message: "Notion access was removed. Connect it again." }, 409);
    }
    logDbError("notion pages", err as { code?: string; name?: string });
    return errors.server();
  }
}
