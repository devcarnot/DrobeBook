export type SearchContentWidth =
  | "standard"
  | "theme"
  | "narrow"
  | "medium"
  | "wide"
  | "full";
export type SearchSectionPadding = "compact" | "default" | "spacious";
export type SearchTitleSize = "small" | "medium" | "large";
export type SearchTitleFontStyle = "normal" | "italic";
export type SearchInputStyle = "square" | "rounded" | "pill";
export type SearchFontSize = "small" | "medium" | "large";

export type SearchLayoutSettings = {
  contentWidth: SearchContentWidth;
  sectionPadding: SearchSectionPadding;
  titleSize: SearchTitleSize;
  titleFontSize: string;
  titleFontStyle: SearchTitleFontStyle;
  cardFontSize: string;
  inputStyle: SearchInputStyle;
  fullBleedBackground: boolean;
  fontSize: SearchFontSize;
};

export const DEFAULT_SEARCH_LAYOUT: SearchLayoutSettings = {
  contentWidth: "standard",
  sectionPadding: "default",
  titleSize: "medium",
  titleFontSize: "33px",
  titleFontStyle: "italic",
  cardFontSize: "16px",
  inputStyle: "square",
  fullBleedBackground: true,
  fontSize: "medium",
};

const CONTENT_WIDTH_VALUES: Record<SearchContentWidth, string> = {
  standard: "min(1400px, 100%)",
  theme:
    "min(var(--page-width, var(--container-max-width, var(--max-page-width, 87.5rem))), 100%)",
  narrow: "42rem",
  medium: "56rem",
  wide: "87.5rem",
  full: "100%",
};

/** Max width of the landing search card inside the content column. */
export const LANDING_FORM_MAX_WIDTH_VALUES: Record<SearchContentWidth, string> = {
  standard: "min(100%, 56rem)",
  theme:
    "min(100%, var(--page-width, var(--container-max-width, var(--max-page-width, 56rem))))",
  narrow: "min(100%, 42rem)",
  medium: "min(100%, 56rem)",
  wide: "min(100%, 72rem)",
  full: "100%",
};

const SECTION_PADDING_VALUES: Record<
  SearchSectionPadding,
  { block: string; inline: string }
> = {
  compact: { block: "1.5rem", inline: "1rem" },
  default: { block: "2.5rem", inline: "1rem" },
  spacious: { block: "4rem", inline: "1.5rem" },
};

const TITLE_SIZE_VALUES: Record<SearchTitleSize, string> = {
  small: "clamp(1.5rem, 3vw, 2rem)",
  medium: "clamp(2rem, 4vw, 2.75rem)",
  large: "clamp(2.25rem, 5vw, 3.25rem)",
};

const FONT_SIZE_VALUES: Record<SearchFontSize, string> = {
  small: "0.875rem",
  medium: "1.0625rem",
  large: "1.25rem",
};

const INPUT_RADIUS_VALUES: Record<SearchInputStyle, string> = {
  square: "0",
  rounded: "8px",
  pill: "9999px",
};

