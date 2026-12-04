import { describe, expect, it } from "vitest";

import { normalizeClutchUpsellConfig } from "./clutch-upsell-config";
import {
  clutchDesignUsesThemeDefaults,
  normalizeClutchUpsellDesign,
  normalizeOptionalFontSize,
} from "./clutch-upsell-design";

describe("clutch upsell design", () => {
  it("normalizes font sizes with units", () => {
    expect(normalizeOptionalFontSize("18")).toBe("18px");
    expect(normalizeOptionalFontSize("1.1rem")).toBe("1.1rem");
  });

  it("detects theme default mode", () => {
    expect(clutchDesignUsesThemeDefaults(normalizeClutchUpsellDesign({}))).toBe(true);
    expect(
      clutchDesignUsesThemeDefaults(
        normalizeClutchUpsellDesign({ fontFamily: "Georgia, serif" }),
      ),
    ).toBe(false);
  });

  it("merges design into clutch upsell config", () => {
    expect(
      normalizeClutchUpsellConfig({
        enabled: true,
        design: { headingFontSize: "2rem" },
      }).design.headingFontSize,
    ).toBe("2rem");
  });
});