/** GK.Drobe booking / try-on brand palette (visual only). */
export const GK_WIDGET_BRAND = {
  cream: "#F8F5F0",
  burgundy: "#6D0202",
  white: "#FFFFFF",
  blueGrey: "#D7DEE9",
  border: "rgba(109, 2, 2, 0.14)",
  mutedText: "#7A6565",
} as const;

export type WidgetColorScheme = {
  dateText: string;
  unavailableDateBg: string;
  unavailableDateText: string;
  blockedDateBg: string;
  blockedDateText: string;
  selectedDateBg: string;
  selectedDateText: string;
  hoverDateBg: string;
  hoverDateText: string;
  previewRangeBg: string;
  previewRangeText: string;
  weekdayText: string;
  buttonBg: string;
  buttonText: string;
  choiceBg: string;
  choiceText: string;
  choiceSelectedBg: string;
  choiceSelectedText: string;
  choiceBorder: string;
  labelText: string;
  mutedText: string;
};

export const DEFAULT_WIDGET_COLORS: WidgetColorScheme = {
  dateText: GK_WIDGET_BRAND.burgundy,
  unavailableDateBg: GK_WIDGET_BRAND.blueGrey,
  unavailableDateText: "#A8B3C4",
  blockedDateBg: GK_WIDGET_BRAND.white,
  blockedDateText: "#B8C0CC",
  selectedDateBg: GK_WIDGET_BRAND.burgundy,
  selectedDateText: GK_WIDGET_BRAND.white,
  hoverDateBg: GK_WIDGET_BRAND.blueGrey,
  hoverDateText: GK_WIDGET_BRAND.burgundy,
  previewRangeBg: GK_WIDGET_BRAND.blueGrey,
  previewRangeText: GK_WIDGET_BRAND.burgundy,
  weekdayText: GK_WIDGET_BRAND.burgundy,
  buttonBg: GK_WIDGET_BRAND.burgundy,
  buttonText: GK_WIDGET_BRAND.white,
  choiceBg: GK_WIDGET_BRAND.white,
  choiceText: GK_WIDGET_BRAND.burgundy,
  choiceSelectedBg: GK_WIDGET_BRAND.burgundy,
  choiceSelectedText: GK_WIDGET_BRAND.white,
  choiceBorder: GK_WIDGET_BRAND.border,
  labelText: GK_WIDGET_BRAND.burgundy,
  mutedText: GK_WIDGET_BRAND.mutedText,
};

const HEX_COLOR = /^#([0-9A-Fa-f]{6})$/;

export function normalizeHexColor(
  value: string | null | undefined,
  fallback: string,
): string {
  const trimmed = String(value ?? "").trim();
  if (HEX_COLOR.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function parseWidgetColors(
  raw: Partial<WidgetColorScheme> | null | undefined,
): WidgetColorScheme {
  const colors = { ...DEFAULT_WIDGET_COLORS };
  if (!raw) {
    return colors;
  }

  for (const key of Object.keys(DEFAULT_WIDGET_COLORS) as Array<
    keyof WidgetColorScheme
  >) {
    colors[key] = normalizeHexColor(raw[key], DEFAULT_WIDGET_COLORS[key]);
  }

  return colors;
}

export function widgetColorsFromFormData(formData: FormData): WidgetColorScheme {
  const colors = { ...DEFAULT_WIDGET_COLORS };

  for (const key of Object.keys(DEFAULT_WIDGET_COLORS) as Array<
    keyof WidgetColorScheme
  >) {
    colors[key] = normalizeHexColor(
      String(formData.get(`color_${key}`) ?? ""),
      DEFAULT_WIDGET_COLORS[key],
    );
  }

  return colors;
}

export const WIDGET_COLOR_GROUPS = [
  {
    title: "Calendar colors",
    description: "Control how dates look in the booking calendar on product pages.",
    fields: [
      { key: "dateText" as const, label: "Date text color" },
      { key: "weekdayText" as const, label: "Weekday heading color" },
      { key: "unavailableDateBg" as const, label: "Unavailable date background" },
      { key: "unavailableDateText" as const, label: "Unavailable date text" },
      { key: "blockedDateBg" as const, label: "Blocked date background" },
      { key: "blockedDateText" as const, label: "Blocked date text" },
      { key: "selectedDateBg" as const, label: "Selected date background" },
      { key: "selectedDateText" as const, label: "Selected date text" },
      { key: "hoverDateBg" as const, label: "Hover date background" },
      { key: "hoverDateText" as const, label: "Hover date text" },
      { key: "previewRangeBg" as const, label: "Preview range background" },
      { key: "previewRangeText" as const, label: "Preview range text" },
    ],
  },
  {
    title: "Buttons & choices",
    description: "Primary buttons and size/duration/delivery option chips.",
    fields: [
      { key: "buttonBg" as const, label: "Button background" },
      { key: "buttonText" as const, label: "Button text" },
      { key: "choiceBg" as const, label: "Choice background" },
      { key: "choiceText" as const, label: "Choice text" },
      { key: "choiceSelectedBg" as const, label: "Selected choice background" },
      { key: "choiceSelectedText" as const, label: "Selected choice text" },
      { key: "choiceBorder" as const, label: "Choice border" },
      { key: "labelText" as const, label: "Field label text" },
      { key: "mutedText" as const, label: "Helper / note text" },
    ],
  },
] as const;

export const WIDGET_COLOR_CSS_VARS: Record<keyof WidgetColorScheme, string> = {
  dateText: "--gk-date-text",
  unavailableDateBg: "--gk-unavailable-bg",
  unavailableDateText: "--gk-unavailable-text",
  blockedDateBg: "--gk-blocked-bg",
  blockedDateText: "--gk-blocked-text",
  selectedDateBg: "--gk-selected-bg",
  selectedDateText: "--gk-selected-text",
  hoverDateBg: "--gk-hover-bg",
  hoverDateText: "--gk-hover-text",
  previewRangeBg: "--gk-preview-bg",
  previewRangeText: "--gk-preview-text",
  weekdayText: "--gk-weekday-text",
  buttonBg: "--gk-button-bg",
  buttonText: "--gk-button-text",
  choiceBg: "--gk-choice-bg",
  choiceText: "--gk-choice-text",
  choiceSelectedBg: "--gk-choice-selected-bg",
  choiceSelectedText: "--gk-choice-selected-text",
  choiceBorder: "--gk-choice-border",
  labelText: "--gk-label-text",
  mutedText: "--gk-muted-text",
};

export function widgetColorsToCssVariables(
  colors: WidgetColorScheme,
): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const key of Object.keys(colors) as Array<keyof WidgetColorScheme>) {
    variables[WIDGET_COLOR_CSS_VARS[key]] = colors[key];
  }
  return variables;
}