function normalizeFontSize(value: unknown, fallback: string): string {
  const trimmed = String(value ?? "").trim().toLowerCase();
  if (/^\d+(\.\d+)?(px|rem|em)$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function normalizeTitleFontSize(value: unknown): string {
  return normalizeFontSize(value, DEFAULT_SEARCH_LAYOUT.titleFontSize);
}

function parseEnumField<T extends string>(
  value: FormDataEntryValue | null,
  allowed: readonly T[],
  fallback: T,
): T {
  const normalized = String(value ?? "").trim() as T;
  return allowed.includes(normalized) ? normalized : fallback;
}

export function parseSearchLayout(
  raw: Partial<SearchLayoutSettings> | null | undefined,
): SearchLayoutSettings {
  if (!raw) {
    return { ...DEFAULT_SEARCH_LAYOUT };
  }

  return {
    contentWidth: parseEnumField(
      raw.contentWidth ?? null,
      ["standard", "theme", "narrow", "medium", "wide", "full"],
      DEFAULT_SEARCH_LAYOUT.contentWidth,
    ),
    sectionPadding: parseEnumField(
      raw.sectionPadding ?? null,
      ["compact", "default", "spacious"],
      DEFAULT_SEARCH_LAYOUT.sectionPadding,
    ),
    titleSize: parseEnumField(
      raw.titleSize ?? null,
      ["small", "medium", "large"],
      DEFAULT_SEARCH_LAYOUT.titleSize,
    ),
    titleFontSize: normalizeTitleFontSize(raw.titleFontSize),
    cardFontSize: normalizeFontSize(raw.cardFontSize, DEFAULT_SEARCH_LAYOUT.cardFontSize),
    titleFontStyle: parseEnumField(
      raw.titleFontStyle ?? null,
      ["normal", "italic"],
      DEFAULT_SEARCH_LAYOUT.titleFontStyle,
    ),
    inputStyle: parseEnumField(
      raw.inputStyle ?? null,
      ["square", "rounded", "pill"],
      DEFAULT_SEARCH_LAYOUT.inputStyle,
    ),
    fullBleedBackground:
      typeof raw.fullBleedBackground === "boolean"
        ? raw.fullBleedBackground
        : DEFAULT_SEARCH_LAYOUT.fullBleedBackground,
    fontSize: parseEnumField(
      raw.fontSize ?? null,
      ["small", "medium", "large"],
      DEFAULT_SEARCH_LAYOUT.fontSize,
    ),
  };
}

export function searchLayoutFromFormData(formData: FormData): SearchLayoutSettings {
  return {
    contentWidth: parseEnumField(
      formData.get("contentWidth"),
      ["standard", "theme", "narrow", "medium", "wide", "full"],
      DEFAULT_SEARCH_LAYOUT.contentWidth,
    ),
    sectionPadding: parseEnumField(
      formData.get("sectionPadding"),
      ["compact", "default", "spacious"],
      DEFAULT_SEARCH_LAYOUT.sectionPadding,
    ),
    titleSize: parseEnumField(
      formData.get("titleSize"),
      ["small", "medium", "large"],
      DEFAULT_SEARCH_LAYOUT.titleSize,
    ),
    titleFontSize: normalizeTitleFontSize(formData.get("titleFontSize")),
    cardFontSize: normalizeFontSize(
      formData.get("cardFontSize"),
      DEFAULT_SEARCH_LAYOUT.cardFontSize,
    ),
    titleFontStyle: parseEnumField(
      formData.get("titleFontStyle"),
      ["normal", "italic"],
      DEFAULT_SEARCH_LAYOUT.titleFontStyle,
    ),
    inputStyle: parseEnumField(
      formData.get("inputStyle"),
      ["square", "rounded", "pill"],
      DEFAULT_SEARCH_LAYOUT.inputStyle,
    ),
    fullBleedBackground: String(formData.get("fullBleedBackground") ?? "") === "true",
    fontSize: parseEnumField(
      formData.get("fontSize"),
      ["small", "medium", "large"],
      DEFAULT_SEARCH_LAYOUT.fontSize,
    ),
  };
}

export function searchLayoutToCssVariables(
  layout: SearchLayoutSettings,
): Record<string, string> {
  const padding = SECTION_PADDING_VALUES[layout.sectionPadding];

  return {
    "--gk-search-content-max-width": CONTENT_WIDTH_VALUES[layout.contentWidth],
    "--gk-search-landing-form-max-width":
      LANDING_FORM_MAX_WIDTH_VALUES[layout.contentWidth],
    "--gk-search-section-padding-block": padding.block,
    "--gk-search-section-padding-inline": padding.inline,
    "--gk-search-base-size": FONT_SIZE_VALUES[layout.fontSize],
    "--gk-search-title-size": layout.titleFontSize || TITLE_SIZE_VALUES[layout.titleSize],
    "--gk-search-title-style": layout.titleFontStyle,
    "--gk-search-card-size": layout.cardFontSize,
    "--gk-search-input-radius": INPUT_RADIUS_VALUES[layout.inputStyle],
    "--gk-search-full-bleed": layout.fullBleedBackground ? "1" : "0",
  };
}

export const SEARCH_LAYOUT_FIELDS = {
  contentWidth: [
    { value: "standard", label: "Standard (1400px)" },
    { value: "theme", label: "Match theme page width" },
    { value: "narrow", label: "Narrow (42rem)" },
    { value: "medium", label: "Medium (56rem)" },
    { value: "wide", label: "Wide (87.5rem / 1400px)" },
    { value: "full", label: "Full width" },
  ],
  sectionPadding: [
    { value: "compact", label: "Compact" },
    { value: "default", label: "Default" },
    { value: "spacious", label: "Spacious" },
  ],
  titleSize: [
    { value: "small", label: "Small" },
    { value: "medium", label: "Medium" },
    { value: "large", label: "Large" },
  ],
  titleFontStyle: [
    { value: "italic", label: "Italic" },
    { value: "normal", label: "Normal" },
  ],
  fontSize: [
    { value: "small", label: "Small" },
    { value: "medium", label: "Medium" },
    { value: "large", label: "Large" },
  ],
  inputStyle: [
    { value: "square", label: "Square corners" },
    { value: "rounded", label: "Rounded corners" },
    { value: "pill", label: "Pill shape" },
  ],
} as const;
