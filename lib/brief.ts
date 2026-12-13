// Markdown and plain-text export. Pure functions: used in the browser to
// export whatever the user has edited.
import type { BriefSection, ChecklistEntry, Item, Question } from "./types";

export type ExportState = {
  projectTitle: string;
  originalText: string;
  items: Item[];
  brief: BriefSection[];
  checklist: ChecklistEntry[];
  questions: Question[];
  engine: "ai" | "basic";
  date?: Date;
};

export function countStatuses(items: Item[]) {
  return {
    confirmed: items.filter((i) => i.status === "confirmed").length,
    unclear: items.filter((i) => i.status === "unclear").length,
    missing: items.filter((i) => i.status === "missing").length,
  };
}

const quoteBlock = (text: string) =>
  text
    .trim()
    .split(/\r?\n/)
    .map((l) => (l.trim() ? `> ${l}` : ">"))
    .join("\n");

const formatDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function toMarkdown(s: ExportState): string {
  const c = countStatuses(s.items);
  const lines: string[] = [];
  lines.push(`# Project brief: ${s.projectTitle.trim() || "Untitled project"}`);
  lines.push(
    `Draft from BriefReady${s.engine === "basic" ? " (basic analysis)" : " (AI-assisted, checked against the client's words)"}, ${formatDate(
      s.date ?? new Date(),
    )}. ${c.confirmed} confirmed, ${c.unclear} unclear, ${c.missing} missing.`,
  );
  lines.push("");
  lines.push("## Original request");
  lines.push(quoteBlock(s.originalText));
  for (const sec of s.brief) {
    lines.push("");
    lines.push(`## ${sec.title}`);
    lines.push(sec.content.trim() || "To be confirmed");
  }
  lines.push("");
  lines.push("## Deliverables checklist");
  const entries = s.checklist.filter((e) => e.text.trim());
  if (entries.length) {
    for (const e of entries) lines.push(`- [${e.done ? "x" : " "}] ${e.text.trim()}`);
  } else {
    lines.push("- [ ] Deliverables to be confirmed");
  }
  lines.push("");
  lines.push("## Questions for the client");
  const qs = s.questions.filter((q) => q.text.trim());
  if (qs.length) {
    qs.forEach((q, i) => lines.push(`${i + 1}. (P${q.priority}) ${q.text.trim()}`));
  } else {
    lines.push("No open questions.");
  }
  lines.push("");
  return lines.join("\n");
}

export function fileNameFor(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return `brief-${slug || "project"}.md`;
}
