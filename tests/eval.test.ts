// Categorisation accuracy of the rules engine on the labelled set (no AI, no cost).
// The AI version of this scorecard runs with `npm run golden`.
import { describe, expect, test } from "vitest";
import { analyze } from "@/lib/analyze";
import { pct, scoreCase, summarise } from "@/lib/eval";
import { HOLDOUT, LABELLED } from "./golden/labelled";

const NOW = new Date("2026-12-11T10:00:00+05:30");

async function card(cases: typeof LABELLED) {
  const scores = [];
  for (const c of cases) {
    const r = await analyze(c.text, { llm: async () => null, now: NOW });
    scores.push(scoreCase(c, r));
  }
  return summarise(scores);
}

describe("labelled eval (rules only)", () => {
  test("held-out set", async () => {
    const c = await card(HOLDOUT);
    console.log(`rules-only HOLDOUT: type ${pct(c.typeAccuracy)}, slots ${pct(c.slotAccuracy)} over ${c.cases} cases\n` + c.misses.map((m) => `  - ${m}`).join("\n"));
    // Floors well above the old rules (40% / 58%), with room for new cases.
    expect(c.typeAccuracy).toBeGreaterThanOrEqual(0.85);
    expect(c.slotAccuracy).toBeGreaterThanOrEqual(0.85);
  });

  test("project type and decision statuses", async () => {
    const scores = [];
    for (const c of LABELLED) {
      const r = await analyze(c.text, { llm: async () => null, now: NOW });
      scores.push(scoreCase(c, r));
    }
    const card = summarise(scores);
    console.log(
      `rules-only: type ${pct(card.typeAccuracy)}, slots ${pct(card.slotAccuracy)} over ${card.cases} cases\n` +
        card.misses.map((m) => `  - ${m}`).join("\n"),
    );
    // The old first-match rules scored 54% / 71% here.
    expect(card.typeAccuracy).toBeGreaterThanOrEqual(0.95);
    expect(card.slotAccuracy).toBeGreaterThanOrEqual(0.95);
  });
});
