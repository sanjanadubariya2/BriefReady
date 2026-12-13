"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import { safeNext } from "@/lib/safe-next";
import { getBrowserClient } from "@/lib/supabase/client";
import { useAuth } from "./AuthProvider";
import { PENDING_KEY } from "./pending";
import { PRIVACY_NOTE } from "./SiteChrome";

const ERRORS: Record<string, string> = {
  expired: "That sign-in link has expired or was already used. Send yourself a new one.",
  other_browser: "Open the sign-in link in the same browser you requested it from, or send a new one here.",
  denied: "Sign-in was cancelled. You can try again.",
  missing_code: "That sign-in link is incomplete. Send yourself a new one.",
  unavailable: "Sign-in is unavailable right now. You can still use BriefReady as a guest.",
};

export function SignInForm() {
  const params = useSearchParams();
  const router = useRouter();
  const next = safeNext(params.get("next"));
  const { user, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "google">("idle");
  const [error, setError] = useState<string | null>(() => ERRORS[params.get("error") ?? ""] ?? null);
  // Reads sessionStorage, so render in the browser only (the page wraps this in <Suspense>).
  use(browser("Whether a brief is waiting to be saved is kept in sessionStorage."));
  const [hasPending] = useState(() => {
    try {
      return Boolean(sessionStorage.getItem(PENDING_KEY));
    } catch {
      return false; // sessionStorage unavailable (private mode)
    }
  });

  // Already signed in (or just signed in in another tab): go on.
  useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [loading, user, next, router]);

  const callbackUrl = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getBrowserClient();
    if (!supabase) return;
    setError(null);
    setState("sending");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: callbackUrl(), shouldCreateUser: true },
      });
      if (error) {
        setState("idle");
        setError(
          error.status === 429
            ? "Too many sign-in emails. Wait a minute and try again."
            : "Couldn't send the link. Check the email address and try again.",
        );
        return;
      }
      setState("sent");
    } catch {
      setState("idle");
      setError(ERRORS.unavailable);
    }
  };

  const google = async () => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    setError(null);
    setState("google");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl() },
      });
      if (error) {
        setState("idle");
        setError("Google sign-in isn't available right now. Try the email link instead.");
      }
    } catch {
      setState("idle");
      setError(ERRORS.unavailable);
    }
  };

  return (
    <section
      aria-labelledby="signin-heading"
      className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-7"
    >
      <h2 id="signin-heading" className="text-lg font-semibold text-stone-900">
        Sign in to save your briefs
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        {hasPending
          ? "Your brief will be saved to your account as soon as you sign in."
          : "Optional. You can analyse requests without an account; sign in to keep a history of saved briefs."}
      </p>

      {state === "sent" ? (
        <div role="status" className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
          <p className="font-semibold">Check your email</p>
          <p className="mt-1">
            We sent a sign-in link to <strong>{email.trim()}</strong>. Open it in this browser to continue.
          </p>
          <button
            type="button"
            onClick={() => setState("idle")}
            className="mt-2 text-sm font-medium text-emerald-900 underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Use a different email
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={google}
            disabled={state !== "idle"}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
              <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
            </svg>
            {state === "google" ? "Opening Google…" : "Continue with Google"}
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-stone-400" aria-hidden="true">
            <span className="h-px flex-1 bg-stone-200" />
            or
            <span className="h-px flex-1 bg-stone-200" />
          </div>

          <form onSubmit={sendLink}>
            <label htmlFor="signin-email" className="block text-sm font-medium text-stone-700">
              Email
            </label>
            <input
              id="signin-email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-[15px] text-stone-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            <button
              type="submit"
              disabled={state !== "idle" || !email.trim()}
              className="mt-3 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              {state === "sending" ? "Sending…" : "Email me a sign-in link"}
            </button>
          </form>
        </>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">
          {error}
        </p>
      )}

      <p className="mt-5 border-t border-stone-100 pt-4 text-xs text-stone-500">
        🔒 {PRIVACY_NOTE}
      </p>
    </section>
  );
}
