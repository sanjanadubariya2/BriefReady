import { SLOTS } from "./checklists";
import type { LlmOutput } from "./llm/schema";
import { findQuote, normalize } from "./normalize";
import type { RuleFinding } from "./rules/extractors";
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

export type ValidatedAi = {
  candidates: Candidate[];
  deliverables: { text: string; quote: string; span: [number, number] }[];
  questions: Map<SlotKey, string>;
  dropped: number;
};

/** Keep only AI findings whose quote appears in the request; assign statuses. */
export function validateAi(text: string, out: LlmOutput): ValidatedAi {
  const candidates: Candidate[] = [];
  let dropped = 0;
  for (const f of out.findings) {
    const span = findQuote(text, f.quote);
    if (!span) {
      dropped++;
      continue;
    }
    const quote = text.slice(span[0], span[1]);
    candidates.push({
      slot: f.slot,
      status: decideStatus(f.kind, f.value, quote),
      label: SLOTS[f.slot].label,
      value: clip(f.value.trim() || quote, 80),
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
    deliverables.push({ text: clip(d.text.trim(), 100), quote: text.slice(span[0], span[1]), span });
  }

  const questions = new Map<SlotKey, string>();
  for (const q of out.questions) {
    const t = q.text.trim();
    if (t && !questions.has(q.slot)) questions.set(q.slot, clip(t, 220));
  }

  return { candidates, deliverables, questions, dropped };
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
