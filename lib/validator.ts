import { SLOTS } from "./checklists";
import type { LlmOutput } from "./llm/schema";
import { findQuote, normalize } from "./normalize";
import type { RuleFinding } from "./rules/extractors";
import { negatesValue, notNeeded, polarityOfQuote } from "./rules/polarity";
import { containsVagueTerm } from "./rules/vagueTerms";
import type { SlotKey } from "./types";

/** A finding with a verified quote, before ids are assigned. */
export type Candidate = {
  slot: SlotKey;
  status: "confirmed" | "unclear";
  label: string;
  value: string;
  quote: string; // exact text from the original request
  span: [number, number];
  reason: string;
  source: "ai" | "rules";
  question?: string;
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

function numbersIn(s: string): string[] {
  return (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, ""));
}

/**
 * Number guard: a value may not contain a number that is not in its quote.
 * Stops the model turning "around 40k" into "₹45,000".
 */
export function hasUnquotedNumber(value: string, quote: string): boolean {
  const q = numbersIn(normalize(quote));
  return numbersIn(normalize(value)).some((n) => !q.includes(n));
}

/** Decide a status for a finding. The model never decides this on its own. */
export function decideStatus(kind: "stated" | "vague", value: string, quote: string): "confirmed" | "unclear" {
  if (kind === "vague") return "unclear";
  if (containsVagueTerm(value)) return "unclear";
  if (hasUnquotedNumber(value, quote)) return "unclear";
  return "confirmed";
}

// ---------------------------------------------------------------------------
// Guards against a finding landing in the wrong slot or with the wrong polarity
// ---------------------------------------------------------------------------

/** Things a client can decide they don't need ("no online payments"). */
const NEGATABLE = new Set<SlotKey>([
  "features",
  "payments",
  "platform",
  "hosting",
  "maintenance",
  "shipping",
  "integrations",
  "subtitles",
  "vendors",
  "file_formats",
  "access",
  "responsive",
  "brand_assets",
  "approvals",
  "rights",
  "pages",
  "deliverable",
]);

/** Numbers-or-nothing decisions: "no rush" or "budget not much" is Unclear, never a fact. */
const NEEDS_FIGURE = new Set<SlotKey>(["deadline", "budget", "media_budget", "pages", "product_count", "headcount", "length"]);

/** Slots that only make sense for some project types. Anything else is fine on any project. */
const TYPE_SPECIFIC: Partial<Record<SlotKey, readonly string[]>> = {
  product_count: ["online_store", "website", "mobile_app"],
  shipping: ["online_store", "event"],
  headcount: ["event"],
  venue: ["event"],
  vendors: ["event"],
  media_budget: ["campaign"],
  metrics: ["data_report", "campaign", "consulting"],
  date_range: ["data_report"],
  refresh: ["data_report", "automation"],
  subtitles: ["video"],
  edge_cases: ["automation"],
  data_ownership: ["automation", "consulting"],
  goals: ["consulting", "campaign"],
  problem: ["bug_fix"],
};

const MONEY_WORDS =
  /\d|₹|\$|€|£|\b(?:rs|inr|usd|aed|budget|cost|costs|price|pricing|pay|paid|spend|afford|cheap|expensive|lakh|lakhs|lac|crore|k|free|fee|fees|rate|quote|paisa|rupees|dollars)\b/i;
const TIME_WORDS =
  /\d|\b(?:asap|a\.s\.a\.p|urgent|urgently|soon|quick|quickly|fast|today|tonight|tomorrow|week|weeks|weekend|month|months|year|day|days|deadline|launch|live|before|until|end of|jaldi|rush|immediately|morning|evening|next|this|q[1-4]|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|diwali|christmas|eid|holi|new year)\b/i;
const NUMBER_WORDS =
  /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|thousand|dozen|single|couple|few|several|some|many|handful|lots|multiple)\b/i;
const PERIOD_WORDS = /\d|\b(?:last|past|previous|this|year|quarter|month|week|ytd|fy|q[1-4]|since|from|to)\b/i;

/** Does the quote even talk about this slot? A deadline quote with no time word is a mis-slot. */
function quoteFitsSlot(slot: SlotKey, quote: string): boolean {
  switch (slot) {
    case "budget":
    case "media_budget":
      return MONEY_WORDS.test(quote);
    case "deadline":
      // "60 second reel" is a length, not a date
      if (/\b\d+\s*(?:-\s*)?(?:seconds?|secs?|minutes?|mins?|words?|slides?|pages?)\b/i.test(quote) && !/\b(?:by|before|until|deadline|due)\b/i.test(quote)) return false;
      return TIME_WORDS.test(quote);
    case "date_range":
      return PERIOD_WORDS.test(quote);
    case "pages":
      // "home, about, services and contact" lists pages without a number
      return NUMBER_WORDS.test(quote) || /,|\band\b/i.test(quote) || /\bpages?\b|\bscreens?\b/i.test(quote);
    case "product_count":
    case "headcount":
    case "length":
      return NUMBER_WORDS.test(quote) || /\b(?:long|short|brief|quick)\b/i.test(quote);
    default:
      return true;
  }
}

