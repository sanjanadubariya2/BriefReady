import { z } from "zod";
import { errors, json, logDbError, readJson, requireUserForWrite } from "@/lib/api";
import { deleteNotion, setNotionParent } from "@/lib/integrations";

const patchSchema = z.object({ parentId: z.string().regex(/^[0-9a-f]{32}$/).nullable() });

// PATCH /api/integrations/notion { parentId } -> the Notion page new projects go under.
export async function PATCH(req: Request) {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  const body = await readJson(req, 1024);
  if (!body.ok) return body.response;
  const parsed = patchSchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid();
  try {
    await setNotionParent(auth.ctx.userId, parsed.data.parentId);
    return json({ ok: true });
  } catch (err) {
    logDbError("set notion page", err as { code?: string });
    return errors.server();
  }
}

// DELETE /api/integrations/notion -> forget the token. (People can also remove access in Notion.)
export async function DELETE() {
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  try {
    await deleteNotion(auth.ctx.userId);
    return json({ ok: true });
  } catch (err) {
    logDbError("disconnect notion", err as { code?: string });
    return errors.server();
  }
}
