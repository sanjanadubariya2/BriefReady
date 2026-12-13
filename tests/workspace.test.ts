import { describe, expect, it } from "vitest";
import { appendReply, diffItems, splitConversation } from "@/lib/changes";
import { readiness } from "@/lib/readiness";
import { buildReply, emailLink } from "@/lib/reply";
import type { Item, Question, SlotKey, Status } from "@/lib/types";

const item = (slot: SlotKey, status: Status, value: string | null = null, id: string = slot): Item => ({
  id,
  slot,
  status,
  label: slot[0].toUpperCase() + slot.slice(1),
  value,
  quote: value,
  span: null,
  reason: "",
  source: "rules",
});

describe("readiness", () => {
  it("counts only decisions that block a quote, one per slot", () => {
    const r = readiness([
      item("deliverable", "confirmed", "Website"),
      item("deadline", "missing"),
      item("budget", "unclear"),
      item("hosting", "missing"), // priority 3: not a blocker
      item("deadline", "confirmed", "20 Jan", "deadline-2"), // a later reply settled it: the settled one counts
    ]);
    expect(r.total).toBe(3);
    expect(r.settled).toBe(2);
    expect(r.ready).toBe(false);
    expect(r.decisions.map((d) => d.status)).toEqual(["confirmed", "confirmed", "unclear"]);
  });

  it("is ready only when every blocker is confirmed", () => {
    expect(readiness([item("deliverable", "confirmed", "Logo"), item("budget", "confirmed", "₹10k")]).ready).toBe(true);
    expect(readiness([]).ready).toBe(false);
  });
});

describe("diffItems", () => {
  it("reports settled, added, reopened and still-open items, most useful first", () => {
    const before = [item("deadline", "missing"), item("features", "unclear"), item("budget", "confirmed", "30k"), item("design_refs", "unclear")];
    const after = [
      item("design_refs", "unclear"),
      item("deadline", "confirmed", "20 Jan"),
      item("features", "confirmed", "Order requests"),
      item("budget", "unclear"),
      item("content_owner", "confirmed", "Designer writes text"),
    ];
    const kinds = diffItems(before, after).map((c) => [c.slot, c.kind]);
    expect(kinds).toEqual([
      ["deadline", "settled"],
      ["features", "settled"],
      ["content_owner", "added"],
      ["budget", "reopened"],
      ["design_refs", "open"],
    ]);
  });

  it("skips confirmed items that did not change", () => {
    expect(diffItems([item("budget", "confirmed", "30k")], [item("budget", "confirmed", "30k")])).toEqual([]);
    expect(diffItems([item("budget", "confirmed", "30k")], [item("budget", "confirmed", "40k")])[0].kind).toBe("updated");
  });
});

describe("conversation text", () => {
  it("round-trips the first message and each reply", () => {
    const text = appendReply(appendReply("Need a website.", "Before 20 Jan."), "Around 30k.");
    expect(text).not.toMatch(/Dec|\d{4}/); // the marker must not look like a date to the analysis
    expect(splitConversation(text)).toEqual([
      { kind: "message", label: null, text: "Need a website." },
      { kind: "reply", label: null, text: "Before 20 Jan." },
      { kind: "reply", label: null, text: "Around 30k." },
    ]);
  });

  it("still reads older markers that carried a day", () => {
    expect(splitConversation("Hi\n\n--- Client reply (13 Dec) ---\nOk")[1]).toEqual({ kind: "reply", label: "13 Dec", text: "Ok" });
  });

  it("treats plain text as one message", () => {
    expect(splitConversation("Just one message")).toEqual([{ kind: "message", label: null, text: "Just one message" }]);
  });
});

describe("buildReply", () => {
  const items = [item("deliverable", "confirmed", "Website", "i1"), item("features", "unclear", null, "i2"), item("deadline", "missing", null, "i3")];
  const questions: Question[] = [
    { id: "q1", itemId: "i3", priority: 1, text: "When do you need it live?" },
    { id: "q2", itemId: "i2", priority: 1, text: "Payments, or order requests?" },
    { id: "q3", itemId: null, priority: 3, text: "Any brand colours?" },
    { id: "q4", itemId: null, priority: 2, text: "  " },
  ];
  const parts = { confirmed: true, unclear: true, missing: true };

  it("plays back, clarifies, then asks, numbering across sections", () => {
    const text = buildReply({ items, questions, tone: "friendly", channel: "copy", parts });
    expect(text).toContain("• Deliverable: Website");
    expect(text.indexOf("1. Payments")).toBeLessThan(text.indexOf("2. When do you need it live?"));
    expect(text).toContain("3. Any brand colours?");
    expect(text).not.toMatch(/\d\.\s*$/m); // blank questions are dropped
  });

  it("follows the tone and chosen parts", () => {
    const wa = buildReply({ items, questions, tone: "formal", channel: "chat", parts: { confirmed: false, unclear: true, missing: false } });
    expect(wa).toContain("Could you please clarify the following:");
    expect(wa).not.toContain("*");
    expect(wa).not.toContain("Deliverable");
    expect(wa).not.toContain("When do you need it live?");
  });

  it("does not re-ask what a later reply settled", () => {
    const later = [...items, item("deadline", "confirmed", "20 Jan", "i4")];
    const text = buildReply({ items: later, questions, tone: "friendly", channel: "copy", parts });
    expect(text).toContain("• Deadline: 20 Jan");
    expect(text).not.toContain("When do you need it live?");
  });

  it("encodes links", () => {
    expect(emailLink("Hi", "x\ny")).toBe("mailto:?subject=Hi&body=x%0Ay");
  });
});
