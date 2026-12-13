import * as chrono from "chrono-node";
import type { ProjectType, SlotKey } from "../types";

/** A raw finding from the rules engine, before ids and statuses are assigned. */
export type RuleFinding = {
  slot: SlotKey;
  kind: "stated" | "vague";
  value: string;
  start: number;
  end: number;
  reason: string;
};

const quoteOf = (text: string, start: number, end: number) => text.slice(start, end);

// ---------- dates ----------
export function extractDates(text: string, now = new Date()): RuleFinding[] {
  const out: RuleFinding[] = [];
  let results: chrono.ParsedResult[] = [];
  try {
    results = chrono.parse(text, now, { forwardDate: true });
  } catch {
    return out;
  }
  for (const r of results) {
    const raw = r.text.trim();
    if (raw.length < 3) continue;
    // ignore bare times like "10" or "5pm" with no day information
    const hasDay = r.start.isCertain("day") || r.start.isCertain("weekday") || r.start.isCertain("month");
    if (!hasDay) continue;
    // "15 January" is a date; "next week", "tomorrow", "Friday" are relative and need confirming.
    const certainDay = r.start.isCertain("day") && r.start.isCertain("month") && /\d/.test(raw);
    out.push({
      slot: "deadline",
      kind: certainDay ? "stated" : "vague",
      value: raw,
      start: r.index,
      end: r.index + r.text.length,
      reason: certainDay ? "A specific date is given." : `"${raw}" is relative; confirm the exact date.`,
    });
  }
  return out;
}

// ---------- money ----------
const MONEY_REGEX =
  /(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|l|lakh|lakhs|lac|cr|crore|crores)\b)?|\b\d[\d,]*(?:\.\d+)?\s?(?:k|lakh|lakhs|lac|crore|crores|rupees|rs|inr|usd|dollars)\b/gi;

export function extractMoney(text: string): RuleFinding[] {
  return [...text.matchAll(MONEY_REGEX)].map((m) => ({
    slot: "budget" as SlotKey,
    kind: "stated" as const,
    value: m[0].trim(),
    start: m.index!,
    end: m.index! + m[0].length,
    reason: "A money amount is given.",
  }));
}

// ---------- counts ----------
const NUM = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|fifty|hundred)";
const COUNT_REGEX = new RegExp(
  `\\b${NUM}(?:\\s*(?:-|to)\\s*${NUM})?\\+?\\s+(?:[a-z-]+\\s+)?(pages?|screens?|products?|items?|skus?|logos?|posts?|articles?|blogs?|concepts?|revisions?|rounds?|designs?|videos?|reels?)\\b`,
  "gi",
);

const COUNT_SLOT: Record<string, SlotKey> = {
  page: "pages",
  screen: "pages",
  product: "product_count",
  item: "product_count",
  sku: "product_count",
  revision: "revisions",
  round: "revisions",
  concept: "revisions",
  logo: "deliverable",
  post: "deliverable",
  article: "deliverable",
  blog: "deliverable",
  design: "deliverable",
  video: "deliverable",
  reel: "deliverable",
};

export function extractCounts(text: string): RuleFinding[] {
  const out: RuleFinding[] = [];
  for (const m of text.matchAll(COUNT_REGEX)) {
    const unit = m[1].toLowerCase().replace(/s$/, "");
    const slot = COUNT_SLOT[unit];
    if (!slot) continue;
    out.push({
      slot,
      kind: "stated",
      value: m[0].trim(),
      start: m.index!,
      end: m.index! + m[0].length,
      reason: "A specific number is given.",
    });
  }
  return out;
}

// ---------- deliverables and project type ----------
type DeliverableRule = { re: RegExp; type: ProjectType; label: string };

const DELIVERABLE_RULES: DeliverableRule[] = [
  { re: /\b(?:online\s+(?:store|shop)|e-?commerce(?:\s+(?:site|website|store|platform))?|web\s?shop)\b/i, type: "online_store", label: "Online store" },
  { re: /\blanding\s+page\b/i, type: "website", label: "Landing page" },
  { re: /\b(?:website|web\s+site|web\s?app|webpage|web\s+page|portfolio\s+site|blog\s+site)\b/i, type: "website", label: "Website" },
  { re: /\b(?:mobile\s+app|android\s+app|ios\s+app|iphone\s+app|app)\b/i, type: "mobile_app", label: "Mobile app" },
  { re: /\b(?:logo|brand\s+identity|branding|brand\s+kit)\b/i, type: "logo_brand", label: "Logo / brand identity" },
  { re: /\b(?:articles?|blog\s+posts?|copywriting|captions?|newsletters?|product\s+descriptions?|content\s+writing)\b/i, type: "content", label: "Written content" },
  { re: /\b(?:store|shop)\b/i, type: "online_store", label: "Online store" },
  { re: /\b(?:dashboard|admin\s+panel|portal|crm|chatbot)\b/i, type: "other", label: "Software tool" },
];

