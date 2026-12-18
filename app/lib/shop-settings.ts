import {
  DEFAULT_HIRE_DURATIONS,
  hireDurationsFromFormData,
  normalizeHireDurations,
  type HireDurationOption,
} from "./hire-durations";
import {
  DEFAULT_HIRE_ADDONS_HEADING,
  hireAddOnsFromFormData,
  normalizeAddOnsHeading,
  normalizeHireAddOns,
  type HireAddOn,
} from "./hire-add-ons";
import {
  DEFAULT_HIRE_TERMS,
  hireTermsFromFormData,
  normalizeHireTerms,
  type HireTerm,
} from "./hire-terms";
import {
  DEFAULT_WIDGET_COLORS,
  parseWidgetColors,
  widgetColorsFromFormData,
  type WidgetColorScheme,
} from "./widget-colors";
import {
  DEFAULT_WIDGET_BACKGROUND,
  DEFAULT_WIDGET_FIELD_RADIUS,
  DEFAULT_WIDGET_VISIBLE_FIELDS,
  normalizeWidgetBackground,
  normalizeWidgetFontFamily,
  normalizeWidgetFontSize,
  parseWidgetFieldRadius,
  parseWidgetVisibleFields,
  widgetVisibleFieldsFromFormData,
  type WidgetFieldRadius,
  type WidgetVisibleFields,
} from "./widget-appearance";

export type { WidgetFieldRadius, WidgetVisibleFields } from "./widget-appearance";

export type WidgetConfig = {
  deliveryInstructions: string;
  postageNote: string;
  pickupLabel: string;
  postLabel: string;
  hireDurations: HireDurationOption[];
  damageProtectionPrice: string;
  damageProtectionVariantId: string;
  damageProtectionProductTitle: string;
  damageProtectionMoreInfoUrl: string;
  damageProtectionLabel: string;
  moreInfoLabel: string;
  buttonLabelPending: string;
  buttonLabelReady: string;
  hireTerms: HireTerm[];
  hireAddOnsHeading: string;
  hireAddOns: HireAddOn[];
  fontFamily: string;
  fontSize: string;
  headingFontFamily: string;
  headingFontSize: string;
  colors: WidgetColorScheme;
  visibleFields: WidgetVisibleFields;
  widgetBackgroundColor: string;
  fieldRadius: WidgetFieldRadius;
};

export const DEFAULT_WIDGET_CONFIG: WidgetConfig = {
  deliveryInstructions:
    "Select a delivery date 1-2 days prior to your event date. It will be sent so it arrives to you on or before your selected date. 8 day bookings recommended for all regional & rural locations.",
  postageNote:
    "Nationwide postage is $12.50-18.5 and will be added at checkout. Please ensure you also select Postage as your delivery method when you get to the checkout.",
  pickupLabel: "Local Pickup (Gold Coast, QLD)",
  postLabel: "Post",
  hireDurations: DEFAULT_HIRE_DURATIONS.map((entry) => ({ ...entry })),
  damageProtectionPrice: "19.95",
  damageProtectionVariantId: "",
  damageProtectionProductTitle: "",
  damageProtectionMoreInfoUrl: "",
  damageProtectionLabel: "Add Damage Protection",
  moreInfoLabel: "More Info",
  buttonLabelPending: "Select dates first",
  buttonLabelReady: "Add hire to cart",
  hireTerms: DEFAULT_HIRE_TERMS.map((entry) => ({ ...entry })),
  hireAddOnsHeading: DEFAULT_HIRE_ADDONS_HEADING,
  hireAddOns: [],
  fontFamily: "",
  fontSize: "",
  headingFontFamily: "",
  headingFontSize: "",
  colors: { ...DEFAULT_WIDGET_COLORS },
  visibleFields: { ...DEFAULT_WIDGET_VISIBLE_FIELDS },
  widgetBackgroundColor: DEFAULT_WIDGET_BACKGROUND,
  fieldRadius: DEFAULT_WIDGET_FIELD_RADIUS,
};

export function normalizeVariantId(value: string): string {
  const trimmed = value.trim();
  const gidMatch = trimmed.match(/ProductVariant\/(\d+)/i);
  if (gidMatch) {
    return gidMatch[1];
  }

  if (/^\d+$/.test(trimmed)) {
    return trimmed;
  }

  return "";
}

