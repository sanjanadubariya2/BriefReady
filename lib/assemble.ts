import { CHECKLISTS, SECTION_TITLES, SLOTS } from "./checklists";
import { normalize } from "./normalize";
import {
  BRIEF_SECTION_KEYS,
  TO_BE_CONFIRMED,
  type BriefSection,
  type BriefSectionKey,
  type ChecklistEntry,
  type Item,
  type ProjectType,
  type Question,
  type SlotKey,
} from "./types";
import type { Candidate } from "./validator";

const overlaps = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1];

/**
 * Merge rule and AI candidates. Two findings for the same slot over
 * overlapping text become one: the AI wording is kept, and the stricter
 * status wins (Unclear beats Confirmed).
 */
export function mergeCandidates(all: Candidate[]): Candidate[] {
  // AI first so its wording is the one kept
  const sorted = [...all].sort((a, b) => (a.source === b.source ? 0 : a.source === "ai" ? -1 : 1));
  const kept: Candidate[] = [];
  for (const c of sorted) {
    const twin = kept.find((k) => k.slot === c.slot && overlaps(k.span, c.span));
    if (twin) {
      if (c.status === "unclear") twin.status = "unclear";
      if (!twin.question && c.question) twin.question = c.question;
      continue;
    }
    // same slot + same normalised value elsewhere in the text -> keep the first only
    const sameValue = kept.find(
      (k) => k.slot === c.slot && k.status === c.status && normalize(k.value) === normalize(c.value),
    );
    if (sameValue) continue;
    kept.push({ ...c });
  }
  return kept.sort((a, b) => a.span[0] - b.span[0]);
}

export type Assembled = {
  items: Item[];
  questions: Question[];
  checklist: ChecklistEntry[];
  brief: BriefSection[];
};

// Every confirmed value carries the client's exact words so the reader can check it.
const quoteNote = (q: string) => (q ? ` ("${q}")` : "");

export function assemble(opts: {
  text: string;
  projectType: ProjectType;
  projectTitle: string;
  candidates: Candidate[];
  aiQuestions: Map<SlotKey, string>;
  aiDeliverables: { text: string; quote: string }[];
  /** A personalised checklist; defaults to the project type's. */
  checklist?: SlotKey[];
}): Assembled {
  const { projectType, projectTitle, candidates, aiQuestions, aiDeliverables } = opts;
  const checklistSlots = opts.checklist ?? CHECKLISTS[projectType];

  // ---- items ----
  let n = 0;
  const nextId = () => `i${++n}`;
  const items: Item[] = candidates.map((c) => ({
    id: nextId(),
    slot: c.slot,
    status: c.status,
    label: c.label,
    value: c.value,
    quote: c.quote,
    span: c.span,
    reason: c.reason,
    source: c.source,
  }));
  const questionByItem = new Map<string, string | undefined>(
    items.map((it, i) => [it.id, candidates[i].question]),
  );

  for (const slot of checklistSlots) {
    if (!items.some((it) => it.slot === slot)) {
      items.push({
        id: nextId(),
        slot,
        status: "missing",
        label: SLOTS[slot].label,
        value: null,
        quote: null,
        span: null,
        reason: SLOTS[slot].why ? `Not mentioned. ${SLOTS[slot].why}` : "Not mentioned in the request.",
        source: "checklist",
      });
    }
  }

  // ---- questions: one per open slot ----
  const slotOrder: SlotKey[] = [
    ...checklistSlots,
    ...items.map((i) => i.slot).filter((s, idx, arr) => !checklistSlots.includes(s) && arr.indexOf(s) === idx),
  ];
  const questions: Question[] = [];
  let qn = 0;
  for (const slot of slotOrder) {
    const slotItems = items.filter((i) => i.slot === slot);
    if (slotItems.some((i) => i.status === "confirmed")) continue;
    const unclear = slotItems.filter((i) => i.status === "unclear");
    const missing = slotItems.find((i) => i.status === "missing");
    let text: string | undefined = aiQuestions.get(slot);
    let itemId: string | null = null;
    if (unclear.length) {
      itemId = unclear[0].id;
      if (!text) {
        if (unclear.length === 1) {
          text = questionByItem.get(unclear[0].id) ?? `You mentioned "${unclear[0].quote}". ${SLOTS[slot].question}`;
        } else {
          const words = unclear.map((u) => `"${u.quote}"`);
          const joined = words.length === 2 ? words.join(" and ") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
          text = `You mentioned ${joined}. ${SLOTS[slot].question}`;
        }
      }
    } else if (missing) {
      itemId = missing.id;
      text = text ?? SLOTS[slot].question;
    } else continue;
    questions.push({ id: `q${++qn}`, itemId, priority: SLOTS[slot].priority, text });
  }
  questions.sort((a, b) => a.priority - b.priority);

  // ---- checklist ----
  const checklist: ChecklistEntry[] = [];
  const seen = new Set<string>();
  let cn = 0;
  const addEntry = (text: string, itemId: string | null) => {
    const key = normalize(text);
    if (!key || seen.has(key)) return;
    seen.add(key);
    checklist.push({ id: `c${++cn}`, text, itemId, done: false });
  };
  const confirmed = items.filter((i) => i.status === "confirmed");
  if (aiDeliverables.length) {
    for (const d of aiDeliverables) {
      const match = confirmed.find((i) => i.quote && normalize(i.quote).includes(normalize(d.quote)));
      addEntry(d.text, match?.id ?? null);
    }
  } else {
    for (const i of confirmed.filter((i) => i.slot === "deliverable")) addEntry(i.value ?? "", i.id);
  }
  for (const i of confirmed.filter((i) => i.slot === "features")) addEntry(`Feature: ${i.value}`, i.id);
  for (const i of confirmed.filter((i) => i.slot === "pages")) addEntry(`Pages: ${i.value}`, i.id);
  for (const i of confirmed.filter((i) => i.slot === "payments")) addEntry(`Payments: ${i.value}`, i.id);
  for (const i of confirmed.filter((i) => i.slot === "problem")) addEntry(`Fix the problem in: ${i.value}`, i.id);

  // ---- brief ----
  const brief = buildBrief(items, projectType, projectTitle);

  return { items, questions, checklist, brief };
}