const BUG_REGEX =
  /\b(?:fix|bug|bugs|slow|crash(?:es|ing)?|broken|not\s+working|doesn'?t\s+work|error|errors|issue|issues|laggy|takes\s+forever|speed\s+up|optimi[sz]e)\b/i;

export function extractDeliverable(text: string): { finding: RuleFinding | null; type: ProjectType } {
  const isFix = BUG_REGEX.test(text) && /\b(?:my|our|the|existing|current)\s+(?:\w+\s+)?(?:app|website|site|store|shop|page|system|software)\b/i.test(text);
  // The deliverable mentioned first wins ("a logo for my website" is a logo job).
  // Generic words (store, shop, dashboard) count only when nothing else matches.
  const specific = DELIVERABLE_RULES.slice(0, 6);
  const generic = DELIVERABLE_RULES.slice(6);
  let best: { rule: DeliverableRule; m: RegExpExecArray } | null = null;
  for (const group of [specific, generic]) {
    for (const rule of group) {
      const m = rule.re.exec(text);
      if (m && (!best || m.index < best.m.index)) best = { rule, m };
    }
    if (best) break;
  }
  if (best) {
    const { rule, m } = best;
    const type: ProjectType = isFix ? "bug_fix" : rule.type;
    return {
      type,
      finding: isFix
        ? null // for a fix, the "deliverable" is the fix itself; the problem slot carries it
        : {
            slot: "deliverable",
            kind: "stated",
            value: rule.label,
            start: m.index,
            end: m.index + m[0].length,
            reason: "The client names what they want built.",
          },
    };
  }
  return { finding: null, type: isFix ? "bug_fix" : "other" };
}

const FIX_PHRASE =
  /\b(?:fix|repair|speed\s+up|optimi[sz]e|debug)\s+(?:my|our|the|this)\s+(?:\w+\s+)?(?:app|website|site|store|shop|page|system|software)\b/i;

/** For fix jobs: the deliverable is the fix itself, quoted as the client wrote it. */
export function extractFixDeliverable(text: string): RuleFinding | null {
  const m = FIX_PHRASE.exec(text);
  if (!m) return null;
  return {
    slot: "deliverable",
    kind: "stated",
    value: m[0].charAt(0).toUpperCase() + m[0].slice(1),
    start: m.index,
    end: m.index + m[0].length,
    reason: "The client asks for an existing product to be fixed.",
  };
}

// "We'll use it on the menu and Instagram" -> where a design will be used
const USAGE_REGEX = /\b(?:use|used|using|put|print)\s+(?:it|this|them|the\s+logo)?\s*(?:on|for|in|across)\s+([^.!?\n]{3,60})/gi;

export function extractUsage(text: string): RuleFinding[] {
  return [...text.matchAll(USAGE_REGEX)].map((m) => ({
    slot: "usage" as SlotKey,
    kind: "stated" as const,
    value: m[1].trim(),
    start: m.index!,
    end: m.index! + m[0].length,
    reason: "The client says where it will be used.",
  }));
}

// ---------- platforms ----------
const PLATFORM_REGEX =
  /\b(android|ios|iphone|ipad|windows|macos|wordpress|shopify|wix|squarespace|webflow|woocommerce|react(?:\s+native)?|next\.?js|flutter|figma|canva|laravel|django|firebase|php)\b/gi;

export function extractPlatforms(text: string): RuleFinding[] {
  return [...text.matchAll(PLATFORM_REGEX)].map((m) => ({
    slot: "platform" as SlotKey,
    kind: "stated" as const,
    value: m[0],
    start: m.index!,
    end: m.index! + m[0].length,
    reason: "A platform or tool is named.",
  }));
}

// ---------- features and payments ----------
const FEATURE_REGEX =
  /\b(contact\s+form|enquiry\s+form|inquiry\s+form|login|log\s?in|sign\s?up|signup|user\s+accounts?|booking(?:\s+system)?|appointments?|cart|checkout|wishlist|search|filters?|reviews?|ratings?|chat|live\s+chat|whatsapp\s+button|admin\s+panel|dashboard|blog|gallery|newsletter|notifications?|order\s+tracking|multi-?language|map|maps)\b/gi;

const PAYMENT_REGEX =
  /\b(razorpay|stripe|paypal|upi|paytm|phonepe|cash\s+on\s+delivery|cod|payment\s+gateway|card\s+payments?|online\s+payments?)\b/gi;

export function extractFeatures(text: string): RuleFinding[] {
  const out: RuleFinding[] = [];
  for (const m of text.matchAll(FEATURE_REGEX)) {
    out.push({
      slot: "features",
      kind: "stated",
      value: m[0],
      start: m.index!,
      end: m.index! + m[0].length,
      reason: "A feature is named.",
    });
  }
  for (const m of text.matchAll(PAYMENT_REGEX)) {
    out.push({
      slot: "payments",
      kind: "stated",
      value: m[0],
      start: m.index!,
      end: m.index! + m[0].length,
      reason: "A payment method is named.",
    });
  }
  return out;
}

// ---------- content ownership ----------
const CONTENT_OWNER_REGEX =
  /\b(?:i|we)(?:'ll|\s+will|\s+can|\s+have|\s+already\s+have)\s+(?:send|share|provide|give|write|supply)?\s*(?:you\s+)?(?:the\s+|all\s+the\s+|our\s+|my\s+)?((?:product\s+)?(?:photos?|images?|pictures?|content|text|copy|logo|descriptions?))\b/gi;

export function extractContentOwner(text: string): RuleFinding[] {
  return [...text.matchAll(CONTENT_OWNER_REGEX)].map((m) => ({
    slot: "content_owner" as SlotKey,
    kind: "stated" as const,
    value: `Client provides the ${m[1].toLowerCase()}`,
    start: m.index!,
    end: m.index! + m[0].length,
    reason: "The client says they will supply this.",
  }));
}

export { quoteOf };
