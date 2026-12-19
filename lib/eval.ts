// Scoring for the labelled eval set: does the analysis pick the right project type,
// and the right status for the decisions a careful reader would agree on?
// Pure: takes analysis results, returns numbers and a list of misses.
import { bestPerSlot } from "./readiness";
import type { AnalyzeResponse, ProjectType, SlotKey, Status } from "./types";

export type SlotExpectation = {
  slot: SlotKey;
  status: Status;
  /** For "not needed" answers: the value must also match. */
  value?: RegExp;
};

export type LabelledCase = { id: string; text: string; type: ProjectType; expect: SlotExpectation[] };

export type CaseScore = {
  id: string;
  typeOk: boolean;
  gotType: ProjectType;
  slotsOk: number;
  slotsTotal: number;
  misses: string[];
};

export type Scorecard = {
  cases: number;
  typeAccuracy: number;
  slotAccuracy: number;
  misses: string[];
};

function slotOk(r: AnalyzeResponse, e: SlotExpectation): { ok: boolean; got: string } {
  const items = r.items.filter((i) => i.slot === e.slot);
  if (e.value) {
    const hit = items.find((i) => i.status === e.status && e.value!.test(i.value ?? ""));
    const best = bestPerSlot(items).get(e.slot);
    return { ok: !!hit, got: best ? `${best.status} "${best.value ?? ""}"` : "absent" };
  }
  const best = bestPerSlot(items).get(e.slot);
  // A slot that isn't on the checklist and wasn't mentioned counts as missing.
  const got: Status = best?.status ?? "missing";
  return { ok: got === e.status, got: best ? `${got} "${best.value ?? ""}"` : "missing" };
}

export function scoreCase(c: LabelledCase, r: AnalyzeResponse): CaseScore {
  const misses: string[] = [];
  const typeOk = r.projectType === c.type;
  if (!typeOk) misses.push(`${c.id}: type ${r.projectType}, expected ${c.type}`);
  let slotsOk = 0;
  for (const e of c.expect) {
    const { ok, got } = slotOk(r, e);
    if (ok) slotsOk++;
    else misses.push(`${c.id}: ${e.slot} is ${got}, expected ${e.status}${e.value ? ` matching ${e.value}` : ""}`);
  }
  return { id: c.id, typeOk, gotType: r.projectType, slotsOk, slotsTotal: c.expect.length, misses };
}

export function summarise(scores: CaseScore[]): Scorecard {
  const slotsOk = scores.reduce((n, s) => n + s.slotsOk, 0);
  const slotsTotal = scores.reduce((n, s) => n + s.slotsTotal, 0);
  return {
    cases: scores.length,
    typeAccuracy: scores.length ? scores.filter((s) => s.typeOk).length / scores.length : 0,
    slotAccuracy: slotsTotal ? slotsOk / slotsTotal : 0,
    misses: scores.flatMap((s) => s.misses),
  };
}

export const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
