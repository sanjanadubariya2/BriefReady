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

describe("negation and hedges", () => {
  const find = (text: string, slot: string) => runRules(text, NOW).findings.filter((f) => f.slot === slot);

  test("'no online payments' is not a confirmed payment", () => {
    const p = find("Online store for candles. No online payments needed.", "payments");
    expect(p).toEqual([expect.objectContaining({ kind: "stated", value: "Not needed: online payments" })]);
  });

  test("'we don't need a login' and 'maybe a blog later'", () => {
    const f = find("App for our gym. We don't need a login. Maybe a blog later.", "features");
    expect(f.map((x) => [x.value, x.kind])).toEqual([
      ["Not needed: login", "stated"],
      ["blog", "vague"],
    ]);
  });

  test("a list after one negation stays positive when the clause changes", () => {
    const f = find("No blog, and we need a contact form.", "features");
    expect(f.map((x) => x.value)).toEqual(["Not needed: blog", "contact form"]);
  });

  test("in a fix job a broken feature is the problem, not something unwanted", () => {
    const f = find("Our site is broken, the checkout doesn't work.", "problem");
    expect(f[0].value).toBe("checkout");
  });

  test("durations and past periods are not deadlines", () => {
    expect(find("Need a 60 second reel", "deadline")).toHaveLength(0);
    expect(find("Dashboard on churn for the last 6 months", "deadline")).toHaveLength(0);
    expect(find("Can you do it in 1 week?", "deadline")[0]?.kind).toBe("vague");
  });

  test("estimates are unclear", () => {
    expect(find("Launch event for about 50 people", "headcount")[0].kind).toBe("vague");
    expect(find("Wedding for 200 guests", "headcount")[0].kind).toBe("stated");
  });
});

describe("project type classifier", () => {
  test.each([
    ["Figma designs for 12 screens of our fitness app, no development", "ui_design"],
    ["Explainer video for our app, 90 seconds", "video"],
    ["Zapier workflow that copies Shopify orders into Google Sheets", "automation"],
    ["Run Meta ads for our cafe launch, ad spend ₹50,000", "campaign"],
    ["Pull a quick dashboard on user churn", "data_report"],
    ["Wedding reception for 200 guests in Jaipur", "event"],
    ["Business coach to help me grow my sales, 4 sessions", "consulting"],
    ["10 slide pitch deck for our investor meeting", "design_assets"],
    ["Website for my bakery", "website"],
  ])("%s -> %s", (text, type) => {
    expect(runRules(text, NOW).projectType).toBe(type);
  });

  test("ad spend is the media budget, not the fee", () => {
    const r = runRules("Run Meta ads. Ad spend ₹50,000, and our fee budget is ₹20,000.", NOW);
    expect(r.findings.filter((f) => f.slot === "media_budget").map((f) => f.value)).toEqual(["₹50,000"]);
    expect(r.findings.filter((f) => f.slot === "budget").map((f) => f.value)).toEqual(["₹20,000"]);
  });
});
