// Turn a project into Notion blocks. Pure: no network, no env, so it is easy to test.
// API calls live in notion-api.ts (server only).
import { splitConversation } from "./changes";
import type { BriefEdits } from "./persist";
import { bestPerSlot, readiness } from "./readiness";
import { PROJECT_TYPE_LABELS, type AnalyzeResponse, type Item } from "./types";
import { NOTE_LABEL, displayName, type ProjectNote } from "./notes";

/** Notion limits: 2,000 characters per text object, 100 blocks per request. */
export const NOTION_TEXT_MAX = 2000;
export const NOTION_BATCH = 100;

type RichText = { type: "text"; text: { content: string; link?: { url: string } | null }; annotations?: { bold?: boolean; italic?: boolean; color?: string } };
export type NotionBlock = { object: "block"; type: string; [key: string]: unknown };

/** Split text into Notion text objects of at most 2,000 characters. */
export function richText(content: string, annotations?: RichText["annotations"]): RichText[] {
  const out: RichText[] = [];
  const text = content || " ";
  for (let i = 0; i < text.length; i += NOTION_TEXT_MAX) {
    out.push({ type: "text", text: { content: text.slice(i, i + NOTION_TEXT_MAX) }, ...(annotations ? { annotations } : {}) });
  }
  return out.slice(0, 100);
}

const block = (type: string, body: Record<string, unknown>): NotionBlock => ({ object: "block", type, [type]: body });
const heading = (text: string, level: 2 | 3 = 2) => block(`heading_${level}`, { rich_text: richText(text) });
const paragraph = (text: string) => block("paragraph", { rich_text: richText(text) });
const bullet = (parts: RichText[]) => block("bulleted_list_item", { rich_text: parts });
const numbered = (text: string) => block("numbered_list_item", { rich_text: richText(text) });
const quote = (text: string) => block("quote", { rich_text: richText(text) });
const callout = (text: string, emoji: string) => block("callout", { rich_text: richText(text), icon: { type: "emoji", emoji } });
const divider = () => block("divider", {});

function itemLine(i: Item): RichText[] {
  const parts: RichText[] = [...richText(`${i.label}: `, { bold: true })];
  if (i.value) parts.push(...richText(i.value));
  if (i.quote) parts.push(...richText(`  “${i.quote}”`, { italic: true, color: "gray" }));
  if (i.status === "missing") parts.push(...richText(i.reason, { color: "gray" }));
  return parts.slice(0, 100);
}

export type NotionProject = {
  result: AnalyzeResponse;
  edits: BriefEdits;
  notes?: ProjectNote[];
  /** Link back to the project in BriefReady. */
  url?: string;
};

/** The page title Notion shows. */
export function notionTitle(p: NotionProject): string {
  return (p.edits.title.trim() || p.result.projectTitle || "Project brief").slice(0, 200);
}

/** All blocks for the page, in order. Callers send them in batches of NOTION_BATCH. */
export function buildNotionBlocks(p: NotionProject): NotionBlock[] {
  const { result, edits } = p;
  const best = [...bestPerSlot(result.items).values()];
  const r = readiness(result.items);
  const blocks: NotionBlock[] = [];

  blocks.push(
    callout(
      `${PROJECT_TYPE_LABELS[result.projectType]} · ${r.ready ? "Ready to quote" : `${r.settled} of ${r.total} must-haves settled`}` +
        (result.engine === "basic" ? " · Basic analysis (rules only)" : ""),
      r.ready ? "✅" : "📝",
    ),
  );
  if (p.url) blocks.push(block("paragraph", { rich_text: [{ type: "text", text: { content: "Open in BriefReady", link: { url: p.url } } }] }));

  const groups: [string, Item["status"]][] = [
    ["Confirmed", "confirmed"],
    ["Unclear", "unclear"],
    ["Missing", "missing"],
  ];
  for (const [title, status] of groups) {
    const items = best.filter((i) => i.status === status);
    if (!items.length) continue;
    blocks.push(heading(`${title} · ${items.length}`));
    for (const i of items) blocks.push(bullet(itemLine(i)));
  }

  const questions = edits.questions.filter((q) => q.text.trim()).sort((a, b) => a.priority - b.priority);
  if (questions.length) {
    blocks.push(heading("Questions for the client"));
    for (const q of questions) blocks.push(numbered(q.text.trim()));
  }

  const sections = edits.brief.filter((s) => s.content.trim());
  if (sections.length) {
    blocks.push(heading("Brief"));
    for (const s of sections) {
      blocks.push(heading(s.title, 3));
      for (const para of s.content.split(/\n{2,}/)) if (para.trim()) blocks.push(paragraph(para.trim()));
    }
  }

  const checklist = edits.checklist.filter((c) => c.text.trim());
  if (checklist.length) {
    blocks.push(heading("Deliverables"));
    for (const c of checklist) blocks.push(block("to_do", { rich_text: richText(c.text.trim()), checked: c.done }));
  }

  blocks.push(divider(), heading("Conversation"));
  const turnTitle = { message: "First message", reply: "Client reply", email: "Client email", call: "From the call" } as const;
  for (const t of splitConversation(result.originalText)) {
    blocks.push(heading(turnTitle[t.kind], 3), quote(t.text));
  }

  const notes = (p.notes ?? []).filter((n) => n.kind === "note" || n.kind === "call");
  if (notes.length) {
    blocks.push(heading("Team notes"));
    for (const n of notes) {
      const who = n.author_name ? displayName(n.author_name) : "Someone";
      blocks.push(heading(`${NOTE_LABEL[n.kind]} · ${who} · ${n.created_at.slice(0, 10)}`, 3));
      for (const para of n.body.split(/\n{2,}/).slice(0, 40)) if (para.trim()) blocks.push(paragraph(para.trim()));
    }
  }
  return blocks;
}

/** Split blocks into request-sized batches. */
export function batches<T>(list: T[], size = NOTION_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** The title of a Notion page object from the API (search results). */
export function pageTitle(page: { properties?: Record<string, { type?: string; title?: { plain_text?: string }[] }> }): string {
  for (const prop of Object.values(page.properties ?? {})) {
    if (prop?.type === "title") return (prop.title ?? []).map((t) => t.plain_text ?? "").join("").trim() || "Untitled";
  }
  return "Untitled";
}

/** Notion ids come with or without dashes; store and compare them without. */
export function compactId(id: string): string {
  return id.replace(/-/g, "").toLowerCase();
}
