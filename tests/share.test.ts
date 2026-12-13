import { describe, expect, test } from "vitest";
import { generateShareSlug, isValidShareSlug, sharePath, toBase64Url } from "@/lib/share";

describe("share slugs", () => {
  test("are 22 URL-safe characters", () => {
    for (let i = 0; i < 200; i++) {
      const s = generateShareSlug();
      expect(s).toHaveLength(22);
      expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(isValidShareSlug(s)).toBe(true);
    }
  });

  test("are unique across many draws", () => {
    const seen = new Set(Array.from({ length: 5000 }, () => generateShareSlug()));
    expect(seen.size).toBe(5000);
  });

  test("use 16 random bytes and base64url encoding", () => {
    let asked = 0;
    const slug = generateShareSlug((n) => {
      asked = n;
      return new Uint8Array(n).fill(0xff);
    });
    expect(asked).toBe(16);
    expect(slug).toBe("_____________________w");
    expect(toBase64Url(new Uint8Array([0xfb, 0xff]))).toBe("-_8");
  });

  test("validation rejects anything else", () => {
    for (const bad of ["", "short", "a".repeat(21), "a".repeat(23), "a".repeat(21) + "/", "../" + "a".repeat(19), null, 42]) {
      expect(isValidShareSlug(bad)).toBe(false);
    }
  });

  test("path", () => {
    expect(sharePath("abc")).toBe("/s/abc");
  });
});

import { safeNext } from "@/lib/safe-next";

describe("safeNext (sign-in redirect)", () => {
  test("keeps same-site paths", () => {
    expect(safeNext("/history?page=2")).toBe("/history?page=2");
    expect(safeNext("/briefs/abc#x")).toBe("/briefs/abc#x");
  });
  test("rejects external or odd targets", () => {
    for (const bad of [null, "", "https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "history", "/\nx"]) {
      expect(safeNext(bad)).toBe("/");
    }
  });
});
