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

/** Create a page for the project under `parentId`, sending blocks in batches of 100. */
export async function createProjectPage(token: string, parentId: string, project: NotionProject): Promise<{ id: string; url: string }> {
  const [first = [], ...rest] = batches(buildNotionBlocks(project));
  const page = await call<{ id: string; url: string }>("/pages", {
    method: "POST",
    token,
    body: {
      parent: { page_id: parentId },
      icon: { type: "emoji", emoji: "📋" },
      properties: { title: { title: [{ type: "text", text: { content: notionTitle(project) } }] } },
      children: first,
    },
  });
  for (const children of rest) {
    await call(`/blocks/${page.id}/children`, { method: "PATCH", token, body: { children } });
  }
  return { id: page.id, url: page.url };
}
