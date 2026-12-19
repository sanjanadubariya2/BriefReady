import "server-only";

// Gmail, connected with OAuth for sending only (scope gmail.send). BriefReady can send the
// replies a user approves; it can't read, search or delete anything in their mailbox.
// Docs: https://developers.google.com/identity/protocols/oauth2/web-server

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const TIMEOUT_MS = 15_000;

export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const SCOPES = ["openid", "email", GMAIL_SEND_SCOPE];

export function gmailConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** Must match an Authorized redirect URI on the Google OAuth client. */
export function gmailRedirectUri(origin: string): string {
  return process.env.GOOGLE_REDIRECT_URI || `${origin}/api/integrations/gmail/callback`;
}

export function gmailAuthorizeUrl(origin: string, state: string, loginHint?: string | null): string {
  const u = new URL(AUTH_URL);
  u.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID ?? "");
  u.searchParams.set("redirect_uri", gmailRedirectUri(origin));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES.join(" "));
  u.searchParams.set("access_type", "offline"); // a refresh token, so sending works later
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("state", state);
  if (loginHint) u.searchParams.set("login_hint", loginHint);
  return u.toString();
}

export class GmailError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(`gmail ${status} ${code}`);
    this.name = "GmailError";
  }
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  id_token?: string;
  error?: string;
};

async function tokenCall(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !data.access_token) throw new GmailError(res.status === 200 ? 502 : res.status, data.error ?? "token_failed");
  return data;
}

/** The verified address in the ID token, which came straight from Google over TLS. */
function emailFromIdToken(idToken: string | undefined): string | null {
  try {
    const payload = JSON.parse(Buffer.from((idToken ?? "").split(".")[1] ?? "", "base64url").toString("utf8")) as {
      email?: string;
      email_verified?: boolean;
    };
    return payload.email && payload.email_verified !== false ? payload.email.toLowerCase() : null;
  } catch {
    return null;
  }
}

export type GmailGrant = { accessToken: string; refreshToken: string; expiresAt: string; scope: string; email: string };

export async function exchangeGmailCode(code: string, origin: string): Promise<GmailGrant> {
  const data = await tokenCall({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    redirect_uri: gmailRedirectUri(origin),
    grant_type: "authorization_code",
  });
  const scope = data.scope ?? "";
  // Google lets people untick permissions; without send there's nothing to connect.
  if (!scope.split(" ").includes(GMAIL_SEND_SCOPE)) {
    await revokeGmail(data.access_token!);
    throw new GmailError(403, "scope_not_granted");
  }
  const email = emailFromIdToken(data.id_token);
  if (!data.refresh_token || !email) {
    await revokeGmail(data.access_token!);
    throw new GmailError(400, data.refresh_token ? "no_email" : "no_refresh_token");
  }
  return {
    accessToken: data.access_token!,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + (data.expires_in ?? 3600) * 1000).toISOString(),
    scope,
    email,
  };
}

export async function refreshGmail(refreshToken: string): Promise<{ accessToken: string; expiresAt: string }> {
  try {
    const data = await tokenCall({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      grant_type: "refresh_token",
    });
    return { accessToken: data.access_token!, expiresAt: new Date(Date.now() + (data.expires_in ?? 3600) * 1000).toISOString() };
  } catch (e) {
    // invalid_grant: the user removed access in their Google account.
    if (e instanceof GmailError && e.code === "invalid_grant") throw new GmailError(401, "revoked");
    throw e;
  }
}

/** Send one message (RFC 5322, base64url). Returns Gmail's message id. */
export async function sendGmail(accessToken: string, raw: string): Promise<{ id: string; threadId: string | null }> {
  const res = await fetch(SEND_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; threadId?: string; error?: { status?: string } };
  if (!res.ok || !data.id) throw new GmailError(res.status, data.error?.status ?? "send_failed");
  return { id: data.id, threadId: data.threadId ?? null };
}

/** Revoke access at Google (refresh token revokes the whole grant). Never throws. */
export async function revokeGmail(token: string): Promise<void> {
  await fetch(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {});
}
