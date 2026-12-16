export type WidgetFieldRadius = "square" | "rounded" | "pill";

export type WidgetVisibleFields = {
  showSize: boolean;
  showDuration: boolean;
  showColor: boolean;
  showDeliveryMethod: boolean;
};

export const DEFAULT_WIDGET_VISIBLE_FIELDS: WidgetVisibleFields = {
  showSize: true,
  showDuration: true,
  showColor: true,
  showDeliveryMethod: true,
};

export const DEFAULT_WIDGET_BACKGROUND = "transparent";

export const DEFAULT_WIDGET_FIELD_RADIUS: WidgetFieldRadius = "square";

/** Legacy admin default — treated as “inherit theme” on the storefront. */
export const LEGACY_WIDGET_FONT_FAMILY =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';

export function normalizeWidgetFontFamily(value: string | null | undefined): string {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || trimmed === LEGACY_WIDGET_FONT_FAMILY) {
    return "";
  }
  return trimmed;
}

export function normalizeWidgetFontSize(value: string | null | undefined): string {
  const trimmed = String(value ?? "").trim();
  return trimmed;
}

const FIELD_RADIUS_VALUES: Record<WidgetFieldRadius, string> = {
  square: "0",
  rounded: "8px",
  pill: "9999px",
};

export function fieldRadiusToCss(radius: WidgetFieldRadius | string | undefined): string {
  const key = String(radius ?? "").trim() as WidgetFieldRadius;
  return FIELD_RADIUS_VALUES[key] ?? FIELD_RADIUS_VALUES.square;
}

export function parseWidgetFieldRadius(
  value: string | null | undefined,
): WidgetFieldRadius {
  const normalized = String(value ?? "").trim() as WidgetFieldRadius;
  if (normalized === "rounded" || normalized === "pill") {
    return normalized;
  }
  return DEFAULT_WIDGET_FIELD_RADIUS;
}

export function normalizeWidgetBackground(value: string | null | undefined): string {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "transparent") {
    return DEFAULT_WIDGET_BACKGROUND;
  }
  return trimmed;
}

export function parseWidgetVisibleFields(
  raw: Partial<WidgetVisibleFields> | null | undefined,
): WidgetVisibleFields {
  return {
    showSize: raw?.showSize !== false,
    showDuration: raw?.showDuration !== false,
    showColor: raw?.showColor !== false,
    showDeliveryMethod: raw?.showDeliveryMethod !== false,
  };
}

export function widgetVisibleFieldsFromFormData(formData: FormData): WidgetVisibleFields {
  return {
    showSize: formData.get("showFieldSize") === "1",
    showDuration: formData.get("showFieldDuration") === "1",
    showColor: formData.get("showFieldColor") === "1",
    showDeliveryMethod: formData.get("showFieldDeliveryMethod") === "1",
  };
}