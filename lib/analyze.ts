import { assemble, mergeCandidates } from "./assemble";
import { callLlm } from "./llm/client";
import type { LlmOutput } from "./llm/schema";
import { computeFlags } from "./flags";
import { findQuote } from "./normalize";
import { runRules, type RulesResult } from "./rules";
import { isBusinessContext } from "./rules/extractors";
import { PROJECT_TYPE_LABELS, type AnalyzeResponse, type ProjectType, type SlotKey } from "./types";
import { fromRules, validateAi } from "./validator";
import { personalChecklist, personaLine, type WorkProfile } from "./work-profile";

export { MAX_CHARS, MIN_CHARS } from "./analyze-limits";

type Options = {
  projectType?: ProjectType | "auto";
  /** For tests: inject the model output instead of calling a provider. */
  llm?: (text: string, hint: ProjectType | null, persona?: string) => Promise<LlmOutput | null>;
  now?: Date;
  /** The user's work profile: personalises types, checklist and flags. Never stored here. */
  profile?: WorkProfile | null;
};

/**
 * The whole analysis: rules always run, the AI adds findings when available,
 * the validator keeps only findings that quote the request exactly, and the
 * server (not the model) decides statuses, gaps, questions and the brief.
 */
export async function analyze(rawText: string, opts: Options = {}): Promise<AnalyzeResponse> {
  const text = rawText.replace(/\r\n/g, "\n").trim();
  const hint = opts.projectType && opts.projectType !== "auto" ? opts.projectType : null;

  const rules = runRules(text, opts.now);
  const profile = opts.profile ?? null;
  const llmOut = await (opts.llm ?? callLlm)(text, hint, profile ? personaLine(profile) : undefined);

  // Without the AI, a request the rules can't place falls back to the user's main type.
  const ruleType = rules.projectType === "other" && profile ? profile.types[0] : rules.projectType;
  const projectType: ProjectType = hint ?? (llmOut ? arbitrateType(text, llmOut, rules) : ruleType);
  const checklist = personalChecklist(projectType, profile);

  const ruleCandidates = fromRules(text, rules.findings, rules.vagueQuestions);
  let aiCandidates: ReturnType<typeof validateAi>["candidates"] = [];
  let aiQuestions = new Map<SlotKey, string>();
  let aiDeliverables: { text: string; quote: string }[] = [];
  let dropped = 0;
  if (llmOut) {
    const v = validateAi(text, llmOut, { projectType, allowedSlots: checklist });
    aiCandidates = v.candidates;
    aiQuestions = v.questions;
    aiDeliverables = v.deliverables;
    dropped = v.dropped;
  }

  const candidates = mergeCandidates([...aiCandidates, ...ruleCandidates]);
  const aiTitle = llmOut?.projectTitle?.trim();
  const projectTitle =
    aiTitle && aiTitle.length <= 60 && !/\d/.test(aiTitle)
      ? aiTitle
      : `${PROJECT_TYPE_LABELS[projectType]} project`;

  const assembled = assemble({
    text,
    projectType,
    projectTitle,
    candidates,
    aiQuestions,
    aiDeliverables,
    checklist,
  });

  const notes: string[] = [];
  const hasSubstance = candidates.some((c) =>
    ["deliverable", "features", "pages", "problem", "product_count"].includes(c.slot),
  );
  // When the user's profile supplied the type, the rules just don't know that trade's words.
  const typeFromProfile = !hint && !llmOut && ruleType !== rules.projectType;
  if (!hasSubstance && !typeFromProfile) {
    notes.push(
      "This doesn't look like a project request yet. Paste the client's message as you received it, or pick a project type.",
    );
  }
  if (dropped > 0) {
    notes.push(
      `${dropped} AI suggestion${dropped === 1 ? " was" : "s were"} removed because ${dropped === 1 ? "it" : "they"} did not quote the request exactly.`,
    );
  }

  return {
    engine: llmOut ? "ai" : "basic",
    projectType,
    projectTitle,
    originalText: text,
    ...assembled,
    notes,
    ...(profile ? { flags: computeFlags(assembled.items, profile, opts.now) } : {}),
  };
}

/**
 * The AI's project type, unless its evidence doesn't hold up. The keyword classifier wins when
 * the AI quotes nothing that names the deliverable (or only the client's business, as in
 * "a logo for my website"), or says "other", and the classifier clearly points elsewhere.
 */
export function arbitrateType(text: string, out: LlmOutput, rules: RulesResult): ProjectType {
  const ai = out.projectType;
  const ruled = rules.projectType;
  if (ai === ruled || ruled === "other" || !rules.typeGuess.confident) return ai;
  if (ai === "other") return ruled;
  const evidence = out.typeEvidence?.trim();
  const span = evidence ? findQuote(text, evidence) : null;
  if (!span) return ruled;
  if (isBusinessContext(text, span[0])) return ruled;
  return ai;
}
