// Did the client say they want something, that they don't, or that they aren't sure?
// "No online payments needed" must never become "Payments: confirmed".
// Used by the rules engine (by position in the text) and the AI validator (by quote).

export type Polarity = "positive" | "negated" | "hedged";

const HEDGE =
  /\b(?:maybe|might|perhaps|possibly|probably|not sure|unsure|don'?t know|do not know|not decided|undecided|tbd|to be decided|thinking (?:of|about)|optional|if possible|would be nice|nice to have)\b/i;
const NEGATION =
  /\b(?:no|not|don'?t|do not|doesn'?t|does not|won'?t|will not|without|no need (?:for|of)|skip|never|nor|isn'?t|aren'?t)\b/i;

// "no later than 20 Jan", "not more than 50k" are limits, not negations.
const LIMITS = /\b(?:no|not)\s+(?:later|more|less|earlier|over|above|beyond)\s+than\b|\bnot\s+(?:to\s+)?exceed\b|\bno\s+more\s+than\b/gi;
const stripLimits = (s: string) => s.replace(LIMITS, " ");

// After the phrase: "payments not needed", "a blog later", "login is optional".
const AFTER_NEGATION = /^\s*(?:is|are|will be)?\s*(?:not (?:needed|required|necessary|wanted)|isn'?t needed|aren'?t needed|not a priority|unnecessary)\b/i;
const AFTER_HEDGE = /^\s*(?:is|are|can be)?\s*(?:later|maybe|if possible|optional|in (?:the )?future|for later|eventually|someday|would be nice)\b/i;

// Where a clause starts: sentence punctuation, "but", or a comma that opens a new clause
// (", and we ...", ", we ..."). A list comma ("login, payments") does not break the clause.
const CLAUSE_START = /[.!?;\n]|\bbut\b|\bhowever\b|,\s*(?:and\s+|so\s+)?(?:we|i|they|it|you|he|she|customers|users|people)\b/gi;

function clauseBefore(text: string, start: number): string {
  const from = Math.max(0, start - 60);
  const win = text.slice(from, start);
  let cut = 0;
  for (const m of win.matchAll(CLAUSE_START)) cut = m.index + (/^[.!?;\n]/.test(m[0]) ? 1 : 0);
  return win.slice(cut);
}

function clauseAfter(text: string, end: number): string {
  const win = text.slice(end, end + 40);
  const stop = win.search(/[.!?;\n,]/);
  return stop === -1 ? win : win.slice(0, stop);
}

/** Polarity of the phrase text[start, end) in its clause. */
export function polarityAt(text: string, start: number, end: number): Polarity {
  const before = stripLimits(clauseBefore(text, start));
  const after = clauseAfter(text, end);
  const inside = text.slice(start, end);
  if (HEDGE.test(before) || HEDGE.test(inside) || AFTER_HEDGE.test(after)) return "hedged";
  if (NEGATION.test(before) || AFTER_NEGATION.test(after)) return "negated";
  return "positive";
}

/** Polarity of a whole quote (for AI findings, which come as quotes). */
export function polarityOfQuote(rawQuote: string): Polarity {
  const quote = stripLimits(rawQuote);
  if (HEDGE.test(quote) || /\blater\b/i.test(quote)) return "hedged";
  if (NEGATION.test(quote) || /\bnot (?:needed|required|necessary)\b/i.test(quote)) return "negated";
  return "positive";
}

/** "Not needed: online payments" from "online payments" / "No online payments". */
export function notNeeded(value: string): string {
  const v = value.trim();
  if (/^not needed\b/i.test(v)) return v;
  const core = v
    .replace(/^(?:no|without|don'?t need|do not need|not)\s+/i, "")
    .replace(/\s+(?:not needed|not required|needed|required)$/i, "")
    .trim();
  return `Not needed: ${core || v}`;
}

/** Hedge words that make an approximate count ("about 50 people", "8-10 pages maybe"). */
export const APPROX = /\b(?:about|around|approx(?:imately)?|roughly|maybe|nearly|almost|or so|give or take)\b|~/i;

/**
 * Does the negation in a quote apply to this value? In "contact form, no login" it
 * applies to "login" but not to "contact form".
 */
export function negatesValue(rawQuote: string, value: string): boolean {
  const quote = stripLimits(rawQuote);
  const trailing = /\bnot (?:needed|required|necessary|wanted)\b/i;
  const neg = NEGATION.exec(quote);
  if (!neg && !trailing.test(quote)) return false;
  const word = value
    .toLowerCase()
    .replace(/^not needed:\s*/, "")
    .split(/[^\p{L}\p{N}]+/u)
    .find((w) => w.length > 2 && !/^(?:no|not|need|needed|the|and)$/.test(w));
  if (!word) return true;
  const at = quote.toLowerCase().indexOf(word);
  if (at === -1) return true;
  if (neg && neg.index < at) return true;
  return trailing.test(quote.slice(at));
}
