(() => {
  const DEFAULT_THEME = {
    dateText: "#6D0202",
    unavailableDateBg: "#D7DEE9",
    unavailableDateText: "#A8B3C4",
    blockedDateBg: "#FFFFFF",
    blockedDateText: "#B8C0CC",
    selectedDateBg: "#6D0202",
    selectedDateText: "#FFFFFF",
    hoverDateBg: "#D7DEE9",
    hoverDateText: "#6D0202",
    previewRangeBg: "#D7DEE9",
    previewRangeText: "#6D0202",
    weekdayText: "#6D0202",
    buttonBg: "#6D0202",
    buttonText: "#FFFFFF",
    choiceBg: "#FFFFFF",
    choiceText: "#6D0202",
    choiceSelectedBg: "#6D0202",
    choiceSelectedText: "#FFFFFF",
    choiceBorder: "rgba(109, 2, 2, 0.14)",
    labelText: "#6D0202",
    mutedText: "#7A6565",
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

  function readThemeTypography(root) {
    const rootStyles = getComputedStyle(document.documentElement);
    const probe = root?.parentElement || document.body;
    const probeStyles = getComputedStyle(probe);
    const bodyStyles = getComputedStyle(document.body);
    const themeBodyFont =
      probeStyles.fontFamily ||
      bodyStyles.fontFamily ||
      rootStyles.getPropertyValue("--font-body-family").trim() ||
      rootStyles.getPropertyValue("--font-body").trim();
    const bodyPx = parseFloat(bodyStyles.fontSize) || 16;
    const headingEl = [...document.querySelectorAll("h1, .product__title, h2")].find(
      (element) => parseFloat(getComputedStyle(element).fontSize) >= bodyPx,
    );
    const headingStyles = headingEl ? getComputedStyle(headingEl) : null;
    const themeHeadingFont =
      headingStyles?.fontFamily ||
      rootStyles.getPropertyValue("--font-heading-family").trim() ||
      rootStyles.getPropertyValue("--font-heading").trim() ||
      themeBodyFont;
    const headingSize = headingStyles?.fontSize?.trim() || "";
    const probeSize = probeStyles.fontSize?.trim() || "";
    const bodySize = bodyStyles.fontSize?.trim() || probeSize;
    return {
      themeBodyFont,
      themeHeadingFont,
      probeSize,
      bodySize,
      headingSize,
      bodyWeight: probeStyles.fontWeight || bodyStyles.fontWeight,
      bodyStyle: probeStyles.fontStyle || bodyStyles.fontStyle,
      bodyLineHeight: probeStyles.lineHeight || bodyStyles.lineHeight,
    };
  }

  function preferredBodySize(probeSize, bodySize) {
    const probe = parseFloat(probeSize);
    const body = parseFloat(bodySize);
    if (!probe) return bodySize || "";
    if (body && probe < body * 0.9) return bodySize;
    return probeSize;
  }

  function themeHeadingSize(headingSize, bodySize) {
    const heading = parseFloat(headingSize);
    const body = parseFloat(bodySize);
    if (!heading) return "";
    if (body && heading > body * 1.8) {
      return `${Math.round(body * 1.35)}px`;
    }
    return headingSize;
  }

  function applyTypography(root, options) {
    if (!root) return;
    const configuredFamily = String(options?.fontFamily ?? "").trim();
    const configuredSize = String(options?.fontSize ?? "").trim();
    const configuredHeadingFamily = String(options?.headingFontFamily ?? "").trim();
    const configuredHeadingSize = String(options?.headingFontSize ?? "").trim();
    const theme = readThemeTypography(root);

    const family = configuredFamily || theme.themeBodyFont || "inherit";
    const size =
      configuredSize ||
      preferredBodySize(theme.probeSize, theme.bodySize) ||
      "inherit";
    const headingFamily =
      configuredHeadingFamily || theme.themeHeadingFont || family;
    const headingTextSize =
      configuredHeadingSize ||
      themeHeadingSize(theme.headingSize, theme.bodySize);

    root.style.setProperty("--gk-font-family", family);
    root.style.fontFamily = family;
    root.style.setProperty("--gk-font-size", size);
    root.style.fontSize = size;
    if (!configuredFamily && theme.bodyWeight) {
      root.style.fontWeight = theme.bodyWeight;
    }
    if (!configuredFamily && theme.bodyStyle) {
      root.style.fontStyle = theme.bodyStyle;
    }
    if (!configuredSize && theme.bodyLineHeight && theme.bodyLineHeight !== "normal") {
      root.style.lineHeight = theme.bodyLineHeight;
    }
    root.style.setProperty("--gk-font-heading-family", headingFamily);
    if (headingTextSize) {
      root.style.setProperty("--gk-font-heading-size", headingTextSize);
    } else {
      root.style.removeProperty("--gk-font-heading-size");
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

    applyTypography(root, {
      fontFamily,
      fontSize,
      headingFontFamily: appearance?.headingFontFamily,
      headingFontSize: appearance?.headingFontSize,
    });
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
