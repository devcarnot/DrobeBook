import { describe, expect, it } from "vitest";

import { resolveSearchPreferredSize } from "./search-by-date.server";

describe("resolveSearchPreferredSize", () => {
  it("returns the entry when size matches (case-insensitive)", () => {
    const map = new Map([
      ["AU 6", { id: "a" }],
      ["AU 8", { id: "b" }],
    ]);
    expect(resolveSearchPreferredSize("au 6", map)?.id).toBe("a");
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