import { describe, expect, it } from "vitest";

import {
  humanizeAutomaticDiscountErrors,
  normalizeShopifyFunctionId,
} from "./backup-dress-discount.server";

describe("normalizeShopifyFunctionId", () => {
  it("keeps gid values unchanged", () => {
    const gid = "gid://shopify/ShopifyFunction/12345";
    expect(normalizeShopifyFunctionId(gid)).toBe(gid);
  });

  it("wraps numeric ids in a function gid", () => {
    expect(normalizeShopifyFunctionId("12345")).toBe(
      "gid://shopify/ShopifyFunction/12345",
    );
  });
});

describe("humanizeAutomaticDiscountErrors", () => {
  it("expands Shopify Plus restriction copy", () => {
    const [line] = humanizeAutomaticDiscountErrors([
      "Shop must be on a Shopify Plus plan to activate functions from a custom app.",
    ]);
    expect(line).toContain("Shopify Plus");
    expect(line).toContain("Pop-up and cart");
  });
});