function slotAllowed(slot: SlotKey, projectType: string | undefined, allowed: ReadonlySet<SlotKey> | null): boolean {
  if (!projectType) return true;
  if (allowed?.has(slot)) return true;
  const only = TYPE_SPECIFIC[slot];
  return !only || only.includes(projectType);
}

type Judged = { status: "confirmed" | "unclear"; value: string } | null;

/**
 * The final word on one AI finding. The model's `kind` is a hint: the quote's own words
 * (negation, hedges, figures) decide, so "no online payments" can't become "Payments: confirmed".
 */
export function judgeFinding(f: { slot: SlotKey; kind: "stated" | "vague" | "excluded"; value: string }, quote: string): Judged {
  const value = f.value.trim() || quote;
  if (!quoteFitsSlot(f.slot, quote)) return null;
  const pol = polarityOfQuote(quote);

  if (f.kind === "excluded" || (f.kind === "stated" && pol === "negated" && negatesValue(quote, value))) {
    // Only things a client can turn down are "not needed"; "no rush" or "no budget yet" is undecided.
    if (NEGATABLE.has(f.slot) && pol !== "hedged") return { status: "confirmed", value: notNeeded(value) };
    if (f.slot === "problem" || f.slot === "done") return { status: decideStatus("stated", value, quote), value };
    return { status: "unclear", value };
  }
  if (pol === "hedged") return { status: "unclear", value };

  let status = decideStatus(f.kind, value, quote);
  // An amount or count with no figure is not a fact ("budget is flexible", "a long video").
  const figureOptional = f.slot === "deadline" || f.slot === "pages";
  if (status === "confirmed" && NEEDS_FIGURE.has(f.slot) && !figureOptional && !/\d/.test(quote) && !NUMBER_WORDS.test(quote)) {
    status = "unclear";
  }
  // Negation that doesn't apply to the value ("contact form, no login" for "Contact form") is fine.
  if (pol === "negated" && NEEDS_FIGURE.has(f.slot) && f.slot !== "pages") status = "unclear";
  return { status, value };
}

export type ValidatedAi = {
  candidates: Candidate[];
  deliverables: { text: string; quote: string; span: [number, number] }[];
  questions: Map<SlotKey, string>;
  /** Findings whose quote isn't in the request. */
  dropped: number;
  /** Findings that quote the request but don't fit their slot or the project type. */
  misplaced: number;
};

export type ValidateOptions = {
  /** The project type already decided; findings for slots of other trades are dropped. */
  projectType?: string;
  /** The (personal) checklist for that type: always allowed. */
  allowedSlots?: readonly SlotKey[];
};

/** Keep only AI findings whose quote appears in the request; assign statuses. */
export function validateAi(text: string, out: LlmOutput, opts: ValidateOptions = {}): ValidatedAi {
  const allowed = opts.allowedSlots ? new Set(opts.allowedSlots) : null;
  const candidates: Candidate[] = [];
  let dropped = 0;
  let misplaced = 0;
  for (const f of out.findings) {
    const span = findQuote(text, f.quote);
    if (!span) {
      dropped++;
      continue;
    }
    if (!slotAllowed(f.slot, opts.projectType, allowed)) {
      misplaced++;
      continue;
    }
    const quote = text.slice(span[0], span[1]);
    const judged = judgeFinding(f, quote);
    if (!judged) {
      misplaced++;
      continue;
    }
    candidates.push({
      slot: f.slot,
      status: judged.status,
      label: SLOTS[f.slot].label,
      value: clip(judged.value, 80),
      quote,
      span,
      reason: clip(f.reason.trim(), 160),
      source: "ai",
    });
  }

  const deliverables: ValidatedAi["deliverables"] = [];
  for (const d of out.deliverables) {
    const span = findQuote(text, d.quote);
    if (!span) continue;
    if (hasUnquotedNumber(d.text, d.quote)) continue;
    const quote = text.slice(span[0], span[1]);
    // "we don't need a logo" or "maybe a blog later" is not something to deliver
    if (polarityOfQuote(quote) !== "positive") continue;
    deliverables.push({ text: clip(d.text.trim(), 100), quote, span });
  }

  const questions = new Map<SlotKey, string>();
  for (const q of out.questions) {
    const t = q.text.trim();
    if (!t || questions.has(q.slot)) continue;
    if (!slotAllowed(q.slot, opts.projectType, allowed)) continue;
    questions.set(q.slot, clip(t, 220));
  }

  return { candidates, deliverables, questions, dropped, misplaced };
}

/** Rule findings already carry exact spans; convert them to candidates. */
export function fromRules(text: string, findings: RuleFinding[], vagueQuestions: Map<string, string>): Candidate[] {
  return findings.map((f) => ({
    slot: f.slot,
    status: f.kind === "vague" ? "unclear" : "confirmed",
    label: SLOTS[f.slot].label,
    value: f.value,
    quote: text.slice(f.start, f.end),
    span: [f.start, f.end] as [number, number],
    reason: f.reason,
    source: "rules" as const,
    question: vagueQuestions.get(`${f.start}:${f.end}`),
  }));
}
