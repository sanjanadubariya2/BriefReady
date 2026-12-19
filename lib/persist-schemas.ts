// Zod schemas + size guard for every write to the briefs/profiles tables (server routes and tests).
import { z } from "zod";
import { MAX_PROJECT_CHARS } from "./analyze-limits";
import { MAX_TITLE_CHARS } from "./persist";
import { BRIEF_SECTION_KEYS, PROJECT_TYPES, SLOT_KEYS } from "./types";
import { workProfileSchema } from "./work-profile";

export const MAX_JSON_BYTES = 200 * 1024;

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const id = z.string().min(1).max(120);
const text = z.string().max(20_000);

const itemSchema = z.object({
  id,
  slot: z.enum(SLOT_KEYS),
  status: z.enum(["confirmed", "unclear", "missing"]),
  label: z.string().max(500),
  value: z.string().max(5_000).nullable(),
  quote: z.string().max(MAX_PROJECT_CHARS).nullable(),
  span: z.tuple([z.number().int().min(0), z.number().int().min(0)]).nullable(),
  reason: z.string().max(2_000),
  source: z.enum(["ai", "rules", "checklist"]),
});

const sectionSchema = z.object({
  key: z.enum(BRIEF_SECTION_KEYS),
  title: z.string().max(200),
  content: text,
  itemIds: z.array(id).max(200),
});

const checklistSchema = z.object({
  id,
  text,
  itemId: id.nullable(),
  done: z.boolean(),
});

const questionSchema = z.object({
  id,
  itemId: id.nullable(),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  text,
});

export const editsSchema = z.object({
  title: z.string().max(MAX_TITLE_CHARS),
  brief: z.array(sectionSchema).max(50),
  checklist: z.array(checklistSchema).max(300),
  questions: z.array(questionSchema).max(300),
});

export const analyzeResponseSchema = z.object({
  engine: z.enum(["ai", "basic"]),
  projectType: z.enum(PROJECT_TYPES),
  projectTitle: z.string().max(MAX_TITLE_CHARS),
  originalText: z.string().trim().min(1).max(MAX_PROJECT_CHARS),
  items: z.array(itemSchema).max(300),
  checklist: z.array(checklistSchema).max(300),
  questions: z.array(questionSchema).max(300),
  brief: z.array(sectionSchema).max(50),
  notes: z.array(z.string().max(2_000)).max(20),
  flags: z
    .array(z.object({ id, itemId: id.nullable(), title: z.string().max(200), detail: z.string().max(1_000) }))
    .max(20)
    .optional(),
});

export const createBriefSchema = z.object({ result: analyzeResponseSchema, edits: editsSchema });

/** PATCH body: autosave sends edits; rename sends just a title. */
// { edits } autosave, { title } rename, or { result, edits } after a client reply re-analysis.
export const updateBriefSchema = z
  .object({
    edits: editsSchema.optional(),
    title: z.string().max(MAX_TITLE_CHARS).optional(),
    result: analyzeResponseSchema.optional(),
  })
  .refine((v) => v.edits !== undefined || v.title !== undefined, { message: "Nothing to update" })
  .refine((v) => v.result === undefined || v.edits !== undefined, { message: "A new result needs its edits" });

export const profilePatchSchema = z
  .object({
    default_project_type: z.enum(PROJECT_TYPES).nullable().optional(),
    work_profile: workProfileSchema.nullable().optional(),
  })
  .refine((v) => v.default_project_type !== undefined || v.work_profile !== undefined, { message: "Nothing to update" });

// ---------------------------------------------------------------------------
// Size guard
// ---------------------------------------------------------------------------

export function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function withinSizeLimit(...values: unknown[]): boolean {
  return values.every((v) => jsonBytes(v) <= MAX_JSON_BYTES);
}