export function widgetConfigFromFormData(formData: FormData): WidgetConfig {
  return {
    deliveryInstructions: String(
      formData.get("deliveryInstructions") ??
        DEFAULT_WIDGET_CONFIG.deliveryInstructions,
    ),
    postageNote: String(
      formData.get("postageNote") ?? DEFAULT_WIDGET_CONFIG.postageNote,
    ),
    pickupLabel: String(
      formData.get("pickupLabel") ?? DEFAULT_WIDGET_CONFIG.pickupLabel,
    ),
    postLabel: String(
      formData.get("postLabel") ?? DEFAULT_WIDGET_CONFIG.postLabel,
    ),
    hireDurations: hireDurationsFromFormData(formData),
    damageProtectionPrice: String(
      formData.get("damageProtectionPrice") ??
        DEFAULT_WIDGET_CONFIG.damageProtectionPrice,
    ),
    damageProtectionVariantId: normalizeVariantId(
      String(formData.get("damageProtectionVariantId") ?? ""),
    ),
    damageProtectionProductTitle: String(
      formData.get("damageProtectionProductTitle") ?? "",
    ),
    damageProtectionMoreInfoUrl: String(
      formData.get("damageProtectionMoreInfoUrl") ?? "",
    ),
    damageProtectionLabel: String(
      formData.get("damageProtectionLabel") ??
        DEFAULT_WIDGET_CONFIG.damageProtectionLabel,
    ),
    moreInfoLabel: String(
      formData.get("moreInfoLabel") ?? DEFAULT_WIDGET_CONFIG.moreInfoLabel,
    ),
    buttonLabelPending: String(
      formData.get("buttonLabelPending") ??
        DEFAULT_WIDGET_CONFIG.buttonLabelPending,
    ),
    buttonLabelReady: String(
      formData.get("buttonLabelReady") ??
        DEFAULT_WIDGET_CONFIG.buttonLabelReady,
    ),
    hireTerms: hireTermsFromFormData(formData),
    hireAddOnsHeading: normalizeAddOnsHeading(formData.get("hireAddOnsHeading")),
    hireAddOns: hireAddOnsFromFormData(formData),
    fontFamily: normalizeWidgetFontFamily(String(formData.get("fontFamily") ?? "")),
    fontSize: normalizeWidgetFontSize(String(formData.get("fontSize") ?? "")),
    headingFontFamily: normalizeWidgetFontFamily(
      String(formData.get("headingFontFamily") ?? ""),
    ),
    headingFontSize: normalizeWidgetFontSize(
      String(formData.get("headingFontSize") ?? ""),
    ),
    colors: widgetColorsFromFormData(formData),
    visibleFields: widgetVisibleFieldsFromFormData(formData),
    widgetBackgroundColor: normalizeWidgetBackground(
      String(formData.get("widgetBackgroundColor") ?? ""),
    ),
    fieldRadius: parseWidgetFieldRadius(String(formData.get("fieldRadius") ?? "")),
  };
}

export function parseWidgetConfig(raw: string | null | undefined): WidgetConfig {
  if (!raw) {
    return { ...DEFAULT_WIDGET_CONFIG };
  }

  try {
    const parsed = {
      ...DEFAULT_WIDGET_CONFIG,
      ...JSON.parse(raw),
    } as WidgetConfig;
    parsed.damageProtectionVariantId = normalizeVariantId(
      parsed.damageProtectionVariantId,
    );
    parsed.colors = parseWidgetColors(parsed.colors);
    parsed.hireDurations = normalizeHireDurations(parsed.hireDurations);
    parsed.hireTerms = normalizeHireTerms(parsed.hireTerms);
    parsed.hireAddOnsHeading = normalizeAddOnsHeading(parsed.hireAddOnsHeading);
    parsed.hireAddOns = normalizeHireAddOns(parsed.hireAddOns);
    parsed.fontFamily = normalizeWidgetFontFamily(parsed.fontFamily);
    parsed.fontSize = normalizeWidgetFontSize(parsed.fontSize);
    parsed.headingFontFamily = normalizeWidgetFontFamily(parsed.headingFontFamily);
    parsed.headingFontSize = normalizeWidgetFontSize(parsed.headingFontSize);
    parsed.visibleFields = parseWidgetVisibleFields(parsed.visibleFields);
    parsed.widgetBackgroundColor = normalizeWidgetBackground(
      parsed.widgetBackgroundColor,
    );
    parsed.fieldRadius = parseWidgetFieldRadius(parsed.fieldRadius);
    return parsed;
  } catch {
    return { ...DEFAULT_WIDGET_CONFIG };
  }
}

export function serializeWidgetConfig(config: WidgetConfig): string {
  return JSON.stringify(config);
}
