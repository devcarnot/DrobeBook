(() => {
  function formatShortDate(iso) {
    if (!iso) return "";
    const date = new Date(`${iso}T12:00:00.000Z`);
    return date.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  function formatDisplayDate(iso) {
    return formatShortDate(iso);
  }

  function addUtcDays(iso, days) {
    if (!iso) return "";
    const date = new Date(`${iso}T12:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function hireDatesFromEvent(eventIso, durationDays) {
    const deliveryIso = addUtcDays(eventIso, -1);
    const duration = Math.max(1, Number(durationDays) || 4);
    const returnIso = addUtcDays(deliveryIso, duration - 1);
    return { deliveryIso, returnIso, eventIso };
  }

  function normalizeSizeToken(value) {
    return String(value ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  function isAllSizes(size) {
    const token = String(size ?? "")
      .trim()
      .toLowerCase();
    return (
      !token || token === "__all__" || token === "all" || token === "all sizes"
    );
  }

  function sizesMatch(preferred, variantSize) {
    const a = normalizeSizeToken(preferred);
    const b = normalizeSizeToken(variantSize);
    if (!a || !b) return false;
    if (a === b) return true;
    const stripAu = (token) => token.replace(/^au\s*/, "");
    if (stripAu(a) === stripAu(b)) return true;
    if (stripAu(a) === b || a === stripAu(b)) return true;
    return false;
  }

  function formatReserveDay(iso) {
    if (!iso) return "";
    const date = new Date(`${iso}T12:00:00.000Z`);
    return date.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  }

  function formatSizesRange(sizes) {
    if (!sizes?.length) return "—";
    const list = sizes.map(String);
    const numeric = list
      .filter((entry) => /^\d+$/.test(entry))
      .map(Number)
      .sort((a, b) => a - b);
    if (numeric.length >= 2) {
      return `AU ${numeric[0]}–${numeric[numeric.length - 1]}`;
    }
    if (numeric.length === 1) {
      return `AU ${numeric[0]}`;
    }
    return list.join(", ");
  }

  function colourSwatchCss(name) {
    const token = String(name || "").trim().toLowerCase();
    const map = {
      navy: "#1c2d4a",
      black: "#1a1a1a",
      white: "#f4f2ee",
      beige: "#d4c4ab",
      nude: "#e3c6a8",
      red: "#9b1f2e",
      pink: "#e8a4b8",
      green: "#2f5d42",
      blue: "#2d5b9e",
      gold: "#c9a227",
      silver: "#b8bcc4",
      grey: "#8a8680",
      gray: "#8a8680",
    };
    return map[token] || "#c8c4bc";
  }

  function isShopifyGid(value) {
    return /^gid:\/\/shopify\//i.test(String(value || "").trim());
  }

  function humanizeColour(value) {
    const token = String(value || "").trim();
    if (!token || isShopifyGid(token)) return null;
    return token;
  }

  function formatPriceAud(priceFrom) {
    const raw = String(priceFrom || "").trim();
    if (!raw) return "—";
    const money = raw.match(/\$[\d,.]+/);
    if (money) return money[0];
    const numeric = Number.parseFloat(raw.replace(/[^\d.]/g, ""));
    if (!Number.isNaN(numeric)) return `$${numeric.toFixed(2)}`;
    return raw;
  }

  class SearchByDate {
    constructor(root) {
      this.root = root;
      this.proxyBase = root.dataset.proxyBase || "/apps/gk-drobe";
      this.collectionHandle = root.dataset.collectionHandle || "all";
      this.rootUrl = root.dataset.rootUrl || "/";
      this.displayMode = root.dataset.displayMode || "landing";
      this.resultsUrl = root.dataset.resultsUrl || "/pages/search-by-date";
      this.products = [];
      this.filteredProducts = [];
      this.availableSizes = [];
      this.preferredSize = "";
      this.searchConfig = {};

      this.cacheElements();
      this.bindEvents();
      this.loadTheme().then(() => this.bootstrap());
    }

    isLandingMode() {
      return this.displayMode === "landing";
    }

    isResultsMode() {
      return this.displayMode === "results";
    }

    async loadTheme() {
      try {
        const configResponse = await fetch(`${this.proxyBase}/api/search-config`);

        if (configResponse.ok) {
          this.searchConfig = await configResponse.json();
          this.applyThemeFonts();
          this.applySearchConfig();
          this.applySearchColors();
          this.applySharedFieldRadius();
        } else {
          this.applyThemeFonts();
        }
      } catch {
        // Theme defaults apply from CSS / storefront fonts.
        this.applyThemeFonts();
      }
    }

    applyThemeFonts() {
      const section =
        this.root.closest(".gk-drobe-search-section") || this.root.parentElement;
      const targets = [this.root];
      if (section) {
        targets.push(section);
      }

      if (window.GkDrobeTheme?.applyTypography) {
        targets.forEach((element) => {
          window.GkDrobeTheme.applyTypography(element, {
            fontFamily: this.searchConfig.fontFamily,
            fontSize: this.searchConfig.fontSize,
            headingFontFamily: this.searchConfig.headingFontFamily,
            headingFontSize: this.searchConfig.headingFontSize,
          });
        });
      }

      const rootStyles = getComputedStyle(document.documentElement);
      const bodyStyles = getComputedStyle(document.body);
      const themeHeadingFont =
        rootStyles.getPropertyValue("--font-heading-family").trim() ||
        rootStyles.getPropertyValue("--font-heading").trim() ||
        bodyStyles.fontFamily;
      const bodyLineHeight = bodyStyles.lineHeight?.trim();

      targets.forEach((element) => {
        if (themeHeadingFont) {
          element.style.setProperty("--gk-font-heading-family", themeHeadingFont);
        }
        const size =
          this.searchConfig.fontSize?.trim() || bodyStyles.fontSize?.trim() || "";
        if (size) {
          element.style.setProperty("--gk-search-base-size", size);
        }
        if (bodyLineHeight) {
          element.style.setProperty("--gk-search-base-line-height", bodyLineHeight);
        }
      });

      const title = this.root.querySelector(".gk-drobe-search__title");
      const headingFamily =
        String(this.searchConfig.headingFontFamily || "").trim() || themeHeadingFont;
      if (title && headingFamily) {
        title.style.fontFamily = headingFamily;
      }
      this.applySearchTitle();
    }

    bootstrap() {
      this.updateTimeline();
      if (this.isLandingMode()) {
        const urlParams = this.readUrlSearchParams();
        if (urlParams.eventDate) {
          this.applyParamsToForm(urlParams);
          if (this.isOnResultsPage()) {
            this.showResultsView();
            this.runSearch();
          }
        }
        return;
      }

      const urlParams = this.readUrlSearchParams();
      if (urlParams.eventDate) {
        this.applyParamsToForm(urlParams);
        if (this.sizeSelect && !this.sizeSelect.value) {
          this.sizeSelect.value = "__all__";
        }
        this.showResultsView();
        this.runSearch();
      }
    }

    readUrlSearchParams() {
      const params = new URLSearchParams(window.location.search);
      return {
        eventDate: params.get("date") || params.get("eventDate") || "",
        size: params.get("size") || "",
        durationDays:
          params.get("durationDays") ||
          String(this.searchConfig.defaultDurationDays || 4),
        deliveryMethod: params.get("deliveryMethod") || "post",
      };
    }

    applyParamsToForm({ eventDate, size, durationDays, deliveryMethod }) {
      if (this.eventDateInput && eventDate) {
        this.eventDateInput.value = eventDate;
      }
      if (this.sizeSelect && size) {
        this.sizeSelect.value = size;
      }
      if (this.durationSelect && durationDays) {
        this.durationSelect.value = durationDays;
      }
      if (this.deliverySelect && deliveryMethod) {
        this.deliverySelect.value = deliveryMethod;
        this.syncDeliveryToggle(deliveryMethod);
      }
      this.updateTimeline();
    }

    syncDeliveryToggle(method) {
      const value = method === "pickup" ? "pickup" : "post";
      if (this.deliverySelect) {
        this.deliverySelect.value = value;
      }
    }

    updateTimeline(dates) {
      const eventIso =
        dates?.eventDate || this.eventDateInput?.value || "";
      const durationDays =
        dates?.durationDays || this.durationSelect?.value || "4";

      if (!this.timelineEl) return;

      if (!eventIso) {
        this.timelineEl.hidden = true;
        return;
      }

      const fromApi = dates?.deliveryDate && dates?.returnDate;
      const computed = hireDatesFromEvent(eventIso, durationDays);
      const deliveryIso = fromApi ? dates.deliveryDate : computed.deliveryIso;
      const returnIso = fromApi ? dates.returnDate : computed.returnIso;

      if (this.timelineDeliveryEl) {
        this.timelineDeliveryEl.textContent = formatShortDate(deliveryIso);
      }
      if (this.timelineEventEl) {
        this.timelineEventEl.textContent = formatShortDate(eventIso);
      }
      if (this.timelineReturnEl) {
        this.timelineReturnEl.textContent = formatShortDate(returnIso);
      }
      this.timelineEl.hidden = false;
    }

    isOnResultsPage() {
      try {
        return (
          window.location.pathname ===
          new URL(this.getResultsPageUrl(), window.location.origin).pathname
        );
      } catch {
        return false;
      }
    }

    getResultsPageUrl() {
      const configured = this.searchConfig.resultsPageUrl || this.resultsUrl;
      if (!configured) {
        return "/pages/search-by-date";
      }

      try {
        return new URL(configured, window.location.origin).pathname;
      } catch {
        return configured.startsWith("/") ? configured : `/${configured}`;
      }
    }

    redirectToResults() {
      const params = this.getSearchParams();
      if (!params.eventDate) {
        this.showError("Please choose an event date.");
        return;
      }
      if (!params.size && !isAllSizes(params.size)) {
        this.showError("Please choose a size or All sizes.");
        return;
      }

      this.clearError();
      const destination = new URL(this.getResultsPageUrl(), window.location.origin);
      destination.searchParams.set("date", params.eventDate);
      destination.searchParams.set("size", params.size);
      destination.searchParams.set("durationDays", params.durationDays);
      destination.searchParams.set("deliveryMethod", params.deliveryMethod);

      if (destination.pathname === window.location.pathname) {
        window.history.replaceState({}, "", destination.toString());
        this.showResultsView();
        this.runSearch();
        return;
      }

      window.location.assign(destination.toString());
    }

    updateBrowserUrl() {
      if (!this.isResultsMode() && !this.isOnResultsPage()) {
        return;
      }

      const params = this.getSearchParams();
      const url = new URL(window.location.href);
      url.searchParams.set("date", params.eventDate);
      url.searchParams.set("size", params.size);
      url.searchParams.set("durationDays", params.durationDays);
      url.searchParams.set("deliveryMethod", params.deliveryMethod);
      window.history.replaceState({}, "", url.toString());
    }

    showResultsView() {
      if (this.landingFormWrap) {
        this.landingFormWrap.hidden = true;
      }
      if (this.filtersBar) {
        this.filtersBar.hidden = false;
      }
      if (this.resultsSection) {
        this.resultsSection.hidden = false;
      }
    }

    applySharedFieldRadius() {
      const radiusPx = "0";
      const section =
        this.root.closest(".gk-drobe-search-section") || this.root.parentElement;
      const targets = [this.root];
      if (section) {
        targets.push(section);
      }
      targets.forEach((element) => {
        element.style.setProperty("--gk-field-radius", radiusPx);
        element.style.setProperty("--gk-search-input-radius", radiusPx);
      });

      const bg = String(this.searchConfig.widgetBackgroundColor ?? "").trim();
      if (bg && bg.toLowerCase() !== "transparent" && section) {
        section.style.background = bg;
      }
    }

    applySearchColors() {
      const colors = this.searchConfig?.colors;
      const layout = this.searchConfig?.layout;
      const section =
        this.root.closest(".gk-drobe-search-section") || this.root.parentElement;

      if (layout) {
        this.applySearchLayout(layout, section);
      }

      if (!colors) {
        return;
      }

      const cssVars = {
        sectionBg: ["--gk-search-section-bg"],
        titleText: ["--gk-search-title-text"],
        labelText: ["--gk-label-text"],
        buttonBg: ["--gk-button-bg", "--gk-search-accent", "--gk-search-accent-hover"],
        buttonText: ["--gk-button-text"],
        inputBg: ["--gk-search-input-bg"],
        inputBorder: ["--gk-search-input-border"],
        panelBorder: ["--gk-search-panel-border"],
      };

      const targets = section ? [this.root, section] : [this.root];

      Object.entries(cssVars).forEach(([key, cssVarNames]) => {
        if (!colors[key]) {
          return;
        }
        targets.forEach((element) => {
          cssVarNames.forEach((cssVar) => {
            element.style.setProperty(cssVar, colors[key]);
          });
        });
      });

      const sectionBg = colors.transparentBackground ? "transparent" : colors.sectionBg;
      const panelBg = colors.transparentBackground ? "transparent" : "#ffffff";
      targets.forEach((element) => {
        if (sectionBg) {
          element.style.setProperty("--gk-search-section-bg", sectionBg);
        }
        element.style.setProperty("--gk-search-panel-bg", panelBg);
      });
      if (section && section !== this.root && sectionBg) {
        section.style.background = sectionBg;
      }
      this.applySearchTitle();
    }

    applySearchTitle() {
      const title = this.root.querySelector(".gk-drobe-search__title");
      if (!title) return;
      const layout = this.searchConfig?.layout || {};
      const colors = this.searchConfig?.colors || {};
      const size = String(layout.titleFontSize || "").trim() || "33px";
      const style = layout.titleFontStyle === "normal" ? "normal" : "italic";
      const color = String(colors.titleText || "").trim() || "#6D0202";
      const targets = [title, this.root];
      const section = this.root.closest(".gk-drobe-search-section");
      if (section) targets.push(section);
      targets.forEach((element) => {
        element.style.setProperty("--gk-search-title-size", size);
        element.style.setProperty("--gk-search-title-style", style);
        element.style.setProperty("--gk-search-title-text", color);
      });
      title.style.setProperty("font-size", size, "important");
      title.style.setProperty("font-style", style, "important");
      title.style.setProperty("color", color, "important");
    }

    applySearchLayout(layout, section) {
      const contentWidthMap = {
        standard: "min(1400px, 100%)",
        theme:
          "min(var(--page-width, var(--container-max-width, var(--max-page-width, 87.5rem))), 100%)",
        narrow: "42rem",
        medium: "56rem",
        wide: "87.5rem",
        full: "100%",
      };
      const landingFormMaxWidthMap = {
        standard: "min(100%, 56rem)",
        theme:
          "min(100%, var(--page-width, var(--container-max-width, var(--max-page-width, 56rem))))",
        narrow: "min(100%, 42rem)",
        medium: "min(100%, 56rem)",
        wide: "min(100%, 72rem)",
        full: "100%",
      };
      const paddingMap = {
        compact: { block: "1.5rem", inline: "1rem" },
        default: { block: "2.5rem", inline: "1rem" },
        spacious: { block: "4rem", inline: "1.5rem" },
      };
      const titleSizeMap = {
        small: "1.35em",
        medium: "1.6em",
        large: "1.9em",
      };
      const inputRadiusMap = {
        square: "0",
        rounded: "8px",
        pill: "9999px",
      };
      const fontScaleMap = {
        small: 0.875,
        medium: 1,
        large: 1.25,
      };

      const padding = paddingMap[layout.sectionPadding] || paddingMap.default;
      const targets = [this.root];
      if (section) {
        targets.push(section);
        section.classList.toggle(
          "gk-drobe-search-section--full-bleed",
          Boolean(layout.fullBleedBackground),
        );
      }

      const widthKey = layout.contentWidth || "standard";

      this.root.classList.remove(
        "gk-drobe-search--width-standard",
        "gk-drobe-search--width-theme",
        "gk-drobe-search--width-narrow",
        "gk-drobe-search--width-medium",
        "gk-drobe-search--width-wide",
        "gk-drobe-search--width-full",
      );
      this.root.classList.add(`gk-drobe-search--width-${widthKey}`);

      targets.forEach((element) => {
        element.style.setProperty(
          "--gk-search-content-max-width",
          contentWidthMap[widthKey] || contentWidthMap.standard,
        );
        element.style.setProperty(
          "--gk-search-landing-form-max-width",
          landingFormMaxWidthMap[widthKey] || landingFormMaxWidthMap.standard,
        );
        element.style.setProperty("--gk-search-section-padding-block", padding.block);
        element.style.setProperty("--gk-search-section-padding-inline", padding.inline);
        const titleSize =
          String(layout.titleFontSize || "").trim() ||
          titleSizeMap[layout.titleSize] ||
          titleSizeMap.medium;
        const titleStyle = layout.titleFontStyle === "normal" ? "normal" : "italic";
        element.style.setProperty("--gk-search-title-size", titleSize);
        element.style.setProperty("--gk-search-title-style", titleStyle);
        element.style.setProperty(
          "--gk-search-input-radius",
          inputRadiusMap[layout.inputStyle] || inputRadiusMap.square,
        );
        const scale = fontScaleMap[layout.fontSize] || fontScaleMap.medium;
        const configured = String(this.searchConfig?.fontSize || "").trim();
        const themeSize = getComputedStyle(document.body).fontSize || "16px";
        const base = configured || themeSize;
        const fontSize = scale === 1 ? base : `calc(${base} * ${scale})`;
        element.style.setProperty("--gk-search-base-size", fontSize);
        element.style.fontSize = fontSize;
      });
    }

    applySearchConfig() {
      const config = this.searchConfig || {};
      const title = this.root.querySelector(".gk-drobe-search__title");
      const submitButton = this.form?.querySelector('button[type="submit"]');
      const eventDateLabel = this.root.querySelector(
        ".gk-drobe-search__field-box--date .gk-drobe-search__field-label",
      );
      const sizeLabel = this.root.querySelector(
        ".gk-drobe-search__field-box--size .gk-drobe-search__field-label",
      );

      if (title && config.pageTitle) {
        title.textContent = config.pageTitle;
      }
      if (submitButton && config.formButtonLabel) {
        submitButton.textContent = config.formButtonLabel;
      }
      const expressDeliveryOption = this.deliverySelect?.querySelector(
        '[data-delivery-option="post"]',
      );
      const studioDeliveryOption = this.deliverySelect?.querySelector(
        '[data-delivery-option="pickup"]',
      );
      if (expressDeliveryOption && config.deliveryExpressLabel) {
        expressDeliveryOption.textContent = config.deliveryExpressLabel;
      }
      if (studioDeliveryOption && config.deliveryStudioLabel) {
        studioDeliveryOption.textContent = config.deliveryStudioLabel;
      }
      if (eventDateLabel && config.eventDateLabel) {
        eventDateLabel.textContent = config.eventDateLabel;
      }
      if (sizeLabel && config.sizeLabel) {
        sizeLabel.textContent = config.sizeLabel;
      }
      if (this.sizeSelect && config.sizeOptions) {
        this.populateSizeOptions(config);
      } else if (this.sizeSelect?.querySelector('option[value=""]') && config.sizePlaceholder) {
        this.sizeSelect.querySelector('option[value=""]').textContent = config.sizePlaceholder;
      }
      if (this.refineButton && config.refineSearchLabel) {
        this.refineButton.textContent = config.refineSearchLabel;
      }
      if (this.resultsLoading && config.loadingLabel) {
        this.resultsLoading.textContent = config.loadingLabel;
      }
      if (this.resultsEmpty && config.emptyResultsLabel) {
        this.resultsEmpty.textContent = config.emptyResultsLabel;
      }
      if (this.durationSelect && config.defaultDurationDays) {
        this.durationSelect.value = String(config.defaultDurationDays);
      }
      if (config.collectionHandle && (!this.collectionHandle || this.collectionHandle === "all")) {
        this.collectionHandle = config.collectionHandle;
      }
      if (config.resultsPageUrl) {
        this.resultsUrl = config.resultsPageUrl;
      }

      const layout = config.layout;
      const section =
        this.root.closest(".gk-drobe-search-section") || this.root.parentElement;
      if (layout) {
        this.applySearchLayout(layout, section);
      }
      this.applySharedFieldRadius();
    }

    populateSizeOptions(config) {
      const selectedValue = this.sizeSelect.value;
      const sizes = String(config.sizeOptions || "")
        .split(",")
        .map((size) => size.trim())
        .filter(Boolean);

      if (sizes.length === 0) {
        return;
      }

      this.sizeSelect.innerHTML = "";

      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = config.sizePlaceholder || "Select size";
      this.sizeSelect.appendChild(placeholder);

      sizes.forEach((size) => {
        const option = document.createElement("option");
        option.value = size;
        option.textContent = size;
        this.sizeSelect.appendChild(option);
      });

      const allOption = document.createElement("option");
      allOption.value = "__all__";
      allOption.textContent = config.allSizesLabel || "All sizes";
      this.sizeSelect.appendChild(allOption);

      if (selectedValue === "__all__" || isAllSizes(selectedValue)) {
        this.sizeSelect.value = "__all__";
      } else if (selectedValue && sizes.includes(selectedValue)) {
        this.sizeSelect.value = selectedValue;
      } else if (!selectedValue) {
        this.sizeSelect.value = "__all__";
      }
    }

    cacheElements() {
      this.form = this.root.querySelector("[data-gk-search-form]");
      this.landingFormWrap = this.root.querySelector("[data-gk-search-landing]");
      this.filtersBar = this.root.querySelector("[data-gk-search-filters]");
      this.resultsSection = this.root.querySelector("[data-gk-results]");
      this.eventDateInput =
        this.root.querySelector("[data-gk-search-event-date]") ||
        this.root.querySelector('input[name="date"]');
      this.sizeSelect =
        this.root.querySelector("[data-gk-search-size]") ||
        this.root.querySelector('select[name="size"]');
      this.durationSelect = this.root.querySelector("[data-gk-filter-duration]");
      this.deliverySelect = this.root.querySelector("[data-gk-filter-delivery]");
      this.timelineEl = this.root.querySelector("[data-gk-timeline]");
      this.timelineDeliveryEl = this.root.querySelector("[data-gk-timeline-delivery]");
      this.timelineEventEl = this.root.querySelector("[data-gk-timeline-event]");
      this.timelineReturnEl = this.root.querySelector("[data-gk-timeline-return]");
      this.refineButton = this.root.querySelector("[data-gk-refine-search]");
      this.resultsCount = this.root.querySelector("[data-gk-results-count]");
      this.resultsGrid = this.root.querySelector("[data-gk-results-grid]");
      this.resultsLoading = this.root.querySelector("[data-gk-results-loading]");
      this.resultsEmpty = this.root.querySelector("[data-gk-results-empty]");
      this.sortSelect = this.root.querySelector("[data-gk-sort]");
      this.sidebarSizes = this.root.querySelector("[data-gk-sidebar-sizes]");
      this.sidebarColours = this.root.querySelector("[data-gk-sidebar-colours]");
      this.sidebarDesigners = this.root.querySelector("[data-gk-sidebar-designers]");
      this.sidebarOccasions = this.root.querySelector("[data-gk-sidebar-occasions]");
      this.errorEl = this.root.querySelector("[data-gk-error]");
    }

    bindEvents() {
      this.form?.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!this.eventDateInput?.value?.trim()) {
          this.showError("Please choose an event date.");
          this.eventDateInput?.focus();
          return;
        }

        if (this.isLandingMode()) {
          this.redirectToResults();
          return;
        }

        this.showResultsView();
        this.updateBrowserUrl();
        this.runSearch();
      });

      this.sortSelect?.addEventListener("change", () => this.renderResults());
      const refreshResultsFromForm = () => {
        if (this.isResultsMode() || this.isOnResultsPage()) {
          this.updateBrowserUrl();
          this.runSearch();
        }
      };
      this.eventDateInput?.addEventListener("change", () => {
        this.updateTimeline();
        refreshResultsFromForm();
      });
      this.eventDateInput?.addEventListener("input", () => this.updateTimeline());
      this.sizeSelect?.addEventListener("change", () => {
        refreshResultsFromForm();
      });
      this.durationSelect?.addEventListener("change", () => {
        this.updateTimeline();
        refreshResultsFromForm();
      });
      this.deliverySelect?.addEventListener("change", () => {
        this.updateTimeline();
        refreshResultsFromForm();
      });
      this.bindFilterPills();
    }

    bindFilterPills() {
      const pills = this.root.querySelectorAll("[data-gk-pill-toggle]");
      pills.forEach((button) => {
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          const wrap = button.closest("[data-gk-pill]");
          const panel = wrap?.querySelector(".gk-drobe-search__pill-panel");
          if (!panel) return;

          const isOpen = !panel.hidden;
          this.closeAllPillPanels();
          if (!isOpen) {
            panel.hidden = false;
            button.setAttribute("aria-expanded", "true");
          }
        });
      });

      document.addEventListener("click", (event) => {
        if (event.target.closest("[data-gk-pill]")) return;
        this.closeAllPillPanels();
      });

      this.root.querySelectorAll(".gk-drobe-search__pill-panel").forEach((panel) => {
        panel.addEventListener("click", (event) => event.stopPropagation());
      });
    }

    closeAllPillPanels() {
      this.root.querySelectorAll(".gk-drobe-search__pill-panel").forEach((panel) => {
        panel.hidden = true;
      });
      this.root.querySelectorAll("[data-gk-pill-toggle]").forEach((button) => {
        button.setAttribute("aria-expanded", "false");
      });
    }

    getSearchParams() {
      return {
        eventDate: this.eventDateInput?.value || "",
        size: this.sizeSelect?.value || "",
        durationDays: this.durationSelect?.value || "4",
        deliveryMethod: this.deliverySelect?.value || "post",
        collection: this.collectionHandle,
      };
    }

    async runSearch() {
      const params = this.getSearchParams();
      if (!params.eventDate) {
        this.showError("Please choose an event date.");
        return;
      }
      if (!params.size && !isAllSizes(params.size)) {
        this.showError("Please choose a size or All sizes.");
        return;
      }

      this.clearError();
      if (this.resultsSection) {
        this.resultsSection.hidden = false;
      }
      if (this.resultsLoading) {
        this.resultsLoading.hidden = false;
      }
      if (this.resultsEmpty) {
        this.resultsEmpty.hidden = true;
      }
      if (this.resultsGrid) {
        this.resultsGrid.innerHTML = "";
      }

      const query = new URLSearchParams({
        eventDate: params.eventDate,
        size: params.size,
        durationDays: params.durationDays,
        deliveryMethod: params.deliveryMethod,
        collection: params.collection,
      });

      try {
        const response = await fetch(
          `${this.proxyBase}/api/search-by-date?${query.toString()}`,
        );
        const contentType = response.headers.get("content-type") || "";
        const raw = await response.text();
        let data;
        if (contentType.includes("application/json")) {
          try {
            data = JSON.parse(raw);
          } catch {
            throw new Error("Search API returned invalid JSON. Please try again.");
          }
        } else {
          throw new Error(
            response.ok
              ? "Search API returned an unexpected response. Please try again."
              : `Search failed (${response.status}). Please refresh and try again.`,
          );
        }
        if (!response.ok) {
          throw new Error(data.error || "Search failed");
        }

        this.products = data.products || [];
        this.filteredProducts = [...this.products];
        this.availableSizes = Array.isArray(data.availableSizes)
          ? data.availableSizes
          : [];
        this.preferredSize = data.size || params.size || "";

        this.updateTimeline({
          eventDate: data.eventDate || params.eventDate,
          deliveryDate: data.deliveryDate,
          returnDate: data.returnDate,
          durationDays: data.durationDays || params.durationDays,
        });

        this.renderSidebar({ resetSizeSelection: true });
        this.renderResults();
      } catch (error) {
        this.showError(error.message);
      } finally {
        if (this.resultsLoading) {
          this.resultsLoading.hidden = true;
        }
      }
    }

    renderSidebar(options = {}) {
      if (!this.sidebarSizes || !this.sidebarDesigners || !this.sidebarColours) {
        return;
      }

      const resetSizeSelection = Boolean(options.resetSizeSelection);
      const previousSizes = resetSizeSelection
        ? []
        : this.getCheckedFilterValues("filter-size");
      const previousColours = this.getCheckedFilterValues("filter-colour");
      const previousDesigners = this.getCheckedFilterValues("filter-designer");
      const previousOccasions = this.getCheckedFilterValues("filter-occasion");

      const sizesFromProducts = this.products.flatMap(
        (product) =>
          product.availableSizes ||
          (product.availableSize ? [product.availableSize] : []),
      );
      const sizes = [
        ...new Set(
          (this.availableSizes?.length ? this.availableSizes : sizesFromProducts).map(
            String,
          ),
        ),
      ]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      const colours = [
        ...new Set(
          this.products.flatMap((product) => {
            if (product.colours?.length) {
              return product.colours.map(String);
            }
            return product.colour ? [String(product.colour)] : [];
          }),
        ),
      ]
        .map((colour) => humanizeColour(colour))
        .filter(Boolean)
        .sort((a, b) => String(a).localeCompare(String(b)));
      const designers = [...new Set(this.products.map((product) => product.vendor))]
        .filter(Boolean)
        .sort((a, b) => String(a).localeCompare(String(b)));
      const occasions = [
        ...new Set(
          this.products
            .map((product) => product.productType)
            .filter((value) => Boolean(value && String(value).trim())),
        ),
      ].sort((a, b) => String(a).localeCompare(String(b)));

      this.sidebarSizes.innerHTML = "";
      if (sizes.length === 0) {
        const empty = document.createElement("p");
        empty.className = "gk-drobe-search__filter-empty";
        empty.textContent = "No sizes available";
        this.sidebarSizes.appendChild(empty);
      } else {
        const preserveSizes =
          previousSizes.length > 0 &&
          sizes.some((size) =>
            previousSizes.some((active) => sizesMatch(active, size)),
          );

        sizes.forEach((size) => {
          const checked = preserveSizes
            ? previousSizes.some((active) => sizesMatch(active, size))
            : true;

          this.sidebarSizes.appendChild(
            this.createSidebarCheckbox({
              label: String(size),
              datasetKey: "filterSize",
              datasetValue: String(size),
              checked,
            }),
          );
        });
      }

      this.sidebarColours.innerHTML = "";
      if (colours.length === 0) {
        const empty = document.createElement("p");
        empty.className = "gk-drobe-search__filter-empty";
        empty.textContent = "No colours on these products";
        this.sidebarColours.appendChild(empty);
      } else {
        const preserveColours = colours.some((colour) =>
          previousColours.includes(String(colour)),
        );
        colours.forEach((colour) => {
          const checked =
            !preserveColours || previousColours.length === 0
              ? true
              : previousColours.includes(String(colour));
          this.sidebarColours.appendChild(
            this.createSidebarCheckbox({
              label: String(colour),
              datasetKey: "filterColour",
              datasetValue: String(colour),
              checked,
            }),
          );
        });
      }

      this.sidebarDesigners.innerHTML = "";
      const preserveDesigners = designers.some((designer) =>
        previousDesigners.includes(String(designer)),
      );
      designers.forEach((designer) => {
        const checked =
          !preserveDesigners || previousDesigners.length === 0
            ? true
            : previousDesigners.includes(String(designer));
        this.sidebarDesigners.appendChild(
          this.createSidebarCheckbox({
            label: String(designer),
            datasetKey: "filterDesigner",
            datasetValue: String(designer),
            checked,
          }),
        );
      });

      if (this.sidebarOccasions) {
        this.sidebarOccasions.innerHTML = "";
        if (occasions.length === 0) {
          const empty = document.createElement("p");
          empty.className = "gk-drobe-search__filter-empty";
          empty.textContent = "No occasion types";
          this.sidebarOccasions.appendChild(empty);
        } else {
          const preserveOccasions = occasions.some((occasion) =>
            previousOccasions.includes(String(occasion)),
          );
          occasions.forEach((occasion) => {
            const checked =
              !preserveOccasions || previousOccasions.length === 0
                ? true
                : previousOccasions.includes(String(occasion));
            this.sidebarOccasions.appendChild(
              this.createSidebarCheckbox({
                label: String(occasion),
                datasetKey: "filterOccasion",
                datasetValue: String(occasion),
                checked,
              }),
            );
          });
        }
      }

      this.applySidebarFilters();
      this.updateFilterPillCounts();
    }

    updateFilterPillCounts() {
      const pills = [
        { key: "size", panel: this.sidebarSizes, attr: "filterSize" },
        { key: "colour", panel: this.sidebarColours, attr: "filterColour" },
        { key: "designer", panel: this.sidebarDesigners, attr: "filterDesigner" },
        { key: "occasion", panel: this.sidebarOccasions, attr: "filterOccasion" },
      ];
      pills.forEach(({ key, panel, attr }) => {
        if (!panel) return;
        const wrap = this.root.querySelector(`[data-gk-pill="${key}"]`);
        const button = wrap?.querySelector("[data-gk-pill-toggle]");
        if (!button) return;
        const inputs = [...panel.querySelectorAll(`[data-${attr}]`)];
        const checked = inputs.filter((input) => input.checked).length;
        const base = button.dataset.gkPillBaseLabel || button.textContent.trim();
        if (!button.dataset.gkPillBaseLabel) {
          button.dataset.gkPillBaseLabel = base.replace(/\s*\(\d+\)\s*$/, "");
        }
        const label = button.dataset.gkPillBaseLabel;
        const caret = button.querySelector(".gk-drobe-search__pill-caret");
        const suffix = inputs.length && checked < inputs.length ? ` (${checked})` : "";
        button.textContent = "";
        button.append(document.createTextNode(`${label}${suffix}`));
        if (caret) {
          button.append(caret);
        }
      });
    }

    createSidebarCheckbox({ label, datasetKey, datasetValue, checked }) {
      const wrap = document.createElement("label");
      wrap.className = "gk-drobe-search__check";

      const input = document.createElement("input");
      input.type = "checkbox";
      input.className = "gk-drobe-search__check-input";
      input.checked = checked;
      input.dataset[datasetKey] = datasetValue;
      input.addEventListener("change", () => this.applySidebarFilters());

      const text = document.createElement("span");
      text.className = "gk-drobe-search__check-label";
      text.textContent = label;

      wrap.appendChild(input);
      wrap.appendChild(text);
      return wrap;
    }

    getCheckedFilterValues(dataAttr) {
      const map = {
        "filter-size": {
          selector: "[data-filter-size]:checked",
          root: this.sidebarSizes,
          key: "filterSize",
        },
        "filter-colour": {
          selector: "[data-filter-colour]:checked",
          root: this.sidebarColours,
          key: "filterColour",
        },
        "filter-designer": {
          selector: "[data-filter-designer]:checked",
          root: this.sidebarDesigners,
          key: "filterDesigner",
        },
        "filter-occasion": {
          selector: "[data-filter-occasion]:checked",
          root: this.sidebarOccasions,
          key: "filterOccasion",
        },
      };
      const entry = map[dataAttr];
      if (!entry?.root) {
        return [];
      }
      return [...entry.root.querySelectorAll(entry.selector)].map(
        (input) => input.dataset[entry.key],
      );
    }

    applySidebarFilters() {
      const activeSizes = this.getCheckedFilterValues("filter-size");
      const activeColours = this.getCheckedFilterValues("filter-colour");
      const activeDesigners = this.getCheckedFilterValues("filter-designer");
      const activeOccasions = this.getCheckedFilterValues("filter-occasion");
      const hasColourFilters =
        (this.sidebarColours?.querySelectorAll("[data-filter-colour]")?.length ||
          0) > 0;
      const hasSizeFilters =
        (this.sidebarSizes?.querySelectorAll("[data-filter-size]")?.length || 0) >
        0;
      const hasOccasionFilters =
        (this.sidebarOccasions?.querySelectorAll("[data-filter-occasion]")?.length ||
          0) > 0;

      this.filteredProducts = this.products.filter((product) => {
        const productSizes = (
          product.availableSizes ||
          (product.availableSize ? [product.availableSize] : [])
        ).map(String);

        const sizeOk = !hasSizeFilters
          ? true
          : activeSizes.length === 0
            ? false
            : productSizes.some((size) =>
                activeSizes.some((active) => sizesMatch(active, size)),
              );
        const designerOk =
          activeDesigners.length === 0 ||
          activeDesigners.includes(String(product.vendor));
        const productColours = (
          product.colours?.length > 0
            ? product.colours.map(String)
            : product.colour
              ? [String(product.colour)]
              : []
        )
          .map((colour) => humanizeColour(colour))
          .filter(Boolean);
        const colourOk = !hasColourFilters
          ? true
          : productColours.length === 0
            ? true
            : productColours.some((colour) => activeColours.includes(colour));
        const occasionOk = !hasOccasionFilters
          ? true
          : product.productType
            ? activeOccasions.includes(String(product.productType))
            : activeOccasions.length === 0;

        return sizeOk && designerOk && colourOk && occasionOk;
      });

      this.renderResults();
      this.updateFilterPillCounts();
    }

    renderResults() {
      if (!this.resultsGrid || !this.resultsCount) {
        return;
      }

      const sorted = [...this.filteredProducts];
      if (this.sortSelect?.value === "price-asc") {
        sorted.sort(
          (a, b) =>
            Number(a.priceFrom.replace(/[^\d.]/g, "")) -
            Number(b.priceFrom.replace(/[^\d.]/g, "")),
        );
      } else if (this.sortSelect?.value === "price-desc") {
        sorted.sort(
          (a, b) =>
            Number(b.priceFrom.replace(/[^\d.]/g, "")) -
            Number(a.priceFrom.replace(/[^\d.]/g, "")),
        );
      }

      const countLabel =
        sorted.length === 1 ? "1 Dress Found" : `${sorted.length} Dresses Found`;
      this.resultsCount.textContent = countLabel;
      this.resultsGrid.innerHTML = "";
      if (this.resultsEmpty) {
        this.resultsEmpty.hidden = sorted.length > 0;
      }

      const params = this.getSearchParams();
      const eventLabel = params.eventDate
        ? formatShortDate(params.eventDate)
        : "";
      const reserveLabel = params.eventDate
        ? formatReserveDay(params.eventDate)
        : "";
      const hireDays = params.durationDays || "4";
      const isPickup = params.deliveryMethod === "pickup";

      sorted.forEach((product) => {
        const link = document.createElement("a");
        link.className = "gk-drobe-search__card";
        const productUrl = new URL(
          `${this.rootUrl}products/${product.handle}`,
          window.location.origin,
        );
        productUrl.searchParams.set("size", product.availableSize);
        if (params.eventDate) {
          productUrl.searchParams.set("eventDate", params.eventDate);
        }
        if (params.durationDays) {
          productUrl.searchParams.set("durationDays", params.durationDays);
        }
        if (params.deliveryMethod) {
          productUrl.searchParams.set("deliveryMethod", params.deliveryMethod);
        }
        link.href = productUrl.toString();

        const media = document.createElement("div");
        media.className = "gk-drobe-search__card-media";

        const badge = document.createElement("span");
        badge.className = "gk-drobe-search__card-badge";
        badge.textContent = isPickup
          ? "Studio Try-On"
          : eventLabel
            ? `Available · ${eventLabel}`
            : "Available";
        media.appendChild(badge);

        if (product.imageUrl) {
          const img = document.createElement("img");
          img.src = product.imageUrl;
          img.alt = product.title;
          img.loading = "lazy";
          media.appendChild(img);
        }

        const overlay = document.createElement("div");
        overlay.className = "gk-drobe-search__card-overlay";
        const reserve = document.createElement("span");
        reserve.className = "gk-drobe-search__card-reserve";
        if (reserveLabel) {
          reserve.innerHTML =
            '<span class="gk-drobe-search__card-reserve-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 11h16"/></svg></span>' +
            ` Reserve for ${reserveLabel}`;
        } else {
          reserve.textContent = "Quick book";
        }
        const quickView = document.createElement("span");
        quickView.className = "gk-drobe-search__card-quickview";
        quickView.textContent = "Quick View";
        overlay.appendChild(reserve);
        overlay.appendChild(quickView);
        media.appendChild(overlay);

        const body = document.createElement("div");
        body.className = "gk-drobe-search__card-body";

        const head = document.createElement("div");
        head.className = "gk-drobe-search__card-head";

        const title = document.createElement("h3");
        title.className = "gk-drobe-search__card-title";
        title.textContent = product.title;

        const pricing = document.createElement("div");
        pricing.className = "gk-drobe-search__card-pricing";
        const price = document.createElement("p");
        price.className = "gk-drobe-search__card-price";
        price.textContent = formatPriceAud(product.priceFrom);
        const hire = document.createElement("p");
        hire.className = "gk-drobe-search__card-hire";
        hire.textContent = `/ ${hireDays} days`;
        pricing.appendChild(price);
        pricing.appendChild(hire);

        head.appendChild(title);
        head.appendChild(pricing);

        const sizes = product.availableSizes?.length
          ? product.availableSizes
          : [product.availableSize];
        const meta = document.createElement("p");
        meta.className = "gk-drobe-search__card-meta";
        meta.textContent = `${product.vendor || "Designer"} · Sizes ${formatSizesRange(sizes)}`;

        body.appendChild(head);
        body.appendChild(meta);

        const colours = (product.colours?.length
          ? product.colours
          : product.colour
            ? [product.colour]
            : []
        )
          .map((colour) => humanizeColour(colour))
          .filter(Boolean);
        if (colours.length > 0) {
          const swatches = document.createElement("div");
          swatches.className = "gk-drobe-search__card-swatches";
          colours.slice(0, 6).forEach((colour) => {
            const dot = document.createElement("span");
            dot.className = "gk-drobe-search__card-swatch";
            dot.style.backgroundColor = colourSwatchCss(colour);
            dot.title = String(colour);
            dot.setAttribute("aria-label", String(colour));
            swatches.appendChild(dot);
          });
          body.appendChild(swatches);
        }

        link.appendChild(media);
        link.appendChild(body);
        this.resultsGrid.appendChild(link);
      });
    }

    showError(message) {
      if (!this.errorEl) {
        return;
      }
      this.errorEl.textContent = message;
      this.errorEl.hidden = !message;
    }

    clearError() {
      this.showError("");
    }
  }

  function init() {
    document.querySelectorAll("[data-gk-drobe-search]").forEach((root) => {
      if (root.dataset.gkSearchInitialized) {
        return;
      }
      root.dataset.gkSearchInitialized = "true";
      new SearchByDate(root);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
