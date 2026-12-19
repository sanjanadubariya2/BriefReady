import { timingSafeEqual } from "node:crypto";
import { analyze } from "@/lib/analyze";
import { MAX_PROJECT_CHARS, MIN_CHARS } from "@/lib/analyze-limits";
import { logDbError } from "@/lib/api";
import { appendTurn } from "@/lib/changes";
import { extractClientText, INBOX_TOKEN, normalizeSubject, parseInbound, type InboundEmail } from "@/lib/inbound-email";
import { emailInboxConfigured } from "@/lib/integrations";
import { DETAIL_COLUMNS, editsFromResult, fromRow, toInsertRow, type BriefRow } from "@/lib/persist";
import { checkLimit } from "@/lib/ratelimit";
import { isResendWebhook, readResendWebhook, resendInboundConfigured } from "@/lib/resend-inbound";
import { getAdminClient } from "@/lib/supabase/admin";
import { parseWorkProfile } from "@/lib/work-profile";

// Inbound email webhook: Resend receiving (signed email.received events), Postmark inbound,
// or any service that posts the generic JSON shape in lib/inbound-email.ts.
// An email to someone's private address (…+<token>@…) either continues a project (same
// thread, or "+token.<project>") or starts a new one. A continuing email is saved with a
// proposed update, which changes the project only after someone on it approves it.
// Never logs email contents. Always answers 200 for emails it ignores, so the provider
// doesn't retry them.

export const maxDuration = 30;
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const THREAD_DAYS = 60;

const ok = (body: Record<string, unknown>) => Response.json(body, { status: 200, headers: { "Cache-Control": "no-store" } });

function authorised(req: Request): boolean {
  const secret = process.env.INBOUND_EMAIL_SECRET ?? "";
  if (secret.length < 16) return false;
  const url = new URL(req.url);
  let given = url.searchParams.get("key") ?? "";
  const auth = req.headers.get("authorization") ?? "";
  if (!given && auth.startsWith("Basic ")) {
    const decoded = Buffer.from(auth.slice(6), "base64").toString("utf8");
    given = decoded.slice(decoded.indexOf(":") + 1);
  }
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!emailInboxConfigured()) return new Response("Not found", { status: 404 });
  const viaResend = isResendWebhook(req) && resendInboundConfigured();
  if (!viaResend && !authorised(req)) return new Response("Unauthorized", { status: 401 });
  const admin = getAdminClient()!;

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return ok({ ignored: "too_large" });
  let email: InboundEmail | null = null;
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return ok({ ignored: "unparsed" });
  }
  if (raw.length > MAX_BODY_BYTES) return ok({ ignored: "too_large" });

  if (viaResend) {
    // The signature is the authentication; the body is then fetched from Resend.
    const read = await readResendWebhook(raw, req);
    if (read.status === "invalid") return new Response("Unauthorized", { status: 401 });
    if (read.status === "error") return new Response("Error", { status: 500 });
    if (read.status === "ignored") return ok({ ignored: read.reason });
    email = read.email;
  } else {
    try {
      email = parseInbound(JSON.parse(raw));
    } catch {
      return ok({ ignored: "unparsed" });
    }
  }
  if (!email?.token || !INBOX_TOKEN.test(email.token)) return ok({ ignored: "no_inbox" });

  const { data: profile, error: pErr } = await admin
    .from("profiles")
    .select("id,work_profile")
    .eq("inbox_token", email.token)
    .maybeSingle();
  if (pErr) {
    logDbError("inbound lookup", pErr);
    return new Response("Error", { status: 500 }); // let the provider retry
  }
  if (!profile) return ok({ ignored: "no_inbox" });
  const userId = profile.id as string;

  const limit = await checkLimit("inbound", userId, 30, 3600);
  if (!limit.ok) return ok({ ignored: "rate_limited" });

  const { text, forwarded, originalFrom } = extractClientText(email.text);
  if (text.length < MIN_CHARS) return ok({ ignored: "too_short" });
  const sender = originalFrom ?? email.from;
  const subjectKey = normalizeSubject(email.subject);
  const workProfile = parseWorkProfile(profile.work_profile);

  try {
    const briefId = await findProject(admin, userId, email, subjectKey);
    const noteMeta = {
      messageId: email.messageId,
      subject: email.subject.slice(0, 200),
      subjectKey,
      from: sender,
      forwarded,
    };

    if (briefId) {
      const { data: row, error } = await admin.from("briefs").select(DETAIL_COLUMNS).eq("id", briefId).maybeSingle();
      if (error) throw error;
      if (row) {
        // Don't change the project yet: propose the update and let someone on it approve it.
        // Several emails in a row build on the newest proposal, which replaces the older one.
        const current = fromRow(row as BriefRow);
        const { data: pending } = await admin
          .from("project_updates")
          .select("id,original_text")
          .eq("brief_id", briefId)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        const combined = appendTurn((pending?.original_text as string | undefined) ?? current.result.originalText, "email", text);
        const fits = combined.length <= MAX_PROJECT_CHARS;
        const noteId = await addEmailNote(admin, briefId, sender, text, { ...noteMeta, analysed: fits, proposed: fits });
        if (fits) {
          const result = await analyze(combined, { projectType: current.result.projectType, profile: workProfile });
          const { original_text, result: stored } = toInsertRow(result, editsFromResult(result));
          const { error: pErr } = await admin
            .from("project_updates")
            .insert({ brief_id: briefId, note_id: noteId, source: "email", original_text, result: stored });
          if (pErr) throw pErr;
          if (pending) await admin.from("project_updates").update({ status: "superseded", resolved_at: new Date().toISOString() }).eq("id", pending.id);
        }
        return ok({ ok: true, briefId, added: fits ? "proposal" : "email" });
      }
    }

    // A new project from this email.
    const result = await analyze(text, { profile: workProfile });
    const { data: created, error: cErr } = await admin
      .from("briefs")
      .insert({ ...toInsertRow(result, editsFromResult(result)), user_id: userId })
      .select("id")
      .single();
    if (cErr || !created) throw cErr;
    await admin.from("project_notes").insert({
      brief_id: created.id,
      author_id: null,
      author_name: sender,
      kind: "created",
      body: `Started from an email${sender ? ` from ${sender}` : ""}.`,
      meta: {},
    });
    await addEmailNote(admin, created.id, sender, text, { ...noteMeta, analysed: true });
    return ok({ ok: true, briefId: created.id, added: "project" });
  } catch (err) {
    logDbError("inbound email", err as { code?: string; name?: string });
    return new Response("Error", { status: 500 });
  }
}

