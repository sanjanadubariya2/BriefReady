import "server-only";
import { Resend } from "resend";
import { fromResendEmail, type InboundEmail } from "./inbound-email";

// Receiving client emails through Resend (https://resend.com/docs/webhooks/emails/received).
// Resend signs each webhook (svix-* headers) and sends only metadata, so the body is
// fetched with the API key. Never logs email contents.

export function resendInboundConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_WEBHOOK_SECRET);
}

/** Resend (Svix) webhooks carry these headers; other providers don't. */
export function isResendWebhook(req: Request): boolean {
  return req.headers.has("svix-id") || req.headers.has("webhook-id");
}

export type ResendRead =
  | { status: "invalid" }
  | { status: "ignored"; reason: string }
  | { status: "error" }
  | { status: "ok"; email: InboundEmail | null };

export async function readResendWebhook(raw: string, req: Request): Promise<ResendRead> {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const h = (a: string, b: string) => req.headers.get(a) ?? req.headers.get(b) ?? "";
  let event: { type: string; data?: unknown };
  try {
    event = resend.webhooks.verify({
      payload: raw,
      headers: {
        id: h("svix-id", "webhook-id"),
        timestamp: h("svix-timestamp", "webhook-timestamp"),
        signature: h("svix-signature", "webhook-signature"),
      },
      webhookSecret: process.env.RESEND_WEBHOOK_SECRET ?? "",
    }) as { type: string; data?: unknown };
  } catch {
    return { status: "invalid" };
  }
  if (event.type !== "email.received") return { status: "ignored", reason: "event" };
  const emailId = (event.data as { email_id?: unknown } | undefined)?.email_id;
  if (typeof emailId !== "string" || !emailId) return { status: "ignored", reason: "no_email" };

  const { data, error } = await resend.emails.receiving.get(emailId);
  if (error || !data) {
    console.error("resend receiving.get failed:", error?.name ?? "unknown");
    return { status: "error" }; // let Resend retry
  }
  return { status: "ok", email: fromResendEmail(data) };
}
