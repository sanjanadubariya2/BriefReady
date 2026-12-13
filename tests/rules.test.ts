import { describe, expect, test } from "vitest";
import { runRules } from "@/lib/rules";
import { findVagueTerms } from "@/lib/rules/vagueTerms";

const NOW = new Date("2026-12-11T10:00:00+05:30");

describe("vague terms", () => {
  test("finds the classic vague words with exact text", () => {
    const found = findVagueTerms("Need a SIMPLE, modern logo ASAP, something like Starbucks").map((m) => m.term);
    expect(found).toEqual(expect.arrayContaining(["SIMPLE", "modern", "ASAP", "like Starbucks"]));
  });
  test("prefers the longest phrase", () => {
    const found = findVagueTerms("as soon as possible please").map((m) => m.term);
    expect(found).toEqual(["as soon as possible"]);
  });
  test("does not flag 'would like a' as a comparison", () => {
    expect(findVagueTerms("I would like a website").length).toBe(0);
  });
});

describe("extractors", () => {
  test("dates, money and counts", () => {
    const r = runRules("Need a 5 page website by 20 January, budget ₹25,000 or 30k max", NOW);
    const slots = r.findings.map((f) => `${f.slot}:${f.kind}`);
    expect(slots).toEqual(
      expect.arrayContaining(["deadline:stated", "budget:stated", "pages:stated", "deliverable:stated"]),
    );
    expect(r.projectType).toBe("website");
  });
  test("relative dates are unclear", () => {
    const r = runRules("Need the landing page next week", NOW);
    expect(r.findings.find((f) => f.slot === "deadline")?.kind).toBe("vague");
  });
  test("detects fix jobs", () => {
    const r = runRules("Fix my app, it's slow on Android", NOW);
    expect(r.projectType).toBe("bug_fix");
    expect(r.findings.some((f) => f.slot === "platform")).toBe(true);
  });
  test("first-mentioned deliverable wins", () => {
    expect(runRules("A logo for my website", NOW).projectType).toBe("logo_brand");
    expect(runRules("A website for my brand, logo later", NOW).projectType).toBe("website");
  });
});
