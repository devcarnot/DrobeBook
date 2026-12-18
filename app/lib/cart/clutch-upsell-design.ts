/** Empty string = use active Shopify theme (storefront) or built-in pop-up defaults (admin preview). */

export type ClutchUpsellDesignSettings = {
  fontFamily: string;
  headingFontSize: string;
  productTitleFontSize: string;
  productPriceFontSize: string;
  descriptionFontSize: string;
  buttonFontSize: string;
  popupBackgroundColor: string;
  asideBackgroundColor: string;
  headingColor: string;
  productTitleColor: string;
  productPriceColor: string;
  descriptionColor: string;
  buttonBackgroundColor: string;
  buttonTextColor: string;
  textColor: string;
  borderColor: string;
};

export const EMPTY_CLUTCH_UPSELL_DESIGN: ClutchUpsellDesignSettings = {
  fontFamily: "",
  headingFontSize: "",
  productTitleFontSize: "",
  productPriceFontSize: "",
  descriptionFontSize: "",
  buttonFontSize: "",
  popupBackgroundColor: "",
  asideBackgroundColor: "",
  headingColor: "",
  productTitleColor: "",
  productPriceColor: "",
  descriptionColor: "",
  buttonBackgroundColor: "",
  buttonTextColor: "",
  textColor: "",
  borderColor: "",
};

const FONT_SIZE_PATTERN = /^(\d+(\.\d+)?)(px|rem|em|%)$/i;

function normalizeOptionalText(value: unknown, maxLength: number): string {
  return String(value ?? "")
    .trim()
    .slice(0, maxLength);
}

export function normalizeOptionalFontSize(value: unknown): string {
  const trimmed = normalizeOptionalText(value, 16);
  if (!trimmed) {
    return "";
  }
  if (FONT_SIZE_PATTERN.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  const numeric = Number.parseFloat(trimmed);
  if (Number.isFinite(numeric) && numeric > 0) {
    return `${numeric}px`;
  }
  return "";
}

export function normalizeOptionalColor(value: unknown): string {
  const trimmed = normalizeOptionalText(value, 32);
  if (!trimmed) {
    return "";
  }
  if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^rgba?\(/i.test(trimmed)) {
    return trimmed;
  }
  return "";
}

export function normalizeClutchUpsellDesign(
  value: Partial<ClutchUpsellDesignSettings> | null | undefined,
): ClutchUpsellDesignSettings {
  if (!value || typeof value !== "object") {
    return { ...EMPTY_CLUTCH_UPSELL_DESIGN };
  }

  return {
    fontFamily: normalizeOptionalText(value.fontFamily, 120),
    headingFontSize: normalizeOptionalFontSize(value.headingFontSize),
    productTitleFontSize: normalizeOptionalFontSize(value.productTitleFontSize),
    productPriceFontSize: normalizeOptionalFontSize(value.productPriceFontSize),
    descriptionFontSize: normalizeOptionalFontSize(value.descriptionFontSize),
    buttonFontSize: normalizeOptionalFontSize(value.buttonFontSize),
    popupBackgroundColor: normalizeOptionalColor(value.popupBackgroundColor),
    asideBackgroundColor: normalizeOptionalColor(value.asideBackgroundColor),
    headingColor: normalizeOptionalColor(value.headingColor),
    productTitleColor: normalizeOptionalColor(value.productTitleColor),
    productPriceColor: normalizeOptionalColor(value.productPriceColor),
    descriptionColor: normalizeOptionalColor(value.descriptionColor),
    buttonBackgroundColor: normalizeOptionalColor(value.buttonBackgroundColor),
    buttonTextColor: normalizeOptionalColor(value.buttonTextColor),
    textColor: normalizeOptionalColor(value.textColor),
    borderColor: normalizeOptionalColor(value.borderColor),
  };
}

export function clutchDesignUsesThemeDefaults(design: ClutchUpsellDesignSettings): boolean {
  return Object.values(design).every((entry) => !String(entry ?? "").trim());
}

export const CLUTCH_DESIGN_CSS_VAR_MAP: Record<keyof ClutchUpsellDesignSettings, string> = {
  fontFamily: "--gk-clutch-font-family",
  headingFontSize: "--gk-clutch-heading-size",
  productTitleFontSize: "--gk-clutch-product-title-size",
  productPriceFontSize: "--gk-clutch-product-price-size",
  descriptionFontSize: "--gk-clutch-description-size",
  buttonFontSize: "--gk-clutch-button-size",
  popupBackgroundColor: "--gk-clutch-main-bg",
  asideBackgroundColor: "--gk-clutch-aside-bg",
  headingColor: "--gk-clutch-heading-color",
  productTitleColor: "--gk-clutch-product-title-color",
  productPriceColor: "--gk-clutch-product-price-color",
  descriptionColor: "--gk-clutch-description-color",
  buttonBackgroundColor: "--gk-clutch-button-bg",
  buttonTextColor: "--gk-clutch-button-text",
  textColor: "--gk-clutch-text-color",
  borderColor: "--gk-clutch-border-color",
};

export function clutchDesignFromFormData(formData: FormData): ClutchUpsellDesignSettings {
  const read = (key: keyof ClutchUpsellDesignSettings) =>
    formData.get(`design.${key}`);

  return normalizeClutchUpsellDesign({
    fontFamily: read("fontFamily"),
    headingFontSize: read("headingFontSize"),
    productTitleFontSize: read("productTitleFontSize"),
    productPriceFontSize: read("productPriceFontSize"),
    descriptionFontSize: read("descriptionFontSize"),
    buttonFontSize: read("buttonFontSize"),
    popupBackgroundColor: read("popupBackgroundColor"),
    asideBackgroundColor: read("asideBackgroundColor"),
    headingColor: read("headingColor"),
    productTitleColor: read("productTitleColor"),
    productPriceColor: read("productPriceColor"),
    descriptionColor: read("descriptionColor"),
    buttonBackgroundColor: read("buttonBackgroundColor"),
    buttonTextColor: read("buttonTextColor"),
    textColor: read("textColor"),
    borderColor: read("borderColor"),
  });
}

/** Inline styles for admin preview when merchant overrides colours/sizes. */
export function clutchDesignPreviewStyle(
  design: ClutchUpsellDesignSettings,
): Record<string, string> {
  const style: Record<string, string> = {};
  for (const [key, cssVar] of Object.entries(CLUTCH_DESIGN_CSS_VAR_MAP) as Array<
    [keyof ClutchUpsellDesignSettings, string]
  >) {
    const value = design[key];
    if (value) {
      style[cssVar] = value;
    }
  }
  return style;
}