// What changed between two analyses of the same project (before and after a client reply).
import { bestPerSlot } from "./readiness";
import type { Item, Status } from "./types";

export type ChangeKind = "settled" | "added" | "updated" | "reopened" | "shifted" | "open";

export type Change = {
  slot: Item["slot"];
  label: string;
  kind: ChangeKind;
  from: Status | null;
  to: Status;
  value: string | null;
  quote: string | null;
};

const KIND_ORDER: ChangeKind[] = ["settled", "added", "updated", "reopened", "shifted", "open"];

/** Compare by slot. Items are matched on their slot, since ids are regenerated each analysis. */
export function diffItems(before: Item[], after: Item[]): Change[] {
  const prev = bestPerSlot(before);
  const changes: Change[] = [];
  for (const a of bestPerSlot(after).values()) {
    const b = prev.get(a.slot);
    let kind: ChangeKind;
    if (!b) kind = a.status === "confirmed" ? "added" : "open";
    else if (b.status !== a.status) kind = a.status === "confirmed" ? "settled" : b.status === "confirmed" ? "reopened" : "shifted";
    else if (a.status === "confirmed") {
      if ((a.value ?? "") === (b.value ?? "")) continue; // nothing new to say
      kind = "updated";
    } else kind = "open";
    changes.push({ slot: a.slot, label: a.label, kind, from: b?.status ?? null, to: a.status, value: a.value, quote: a.quote });
  }
  return changes.sort((x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind));
}

// ---------------------------------------------------------------------------
// The project's conversation lives in one text: the first message, then each client
// reply after a marker line. Keeping it in the text means quotes and highlights work
// across the whole conversation, and saved projects need no extra storage.
// ---------------------------------------------------------------------------

export type TurnKind = "message" | "reply" | "email" | "call";

/** Marker words per turn kind. Markers carry no dates or names on purpose: the analysis
 * reads the whole text, and a date there would be taken as the client's deadline. */
const MARK_WORDS: Record<Exclude<TurnKind, "message">, string> = {
  reply: "Client reply",
  email: "Client email",
  call: "Call notes",
};

const MARK = /\n*--- (Client reply|Client email|Call notes)(?: \(([^)\n]*)\))? ---\n/g;
/** The same marker with one capture group around it, for String.split in the UI. */
export const TURN_MARK = /(\n*--- (?:Client reply|Client email|Call notes)(?: \([^)\n]*\))? ---\n)/;

export function turnKindOfMark(mark: string): Exclude<TurnKind, "message"> {
  if (mark.includes("Client email")) return "email";
  if (mark.includes("Call notes")) return "call";
  return "reply";
}

/** Adds a turn (client reply, email or call excerpt) after a marker line. */
export function appendTurn(text: string, kind: Exclude<TurnKind, "message">, body: string): string {
  return `${text.trimEnd()}\n\n--- ${MARK_WORDS[kind]} ---\n${body.trim()}`;
}

export function appendReply(text: string, reply: string): string {
  return appendTurn(text, "reply", reply);
}

export type Turn = { kind: TurnKind; label: string | null; text: string };

export function splitConversation(text: string): Turn[] {
  const turns: Turn[] = [];
  let last = 0;
  let label: string | null = null;
  let kind: Turn["kind"] = "message";
  for (const m of text.matchAll(MARK)) {
    turns.push({ kind, label, text: text.slice(last, m.index).trim() });
    kind = turnKindOfMark(m[1]);
    label = m[2] ?? null;
    last = m.index + m[0].length;
  }
  turns.push({ kind, label, text: text.slice(last).trim() });
  return turns.filter((t) => t.text);
}
