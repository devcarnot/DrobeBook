(() => {
  const DEFAULT_THEME = {
    dateText: "#333333",
    unavailableDateBg: "#F3F6F6",
    unavailableDateText: "#C3CECE",
    blockedDateBg: "#FFFFFF",
    blockedDateText: "#C3CECE",
    selectedDateBg: "#4A0E1C",
    selectedDateText: "#FFFFFF",
    hoverDateBg: "#4A0E1C",
    hoverDateText: "#FFFFFF",
    previewRangeBg: "#D8C4A8",
    previewRangeText: "#111111",
    weekdayText: "#737373",
    buttonBg: "#4A0E1C",
    buttonText: "#FFFFFF",
    choiceBg: "#FFFFFF",
    choiceText: "#111111",
    choiceSelectedBg: "#4A0E1C",
    choiceSelectedText: "#FFFFFF",
    choiceBorder: "rgba(74, 14, 28, 0.22)",
    labelText: "#525252",
    mutedText: "#949494",
  };

  const CSS_VARS = {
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

  const FIELD_RADIUS_CSS = {
    square: "0",
    rounded: "8px",
    pill: "9999px",
  };

  function resolveFieldRadius() {
    return FIELD_RADIUS_CSS.square;
  }

  function readThemeTypography() {
    const rootStyles = getComputedStyle(document.documentElement);
    const bodyStyles = getComputedStyle(document.body);
    const themeBodyFont =
      rootStyles.getPropertyValue("--font-body-family").trim() ||
      rootStyles.getPropertyValue("--font-body").trim() ||
      bodyStyles.fontFamily;
    const themeHeadingFont =
      rootStyles.getPropertyValue("--font-heading-family").trim() ||
      rootStyles.getPropertyValue("--font-heading").trim() ||
      themeBodyFont;
    const bodySize = bodyStyles.fontSize?.trim() || "";
    return { themeBodyFont, themeHeadingFont, bodySize };
  }

  function applyTypography(root, options) {
    if (!root) return;
    const configuredFamily = String(options?.fontFamily ?? "").trim();
    const configuredSize = String(options?.fontSize ?? "").trim();
    const { themeBodyFont, themeHeadingFont, bodySize } = readThemeTypography();

    const family = configuredFamily || themeBodyFont;
    const size = configuredSize || bodySize;

    if (family) {
      root.style.setProperty("--gk-font-family", family);
      root.style.fontFamily = family;
    }
    if (themeHeadingFont) {
      root.style.setProperty("--gk-font-heading-family", themeHeadingFont);
    }
    if (size) {
      root.style.setProperty("--gk-font-size", size);
      root.style.fontSize = size;
    }
  }

  function applyAppearance(root, appearance) {
    if (!root || !appearance) return;

    const radiusPx = resolveFieldRadius();
    root.style.setProperty("--gk-field-radius", radiusPx);
    root.style.setProperty("--gk-widget-radius", radiusPx);
    root.style.setProperty("--gk-search-input-radius", radiusPx);

    const bg = String(appearance.widgetBackgroundColor ?? "").trim();
    if (!bg || bg.toLowerCase() === "transparent") {
      root.style.background = "transparent";
      root.style.border = "none";
      root.style.boxShadow = "none";
    } else {
      root.style.background = bg;
    }
  }

  function applyTheme(root, colors, fontFamily, appearance, fontSize) {
    if (!root) return;
    const theme = { ...DEFAULT_THEME, ...(colors || {}) };
    Object.keys(CSS_VARS).forEach((key) => {
      root.style.setProperty(CSS_VARS[key], theme[key]);
    });

    applyTypography(root, { fontFamily, fontSize });
    applyAppearance(root, appearance);
  }

  window.GkDrobeTheme = {
    apply: applyTheme,
    applyAppearance,
    applyTypography,
    resolveFieldRadius,
    readThemeTypography,
    defaults: DEFAULT_THEME,
  };
})();
