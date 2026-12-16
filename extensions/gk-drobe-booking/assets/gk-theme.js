(() => {
  const DEFAULT_THEME = {
    dateText: "#333333",
    unavailableDateBg: "#F3F6F6",
    unavailableDateText: "#C3CECE",
    blockedDateBg: "#FFFFFF",
    blockedDateText: "#C3CECE",
    selectedDateBg: "#333333",
    selectedDateText: "#FFFFFF",
    hoverDateBg: "#A215AA",
    hoverDateText: "#FFFFFF",
    previewRangeBg: "#D8C4A8",
    previewRangeText: "#111111",
    weekdayText: "#737373",
    buttonBg: "#121212",
    buttonText: "#FFFFFF",
    choiceBg: "#FFFFFF",
    choiceText: "#111111",
    choiceSelectedBg: "#121212",
    choiceSelectedText: "#FFFFFF",
    choiceBorder: "#111111",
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

  function resolveFieldRadius(radius) {
    const key = String(radius ?? "square").trim();
    return FIELD_RADIUS_CSS[key] || FIELD_RADIUS_CSS.square;
  }

  function applyAppearance(root, appearance) {
    if (!root || !appearance) return;

    const radiusPx = resolveFieldRadius(appearance.fieldRadius);
    root.style.setProperty("--gk-field-radius", radiusPx);
    root.style.setProperty("--gk-widget-radius", radiusPx);

    const bg = String(appearance.widgetBackgroundColor ?? "").trim();
    if (!bg || bg.toLowerCase() === "transparent") {
      root.style.background = "transparent";
      root.style.border = "none";
      root.style.boxShadow = "none";
    } else {
      root.style.background = bg;
    }
  }

  function applyTheme(root, colors, fontFamily, appearance) {
    if (!root) return;
    const theme = { ...DEFAULT_THEME, ...(colors || {}) };
    Object.keys(CSS_VARS).forEach((key) => {
      root.style.setProperty(CSS_VARS[key], theme[key]);
    });

    if (fontFamily) {
      root.style.setProperty("--gk-font-family", fontFamily);
      root.style.fontFamily = fontFamily;
    }

    applyAppearance(root, appearance);
  }

  window.GkDrobeTheme = {
    apply: applyTheme,
    applyAppearance,
    resolveFieldRadius,
    defaults: DEFAULT_THEME,
  };
})();
