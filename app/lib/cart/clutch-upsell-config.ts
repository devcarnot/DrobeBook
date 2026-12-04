import {
  EMPTY_CLUTCH_UPSELL_DESIGN,
  clutchDesignFromFormData,
  normalizeClutchUpsellDesign,
  type ClutchUpsellDesignSettings,
} from "./clutch-upsell-design";

export type ClutchUpsellConfig = {
  enabled: boolean;
  modalTitle: string;
  modalSubtitle: string;
  collectionId: string;
  collectionTitle: string;
  collectionHandle: string;
  /** Shown in the clutch pop-up for customers to copy at checkout (not applied automatically). */
  discountCodeDisplay: string;
  /** Promo sentence in the pop-up; use {code} where the code should appear (bold). */
  discountPromoText: string;
  skipButtonLabel: string;
  continueCheckoutLabel: string;
  addToCartLabel: string;
  loadingLabel: string;
  emptyLabel: string;
  design: ClutchUpsellDesignSettings;
};

export const DEFAULT_CLUTCH_UPSELL_CONFIG: ClutchUpsellConfig = {
  enabled: false,
  modalTitle: "Add a Clutch to Your Hire",
  modalSubtitle: "Complete your look — discounted hire rates for these dates.",
  collectionId: "",
  collectionTitle: "",
  collectionHandle: "",
  discountCodeDisplay: "",
  discountPromoText: "Enjoy 15% off accessories with code {code}",
  skipButtonLabel: "Skip & checkout",
  continueCheckoutLabel: "Continue to checkout",
  addToCartLabel: "Add to cart",
  loadingLabel: "Loading clutches…",
  emptyLabel: "No clutches are available for your hire dates.",
  design: { ...EMPTY_CLUTCH_UPSELL_DESIGN },
};

function normalizeCollectionId(value: unknown): string {
  const trimmed = String(value ?? "").trim();
  const gidMatch = trimmed.match(/Collection\/(\d+)/i);
  if (gidMatch) {
    return gidMatch[1];
  }
  return /^\d+$/.test(trimmed) ? trimmed : "";
}

export function normalizeDiscountCodeDisplay(value: unknown): string {
  return String(value ?? "")
    .trim()
    .slice(0, 80);
}

export function normalizeClutchUpsellConfig(
  value: Partial<ClutchUpsellConfig> & { discountPercent?: unknown } | null | undefined,
): ClutchUpsellConfig {
  if (!value || typeof value !== "object") {
    return { ...DEFAULT_CLUTCH_UPSELL_CONFIG };
  }

  const discountCodeDisplay =
    value.discountCodeDisplay != null && String(value.discountCodeDisplay).trim()
      ? normalizeDiscountCodeDisplay(value.discountCodeDisplay)
      : "";

  return {
    enabled: Boolean(value.enabled),
    modalTitle: String(value.modalTitle ?? DEFAULT_CLUTCH_UPSELL_CONFIG.modalTitle).trim(),
    modalSubtitle: String(
      value.modalSubtitle ?? DEFAULT_CLUTCH_UPSELL_CONFIG.modalSubtitle,
    ).trim(),
    collectionId: normalizeCollectionId(value.collectionId),
    collectionTitle: String(value.collectionTitle ?? "").trim(),
    collectionHandle: String(value.collectionHandle ?? "").trim(),
    discountCodeDisplay,
    discountPromoText: String(
      value.discountPromoText ?? DEFAULT_CLUTCH_UPSELL_CONFIG.discountPromoText,
    ).trim(),
    skipButtonLabel: String(
      value.skipButtonLabel ?? DEFAULT_CLUTCH_UPSELL_CONFIG.skipButtonLabel,
    ).trim(),
    continueCheckoutLabel: String(
      value.continueCheckoutLabel ?? DEFAULT_CLUTCH_UPSELL_CONFIG.continueCheckoutLabel,
    ).trim(),
    addToCartLabel: String(
      value.addToCartLabel ?? DEFAULT_CLUTCH_UPSELL_CONFIG.addToCartLabel,
    ).trim(),
    loadingLabel: String(
      value.loadingLabel ?? DEFAULT_CLUTCH_UPSELL_CONFIG.loadingLabel,
    ).trim(),
    emptyLabel: String(value.emptyLabel ?? DEFAULT_CLUTCH_UPSELL_CONFIG.emptyLabel).trim(),
    design: normalizeClutchUpsellDesign(
      (value as { design?: Partial<ClutchUpsellDesignSettings> }).design,
    ),
  };
}

export function clutchCollectionConfigured(config: ClutchUpsellConfig): boolean {
  return Boolean(config.collectionId || config.collectionHandle);
}

export function clutchUpsellConfigFromFormData(formData: FormData): ClutchUpsellConfig {
  return normalizeClutchUpsellConfig({
    enabled: formData.get("clutchUpsellEnabled") === "true",
    modalTitle: formData.get("modalTitle"),
    modalSubtitle: formData.get("modalSubtitle"),
    collectionId: formData.get("collectionId"),
    collectionTitle: formData.get("collectionTitle"),
    collectionHandle: formData.get("collectionHandle"),
    discountCodeDisplay: formData.get("discountCodeDisplay"),
    discountPromoText: formData.get("discountPromoText"),
    skipButtonLabel: formData.get("skipButtonLabel"),
    continueCheckoutLabel: formData.get("continueCheckoutLabel"),
    addToCartLabel: formData.get("addToCartLabel"),
    loadingLabel: formData.get("loadingLabel"),
    emptyLabel: formData.get("emptyLabel"),
    design: clutchDesignFromFormData(formData),
  });
}