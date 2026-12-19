import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { notionAuthorizeUrl, notionConfigured } from "@/lib/notion-api";
import { getAdminClient } from "@/lib/supabase/admin";

const STATE_COOKIE = "br_notion_state";

// GET /api/integrations/notion/start -> send the user to Notion to pick pages to share.
export async function GET(req: Request) {
  const auth = await requireUser();
  const origin = new URL(req.url).origin;
  if ("response" in auth) return NextResponse.redirect(`${origin}/signin?next=${encodeURIComponent("/account")}`);
  if (!notionConfigured() || !getAdminClient()) return NextResponse.redirect(`${origin}/account?notion=unavailable#connections`);

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(notionAuthorizeUrl(origin, state));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: origin.startsWith("https://"),
    sameSite: "lax",
    path: "/api/integrations/notion",
    maxAge: 600,
  });
  return res;
}
