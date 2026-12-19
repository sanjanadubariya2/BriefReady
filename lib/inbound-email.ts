// Inbound email: parse the webhook body, find the user's inbox token, and pull out
// what the client actually wrote. Pure, so it is easy to test.
import { z } from "zod";
import { MAX_CHARS } from "./analyze-limits";

export type InboundEmail = {
  /** The user's inbox token, from the "+token" part of the address. */
  token: string | null;
  /** Optional short project reference: "+token.abcd1234" sends the email to that project. */
  projectRef: string | null;
  from: string | null;
  fromName: string | null;
  subject: string;
  text: string;
  messageId: string | null;
  /** Message-IDs this email replies to (In-Reply-To and References). */
  refs: string[];
};

export const INBOX_TOKEN = /^[a-z0-9]{16}$/;
const HASH = /^([a-z0-9]{16})(?:\.([0-9a-f]{8}))?$/;

/** "+token" or "+token.abcd1234" -> parts. */
export function parseMailboxHash(hash: string | null | undefined): { token: string | null; projectRef: string | null } {
  const m = HASH.exec((hash ?? "").trim().toLowerCase());
  return m ? { token: m[1], projectRef: m[2] ?? null } : { token: null, projectRef: null };
}

/** The "+hash" part of an address like name+hash@domain. */
export function hashOfAddress(address: string): string | null {
  const local = address.trim().toLowerCase().replace(/^.*</, "").replace(/>.*$/, "").split("@")[0] ?? "";
  const plus = local.indexOf("+");
  return plus >= 0 ? local.slice(plus + 1) : null;
}

/** The user's forwarding address: INBOUND_EMAIL_ADDRESS with "+token" added before the @. */
export function inboxAddress(base: string, token: string, projectRef?: string): string | null {
  const clean = base.trim();
  const at = clean.lastIndexOf("@");
  if (at < 0) return null;
  const domain = clean.slice(at + 1).replace(/[>\s]/g, "").toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return null;
  // Any local part works on a catch-all receiving domain; placeholders like "<anything>" become "inbox".
  const given = clean.slice(0, at).split("+")[0].toLowerCase();
  const local = /^[a-z0-9._-]{1,40}$/.test(given) ? given : "inbox";
  return `${local}+${token}${projectRef ? `.${projectRef}` : ""}@${domain}`;
}

/** First 8 hex characters of a project id: short enough for an address, checked against the owner. */
export function projectRefOf(briefId: string): string {
  return briefId.replace(/-/g, "").slice(0, 8).toLowerCase();
}

const header = (headers: { Name?: string; Value?: string }[] | undefined, name: string) =>
  headers?.find((h) => h.Name?.toLowerCase() === name)?.Value ?? null;

const ids = (v: string | null) => (v ? (v.match(/<[^<>\s]+>/g) ?? []).slice(0, 20) : []);

const postmarkSchema = z.object({
  FromFull: z.object({ Email: z.string().optional(), Name: z.string().optional() }).partial().optional(),
  From: z.string().optional(),
  ToFull: z.array(z.object({ Email: z.string().optional(), MailboxHash: z.string().optional() }).partial()).optional(),
  To: z.string().optional(),
  OriginalRecipient: z.string().optional(),
  MailboxHash: z.string().optional(),
  Subject: z.string().optional(),
  TextBody: z.string().optional(),
  StrippedTextReply: z.string().optional(),
  HtmlBody: z.string().optional(),
  Headers: z.array(z.object({ Name: z.string().optional(), Value: z.string().optional() })).optional(),
});

/** A simple JSON shape for other providers (Cloudflare Email Workers, Mailgun routes, tests). */
const genericSchema = z.object({
  to: z.string(),
  from: z.string().optional(),
  fromName: z.string().optional(),
  subject: z.string().optional(),
  text: z.string(),
  messageId: z.string().optional(),
  inReplyTo: z.string().optional(),
  references: z.string().optional(),
});

/** Parse a Postmark inbound webhook body, or the generic shape above. */
export function parseInbound(body: unknown): InboundEmail | null {
  const g = genericSchema.safeParse(body);
  if (g.success) {
    const d = g.data;
    return {
      ...parseMailboxHash(hashOfAddress(d.to)),
      from: d.from?.toLowerCase() ?? null,
      fromName: d.fromName ?? null,
      subject: d.subject ?? "",
      text: d.text,
      messageId: ids(d.messageId ?? null)[0] ?? null,
      refs: [...ids(d.inReplyTo ?? null), ...ids(d.references ?? null)],
    };
  }
  const p = postmarkSchema.safeParse(body);
  if (!p.success) return null;
  const d = p.data;
  const hash =
    d.MailboxHash ||
    d.ToFull?.find((t) => t.MailboxHash)?.MailboxHash ||
    hashOfAddress(d.OriginalRecipient ?? "") ||
    hashOfAddress(d.To ?? "");
  const text = d.TextBody?.trim() ? d.TextBody : htmlToText(d.HtmlBody ?? "");
  if (!text.trim()) return null;
  return {
    ...parseMailboxHash(hash),
    from: (d.FromFull?.Email ?? d.From ?? "").toLowerCase() || null,
    fromName: d.FromFull?.Name || null,
    subject: d.Subject ?? "",
    text,
    messageId: ids(header(d.Headers, "message-id"))[0] ?? null,
    refs: [...ids(header(d.Headers, "in-reply-to")), ...ids(header(d.Headers, "references"))],
  };
}

