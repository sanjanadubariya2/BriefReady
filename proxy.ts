import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { accountsEnabled, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

// Session refresh + protected routes for the optional accounts layer.
// - Accounts disabled: does nothing.
// - Guests (no Supabase cookie) on public pages: does nothing, never calls Supabase.
// - Signed-in visitors: refreshes the session cookie before the page renders.
// - Protected pages without a session: redirect to /signin?next=<path>.
// /api/analyze is excluded in the matcher, so the guest flow never passes through here.

const PROTECTED = /^\/(history|account|briefs)(\/|$)/;
const REFRESH_TIMEOUT_MS = 3000;

export async function proxy(request: NextRequest) {
  if (!accountsEnabled) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED.test(pathname);
  const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));

  if (!hasAuthCookie) {
    return isProtected ? toSignIn(request, pathname + search) : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });

  let signedIn = false;
  try {
    const { data } = await Promise.race([
      supabase.auth.getClaims(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), REFRESH_TIMEOUT_MS)),
    ]);
    signedIn = Boolean(data?.claims?.sub);
  } catch {
    // Supabase unreachable: public pages still load; protected pages fall through to sign-in.
  }

  if (isProtected && !signedIn) {
    const redirect = toSignIn(request, pathname + search);
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }
  return response;
}

function toSignIn(request: NextRequest, next: string) {
  const url = request.nextUrl.clone();
  url.pathname = "/signin";
  url.search = `?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!api/analyze|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
