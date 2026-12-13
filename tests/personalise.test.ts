import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { computeFlags, parseAmount } from "@/lib/flags";
import { buildReply } from "@/lib/reply";
import type { Item } from "@/lib/types";
import { defaultProfile, personalChecklist, termLines, workProfileSchema, type WorkProfile } from "@/lib/work-profile";
import { formatMoney } from "@/lib/flags";

const NOW = new Date("2026-12-13T10:00:00+05:30");
const noAi = async () => null;

const profile = (patch: Partial<WorkProfile> = {}): WorkProfile => ({ ...defaultProfile("developer"), ...patch });

const item = (slot: Item["slot"], status: Item["status"], value: string | null, id: string = slot): Item => ({
  id,
  slot,
  status,
  label: slot,
  value,
  quote: value,
  span: null,
  reason: "",
  source: "rules",
});

describe("parseAmount", () => {
  it.each([
    ["Rs 30,000", 30000, "INR"],
    ["around 30k", 30000, null],
    ["₹1.5 lakh", 150000, "INR"],
    ["$500", 500, "USD"],
  ])("%s", (text, amount, currency) => {
    expect(parseAmount(text)).toEqual({ amount, currency });
  });

  it("returns null without a number", () => {
    expect(parseAmount("budget is flexible")).toBeNull();
  });
});

describe("personalChecklist", () => {
  it("is the plain checklist without a profile", () => {
    expect(personalChecklist("website", null)).not.toContain("integrations");
  });

  it("adds the persona's points and adapts to the setup", () => {
    const dev = personalChecklist("website", profile());
    expect(dev).toContain("integrations");
    const inHouse = personalChecklist("data_report", profile({ role: "internal", setup: "in_house" }));
    expect(inHouse).not.toContain("budget");
    expect(inHouse).toContain("approvals");
    expect(personalChecklist("video", profile({ role: "video" }))).toEqual(expect.arrayContaining(["dimensions", "rights", "subtitles"]));
  });
});

describe("computeFlags", () => {
  const rules = { minBudget: 40000, leadDays: 14, revisions: 2 };

  it("flags a budget under the minimum, a tight date and too many revisions", () => {
    const flags = computeFlags(
      [item("budget", "confirmed", "Rs 30,000"), item("deadline", "confirmed", "20 December"), item("revisions", "confirmed", "5 rounds")],
      profile({ rules }),
      NOW,
    );
    expect(flags.map((f) => f.title)).toEqual(["Below your minimum", "Tighter than your usual notice", "More revisions than you include"]);
    expect(flags[0].detail).toContain("₹40,000");
  });

  it("flags rush words and unlimited revisions", () => {
    const flags = computeFlags([item("deadline", "unclear", "ASAP"), item("revisions", "unclear", "unlimited revisions")], profile({ rules }), NOW);
    expect(flags.map((f) => f.title)).toEqual(["Rush request", "Unlimited revisions"]);
  });

  it("stays quiet when the request fits", () => {
    const flags = computeFlags([item("budget", "confirmed", "₹50,000"), item("deadline", "confirmed", "20 February")], profile({ rules }), NOW);
    expect(flags).toEqual([]);
  });

  it("ignores amounts in another currency", () => {
    expect(computeFlags([item("budget", "confirmed", "$300")], profile({ rules }), NOW)).toEqual([]);
  });
});

describe("analyze with a profile", () => {
  it("is unchanged without one (no flags field)", async () => {
    const r = await analyze("Need a modern website for my bakery, 4-5 pages, ASAP.", { llm: noAi, now: NOW });
    expect(r.flags).toBeUndefined();
  });

  it("uses the persona's type, checklist and rules", async () => {
    const video = profile({ role: "video", types: ["video"], rules: { minBudget: 20000, leadDays: 7, revisions: 2 } });
    const r = await analyze("Edit this to look engaging ASAP. Add some trending music.", { llm: noAi, now: NOW, profile: video });
    expect(r.projectType).toBe("video");
    const slots = r.items.map((i) => i.slot);
    expect(slots).toEqual(expect.arrayContaining(["length", "dimensions", "rights", "subtitles"]));
    expect(r.items.find((i) => i.slot === "rights")?.reason).toMatch(/taken down/);
    expect(r.flags?.map((f) => f.title)).toContain("Rush request");
  });
});

describe("replies in the user's voice", () => {
  const items = [item("deliverable", "confirmed", "Website", "i1"), item("budget", "missing", null, "i2")];
  const questions = [{ id: "q1", itemId: "i2", priority: 1 as const, text: "What budget range do you have in mind?" }];
  const parts = { confirmed: true, unclear: true, missing: true, terms: true };

  it("writes as a studio, with terms and a sign-off", () => {
    const p = profile({ setup: "studio", signOff: "Asha, Pixel Studio", rules: { minBudget: 40000, leadDays: 14, revisions: 2 } });
    const text = buildReply({
      items,
      questions,
      tone: "friendly",
      channel: "copy",
      parts,
      voice: { we: true, signOff: p.signOff, terms: termLines(p, formatMoney) },
    });
    expect(text).toContain("What we've understood so far:");
    expect(text).toContain("To give you an accurate quote, we also need:");
    expect(text).toContain("• Up to 2 rounds of changes are included.");
    expect(text).toContain("• Projects start from ₹40,000.");
    expect(text.trim().endsWith("Asha, Pixel Studio")).toBe(true);
  });

  it("says start, not quote, for in-house teams", () => {
    const text = buildReply({ items, questions, tone: "friendly", channel: "copy", parts, voice: { inHouse: true } });
    expect(text).toContain("Before I start, I also need:");
    expect(text).not.toContain("quote");
  });
});

describe("workProfileSchema", () => {
  it("accepts the default and rejects junk", () => {
    expect(workProfileSchema.safeParse(defaultProfile()).success).toBe(true);
    expect(workProfileSchema.safeParse({ ...defaultProfile(), role: "astronaut" }).success).toBe(false);
  });

  it("folds channels from older profiles into chat", () => {
    const old = { ...defaultProfile(), channels: ["whatsapp", "email", "slack", "instagram"] };
    const r = workProfileSchema.safeParse(old);
    expect(r.success).toBe(true);
    expect(r.data?.channels).toEqual(["chat", "email"]);
  });
});