/** The parts of a Resend received email (emails.receiving.get) that we use. */
export type ResendReceivedEmail = {
  to?: string[] | null;
  received_for?: string[] | null;
  from?: string | null;
  subject?: string | null;
  text?: string | null;
  html?: string | null;
  headers?: Record<string, string> | null;
  message_id?: string | null;
};

/** "Riya <riya@x.in>" -> { email, name }. */
function splitAddress(v: string | null | undefined): { email: string | null; name: string | null } {
  const s = (v ?? "").trim();
  const m = /^\s*"?([^"<]*?)"?\s*<([^<>\s]+)>\s*$/.exec(s);
  if (m) return { email: m[2].toLowerCase(), name: m[1].trim() || null };
  return { email: s ? s.toLowerCase() : null, name: null };
}

/** Map a Resend received email to the same shape as the other providers. */
export function fromResendEmail(e: ResendReceivedEmail): InboundEmail | null {
  const recipients = [...(e.received_for ?? []), ...(e.to ?? [])];
  let parts: { token: string | null; projectRef: string | null } = { token: null, projectRef: null };
  for (const r of recipients) {
    parts = parseMailboxHash(hashOfAddress(r));
    if (parts.token) break;
  }
  const text = e.text?.trim() ? e.text : htmlToText(e.html ?? "");
  if (!text.trim()) return null;
  const headers = Object.fromEntries(Object.entries(e.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const from = splitAddress(e.from);
  return {
    ...parts,
    from: from.email,
    fromName: from.name,
    subject: e.subject ?? "",
    text,
    messageId: ids(e.message_id ?? headers["message-id"] ?? null)[0] ?? null,
    refs: [...ids(headers["in-reply-to"] ?? null), ...ids(headers["references"] ?? null)],
  };
}

/** Very small HTML-to-text for emails without a text part. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** "Re: Fwd: Website" -> "website" */
export function normalizeSubject(subject: string): string {
  return subject
    .replace(/^\s*((re|fw|fwd|aw|sv)\s*(\[\d+\])?\s*:\s*)+/i, "")
    .trim()
    .toLowerCase()
    .slice(0, 200);
}

const FORWARD_MARK = /^[ \t>]*(-{2,}\s*Forwarded message\s*-{2,}|-{2,}\s*Original Message\s*-{2,}|Begin forwarded message:)\s*$/im;
const HEADER_LINE = /^[ \t>]*(From|Date|Sent|To|Cc|Subject|Reply-To)\s*:.*$/i;
const QUOTE_INTRO = /^\s*On .{4,200}(wrote|écrit|schrieb)\s*:\s*$/im;

/**
 * What the client wrote: for a forwarded email, the forwarded message without its
 * From/Date/Subject header lines (a Date line would be read as a deadline); otherwise
 * the new text without quoted history or a signature. Capped at the input limit.
 */
export function extractClientText(raw: string): { text: string; forwarded: boolean; originalFrom: string | null } {
  let text = raw.replace(/\r\n/g, "\n");
  let forwarded = false;
  let originalFrom: string | null = null;

  const fwd = FORWARD_MARK.exec(text);
  if (fwd) {
    forwarded = true;
    const lines = text.slice(fwd.index + fwd[0].length).split("\n");
    let i = 0;
    while (i < lines.length && (HEADER_LINE.test(lines[i]) || !lines[i].trim())) {
      const from = /^[ \t>]*From\s*:\s*(.*)$/i.exec(lines[i]);
      if (from && !originalFrom) originalFrom = (/<([^>]+)>/.exec(from[1])?.[1] ?? from[1]).trim().toLowerCase() || null;
      i++;
    }
    text = lines.slice(i).join("\n");
  }

  const quote = QUOTE_INTRO.exec(text);
  if (quote) text = text.slice(0, quote.index);
  const sig = text.search(/^-- ?$/m);
  if (sig > 0) text = text.slice(0, sig);
  text = text
    .split("\n")
    .filter((l) => !/^\s*>/.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text: text.slice(0, MAX_CHARS).trim(), forwarded, originalFrom };
}
