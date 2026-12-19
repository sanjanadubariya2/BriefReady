// Build the reply to the client from the review: play back what is confirmed,
// offer choices on what is unclear, and ask for what is missing. Pure function.
import { bestPerSlot } from "./readiness";
import type { Item, Question, SlotKey } from "./types";

export type Tone = "friendly" | "formal";
/** How the reply goes out: a chat message, an email (with a subject), or just copied. */
export type Channel = "chat" | "email" | "copy";
export type ReplyParts = { confirmed: boolean; unclear: boolean; missing: boolean; terms?: boolean };

/** What the user's work profile changes in a reply (see work-profile.ts). */
export type ReplyVoice = {
  /** Studios write as "we". */
  we?: boolean;
  /** In-house teams "start" rather than "quote". */
  inHouse?: boolean;
  signOff?: string;
  /** The user's usual terms, already formatted ("Up to 2 rounds of changes are included."). */
  terms?: string[];
  /** Points the terms already answer (for example revisions), so the reply doesn't also ask them. */
  covers?: SlotKey[];
};

export type ReplyInput = {
  items: Item[];
  questions: Question[];
  tone: Tone;
  channel: Channel;
  parts: ReplyParts;
  voice?: ReplyVoice;
};

function copyFor(tone: Tone, v: ReplyVoice) {
  const I = v.we ? "we" : "I";
  const Ive = v.we ? "we've" : "I've";
  const goal = v.inHouse
    ? tone === "friendly"
      ? `Before ${I} start, ${I} also need:`
      : `Before ${I} begin, ${I} will also need:`
    : tone === "friendly"
      ? `To give you an accurate quote, ${I} also need:`
      : `To prepare an accurate quote, ${I} will also need:`;
  return tone === "friendly"
    ? {
        hello: v.inHouse ? "Hi! Thanks for the request." : "Hi! Thanks for reaching out.",
        understood: `What ${Ive} understood so far:`,
        clarify: "A couple of things to clarify:",
        need: goal,
        terms: `How ${I} usually work:`,
        bye: "Happy to jump on a quick call if that's easier!",
      }
    : {
        hello: v.inHouse ? "Hello, thank you for the request." : "Hello, thank you for your message.",
        understood: `Here is what ${v.we ? "we have" : "I have"} understood so far:`,
        clarify: "Could you please clarify the following:",
        need: goal,
        terms: `${v.we ? "Our" : "My"} usual terms:`,
        bye: `Thank you, and ${v.we ? "we" : "I"} look forward to your reply.`,
      };
}

/** Questions for one status, in priority order; questions not tied to an item count as missing. */
function questionsFor(status: "unclear" | "missing", items: Item[], questions: Question[], covered: SlotKey[] = []): string[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const settled = new Set<SlotKey>([...items.filter((i) => i.status === "confirmed").map((i) => i.slot), ...covered]);
  return questions
    .filter((q) => q.text.trim())
    .filter((q) => {
      const item = q.itemId ? byId.get(q.itemId) : undefined;
      if (item && settled.has(item.slot)) return false; // a later message already answered it
      const s = item?.status;
      return status === "missing" ? s === "missing" || s === undefined : s === status;
    })
    .sort((a, b) => a.priority - b.priority)
    .map((q) => q.text.trim());
}

export function buildReply({ items, questions, tone, parts, voice = {} }: ReplyInput): string {
  const c = copyFor(tone, voice);
  const blocks: string[] = [c.hello];

  if (parts.confirmed) {
    const lines = [...bestPerSlot(items).values()]
      .filter((i) => i.status === "confirmed")
      .map((i) => `• ${i.label}: ${i.value ?? i.quote ?? ""}`.replace(/: $/, ""));
    if (lines.length) blocks.push([c.understood, ...lines].join("\n"));
  }

  const covered = parts.terms && voice.terms?.length ? (voice.covers ?? []) : [];
  let n = 0;
  if (parts.unclear) {
    const qs = questionsFor("unclear", items, questions, covered);
    if (qs.length) blocks.push([c.clarify, ...qs.map((q) => `${++n}. ${q}`)].join("\n"));
  }
  if (parts.missing) {
    const qs = questionsFor("missing", items, questions, covered);
    if (qs.length) blocks.push([c.need, ...qs.map((q) => `${++n}. ${q}`)].join("\n"));
  }

  if (parts.terms && voice.terms?.length) {
    blocks.push([c.terms, ...voice.terms.map((t) => `• ${t}`)].join("\n"));
  }

  const sign = voice.signOff?.trim();
  blocks.push(sign ? `${c.bye}\n${sign}` : c.bye);
  return blocks.join("\n\n");
}

export function emailLink(subject: string, body: string, to?: string | null): string {
  return `mailto:${to ? encodeURIComponent(to) : ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** A ready-to-send reply in Gmail on the web (opens the compose window, nothing is sent). */
export function gmailLink(subject: string, body: string, to?: string | null): string {
  const q = new URLSearchParams({ view: "cm", fs: "1", to: to ?? "", su: subject, body });
  return `https://mail.google.com/mail/?${q.toString()}`;
}

/** The same in Outlook on the web (work and personal accounts). */
export function outlookLink(subject: string, body: string, to?: string | null): string {
  const q = new URLSearchParams({ to: to ?? "", subject, body });
  return `https://outlook.office.com/mail/deeplink/compose?${q.toString()}`;
}

/** "Re: <subject>" for a reply in the client's email thread (without stacking Re: Re:). */
export function replySubject(subject: string): string {
  const s = subject.trim();
  return /^re\s*:/i.test(s) ? s : `Re: ${s}`;
}
