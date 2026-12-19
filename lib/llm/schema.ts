import { z } from "zod";
import { PROJECT_TYPES, SLOT_KEYS } from "../types";

// What the model is allowed to return. It reports findings with quotes only;
// the server decides statuses, gaps, priorities and the brief.
// Kept free of optional fields and length limits so it works with strict
// JSON-schema modes across providers; lengths are trimmed in code instead.
export const llmOutputSchema = z.object({
  typeEvidence: z
    .string()
    .describe('Exact words from the request (max 8) that name what the client wants delivered, or "" if nothing does'),
  projectType: z.enum(PROJECT_TYPES),
  projectTitle: z.string().describe("Short neutral title, max 6 words, only from stated facts"),
  findings: z.array(
    z.object({
      quote: z.string().describe("Exact words copied from the request, max 15 words"),
      slot: z.enum(SLOT_KEYS),
      kind: z
        .enum(["stated", "vague", "excluded"])
        .describe("stated = clear fact; vague = subjective, approximate or undecided; excluded = the client does NOT want it"),
      value: z.string().describe("Short label of what was said, no added detail"),
      reason: z.string().describe("One short sentence"),
    }),
  ),
  deliverables: z.array(
    z.object({
      text: z.string().describe("A deliverable the client explicitly asked for"),
      quote: z.string().describe("Exact words copied from the request"),
    }),
  ),
  questions: z.array(
    z.object({
      slot: z.enum(SLOT_KEYS),
      text: z.string().describe("One plain-language question a non-technical client can answer in one line"),
    }),
  ),
});

export type LlmOutput = z.infer<typeof llmOutputSchema>;
