import type { ProjectType } from "../types";
import {
  extractContentOwner,
  extractCounts,
  extractDateRange,
  extractDates,
  extractDeliverable,
  extractDimensions,
  extractFeatures,
  extractFileFormats,
  extractFixDeliverable,
  extractMoney,
  extractPlatforms,
  extractRefresh,
  extractSubtitles,
  extractUsage,
  extractVagueBudget,
  type RuleFinding,
  type TypeGuess,
} from "./extractors";
import { findVagueTerms, VAGUE_CATEGORIES } from "./vagueTerms";

export type RulesResult = {
  projectType: ProjectType;
  /** How sure the keyword classifier is; used to overrule an AI type that has no evidence. */
  typeGuess: TypeGuess;
  findings: RuleFinding[];
  vagueQuestions: Map<string, string>; // key `${start}:${end}` -> question text
};

/** Deterministic extraction. Always runs, with or without the AI. */
export function runRules(text: string, now = new Date()): RulesResult {
  const findings: RuleFinding[] = [];
  const vagueQuestions = new Map<string, string>();

  const { finding: deliverable, type, guess } = extractDeliverable(text);
  if (deliverable) findings.push(deliverable);
  if (type === "bug_fix") {
    const fix = extractFixDeliverable(text);
    if (fix) findings.push(fix);
  }

  // In a fix job, a named feature ("checkout") is where the problem is.
  const features = extractFeatures(text).map((f) =>
    type === "bug_fix" && f.slot === "features"
      ? {
          ...f,
          slot: "problem" as const,
          // "the cart doesn't load" describes the problem, not a feature they don't want
          kind: "stated" as const,
          value: text.slice(f.start, f.end),
          reason: "The client names where the problem happens.",
        }
      : f,
  );

  findings.push(
    ...extractDates(text, now),
    ...extractMoney(text),
    ...extractCounts(text),
    ...extractPlatforms(text),
    ...features,
    ...extractContentOwner(text),
    ...(type === "logo_brand" ? extractUsage(text) : []),
    ...extractVagueBudget(text),
    ...(["logo_brand", "design_assets", "ui_design", "video", "content"].includes(type) ? extractFileFormats(text) : []),
    ...(["video", "design_assets", "ui_design"].includes(type) ? extractDimensions(text) : []),
    ...(type === "video" ? extractSubtitles(text) : []),
    ...(type === "data_report" ? [...extractDateRange(text), ...extractRefresh(text)] : []),
  );

  for (const v of findVagueTerms(text)) {
    const info = VAGUE_CATEGORIES[v.category];
    // "slow" etc. only describe a problem when this is a fix job
    if (v.category === "problem" && type !== "bug_fix") continue;
    findings.push({
      slot: info.slot,
      kind: "vague",
      value: v.term,
      start: v.start,
      end: v.end,
      reason: info.reason(v.term),
    });
    vagueQuestions.set(`${v.start}:${v.end}`, info.question(v.term));
  }

  return { projectType: type, typeGuess: guess, findings, vagueQuestions };
}
