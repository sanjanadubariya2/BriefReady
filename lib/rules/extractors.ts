import * as chrono from "chrono-node";
import type { ProjectType, SlotKey } from "../types";
import { APPROX, notNeeded, polarityAt } from "./polarity";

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
const DURATION = /\b\d+\s*(?:-\s*)?(?:seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/i;
const RELATIVE_UNIT = /\b(?:days?|weeks?|months?|years?|hours?)\b/i;
const MONTH_OR_DAY_NAME =
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;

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
    // Durations and past periods are not deadlines: "60 second reel", "the last 6 months".
    if (DURATION.test(raw) && !MONTH_OR_DAY_NAME.test(raw)) continue;
    if (/\b(?:last|past|previous|ago)\b/i.test(raw)) continue;
    // ignore bare times like "10" or "5pm" with no day information
    const hasDay = r.start.isCertain("day") || r.start.isCertain("weekday") || r.start.isCertain("month");
    if (!hasDay) continue;
    // "15 January" is a date; "next week", "tomorrow", "Friday" are relative and need confirming.
    const certainDay =
      r.start.isCertain("day") && r.start.isCertain("month") && /\d/.test(raw) && !RELATIVE_UNIT.test(raw);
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
  /(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s?\d(?:[\d,]*\d)?(?:\.\d+)?(?:\s?(?:k|l|lakh|lakhs|lac|cr|crore|crores)\b)?|\b\d(?:[\d,]*\d)?(?:\.\d+)?\s?(?:k|lakh|lakhs|lac|crore|crores|rupees|rs|inr|usd|dollars)\b/gi;

export function extractMoney(text: string): RuleFinding[] {
  return [...text.matchAll(MONEY_REGEX)].map((m) => {
    const media = isMediaBudget(text, m.index!);
    return {
      slot: (media ? "media_budget" : "budget") as SlotKey,
      kind: "stated" as const,
      value: m[0].trim(),
      start: m.index!,
      end: m.index! + m[0].length,
      reason: media ? "An ad spend amount is given." : "A money amount is given.",
    };
  });
}

// ---------- counts ----------
const NUM = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|fifty|hundred)";
const COUNT_REGEX = new RegExp(
  `\\b${NUM}(?:\\s*(?:-|to)\\s*${NUM})?\\+?(?:\\s*-\\s*|\\s+)(?:[a-z-]+\\s+){0,2}?(pages?|screens?|products?|items?|skus?|logos?|posts?|articles?|blogs?|concepts?|revisions?|rounds?|designs?|videos?|reels?|slides?|seconds?|secs?|minutes?|mins?|words?|sessions?|guests?|people|attendees|pax)\\b`,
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
  slide: "length",
  second: "length",
  sec: "length",
  minute: "length",
  min: "length",
  word: "length",
  session: "length",
  guest: "headcount",
  people: "headcount",
  attendee: "headcount",
  pax: "headcount",
};

export function extractCounts(text: string): RuleFinding[] {
  const out: RuleFinding[] = [];
  for (const m of text.matchAll(COUNT_REGEX)) {
    const unit = m[1].toLowerCase().replace(/s$/, "");
    const slot = COUNT_SLOT[unit];
    if (!slot) continue;
    const start = m.index!;
    const end = start + m[0].length;
    // "about 50 people", "8-10 pages maybe": an estimate, not a decision.
    const approx = APPROX.test(text.slice(Math.max(0, start - 15), start)) || polarityAt(text, start, end) === "hedged";
    out.push({
      slot,
      kind: approx ? "vague" : "stated",
      value: m[0].trim(),
      start,
      end,
      reason: approx ? "The number is an estimate; confirm it." : "A specific number is given.",
    });
  }
  return out;
}

// ---------- deliverables and project type ----------
// A scored classifier: every type collects points from the words that point to it.
// What the client wants delivered (weight 3) counts more than context words (1-2), and a
// noun right after "for my / for our / of our" is the client's business, not the job
// ("a logo for my website" is a logo job). Ties go to the type mentioned first.
type TypeRule = { re: RegExp; type: ProjectType; weight: number; label?: string };

const TYPE_RULES: TypeRule[] = [
  // website
  { re: /\blanding\s+page\b/gi, type: "website", weight: 3, label: "Landing page" },
  { re: /\b(?:website|web\s+site|web\s?app|webpage|web\s+page|portfolio\s+site|blog\s+site|homepage)\b/gi, type: "website", weight: 3, label: "Website" },
  { re: /\bsite\b/gi, type: "website", weight: 1 },
  // online store
  { re: /\b(?:online\s+(?:store|shop)|e-?commerce(?:\s+(?:site|website|store|platform))?|web\s?shop|shopify\s+store|woocommerce\s+store)\b/gi, type: "online_store", weight: 4, label: "Online store" },
  { re: /\b(?:store|shop)\b/gi, type: "online_store", weight: 1, label: "Online store" },
  { re: /\b(?:cart|checkout|shipping)\b/gi, type: "online_store", weight: 1 },
  // mobile app
  { re: /\b(?:mobile\s+app|android\s+app|ios\s+app|iphone\s+app)\b/gi, type: "mobile_app", weight: 4, label: "Mobile app" },
  { re: /\bapps?\b/gi, type: "mobile_app", weight: 2, label: "Mobile app" },
  { re: /\b(?:play\s+store|app\s+store)\b/gi, type: "mobile_app", weight: 1 },
  // logo and brand
  { re: /\b(?:logos?|brand\s+identity|branding|brand\s+kit|rebrand(?:ing)?)\b/gi, type: "logo_brand", weight: 3, label: "Logo / brand identity" },
  // written content
  { re: /\b(?:articles?|blog\s+posts?|copywriting|copy\s+for|product\s+descriptions?|content\s+writing|newsletters?|scripts?|ebook|e-book|case\s+stud(?:y|ies)|whitepapers?|translat(?:e|ion))\b/gi, type: "content", weight: 3, label: "Written content" },
  { re: /\b(?:write|writer|writing|words|captions?)\b/gi, type: "content", weight: 1 },
  // UI/UX design
  { re: /\b(?:ui\s*\/\s*ux|ux\s*\/\s*ui|ui\s+design|ux\s+design|ux|wireframes?|prototypes?|mock-?ups?|figma\s+designs?|user\s+flows?|design\s+system)\b/gi, type: "ui_design", weight: 3, label: "UI/UX design" },
  { re: /\b(?:screens?|redesign|no\s+development|figma)\b/gi, type: "ui_design", weight: 1.5 },
  // graphics and decks
  { re: /\b(?:pitch\s+deck|deck|slides|presentation|posters?|flyers?|brochures?|banners?|one-?pager|infographics?|(?:business|visiting)\s+cards?|thumbnails?|menu\s+card)\b/gi, type: "design_assets", weight: 3, label: "Design assets" },
  { re: /\b(?:(?:instagram|social(?:\s+media)?|linkedin|facebook)\s+(?:posts?|creatives?|graphics)|creatives|posts)\b/gi, type: "design_assets", weight: 2.5, label: "Social media posts" },
  // video
  { re: /\b(?:videos?|reels?|footage|explainer|motion\s+graphics|animation|animated|youtube\s+shorts|shorts|b-roll|vlog)\b/gi, type: "video", weight: 3, label: "Video" },
  { re: /\b(?:edit(?:ing)?|subtitles?|voice-?over)\b/gi, type: "video", weight: 1.5 },
  // automation
  { re: /\b(?:automate|automation|automations|zapier|make\.com|n8n|workflows?|integromat|webhooks?)\b/gi, type: "automation", weight: 3, label: "Automation workflow" },
  { re: /\b(?:bubble|airtable|google\s+sheets|hubspot|typeform|crm|integrate|sync)\b/gi, type: "automation", weight: 1 },
  // campaign
  { re: /\b(?:ads|ad\s+campaigns?|campaigns?|meta\s+ads|google\s+ads|facebook\s+ads|press\s+release|pr|influencers?|social\s+media\s+(?:management|marketing)|performance\s+marketing)\b/gi, type: "campaign", weight: 3, label: "Marketing campaign" },
  { re: /\b(?:marketing|ad\s+spend|social\s+media|handle\s+our|followers|reach|leads)\b/gi, type: "campaign", weight: 1.5 },
  // data and reports
  { re: /\b(?:dashboards?|power\s*bi|tableau|looker|data\s+pull|pull\s+(?:the\s+)?data|analytics)\b/gi, type: "data_report", weight: 3, label: "Dashboard or report" },
  { re: /\b(?:reports?|reporting|analysis)\b/gi, type: "data_report", weight: 2.5, label: "Dashboard or report" },
  { re: /\b(?:churn|metrics?|kpis?|sql|database|excel|spreadsheet|data)\b/gi, type: "data_report", weight: 1.5 },
  // events
  { re: /\b(?:events?|wedding|reception|conference|party|concert|meetup|offsite|summit|exhibition|launch\s+party)\b/gi, type: "event", weight: 3, label: "Event" },
  { re: /\b(?:guests|venue|catering|decor|attendees|vendors)\b/gi, type: "event", weight: 1.5 },
  // consulting
  { re: /\b(?:coach|coaching|consultant|consulting|consultation|advice|advisor|audit|mentor(?:ing|ship)?|strategy\s+sessions?|workshop|training)\b/gi, type: "consulting", weight: 3, label: "Consulting" },
  { re: /\b(?:sessions?|help\s+me\s+(?:grow|plan|decide|figure))\b/gi, type: "consulting", weight: 1.5 },
  // other software tools
  { re: /\b(?:admin\s+panel|portal|chatbot|bot|plugin|extension|script)\b/gi, type: "other", weight: 2, label: "Software tool" },
];

/** "for my bakery", "of our fitness app": the business, not the job. */
const CONTEXT_BEFORE = /\b(?:for|of|on|in|from|with|about|at)\s+(?:my|our|the|their|your|a|an)\s+(?:[\w'-]+\s+){0,2}$/i;

/** True when the phrase at `start` is the client's business ("a logo for my website"), not the job. */
export function isBusinessContext(text: string, start: number): boolean {
  return CONTEXT_BEFORE.test(text.slice(Math.max(0, start - 40), start));
}

export type TypeGuess = {
  type: ProjectType;
  score: number;
  runnerUp: number;
  /** The winning type clearly beats the rest. */
  confident: boolean;
  /** The strongest phrase naming what to deliver, for the deliverable finding. */
  match: { label: string; start: number; end: number } | null;
};

export function classifyType(text: string): TypeGuess {
  const scores = new Map<ProjectType, { score: number; first: number; best: TypeGuess["match"]; bestW: number }>();
  for (const rule of TYPE_RULES) {
    for (const m of text.matchAll(rule.re)) {
      const start = m.index!;
      const end = start + m[0].length;
      const before = text.slice(Math.max(0, start - 40), start);
      let w = rule.weight;
      if (CONTEXT_BEFORE.test(before)) w *= 0.34;
      const pol = polarityAt(text, start, end);
      if (pol === "negated") continue; // "no development", "we don't need an app"
      if (pol === "hedged") w *= 0.5;
      const s = scores.get(rule.type) ?? { score: 0, first: start, best: null, bestW: 0 };
      s.score += w;
      s.first = Math.min(s.first, start);
      if (rule.label && w > s.bestW) {
        s.best = { label: rule.label, start, end };
        s.bestW = w;
      }
      scores.set(rule.type, s);
    }
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1].score - a[1].score || a[1].first - b[1].first);
  if (!ranked.length || ranked[0][1].score < 1.5) {
    return { type: "other", score: 0, runnerUp: 0, confident: false, match: null };
  }
  const [type, top] = ranked[0];
  const runnerUp = ranked[1]?.[1].score ?? 0;
  return { type, score: top.score, runnerUp, confident: top.score >= 3 && top.score >= runnerUp * 1.5, match: top.best };
}

const BUG_REGEX =
  /\b(?:fix|bug|bugs|slow|crash(?:es|ing)?|broken|not\s+working|doesn'?t\s+work|error|errors|issue|issues|laggy|takes\s+forever|speed\s+up|optimi[sz]e)\b/i;

export function extractDeliverable(text: string): { finding: RuleFinding | null; type: ProjectType; guess: TypeGuess } {
  const isFix = BUG_REGEX.test(text) && /\b(?:my|our|the|existing|current)\s+(?:\w+\s+)?(?:app|website|site|store|shop|page|system|software)\b/i.test(text);
  const guess = classifyType(text);
  if (isFix) {
    // for a fix, the "deliverable" is the fix itself; the problem slot carries it
    return { finding: null, type: "bug_fix", guess: { ...guess, type: "bug_fix", confident: true } };
  }
  const m = guess.match;
  return {
    type: guess.type,
    guess,
    finding: m
      ? {
          slot: "deliverable",
          kind: "stated",
          value: m.label,
          start: m.start,
          end: m.end,
          reason: "The client names what they want.",
        }
      : null,
  };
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
  /\b(android|ios|iphone|ipad|windows|macos|wordpress|shopify|wix|squarespace|webflow|framer|woocommerce|react(?:\s+native)?|next\.?js|flutter|figma|canva|laravel|django|firebase|php|zapier|make\.com|n8n|bubble|airtable|power\s*bi|tableau|looker|postgres(?:ql)?|mysql|google\s+sheets|excel)\b/gi;

/** A named thing the client wants, doesn't want, or isn't sure about. */
function withPolarity(text: string, slot: SlotKey, m: RegExpMatchArray, reason: string): RuleFinding {
  const start = m.index!;
  const end = start + m[0].length;
  const pol = polarityAt(text, start, end);
  if (pol === "negated") {
    return { slot, kind: "stated", value: notNeeded(m[0]), start, end, reason: "The client says this is not needed." };
  }
  if (pol === "hedged") {
    return { slot, kind: "vague", value: m[0], start, end, reason: `The client isn't sure about "${m[0]}" yet.` };
  }
  return { slot, kind: "stated", value: m[0], start, end, reason };
}

export function extractPlatforms(text: string): RuleFinding[] {
  return [...text.matchAll(PLATFORM_REGEX)].map((m) => withPolarity(text, "platform", m, "A platform or tool is named."));
}

// ---------- features and payments ----------
const FEATURE_REGEX =
  /\b(contact\s+form|enquiry\s+form|inquiry\s+form|login|log\s?in|sign\s?up|signup|user\s+accounts?|booking(?:\s+system)?|appointments?|cart|checkout|wishlist|search|filters?|reviews?|ratings?|chat|live\s+chat|whatsapp\s+button|admin\s+panel|dashboard|blog|gallery|newsletter|notifications?|order\s+tracking|multi-?language|map|maps)\b/gi;

const PAYMENT_REGEX =
  /\b(razorpay|stripe|paypal|upi|paytm|phonepe|cash\s+on\s+delivery|cod|payment\s+gateway|card\s+payments?|online\s+payments?)\b/gi;

export function extractFeatures(text: string): RuleFinding[] {
  const out: RuleFinding[] = [];
  for (const m of text.matchAll(FEATURE_REGEX)) out.push(withPolarity(text, "features", m, "A feature is named."));
  for (const m of text.matchAll(PAYMENT_REGEX)) out.push(withPolarity(text, "payments", m, "A payment method is named."));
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

// ---------- persona slots: formats, sizes, subtitles, data, budgets ----------
const FILE_FORMAT_REGEX = /\b(png|svg|jpe?g|pdf|eps|psd|mp4|mov|ai\s+files?|figma\s+files?|source\s+files?|vector\s+files?|editable\s+files?)\b/gi;

export function extractFileFormats(text: string): RuleFinding[] {
  return [...text.matchAll(FILE_FORMAT_REGEX)].map((m) => withPolarity(text, "file_formats", m, "A file format is named."));
}

const DIMENSION_REGEX =
  /\b(?:9:16|16:9|1:1|4:5|4:3|portrait|landscape|vertical|horizontal|square|1080p|720p|a4|a3|a5|\d{3,4}\s?x\s?\d{3,4}(?:\s?px)?)(?![\w:])/gi;

export function extractDimensions(text: string): RuleFinding[] {
  return [...text.matchAll(DIMENSION_REGEX)].map((m) => withPolarity(text, "dimensions", m, "A size or format is named."));
}

const SUBTITLE_REGEX = /\b(subtitles?|closed\s+captions?|captions?|srt)\b/gi;

export function extractSubtitles(text: string): RuleFinding[] {
  return [...text.matchAll(SUBTITLE_REGEX)].map((m) => withPolarity(text, "subtitles", m, "Subtitles are mentioned."));
}

const DATE_RANGE_REGEX =
  /\b(?:(?:for|over|in|from)\s+)?(?:the\s+)?(?:last|past|previous)\s+(?:\d+|one|two|three|six|twelve)\s+(?:days?|weeks?|months?|years?|quarters?)\b|\b(?:q[1-4](?:\s+\d{4})?|fy\s?\d{2,4}|year\s+to\s+date|ytd|this\s+(?:quarter|year))\b/gi;

export function extractDateRange(text: string): RuleFinding[] {
  return [...text.matchAll(DATE_RANGE_REGEX)].map((m) => ({
    slot: "date_range" as SlotKey,
    kind: "stated" as const,
    value: m[0].trim(),
    start: m.index!,
    end: m.index! + m[0].length,
    reason: "The period to cover is given.",
  }));
}

const REFRESH_REGEX = /\b(daily|weekly|monthly|quarterly|real-?time|live\s+data|every\s+(?:day|week|month|morning|monday))\b/gi;

export function extractRefresh(text: string): RuleFinding[] {
  return [...text.matchAll(REFRESH_REGEX)].map((m) => withPolarity(text, "refresh", m, "How often it updates is given."));
}

// "not sure about the budget", "budget not much", "low budget": the client talks about
// a budget but gives no figure. That is Unclear, not Missing.
const VAGUE_BUDGET_REGEX =
  /\b(?:not\s+sure\s+(?:about|of)\s+(?:the\s+|our\s+|my\s+)?budget|budget\s+(?:is\s+)?(?:not\s+much|not\s+fixed|not\s+decided|tight|limited|flexible|open|tbd|small|low)|(?:low|small|limited|tight|flexible|modest)\s+budget|no\s+budget\s+yet|budget\s+(?:is\s+)?to\s+be\s+decided)\b/gi;

export function extractVagueBudget(text: string): RuleFinding[] {
  return [...text.matchAll(VAGUE_BUDGET_REGEX)].map((m) => ({
    slot: "budget" as SlotKey,
    kind: "vague" as const,
    value: m[0].trim(),
    start: m.index!,
    end: m.index! + m[0].length,
    reason: "The client mentions a budget but gives no figure.",
  }));
}

/** Ad spend is a different number from the fee: "Ad spend ₹50,000" -> media budget. */
export function isMediaBudget(text: string, start: number): boolean {
  return /\b(?:ad\s+spend|ads?\s+budget|media\s+budget|spend(?:ing)?\s+(?:of|is)?|boost(?:ing)?\s+budget)\W{0,4}(?:\w+\W{0,3}){0,2}$/i.test(
    text.slice(Math.max(0, start - 30), start),
  );
}

export { quoteOf };
