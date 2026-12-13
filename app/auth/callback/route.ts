import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { accountsEnabled } from "@/lib/supabase/config";
import { createServerSupabase } from "@/lib/supabase/server";

// Magic-link and Google OAuth both land here with ?code=... (PKCE).
// Exchange the code for a session cookie, then go back to where the user was.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get("next"));
  const failed = (reason: string) => {
    const to = new URL("/signin", url.origin);
    to.searchParams.set("error", reason);
    to.searchParams.set("next", next);
    return NextResponse.redirect(to);
  };

  if (!accountsEnabled) return NextResponse.redirect(new URL("/", url.origin));
  if (url.searchParams.get("error")) return failed("denied");

  const code = url.searchParams.get("code");
  if (!code) return failed("missing_code");

  let needsOnboarding = false;
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return failed(error.code === "flow_state_not_found" ? "other_browser" : "expired");
    // First sign-in: ask the onboarding questions before going on. If the lookup
    // fails (for example the column isn't migrated yet), just carry on.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("work_profile")
      .eq("id", data.user.id)
      .maybeSingle();
    needsOnboarding = !profileError && !profile?.work_profile;
  } catch {
    return failed("unavailable");
  }
  if (needsOnboarding && !next.startsWith("/welcome")) {
    const to = new URL("/welcome", url.origin);
    to.searchParams.set("next", next === "/" ? "/app" : next);
    return NextResponse.redirect(to);
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
