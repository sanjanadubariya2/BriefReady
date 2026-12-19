import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { logDbError, requireUser } from "@/lib/api";
import { exchangeGmailCode, GmailError } from "@/lib/gmail";
import { saveGmail } from "@/lib/integrations";

const STATE_COOKIE = "br_gmail_state";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// GET /api/integrations/gmail/callback?code&state -> keep the tokens on the server only.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const back = (status: string) => {
    const res = NextResponse.redirect(`${url.origin}/account?gmail=${status}#connections`);
    res.cookies.set(STATE_COOKIE, "", { path: "/api/integrations/gmail", maxAge: 0 });
    return res;
  };

  const auth = await requireUser();
  if ("response" in auth) return NextResponse.redirect(`${url.origin}/signin?next=${encodeURIComponent("/account")}`);

  const state = url.searchParams.get("state") ?? "";
  const expected = req.cookies.get(STATE_COOKIE)?.value ?? "";
  if (!state || !expected || !same(state, expected)) return back("error");
  if (url.searchParams.get("error")) return back("cancelled");
  const code = url.searchParams.get("code");
  if (!code || code.length > 1000) return back("error");

  try {
    const grant = await exchangeGmailCode(code, url.origin);
    await saveGmail(auth.ctx.userId, grant);
    return back("connected");
  } catch (err) {
    if (err instanceof GmailError && err.code === "scope_not_granted") return back("scope");
    logDbError("connect gmail", err as { code?: string; name?: string });
    return back("error");
  }
}
