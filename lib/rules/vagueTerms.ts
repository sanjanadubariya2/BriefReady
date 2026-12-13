import type { SlotKey } from "../types";

export type VagueCategory =
  | "time"
  | "style"
  | "quality"
  | "size"
  | "price"
  | "comparison"
  | "problem";

type CategoryInfo = {
  slot: SlotKey;
  terms: string[];
  question: (term: string) => string;
  reason: (term: string) => string;
};

export const VAGUE_CATEGORIES: Record<VagueCategory, CategoryInfo> = {
  time: {
    slot: "deadline",
    terms: [
      "asap",
      "a.s.a.p",
      "quickly",
      "quick",
      "urgent",
      "urgently",
      "soon",
      "as soon as possible",
      "immediately",
      "at the earliest",
      "right away",
      "jaldi",
    ],
    question: (t) => `You mentioned "${t}". What is the exact date you need this by?`,
    reason: (t) => `"${t}" gives no date or deadline.`,
  },
  style: {
    slot: "design_refs",
    terms: [
      "modern",
      "clean",
      "minimal",
      "minimalist",
      "simple",
      "attractive",
      "eye-catching",
      "eye catching",
      "premium",
      "professional",
      "trendy",
      "unique",
      "nice",
      "beautiful",
      "sleek",
      "stylish",
      "elegant",
      "cool",
      "fancy",
      "classy",
    ],
    question: (t) => `What does "${t}" mean to you? Can you share 2 or 3 examples you like?`,
    reason: (t) => `"${t}" can be read many ways; no reference given.`,
  },
  quality: {
    slot: "done",
    terms: [
      "user-friendly",
      "user friendly",
      "easy to use",
      "high quality",
      "high-quality",
      "seamless",
      "robust",
      "secure",
      "scalable",
      "seo-friendly",
      "seo friendly",
      "optimised",
      "optimized",
      "fast",
      "fast loading",
      "best",
      "perfect",
    ],
    question: (t) => `How will we check that it is "${t}"? Is there a measurable target?`,
    reason: (t) => `"${t}" has no measurable target.`,
  },
  size: {
    slot: "features",
    terms: ["a few", "few", "basic", "standard", "etc", "etc.", "and so on", "some features", "some pages"],
    question: (t) => `Can you list exactly what "${t}" includes?`,
    reason: (t) => `"${t}" does not say how much or which ones.`,
  },
  price: {
    slot: "budget",
    terms: ["cheap", "affordable", "budget-friendly", "budget friendly", "reasonable", "low cost", "low-cost", "inexpensive", "not too expensive"],
    question: () => "What budget range do you have in mind?",
    reason: (t) => `"${t}" is not a budget figure.`,
  },
  comparison: {
    slot: "design_refs",
    terms: [], // matched by pattern below
    question: (t) => `You said "${t}". Which parts do you want: the look, the features, or both?`,
    reason: (t) => `"${t}" does not say which parts to copy.`,
  },
  problem: {
    slot: "done",
    terms: ["slow", "laggy", "lagging", "buggy", "broken", "not working", "crashes", "crashing", "keeps crashing", "takes forever", "doesn't work", "does not work", "glitchy"],
    question: (t) => `You mentioned "${t}". What result would count as fixed (for example, a target load time)?`,
    reason: (t) => `"${t}" gives no measurable target for the fix.`,
  },
};

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

type Term = { term: string; category: VagueCategory };

const ALL_TERMS: Term[] = (Object.keys(VAGUE_CATEGORIES) as VagueCategory[])
  .flatMap((category) => VAGUE_CATEGORIES[category].terms.map((term) => ({ term, category })))
  // longest first so "as soon as possible" wins over "soon"
  .sort((a, b) => b.term.length - a.term.length);

const TERM_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}])(${ALL_TERMS.map((t) => escapeRegex(t.term)).join("|")})(?![\\p{L}\\p{N}])`,
  "giu",
);

// "like Etsy", "similar to Amazon", "same as Zomato" — a capitalised name after the phrase.
const COMPARISON_REGEX =
  /\b(?:like|similar to|same as|just like|inspired by)\s+(?:the\s+)?([A-Z][\w.&'-]*(?:\s+[A-Z][\w.&'-]*){0,2})/g;

export type VagueMatch = {
  term: string; // the exact text as written
  category: VagueCategory;
  start: number;
  end: number;
};

const TERM_LOOKUP = new Map(ALL_TERMS.map((t) => [t.term, t.category]));

export function findVagueTerms(text: string): VagueMatch[] {
  const out: VagueMatch[] = [];
  for (const m of text.matchAll(TERM_REGEX)) {
    const raw = m[0];
    const category = TERM_LOOKUP.get(raw.toLowerCase());
    if (!category) continue;
    out.push({ term: raw, category, start: m.index!, end: m.index! + raw.length });
  }
  for (const m of text.matchAll(COMPARISON_REGEX)) {
    const raw = m[0];
    out.push({ term: raw, category: "comparison", start: m.index!, end: m.index! + raw.length });
  }
  // drop matches fully inside a longer match
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: VagueMatch[] = [];
  for (const m of out) {
    const inside = kept.some((k) => m.start >= k.start && m.end <= k.end);
    if (!inside) kept.push(m);
  }
  return kept;
}

/** True when the text contains at least one listed vague term. */
export function containsVagueTerm(text: string): boolean {
  return findVagueTerms(text).length > 0;
}
