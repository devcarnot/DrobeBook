export type SearchColorScheme = {
  sectionBg: string;
  titleText: string;
  labelText: string;
  buttonBg: string;
  buttonText: string;
  inputBg: string;
  inputBorder: string;
  panelBorder: string;
  transparentBackground: boolean;
};

const SEARCH_HEX_COLOR_KEYS = [
  "sectionBg",
  "titleText",
  "labelText",
  "buttonBg",
  "buttonText",
  "inputBg",
  "inputBorder",
  "panelBorder",
] as const satisfies ReadonlyArray<keyof SearchColorScheme>;

export const DEFAULT_SEARCH_COLORS: SearchColorScheme = {
  sectionBg: "#F8F5F0",
  titleText: "#6D0202",
  labelText: "#6D0202",
  buttonBg: "#6D0202",
  buttonText: "#FFFFFF",
  inputBg: "#FFFFFF",
  inputBorder: "#6D0202",
  panelBorder: "#6D0202",
  transparentBackground: false,
};

const HEX_COLOR = /^#([0-9A-Fa-f]{6})$/;

function normalizeHexColor(value: string | null | undefined, fallback: string): string {
  const trimmed = String(value ?? "").trim();
  if (HEX_COLOR.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function parseSearchColors(
  raw: Partial<SearchColorScheme> | null | undefined,
): SearchColorScheme {
  const colors = { ...DEFAULT_SEARCH_COLORS };
  if (!raw) {
    return colors;
  }

  for (const key of SEARCH_HEX_COLOR_KEYS) {
    colors[key] = normalizeHexColor(
      raw[key] as string | null | undefined,
      DEFAULT_SEARCH_COLORS[key],
    );
  }
  colors.transparentBackground = raw.transparentBackground === true;

  return colors;
}

export function searchColorsFromFormData(formData: FormData): SearchColorScheme {
  const colors = { ...DEFAULT_SEARCH_COLORS };

  for (const key of SEARCH_HEX_COLOR_KEYS) {
    colors[key] = normalizeHexColor(
      String(formData.get(`color_${key}`) ?? ""),
      DEFAULT_SEARCH_COLORS[key],
    );
  }
  colors.transparentBackground =
    String(formData.get("color_transparentBackground") ?? "") === "1";

  return colors;
}

export const SEARCH_COLOR_FIELDS = [
  { key: "sectionBg" as const, label: "Section background" },
  { key: "titleText" as const, label: "Page title color" },
  { key: "labelText" as const, label: "Field label color" },
  { key: "buttonBg" as const, label: "Search button background" },
  { key: "buttonText" as const, label: "Search button text" },
  { key: "inputBg" as const, label: "Input background" },
  { key: "inputBorder" as const, label: "Input border" },
  { key: "panelBorder" as const, label: "Border color" },
] as const;

export function searchColorsToCssVariables(
  colors: SearchColorScheme,
): Record<string, string> {
  return {
    "--gk-search-section-bg": colors.transparentBackground
      ? "transparent"
      : colors.sectionBg,
    "--gk-search-panel-bg": colors.transparentBackground ? "transparent" : "#FFFFFF",
    "--gk-search-panel-border": colors.panelBorder,
    "--gk-search-title-text": colors.titleText,
    "--gk-label-text": colors.labelText,
    "--gk-button-bg": colors.buttonBg,
    "--gk-button-text": colors.buttonText,
    "--gk-search-accent": colors.buttonBg,
    "--gk-search-accent-hover": colors.buttonBg,
    "--gk-search-input-bg": colors.inputBg,
    "--gk-search-input-border": colors.inputBorder,
  };
}