type Admin = NonNullable<ReturnType<typeof getAdminClient>>;

async function addEmailNote(
  admin: Admin,
  briefId: string,
  sender: string | null,
  text: string,
  meta: Record<string, unknown>,
): Promise<string | null> {
  const { data, error } = await admin
    .from("project_notes")
    .insert({ brief_id: briefId, author_id: null, author_name: sender, kind: "email", body: text.slice(0, 40_000), meta })
    .select("id")
    .single();
  if (error) logDbError("email note", error);
  return (data?.id as string | undefined) ?? null;
}

/** Which of the user's projects this email continues, if any. */
async function findProject(admin: Admin, userId: string, email: InboundEmail, subjectKey: string): Promise<string | null> {
  const owned = async (ids: string[]) => {
    if (!ids.length) return null;
    const { data } = await admin.from("briefs").select("id").eq("user_id", userId).in("id", ids).order("updated_at", { ascending: false }).limit(1);
    return (data?.[0]?.id as string | undefined) ?? null;
  };

  // 1. "+token.abcd1234": the project's own address.
  if (email.projectRef) {
    const { data } = await admin.from("briefs").select("id").eq("user_id", userId).order("updated_at", { ascending: false }).limit(1000);
    const hit = (data ?? []).find((b) => (b.id as string).replace(/-/g, "").startsWith(email.projectRef!));
    if (hit) return hit.id as string;
  }

  // 2. A reply in a thread we've seen.
  if (email.refs.length) {
    const { data } = await admin.from("project_notes").select("brief_id").eq("kind", "email").in("meta->>messageId", email.refs).limit(20);
    const hit = await owned([...new Set((data ?? []).map((n) => n.brief_id as string))]);
    if (hit) return hit;
  }

  // 3. Same subject (without Re:/Fwd:) as a recent email on one of their projects.
  if (subjectKey.length >= 4) {
    const since = new Date(Date.now() - THREAD_DAYS * 86_400_000).toISOString();
    const { data } = await admin
      .from("project_notes")
      .select("brief_id")
      .eq("kind", "email")
      .eq("meta->>subjectKey", subjectKey)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(20);
    const hit = await owned([...new Set((data ?? []).map((n) => n.brief_id as string))]);
    if (hit) return hit;
  }
  return null;
}
