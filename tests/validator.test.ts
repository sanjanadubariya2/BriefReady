import { describe, expect, test } from "vitest";
import { findQuote, normalize } from "@/lib/normalize";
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
