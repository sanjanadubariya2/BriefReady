import { assemble, mergeCandidates } from "./assemble";
import { callLlm } from "./llm/client";
import type { LlmOutput } from "./llm/schema";
import { computeFlags } from "./flags";
import { runRules } from "./rules";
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

  const ruleCandidates = fromRules(text, rules.findings, rules.vagueQuestions);
  let aiCandidates: ReturnType<typeof validateAi>["candidates"] = [];
  let aiQuestions = new Map<SlotKey, string>();
  let aiDeliverables: { text: string; quote: string }[] = [];
  let dropped = 0;
  if (llmOut) {
    const v = validateAi(text, llmOut);
    aiCandidates = v.candidates;
    aiQuestions = v.questions;
    aiDeliverables = v.deliverables;
    dropped = v.dropped;
  }

  // Without the AI, the rules only know the web types; a video editor's "other" is a video.
  const ruleType = rules.projectType === "other" && profile ? profile.types[0] : rules.projectType;
  const projectType: ProjectType = hint ?? llmOut?.projectType ?? ruleType;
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
    checklist: personalChecklist(projectType, profile),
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
