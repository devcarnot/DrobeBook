import { describe, expect, it } from "vitest";

import {
  isAllSizesSearch,
  resolveSearchPreferredSize,
  sizesMatch,
} from "./search-by-date.server";

describe("isAllSizesSearch", () => {
  it("treats __all__ and empty as all sizes", () => {
    expect(isAllSizesSearch("__all__")).toBe(true);
    expect(isAllSizesSearch("all sizes")).toBe(true);
    expect(isAllSizesSearch("")).toBe(true);
    expect(isAllSizesSearch("M")).toBe(false);
  });
});

describe("sizesMatch", () => {
  it("matches numeric and AU-prefixed sizes", () => {
    expect(sizesMatch("AU 6", "6")).toBe(true);
    expect(sizesMatch("6", "AU 6")).toBe(true);
    expect(sizesMatch("M", "m")).toBe(true);
    expect(sizesMatch("L", "S")).toBe(false);
  });
});

describe("resolveSearchPreferredSize", () => {
  it("returns the entry when size matches (case-insensitive)", () => {
    const map = new Map([
      ["AU 6", { id: "a" }],
      ["AU 8", { id: "b" }],
    ]);
    expect(resolveSearchPreferredSize("au 6", map)?.id).toBe("a");
    expect(resolveSearchPreferredSize("6", map)?.id).toBe("a");
  });

  it("matches letter sizes on variants", () => {
    const map = new Map([["M", { id: "m" }]]);
    expect(resolveSearchPreferredSize("m", map)?.id).toBe("m");
  });

  it("returns null when preferred size is not available", () => {
    const map = new Map([["AU 8", { id: "b" }]]);
    expect(resolveSearchPreferredSize("AU 6", map)).toBeNull();
  });

  it("returns null when preferred size is blank", () => {
    const map = new Map([["6", { id: "a" }]]);
    expect(resolveSearchPreferredSize("", map)).toBeNull();
  });
});