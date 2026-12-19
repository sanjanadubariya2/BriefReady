// Runs the golden and labelled sets against the REAL model. Costs a few cents.
// Usage: npm run golden   (needs an API key in .env.local)
import { describe, expect, test } from "vitest";
import { analyze } from "@/lib/analyze";
import { pct, scoreCase, summarise, type CaseScore } from "@/lib/eval";
import { aiConfigured } from "@/lib/llm/client";
import { HOLDOUT, LABELLED } from "./golden/labelled";
import { GOLDEN } from "./golden/requests";

const NOW = new Date("2026-12-11T10:00:00+05:30");

describe.skipIf(!process.env.GOLDEN_AI || !aiConfigured())("golden set with the real model", () => {
  test(
    "report",
    async () => {
      const rows: string[] = [];
      let aiCount = 0;
      for (const [i, g] of GOLDEN.entries()) {
        const t0 = Date.now();
        const r = await analyze(g.text);
        const ms = Date.now() - t0;
        if (r.engine === "ai") aiCount++;
        const c = (s: string) => r.items.filter((x) => x.status === s).length;
        const dropped = r.notes.find((n) => n.includes("removed")) ? "dropped" : "";
        rows.push(
          `${String(i + 1).padStart(2)} ${g.group.padEnd(9)} ${r.engine.padEnd(5)} ${r.projectType.padEnd(12)} C${c("confirmed")} U${c("unclear")} M${c("missing")} Q${r.questions.length} ${String(ms).padStart(5)}ms ${dropped}`,
        );
        for (const it of r.items.filter((x) => x.status !== "missing")) {
          expect(r.originalText.slice(it.span![0], it.span![1])).toBe(it.quote);
        }
      }
      console.log(rows.join("\n"));
      expect(aiCount).toBeGreaterThan(GOLDEN.length * 0.8);
    },
    10 * 60_000,
  );

  test(
    "labelled scorecard (type and decision statuses)",
    async () => {
      for (const [name, cases] of [
        ["tuned", LABELLED],
        ["holdout", HOLDOUT],
      ] as const) {
        const scores: CaseScore[] = [];
        for (const c of cases) scores.push(scoreCase(c, await analyze(c.text, { now: NOW })));
        const card = summarise(scores);
        console.log(
          `AI ${name}: type ${pct(card.typeAccuracy)}, slots ${pct(card.slotAccuracy)} over ${card.cases} cases\n` +
            card.misses.map((m) => `  - ${m}`).join("\n"),
        );
      }
    },
    15 * 60_000,
  );
});
