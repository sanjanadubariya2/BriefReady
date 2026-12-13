// "Ready to quote": how many of the decisions that block a quote are settled.
// A decision blocks a quote when its slot has priority 1 (see checklists.ts).
import { SLOTS } from "./checklists";
import type { Item, Status } from "./types";

export type Decision = { id: string; label: string; status: Status };

export type Readiness = {
  decisions: Decision[];
  settled: number;
  total: number;
  /** Every blocking decision is confirmed. */
  ready: boolean;
};

const ORDER: Record<Status, number> = { confirmed: 0, unclear: 1, missing: 2 };

/**
 * One item per slot. When a slot appears more than once (for example "ASAP" in the first
 * message and an exact date in a later reply), the most settled one wins, and among equals
 * the later one, since later messages in a conversation answer earlier ones.
 */
export function bestPerSlot(items: Item[]): Map<string, Item> {
  const bySlot = new Map<string, Item>();
  for (const item of items) {
    const prev = bySlot.get(item.slot);
    if (!prev || ORDER[item.status] <= ORDER[prev.status]) bySlot.set(item.slot, item);
  }
  return bySlot;
}

export function readiness(items: Item[]): Readiness {
  const decisions = [...bestPerSlot(items).values()]
    .filter((i) => SLOTS[i.slot]?.priority === 1)
    .map((i) => ({ id: i.id, label: i.label, status: i.status }))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const settled = decisions.filter((d) => d.status === "confirmed").length;
  return { decisions, settled, total: decisions.length, ready: decisions.length > 0 && settled === decisions.length };
}
