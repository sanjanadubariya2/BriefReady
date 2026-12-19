import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { logDbError, requireUser } from "@/lib/api";
import { saveNotion } from "@/lib/integrations";
import { exchangeCode } from "@/lib/notion-api";

const STATE_COOKIE = "br_notion_state";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// GET /api/integrations/notion/callback?code&state -> store the token (server-side only).
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const back = (status: string) => {
    const res = NextResponse.redirect(`${url.origin}/account?notion=${status}#connections`);
    res.cookies.set(STATE_COOKIE, "", { path: "/api/integrations/notion", maxAge: 0 });
    return res;
  };

  const auth = await requireUser();
  if ("response" in auth) return NextResponse.redirect(`${url.origin}/signin?next=${encodeURIComponent("/account")}`);

  const state = url.searchParams.get("state") ?? "";
  const expected = req.cookies.get(STATE_COOKIE)?.value ?? "";
  if (!state || !expected || !same(state, expected)) return back("error");
  if (url.searchParams.get("error")) return back("cancelled");
  const code = url.searchParams.get("code");
  if (!code || code.length > 500) return back("error");

  try {
    const token = await exchangeCode(code, url.origin);
    await saveNotion(auth.ctx.userId, token);
    return back("connected");
  } catch (err) {
    logDbError("connect notion", err as { code?: string; name?: string });
    return back("error");
  }
}
