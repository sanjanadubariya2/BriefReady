import { z } from "zod";
import { analyze } from "@/lib/analyze";
import { MAX_PROJECT_CHARS, MIN_CHARS } from "@/lib/analyze-limits";
import { checkRateLimit, clientId } from "@/lib/ratelimit";
import { PROJECT_TYPES } from "@/lib/types";
import { workProfileSchema } from "@/lib/work-profile";

// The AI call times out after 20 s and falls back to the rules engine,
// so 30 s leaves headroom. Check your Vercel plan's limit if you change this.
export const maxDuration = 30;

const requestSchema = z.object({
  text: z.string(),
  projectType: z.enum([...PROJECT_TYPES, "auto"]).optional(),
  // The user's own work profile (role, rules). Used for this analysis only; never stored or logged here.
  profile: workProfileSchema.nullable().optional(),
});

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_input", message: "Send JSON with a text field." }, 400);
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return json({ error: "invalid_input", message: "Send JSON with a text field." }, 400);
  }
  const text = parsed.data.text.trim();
  if (text.length < MIN_CHARS) {
    return json(
      { error: "invalid_input", message: `Paste the full request (at least ${MIN_CHARS} characters).` },
      400,
    );
  }
  if (text.length > MAX_PROJECT_CHARS) {
    return json(
      { error: "invalid_input", message: `The request is too long (max ${MAX_PROJECT_CHARS.toLocaleString("en-IN")} characters).` },
      400,
    );
  }

  const verdict = await checkRateLimit(clientId(req));
  if (!verdict.ok) {
    return json({ error: "rate_limited", retryAfter: verdict.retryAfter }, 429, {
      "Retry-After": String(verdict.retryAfter),
    });
  }

  try {
    const result = await analyze(text, { projectType: parsed.data.projectType ?? "auto", profile: parsed.data.profile ?? null });
    return json(result);
  } catch (err) {
    // Never log the request text.
    console.error("[briefready] analysis failed:", err instanceof Error ? err.name : "unknown");
    return json({ error: "server_error" }, 500);
  }
}
