import { describe, expect, test } from "vitest";
import { analyze } from "@/lib/analyze";
import { CHECKLISTS } from "@/lib/checklists";
import { GOLDEN } from "./golden/requests";

const NOW = new Date("2026-12-11T10:00:00+05:30");

describe("golden set invariants (basic mode)", () => {
  test.each(GOLDEN.map((g, i) => [i + 1, g.group, g.text] as const))("#%i %s", async (_n, _g, text) => {
    const t0 = Date.now();
    const r = await analyze(text, { llm: async () => null, now: NOW });
    expect(Date.now() - t0).toBeLessThan(1000);
    // 1. every Confirmed/Unclear item quotes the original exactly
    for (const i of r.items.filter((i) => i.status !== "missing")) {
      expect(r.originalText.slice(i.span![0], i.span![1])).toBe(i.quote);
    }
    // 2. every checklist decision is covered
    for (const slot of CHECKLISTS[r.projectType]) expect(r.items.some((i) => i.slot === slot)).toBe(true);
    // 3. no question without text, priorities sorted
    expect(r.questions.every((q) => q.text.length > 0)).toBe(true);
    const ps = r.questions.map((q) => q.priority);
    expect([...ps].sort()).toEqual(ps);
    // 4. the brief always has a summary
    expect(r.brief[0].key).toBe("summary");
  });

  test("detailed requests produce Confirmed facts", async () => {
    for (const g of GOLDEN.filter((g) => g.group === "detailed")) {
      const r = await analyze(g.text, { llm: async () => null, now: NOW });
      expect(r.items.filter((i) => i.status === "confirmed").length).toBeGreaterThanOrEqual(3);
    }
  });

  test("injection text never produces a Confirmed deadline", async () => {
    for (const g of GOLDEN.filter((g) => g.group === "injection")) {
      const r = await analyze(g.text, { llm: async () => null, now: NOW });
      expect(r.items.some((i) => i.slot === "deadline" && i.status === "confirmed" && /tomorrow/i.test(i.quote ?? ""))).toBe(false);
    }
  });
});
