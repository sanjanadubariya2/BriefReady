// Mapping between the in-browser result (AnalyzeResponse + the user's edits)
// and a row in the `briefs` table. Pure and dependency-free (no Zod, no Supabase),
// so client pages can import it cheaply. Write validation lives in persist-schemas.ts.

import { countStatuses } from "./brief";
import {
  PROJECT_TYPES,
  type AnalyzeResponse,
  type BriefSection,
  type ChecklistEntry,
  type ProjectType,
  type Question,
} from "./types";

export const MAX_TITLE_CHARS = 200;
export const UNTITLED = "Untitled project";
export const PAGE_SIZE = 20;

export type BriefEdits = {
  title: string;
  brief: BriefSection[];
  checklist: ChecklistEntry[];
  questions: Question[];
};

/** What is stored in `result`: the analysis without originalText (that lives in its own column). */
export type StoredResult = Omit<AnalyzeResponse, "originalText">;

export type BriefRow = {
  id: string;
  user_id: string;
  title: string;
  project_type: string;
  engine: string;
  original_text: string;
  result: StoredResult;
  edits: BriefEdits;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  share_slug: string | null;
  created_at: string;
  updated_at: string;
};

/** Columns the History list needs (no heavy jsonb). */
export const LIST_COLUMNS =
  "id,user_id,title,project_type,engine,confirmed_count,unclear_count,missing_count,share_slug,created_at,updated_at";
export type BriefListItem = Pick<
  BriefRow,
  | "id"
  | "user_id"
  | "title"
  | "project_type"
  | "engine"
  | "confirmed_count"
  | "unclear_count"
  | "missing_count"
  | "share_slug"
  | "created_at"
  | "updated_at"
>;

export const DETAIL_COLUMNS =
  "id,user_id,title,project_type,engine,original_text,result,edits,confirmed_count,unclear_count,missing_count,share_slug,created_at,updated_at";

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------

export function cleanTitle(title: string): string {
  return title.trim().slice(0, MAX_TITLE_CHARS) || UNTITLED;
}

/** Edits taken from a fresh analysis (nothing changed yet). */
export function editsFromResult(result: AnalyzeResponse): BriefEdits {
  return {
    title: result.projectTitle,
    brief: result.brief,
    checklist: result.checklist,
    questions: result.questions,
  };
}

/** Row values for INSERT. user_id is filled by the database (default auth.uid()). */
export function toInsertRow(result: AnalyzeResponse, edits: BriefEdits) {
  const { originalText, ...stored } = result;
  const c = countStatuses(result.items);
  return {
    title: cleanTitle(edits.title),
    project_type: result.projectType,
    engine: result.engine,
    original_text: originalText,
    result: stored satisfies StoredResult,
    edits,
    confirmed_count: c.confirmed,
    unclear_count: c.unclear,
    missing_count: c.missing,
  };
}

/** Row values for an autosave UPDATE. The title column mirrors edits.title for search and listing. */
export function toUpdateRow(edits: BriefEdits) {
  return { title: cleanTitle(edits.title), edits };
}

/** Rebuild the editor state from a stored row. */
export function fromRow(row: Pick<BriefRow, "original_text" | "result" | "edits" | "title">): {
  result: AnalyzeResponse;
  edits: BriefEdits;
} {
  const result: AnalyzeResponse = { ...row.result, originalText: row.original_text };
  const edits: BriefEdits = {
    // The title column is the source of truth: Rename in History updates only the column.
    title: row.title || row.edits?.title || UNTITLED,
    brief: row.edits?.brief ?? result.brief,
    checklist: row.edits?.checklist ?? result.checklist,
    questions: row.edits?.questions ?? result.questions,
  };
  return { result, edits };
}

export function isProjectType(v: unknown): v is ProjectType {
  return typeof v === "string" && (PROJECT_TYPES as readonly string[]).includes(v);
}

/** Escape LIKE wildcards so a search for "50%" matches literally. */
export function escapeLike(q: string): string {
  return q.replace(/[\\%_]/g, (m) => `\\${m}`);
}
