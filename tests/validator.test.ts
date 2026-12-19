import { describe, expect, test } from "vitest";
import { findQuote, normalize } from "@/lib/normalize";
import type { LlmOutput } from "@/lib/llm/schema";
import { decideStatus, hasUnquotedNumber, validateAi } from "@/lib/validator";

describe("findQuote", () => {
  const text = "I need a “modern”  website — quickly!\nBudget: Rs 40,000";

  test("matches despite curly quotes, case, dashes and extra spaces", () => {
    expect(findQuote(text, '"Modern" website - QUICKLY')).not.toBeNull();
  });

  test("returns the exact span in the original text", () => {
    const span = findQuote(text, "rs 40,000")!;
    expect(text.slice(span[0], span[1])).toBe("Rs 40,000");
  });

  test("rejects paraphrases", () => {
    expect(findQuote(text, "a modern site, fast")).toBeNull();
    expect(findQuote(text, "budget of forty thousand")).toBeNull();
  });

  test("handles emoji (surrogate pairs) before a quote", () => {
    const t = "🚀🚀 launch my app by 20 Jan";
    const span = findQuote(t, "by 20 Jan")!;
    expect(t.slice(span[0], span[1])).toBe("by 20 Jan");
  });

  test("normalize collapses whitespace", () => {
    expect(normalize("  A \n\t B  ")).toBe("a b");
  });
});

describe("status rules", () => {
  test("vague findings are always unclear", () => {
    expect(decideStatus("vague", "Deadline", "by 20 Jan")).toBe("unclear");
  });
  test("a stated value with a vague word becomes unclear", () => {
    expect(decideStatus("stated", "Modern website", "modern website")).toBe("unclear");
  });
  test("number guard: numbers not in the quote downgrade to unclear", () => {
    expect(hasUnquotedNumber("₹45,000", "around 40k")).toBe(true);
    expect(decideStatus("stated", "₹45,000", "around 40k")).toBe("unclear");
    expect(decideStatus("stated", "Rs 40,000", "Rs 40,000")).toBe("confirmed");
  });
});

describe("validateAi", () => {
  test("drops findings whose quote is not in the request", () => {
    const v = validateAi("Build a website for my shop", {
      typeEvidence: "a website",
      projectType: "website",
      projectTitle: "Shop website",
      findings: [
        { slot: "deliverable", kind: "stated", value: "Website", quote: "website", reason: "Named." },
        { slot: "pages", kind: "stated", value: "5 pages", quote: "five pages", reason: "Invented." },
      ],
      deliverables: [{ text: "Website", quote: "a website" }],
      questions: [],
    });
    expect(v.candidates).toHaveLength(1);
    expect(v.dropped).toBe(1);
    expect(v.deliverables).toHaveLength(1);
  });
});

describe("AI guards", () => {
  const f = (slot: string, kind: "stated" | "vague" | "excluded", value: string, quote: string) =>
    ({ slot, kind, value, quote, reason: "r" }) as LlmOutput["findings"][number];
  const run = (text: string, findings: LlmOutput["findings"], projectType = "website") =>
    validateAi(
      text,
      { typeEvidence: "", projectType: projectType as LlmOutput["projectType"], projectTitle: "", findings, deliverables: [], questions: [] },
      { projectType },
    );

  test("excluded becomes a confirmed 'Not needed'", () => {
    const v = run("Online store for candles, no online payments needed.", [f("payments", "excluded", "Online payments", "no online payments needed")], "online_store");
    expect(v.candidates[0]).toMatchObject({ status: "confirmed", value: "Not needed: Online payments" });
  });

  test("a 'stated' finding with a negated quote is turned into 'Not needed'", () => {
    const v = run("We don't need a login for this site.", [f("features", "stated", "Login", "We don't need a login")]);
    expect(v.candidates[0].value).toBe("Not needed: Login");
  });

  test("negation only applies to what follows it", () => {
    const v = run("Contact form, no login.", [f("features", "stated", "Contact form", "Contact form, no login")]);
    expect(v.candidates[0]).toMatchObject({ status: "confirmed", value: "Contact form" });
  });

  test("hedged quotes are unclear even when the model says stated", () => {
    const v = run("Maybe a blog later, for now a landing page.", [f("features", "stated", "Blog", "Maybe a blog later")]);
    expect(v.candidates[0].status).toBe("unclear");
  });

  test("'no rush' or 'budget not much' is never a confirmed fact", () => {
    const v = run("Website for my cafe, no rush, budget not much.", [
      f("deadline", "excluded", "No rush", "no rush"),
      f("budget", "stated", "Not much", "budget not much"),
    ]);
    expect(v.candidates.map((c) => c.status)).toEqual(["unclear", "unclear"]);
  });

  test("'no later than' is a limit, not a negation", () => {
    const v = run("Website live no later than 20 January 2027.", [f("deadline", "stated", "20 January 2027", "no later than 20 January 2027")]);
    expect(v.candidates[0].status).toBe("confirmed");
  });

  test("quotes that don't fit the slot are dropped", () => {
    const v = run("Need a 60 second reel for our launch, modern style.", [
      f("budget", "stated", "Modern", "modern style"),
      f("deadline", "stated", "60 seconds", "60 second reel"),
      f("length", "stated", "60 seconds", "60 second reel"),
    ], "video");
    expect(v.candidates.map((c) => c.slot)).toEqual(["length"]);
    expect(v.misplaced).toBe(2);
  });

  test("slots from another trade are dropped", () => {
    const v = run("Website for 200 guests of our wedding planner business.", [f("headcount", "stated", "200 guests", "200 guests")]);
    expect(v.candidates).toHaveLength(0);
    const ev = run("Wedding reception for 200 guests.", [f("headcount", "stated", "200 guests", "200 guests")], "event");
    expect(ev.candidates).toHaveLength(1);
  });

  test("an amount with no figure is unclear", () => {
    const v = run("Video for our app, budget is flexible.", [f("budget", "stated", "Flexible", "budget is flexible")], "video");
    expect(v.candidates[0].status).toBe("unclear");
  });
});
