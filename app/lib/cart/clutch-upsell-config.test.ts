import { describe, expect, it } from "vitest";

import {
  clutchCollectionConfigured,
  DEFAULT_CLUTCH_UPSELL_CONFIG,
  normalizeClutchUpsellConfig,
  normalizeDiscountCodeDisplay,
} from "./clutch-upsell-config";

describe("clutch upsell config", () => {
  it("trims and caps discount code display", () => {
    expect(normalizeDiscountCodeDisplay("  Clutch_15OFF  ")).toBe("Clutch_15OFF");
    expect(normalizeDiscountCodeDisplay("x".repeat(100)).length).toBe(80);
  });

  it("fills defaults", () => {
    expect(normalizeClutchUpsellConfig(null)).toEqual(DEFAULT_CLUTCH_UPSELL_CONFIG);
  });

  it("ignores legacy discountPercent on stored config", () => {
    expect(
      normalizeClutchUpsellConfig({
        enabled: true,
        discountPercent: 15,
        discountCodeDisplay: "SAVE10",
      }),
    ).toMatchObject({
      enabled: true,
      discountCodeDisplay: "SAVE10",
    });
  });

  it("detects collection by id or handle", () => {
    expect(
      clutchCollectionConfigured({
        ...DEFAULT_CLUTCH_UPSELL_CONFIG,
        collectionId: "123",
      }),
    ).toBe(true);
    expect(
      clutchCollectionConfigured({
        ...DEFAULT_CLUTCH_UPSELL_CONFIG,
        collectionHandle: "clutches",
      }),
    ).toBe(true);
  });
});