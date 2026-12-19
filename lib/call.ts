// The live call assistant's logic: what to analyse, the agenda, and the saved summary.
// Pure, so it can be tested without a microphone.
import { MAX_PROJECT_CHARS, MIN_CHARS } from "./analyze-limits";
import { appendTurn, diffItems } from "./changes";
import { bestPerSlot } from "./readiness";
import type { AnalyzeResponse, Item, Question, SlotKey } from "./types";

export type CallLine = { speaker: "you" | "client" | "call"; text: string; at: number };

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** What the client said. Your own lines are left out: only the client's words can confirm a point. */
export function clientSpeech(lines: CallLine[]): string {
  return lines
    .filter((l) => l.speaker !== "you")
    .map((l) => l.text.trim())
    .filter(Boolean)
    .join("\n");
}

/**
 * The text to analyse: the project so far plus the call as a "Call notes" turn. When the
 * call is longer than the room left, the most recent part is kept (cut at a line break).
 */
export function callAnalysisText(base: string | null, speech: string, max = MAX_PROJECT_CHARS): string | null {
  const said = speech.trim();
  if (!said) return null;
  if (!base) {
    if (said.length < MIN_CHARS) return null;
    return said.length <= max ? said : trimToLast(said, max);
  }
  const room = max - appendTurn(base, "call", "").length - 1;
  if (room < MIN_CHARS) return null;
  return appendTurn(base, "call", said.length <= room ? said : trimToLast(said, room));
}

function trimToLast(text: string, max: number): string {
  const tail = text.slice(-max);
  const nl = tail.indexOf("\n");
  return (nl >= 0 && nl < max * 0.3 ? tail.slice(nl + 1) : tail).trim();
}

export type AgendaItem = { slot: SlotKey; label: string; question: string; priority: 1 | 2 | 3 };

/** Open questions, most important first, keyed by slot so they survive re-analysis. */
export function agendaFrom(result: Pick<AnalyzeResponse, "items"> & { questions: Question[] }, limit = 8): AgendaItem[] {
  const byId = new Map(result.items.map((i) => [i.id, i]));
  const seen = new Set<SlotKey>();
  const out: AgendaItem[] = [];
  for (const q of [...result.questions].sort((a, b) => a.priority - b.priority)) {
    const item = q.itemId ? byId.get(q.itemId) : undefined;
    if (!item || item.status === "confirmed" || seen.has(item.slot) || !q.text.trim()) continue;
    seen.add(item.slot);
    out.push({ slot: item.slot, label: item.label, question: q.text.trim(), priority: q.priority });
    if (out.length >= limit) break;
  }
  return out;
}

/** Keep the agenda stable through the call: existing entries stay, new open points are added. */
export function mergeAgenda(current: AgendaItem[], next: AgendaItem[]): AgendaItem[] {
  const have = new Set(current.map((a) => a.slot));
  return [...current, ...next.filter((a) => !have.has(a.slot))];
}

/** The confirmed item for a slot in the latest analysis, if any. */
export function settledValue(items: Item[] | undefined, slot: SlotKey): Item | null {
  const best = items ? bestPerSlot(items).get(slot) : undefined;
  return best && best.status === "confirmed" ? best : null;
}

/** "Label: value" for each point the call settled or added. */
export function settledOnCall(before: Item[], after: Item[]): string[] {
  return diffItems(before, after)
    .filter((c) => (c.kind === "settled" || c.kind === "added" || c.kind === "updated") && c.value)
    .map((c) => `${c.label}: ${c.value}`)
    .slice(0, 60);
}

/** The body saved as the call's note: summary, your notes, then the full transcript. */
export function callSummary(opts: { lines: CallLine[]; notes: string; settled: string[]; open: string[]; minutes: number }): string {
  const who = { you: "You", client: "Client", call: "Call" } as const;
  const parts: string[] = [`Call · ${opts.minutes} min`];
  if (opts.settled.length) parts.push(["Settled on the call:", ...opts.settled.map((s) => `• ${s}`)].join("\n"));
  if (opts.open.length) parts.push(["Still open:", ...opts.open.map((s) => `• ${s}`)].join("\n"));
  if (opts.notes.trim()) parts.push(`Notes:\n${opts.notes.trim()}`);
  if (opts.lines.length) parts.push(["Transcript:", ...opts.lines.map((l) => `[${formatClock(l.at)}] ${who[l.speaker]}: ${l.text}`)].join("\n"));
  return parts.join("\n\n").slice(0, 40_000);
}
