import { describe, expect, test } from "vitest";
import { analyze } from "@/lib/analyze";
import { editsFromResult, escapeLike, fromRow, toInsertRow, toUpdateRow, UNTITLED, type BriefEdits } from "@/lib/persist";
import { createBriefSchema, MAX_JSON_BYTES, updateBriefSchema, withinSizeLimit } from "@/lib/persist-schemas";

const NOW = new Date("2026-12-11T10:00:00+05:30");
const noAi = async () => null;
const sample = () =>
  analyze("Need a modern website for my bakery by 20 Dec, budget ₹25,000, 5 pages.", { llm: noAi, now: NOW });

describe("save/load mapping", () => {
  test("a fresh result round-trips through a row unchanged", async () => {
    const result = await sample();
    const edits = editsFromResult(result);
    const row = toInsertRow(result, edits);
    const back = fromRow({ ...row, title: row.title });
    expect(back.result).toEqual(result);
    expect(back.edits).toEqual(edits);
  });

  test("originalText is stored once, in its own column", async () => {
    const result = await sample();
    const row = toInsertRow(result, editsFromResult(result));
    expect(row.original_text).toBe(result.originalText);
    expect("originalText" in row.result).toBe(false);
  });

  test("counts and metadata come from the analysis", async () => {
    const result = await sample();
    const row = toInsertRow(result, editsFromResult(result));
    const count = (s: string) => result.items.filter((i) => i.status === s).length;
    expect(row.confirmed_count).toBe(count("confirmed"));
    expect(row.unclear_count).toBe(count("unclear"));
    expect(row.missing_count).toBe(count("missing"));
    expect(row.project_type).toBe(result.projectType);
    expect(row.engine).toBe("basic");
  });

  test("user edits are saved and restored, not the original draft", async () => {
    const result = await sample();
    const base = editsFromResult(result);
    const edits: BriefEdits = {
      title: "  Bakery site  ",
      brief: base.brief.map((s) => (s.key === "budget" ? { ...s, content: "₹30,000 agreed" } : s)),
      checklist: [...base.checklist, { id: "c-new-1", text: "Logo files", itemId: null, done: true }],
      questions: base.questions.slice(1),
    };
    const row = toInsertRow(result, edits);
    expect(row.title).toBe("Bakery site");
    const back = fromRow(row);
    expect(back.edits).toEqual({ ...edits, title: "Bakery site" });
    expect(back.edits.brief.find((s) => s.key === "budget")?.content).toBe("₹30,000 agreed");
    // the untouched analysis keeps its own draft
    expect(back.result.brief).toEqual(result.brief);
  });

  test("blank titles become Untitled project", async () => {
    const result = await sample();
    const edits = { ...editsFromResult(result), title: "   " };
    expect(toInsertRow(result, edits).title).toBe(UNTITLED);
    expect(toUpdateRow(edits).title).toBe(UNTITLED);
  });

  test("a rename (title column only) wins over the title inside edits", async () => {
    const result = await sample();
    const row = toInsertRow(result, editsFromResult(result));
    expect(fromRow({ ...row, title: "Renamed in history" }).edits.title).toBe("Renamed in history");
  });

  test("rows missing edits fall back to the analysis draft", async () => {
    const result = await sample();
    const row = toInsertRow(result, editsFromResult(result));
    const back = fromRow({ ...row, edits: {} as BriefEdits });
    expect(back.edits.title).toBe(row.title);
    expect(back.edits.questions).toEqual(result.questions);
  });
});

describe("validation", () => {
  test("a real analysis passes the create schema", async () => {
    const result = await sample();
    expect(createBriefSchema.safeParse({ result, edits: editsFromResult(result) }).success).toBe(true);
  });

  test("a project conversation over 12,000 characters is rejected", async () => {
    const result = await sample();
    const parsed = createBriefSchema.safeParse({
      result: { ...result, originalText: "x".repeat(12_001) },
      edits: editsFromResult(result),
    });
    expect(parsed.success).toBe(false);
    // A long conversation (first message + replies, emails, call notes) within the limit is fine.
    expect(
      createBriefSchema.safeParse({ result: { ...result, originalText: "x".repeat(6000) }, edits: editsFromResult(result) }).success,
    ).toBe(true);
  });

  test("bad statuses and priorities are rejected", async () => {
    const result = await sample();
    const edits = editsFromResult(result);
    const badItem = { ...result, items: [{ ...result.items[0], status: "maybe" }] };
    expect(createBriefSchema.safeParse({ result: badItem, edits }).success).toBe(false);
    const badQ = { ...edits, questions: [{ id: "q1", itemId: null, priority: 4, text: "?" }] };
    expect(createBriefSchema.safeParse({ result, edits: badQ }).success).toBe(false);
  });

  test("update needs edits or a title", () => {
    expect(updateBriefSchema.safeParse({}).success).toBe(false);
    expect(updateBriefSchema.safeParse({ title: "New name" }).success).toBe(true);
  });

  test("payloads over 200 KB fail the size guard", () => {
    expect(withinSizeLimit({ a: "x".repeat(1000) })).toBe(true);
    expect(withinSizeLimit({ a: "x".repeat(MAX_JSON_BYTES) })).toBe(false);
  });

  test("search escapes LIKE wildcards", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });
});
