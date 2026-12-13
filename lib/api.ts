import "server-only";
import { checkSaveRateLimit } from "./ratelimit";
import { accountsEnabled } from "./supabase/config";
import { getAuthedContext, type AuthedContext } from "./supabase/server";

// Shared helpers for the account / history route handlers.
// Never log request bodies or brief contents: only error names and codes.

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export const errors = {
  disabled: () => json({ error: "accounts_disabled" }, 404),
  unauthorized: () => json({ error: "unauthorized", message: "Sign in to continue." }, 401),
  invalid: (message = "Invalid request.") => json({ error: "invalid_input", message }, 400),
  tooLarge: () => json({ error: "too_large", message: "This brief is too large to save." }, 413),
  notFound: () => json({ error: "not_found", message: "Brief not found." }, 404),
  rateLimited: (retryAfter: number) =>
    json({ error: "rate_limited", retryAfter }, 429, { "Retry-After": String(retryAfter) }),
  server: () => json({ error: "server_error", message: "Something went wrong. Please try again." }, 500),
};

/** Resolve the signed-in user, or a ready-made error response. */
export async function requireUser(): Promise<{ ctx: AuthedContext } | { response: Response }> {
  if (!accountsEnabled) return { response: errors.disabled() };
  const ctx = await getAuthedContext();
  if (!ctx) return { response: errors.unauthorized() };
  return { ctx };
}

/** requireUser + the save/autosave rate limit. */
export async function requireUserForWrite(): Promise<{ ctx: AuthedContext } | { response: Response }> {
  const r = await requireUser();
  if ("response" in r) return r;
  const verdict = await checkSaveRateLimit(r.ctx.userId);
  if (!verdict.ok) return { response: errors.rateLimited(verdict.retryAfter) };
  return r;
}

/** Read a JSON body with a hard byte cap (before parsing). */
export async function readJson(req: Request, maxBytes = 600 * 1024): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return { ok: false, response: errors.tooLarge() };
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, response: errors.invalid() };
  }
  if (new TextEncoder().encode(text).length > maxBytes) return { ok: false, response: errors.tooLarge() };
  try {
    return { ok: true, body: text ? JSON.parse(text) : {} };
  } catch {
    return { ok: false, response: errors.invalid("Send valid JSON.") };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID.test(v);

export function logDbError(where: string, err: { code?: string; name?: string } | null | undefined) {
  console.error(`[briefready] ${where} failed:`, err?.code ?? err?.name ?? "unknown");
}
