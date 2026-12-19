import "server-only";
import { batches, buildNotionBlocks, compactId, notionTitle, pageTitle, type NotionProject } from "./notion";

// Notion's public OAuth integration. Docs: https://developers.notion.com/docs/authorization
const API = "https://api.notion.com/v1";
const VERSION = "2022-06-28";
const TIMEOUT_MS = 15_000;

export function notionConfigured(): boolean {
  return Boolean(process.env.NOTION_CLIENT_ID && process.env.NOTION_CLIENT_SECRET);
}

/** Where Notion sends people back. Must match the redirect URI saved in the Notion integration. */
export function notionRedirectUri(origin: string): string {
  return process.env.NOTION_REDIRECT_URI || `${origin}/api/integrations/notion/callback`;
}

export function notionAuthorizeUrl(origin: string, state: string): string {
  const u = new URL(`${API}/oauth/authorize`);
  u.searchParams.set("client_id", process.env.NOTION_CLIENT_ID ?? "");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("owner", "user");
  u.searchParams.set("redirect_uri", notionRedirectUri(origin));
  u.searchParams.set("state", state);
  return u.toString();
}

export class NotionError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(`notion ${status} ${code}`);
    this.name = "NotionError";
  }
}

async function call<T>(path: string, init: { method: string; token?: string; body?: unknown; basic?: string }): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init.method,
    headers: {
      "Content-Type": "application/json",
      "Notion-Version": VERSION,
      Authorization: init.basic ? `Basic ${init.basic}` : `Bearer ${init.token}`,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { code?: string } & T;
  if (!res.ok) throw new NotionError(res.status, data.code ?? "unknown");
  return data;
}

export type NotionToken = { access_token: string; workspace_name: string | null; workspace_id: string | null };

export async function exchangeCode(code: string, origin: string): Promise<NotionToken> {
  const basic = Buffer.from(`${process.env.NOTION_CLIENT_ID}:${process.env.NOTION_CLIENT_SECRET}`).toString("base64");
  const data = await call<NotionToken>("/oauth/token", {
    method: "POST",
    basic,
    body: { grant_type: "authorization_code", code, redirect_uri: notionRedirectUri(origin) },
  });
  return { access_token: data.access_token, workspace_name: data.workspace_name ?? null, workspace_id: data.workspace_id ?? null };
}

/** Pages the user shared with BriefReady when connecting. New pages go under one of these. */
export async function listPages(token: string): Promise<{ id: string; title: string }[]> {
  type Page = { id: string; object: string; archived?: boolean; in_trash?: boolean; properties?: Record<string, { type?: string; title?: { plain_text?: string }[] }> };
  const data = await call<{ results: Page[] }>("/search", {
    method: "POST",
    token,
    body: { filter: { property: "object", value: "page" }, page_size: 50, sort: { direction: "descending", timestamp: "last_edited_time" } },
  });
  return data.results
    .filter((p) => p.object === "page" && !p.archived && !p.in_trash)
    .map((p) => ({ id: compactId(p.id), title: pageTitle(p) }));
}

type Block = Record<string, unknown>;

/**
 * BriefReady's content sits inside one container block (an original synced block, which
 * shows its children inline). Re-syncing deletes that one block and writes a new one, so the
 * page keeps its link, and anything people add below it in Notion is left alone.
 */
const container = (children: Block[]): Block => ({ object: "block", type: "synced_block", synced_block: { synced_from: null, children } });

async function writeContent(token: string, pageId: string, blocks: Block[]): Promise<void> {
  const [first = [], ...rest] = batches(blocks);
  const res = await call<{ results: { id: string; type?: string }[] }>(`/blocks/${pageId}/children`, {
    method: "PATCH",
    token,
    body: { children: [container(first)] },
  });
  // Appended at the end: the last synced block in the response is ours.
  const containerId = [...res.results].reverse().find((b) => b.type === "synced_block")?.id;
  if (!containerId) throw new NotionError(502, "no_container");
  for (const children of rest) {
    await call(`/blocks/${containerId}/children`, { method: "PATCH", token, body: { children } });
  }
}

async function archivePage(token: string, pageId: string): Promise<void> {
  await call(`/pages/${pageId}`, { method: "PATCH", token, body: { archived: true } }).catch(() => {});
}

type ExistingPage = { pageId: string; parentId: string };
export type SyncResult = { id: string; url: string; updated: boolean };

/**
 * Create or update the project's page under `parentId`. One page per project: re-syncing
 * replaces the content of the same page. Choosing a different destination moves it (the old
 * page goes to Notion's trash), so there is never a duplicate.
 */
export async function syncProjectPage(token: string, parentId: string, project: NotionProject, existing: ExistingPage | null): Promise<SyncResult> {
  const blocks = buildNotionBlocks(project) as Block[];
  const title = { title: { title: [{ type: "text", text: { content: notionTitle(project) } }] } };

  if (existing && compactId(existing.parentId) !== compactId(parentId)) {
    await archivePage(token, existing.pageId);
  } else if (existing) {
    type Page = { id: string; url: string; archived?: boolean; in_trash?: boolean };
    const page = await call<Page>(`/pages/${existing.pageId}`, { method: "GET", token }).catch((e: unknown) => {
      if (e instanceof NotionError && (e.status === 404 || e.status === 400 || e.status === 403)) return null; // deleted or unshared
      throw e;
    });
    if (page && !page.archived && !page.in_trash) {
      type Child = { id: string; type: string; synced_block?: { synced_from: unknown } };
      const kids = await call<{ results: Child[] }>(`/blocks/${page.id}/children?page_size=100`, { method: "GET", token });
      const ours = kids.results.filter((b) => b.type === "synced_block" && !b.synced_block?.synced_from);
      if (ours.length) {
        await call(`/pages/${page.id}`, { method: "PATCH", token, body: { properties: title } });
        for (const b of ours) await call(`/blocks/${b.id}`, { method: "DELETE", token });
        await writeContent(token, page.id, blocks);
        return { id: page.id, url: page.url, updated: true };
      }
      // A page from before syncing existed: replace it rather than leave two.
      await archivePage(token, page.id);
    }
  }

  const page = await call<{ id: string; url: string }>("/pages", {
    method: "POST",
    token,
    body: { parent: { page_id: parentId }, icon: { type: "emoji", emoji: "📋" }, properties: title },
  });
  try {
    await writeContent(token, page.id, blocks);
  } catch (e) {
    await archivePage(token, page.id); // don't leave an empty page behind
    throw e;
  }
  return { id: page.id, url: page.url, updated: false };
}
