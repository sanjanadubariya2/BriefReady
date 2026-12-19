import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { gmailAuthorizeUrl, gmailConfigured } from "@/lib/gmail";
import { getAdminClient } from "@/lib/supabase/admin";

const STATE_COOKIE = "br_gmail_state";

// GET /api/integrations/gmail/start -> Google's consent screen, asking only to send email.
export async function GET(req: Request) {
  const auth = await requireUser();
  const origin = new URL(req.url).origin;
  if ("response" in auth) return NextResponse.redirect(`${origin}/signin?next=${encodeURIComponent("/account")}`);
  if (!gmailConfigured() || !getAdminClient()) return NextResponse.redirect(`${origin}/account?gmail=unavailable#connections`);

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(gmailAuthorizeUrl(origin, state, auth.ctx.email));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: origin.startsWith("https://"),
    sameSite: "lax",
    path: "/api/integrations/gmail",
    maxAge: 600,
  });
  return res;
}
