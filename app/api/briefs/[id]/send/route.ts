import { z } from "zod";
import { errors, isUuid, json, logDbError, readJson, requireUserForWrite } from "@/lib/api";
import { GmailError, sendGmail } from "@/lib/gmail";
import { gmailAccess } from "@/lib/integrations";
import { buildMime, toBase64Url } from "@/lib/mime";
import { checkLimit } from "@/lib/ratelimit";

export const maxDuration = 30;

const bodySchema = z.object({
  to: z.string().trim().toLowerCase().max(320).pipe(z.email()),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20_000),
});

// POST /api/briefs/:id/send { to, subject, body } -> send the reply the user approved from
// their connected Gmail, in the client's thread, and record it on the project timeline.
// Only ever called by an explicit "Approve and send" click; nothing is sent automatically.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireUserForWrite();
  if ("response" in auth) return auth.response;
  if (!isUuid(id)) return errors.notFound();
  const body = await readJson(req, 64 * 1024);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.body);
  if (!parsed.success) return errors.invalid("Check the address, subject and message.");
  const { supabase, userId, email } = auth.ctx;

  const limit = await checkLimit("send", userId, 20, 3600);
  if (!limit.ok) return errors.rateLimited(limit.retryAfter);

  try {
    // RLS: only the owner and members can see the project, its emails and send from it.
    const [{ data: brief, error: bErr }, { data: thread, error: tErr }] = await Promise.all([
      supabase.from("briefs").select("id").eq("id", id).maybeSingle(),
      supabase
        .from("project_notes")
        .select("kind,meta")
        .eq("brief_id", id)
        .in("kind", ["email", "sent"])
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    if (bErr || tErr) throw bErr ?? tErr;
    if (!brief) return errors.notFound();

    const access = await gmailAccess(userId);
    if (!access) return json({ error: "gmail_not_connected", message: "Connect Gmail in your account to send from BriefReady." }, 409);

    // Join the client's thread: reply to their latest email, referencing the earlier ones.
    const ids = (thread ?? []).map((n) => (n.meta as { messageId?: string })?.messageId).filter((m): m is string => typeof m === "string");
    const lastClient = (thread ?? []).find((n) => n.kind === "email" && (n.meta as { messageId?: string })?.messageId);
    const inReplyTo = (lastClient?.meta as { messageId?: string } | undefined)?.messageId ?? null;

    const { to, subject, body: text } = parsed.data;
    const raw = toBase64Url(buildMime({ from: access.email, to, subject, body: text, inReplyTo, references: [...ids].reverse() }));
    const sent = await sendGmail(access.token, raw);

    const { error: nErr } = await supabase.from("project_notes").insert({
      brief_id: id,
      author_id: userId,
      author_name: email,
      kind: "sent",
      body: text,
      meta: { to, subject: subject.slice(0, 200), from: access.email, gmailId: sent.id },
    });
    if (nErr) logDbError("sent note", nErr);
    return json({ ok: true, to, from: access.email });
  } catch (err) {
    if (err instanceof GmailError) {
      if (err.status === 401 || err.status === 403) {
        return json({ error: "gmail_reconnect", message: "Gmail needs to be connected again. Go to Account → Connections." }, 409);
      }
      if (err.status === 429) return errors.rateLimited(60);
      logDbError("gmail send", { code: `${err.status} ${err.code}` });
      return json({ error: "send_failed", message: "Gmail didn't accept the message. Check the address and try again." }, 502);
    }
    logDbError("send reply", err as { code?: string; name?: string });
    return errors.server();
  }
}