function slotLine(slot: SlotKey, items: Item[], withLabel: boolean): string {
  const label = SLOTS[slot].label;
  const prefix = withLabel ? `${label}: ` : "";
  const conf = items.filter((i) => i.slot === slot && i.status === "confirmed");
  if (conf.length) {
    return conf.map((c) => `${prefix}${c.value}${quoteNote(c.quote ?? "")}`).join("\n");
  }
  const unclear = items.filter((i) => i.slot === slot && i.status === "unclear");
  if (unclear.length) {
    const words = unclear.map((u) => `"${u.quote}"`).join(", ");
    return `${prefix}${TO_BE_CONFIRMED}. The client said ${words}, which is not specific.`;
  }
  return `${prefix}${TO_BE_CONFIRMED}`;
}

export function buildBrief(items: Item[], projectType: ProjectType, projectTitle: string): BriefSection[] {
  const checklistSlots = CHECKLISTS[projectType];
  const relevant = new Set<SlotKey>([...checklistSlots, ...items.map((i) => i.slot)]);
  const sections: BriefSection[] = [];

  for (const key of BRIEF_SECTION_KEYS) {
    if (key === "summary") {
      sections.push({ key, title: SECTION_TITLES[key], content: summary(items, projectTitle), itemIds: [] });
      continue;
    }
    const slots = [...relevant].filter((s) => SLOTS[s].section === key);
    if (!slots.length) continue;
    const sectionItems = items.filter((i) => slots.includes(i.slot));
    let content: string;
    if (key === "deliverables") {
      const conf = sectionItems.filter((i) => i.status === "confirmed");
      content = conf.length
        ? conf.map((c) => `- ${c.value}${quoteNote(c.quote ?? "")}`).join("\n")
        : slotLine("deliverable", items, false);
    } else {
      const withLabel = slots.length > 1 || !singleSlotSections.has(key);
      content = slots.map((s) => slotLine(s, items, withLabel)).join("\n");
    }
    sections.push({ key, title: SECTION_TITLES[key], content, itemIds: sectionItems.map((i) => i.id) });
  }
  return sections;
}

const singleSlotSections = new Set<BriefSectionKey>(["timeline", "budget", "done", "design"]);

function summary(items: Item[], projectTitle: string): string {
  const conf = (slot: SlotKey) => items.filter((i) => i.slot === slot && i.status === "confirmed").map((i) => i.value);
  const deliverables = conf("deliverable");
  const open = new Set(items.filter((i) => i.status !== "confirmed").map((i) => i.slot));
  const closed = new Set(items.filter((i) => i.status === "confirmed").map((i) => i.slot));
  for (const s of closed) open.delete(s);
  const parts: string[] = [];
  parts.push(
    deliverables.length
      ? `The client wants: ${deliverables.join(", ")}.`
      : `${projectTitle}. The deliverable is not clearly stated yet.`,
  );
  const deadline = conf("deadline");
  if (deadline.length) parts.push(`Deadline stated: ${deadline[0]}.`);
  const budget = conf("budget");
  if (budget.length) parts.push(`Budget stated: ${budget[0]}.`);
  parts.push(
    open.size === 0
      ? "All checklist decisions are covered by the request."
      : `${open.size} decision${open.size === 1 ? " is" : "s are"} still to be confirmed with the client.`,
  );
  return parts.join(" ");
}
