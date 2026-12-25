(() => {
  function parseJson(value, fallback) {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }

  async function readJsonResponse(response) {
    const text = await response.text();
    const trimmed = text.trim();

    if (!trimmed) {
      throw new Error(`Booking API returned an empty response (${response.status}).`);
    }

    if (trimmed.startsWith("<")) {
      throw new Error(
        `Booking API unavailable (${response.status}). Make sure DrobeBook is running (shopify app dev) and refresh the page.`,
      );
    }

    try {
      return JSON.parse(trimmed);
    } catch {
      throw new Error(`Booking API returned invalid JSON (${response.status}).`);
    }
  }

  async function postCartAddJson(items) {
    const root = window.Shopify?.routes?.root || "/";
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(`${root}cart/add.js`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 429 && attempt < 2) {
        await new Promise((resolve) => window.setTimeout(resolve, 3000 * (attempt + 1)));
        continue;
      }
      if (!response.ok) {
        if (response.status === 429) {
          throw new Error(
            "Shopify cart is busy (too many updates in the last few minutes). Wait 2–3 minutes, then try again — or open the store in a private/incognito window.",
          );
        }
        throw new Error(data.description || data.message || "Could not add to cart");
      }
      return data;
    }
    throw new Error("Could not add to cart");
  }

  function formatIso(date) {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const d = String(date.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function todayLocalIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isPastIsoDate(iso) {
    return Boolean(iso) && iso < todayLocalIso();
  }

  function addDays(date, days) {
    const result = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
    result.setUTCDate(result.getUTCDate() + days);
    return result;
  }

  function computeReturnDate(deliveryDate, durationDays) {
    return formatIso(
      addDays(new Date(`${deliveryDate}T12:00:00.000Z`), Math.max(durationDays - 1, 0)),
    );
  }

  function eventDateFromDeliveryDate(deliveryDate) {
    if (!deliveryDate) {
      return "";
    }
    return formatIso(addDays(new Date(`${deliveryDate}T12:00:00.000Z`), 1));
  }

  function deliveryDateFromEventDate(eventDate) {
    if (!eventDate) {
      return "";
    }
    return formatIso(addDays(new Date(`${eventDate}T12:00:00.000Z`), -1));
  }

  function parseDurationDays(value) {
    const match = String(value || "").match(/(\d+)/);
    return match ? Number(match[1]) : null;
  }

  function formatMoney(cents, currency) {
    const amount = (Number(cents) / 100).toFixed(2);
    if (currency === "AUD" || !currency) {
      return `$${amount}`;
    }
    return `${currency} ${amount}`;
  }

  function variantPriceCents(variant) {
    const helpers = window.__gkDrobeStorefrontHireVariants;
    if (helpers?.variantPriceCents) {
      return helpers.variantPriceCents(variant);
    }
    const text = String(variant?.price ?? "").trim();
    const raw = Number.parseFloat(text);
    if (!Number.isFinite(raw)) {
      return 0;
    }
    if (/\.\d{1,2}$/.test(text) || raw < 1000) {
      return Math.round(raw * 100);
    }
    return Math.round(raw);
  }

  function formatVariantMoney(variant) {
    return formatMoney(variantPriceCents(variant), variant?.currency || "AUD");
  }

  function formatDisplayDate(iso) {
    if (!iso) return "…";
    const date = new Date(`${iso}T12:00:00.000Z`);
    return date.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  function isBetweenInclusive(iso, startIso, endIso) {
    if (!startIso || !endIso) return false;
    return iso >= startIso && iso <= endIso;
  }

  function eventDateIsWithinRentalPeriod(eventDate, deliveryDate, returnDate) {
    if (!eventDate || !deliveryDate || !returnDate) {
      return false;
    }
    return isBetweenInclusive(eventDate, deliveryDate, returnDate);
  }

  function normalizeShopifyId(id) {
    const text = String(id ?? "").trim();
    const match = text.match(/(\d+)$/);
    return match ? match[1] : text;
  }

  class GkDrobeBookingWidget {
    constructor(root) {
      this.root = root;
      this.productId = normalizeShopifyId(root.dataset.productId);
      this.calendarRequestId = 0;
      this.productTitle = root.dataset.productTitle || "Gown";
      const allVariants = parseJson(root.dataset.variants, []);
      const storefrontVariants = window.__gkDrobeStorefrontHireVariants;
      this.variants = storefrontVariants
        ? storefrontVariants.standardStorefrontVariants(allVariants)
        : allVariants.filter((variant) => {
            const text = [variant?.title, variant?.option1, variant?.option2, variant?.option3]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();
            return !/backup|80%/.test(text);
          });
      this.options = parseJson(root.dataset.options, []);
      this.colorPattern = parseJson(root.dataset.colorPattern, null);
      this.proxyBase = root.dataset.proxyBase || "/apps/gk-drobe";

      this.config = {
        deliveryInstructions: "",
        postageNote: "",
        pickupLabel: "Local Pickup",
        postLabel: "Post",
        damageProtectionPrice: "19.95",
        damageProtectionVariantId: "",
        damageProtectionMoreInfoUrl: "",
        damageProtectionLabel: "Add Damage Protection",
        moreInfoLabel: "More Info",
        buttonLabelPending: "Select dates first",
        buttonLabelReady: "Add hire to cart",
        hireTerms: [],
        hireAddOnsHeading: "Need Fashion Tape",
        hireAddOns: [],
        fontFamily: "",
        fontSize: "",
        headingFontFamily: "",
        headingFontSize: "",
      };

      this.state = {
        size: "",
        durationLabel: "",
        durationDays: 4,
        color: "",
        deliveryMethod: "post",
        deliveryDate: "",
        returnDate: "",
        previewStartDate: "",
        eventDate: "",
        damageProtection: true,
        acceptedTerms: {},
        selectedAddOnVariants: new Set(),
        calendarYear: new Date().getFullYear(),
        calendarMonth: new Date().getMonth() + 1,
        unavailableDates: new Set(),
        unavailableReasons: {},
        loadingCalendar: false,
        waitlistClaim: null,
        waitlistDeliveryDate: "",
      };

      const hireShell = this.root.closest(".gk-pbook");
      if (hireShell) {
        hireShell.style.setProperty("padding", "0", "important");
        hireShell.style.setProperty("border", "none", "important");
        hireShell.style.setProperty("border-radius", "0", "important");
        hireShell.style.setProperty("box-shadow", "none", "important");
      }

      this.cacheDom();
      this.colors = this.resolveColors();
      this.updateColorGroupVisibility();
      this.updateDurationGroupVisibility();
      this.bindEvents();
      this.syncEventDateMin();
      this.bootstrapUi();
      this.hideNativeBackupHireChoices();
      this.loadConfig().then(async () => {
        this.applyUrlPrefill();
        this.loadWaitlistClaimFromUrl();
        this.renderDeliveryButtons();
        this.syncDurationSelection();
        this.renderDurationButtons();
        this.updateDurationGroupVisibility();
        this.updateSummary();
        await this.loadCalendarAvailability();
      });
    }

    bootstrapUi() {
      this.renderColorButtons();
      this.renderDeliveryButtons();
      this.renderSizeButtons();
      this.renderDurationButtons();
      this.applyDefaults();
      this.renderCalendar();
      this.updateSummary();
    }

    cacheDom() {
      this.sizeButtonsEl = this.root.querySelector("[data-gk-size-buttons]");
      this.durationButtonsEl = this.root.querySelector("[data-gk-duration-buttons]");
      this.colorButtonsEl = this.root.querySelector("[data-gk-color-buttons]");
      this.deliveryButtonsEl = this.root.querySelector("[data-gk-delivery-buttons]");
      this.instructionsEl = this.root.querySelector("[data-gk-instructions]");
      this.postageEl = this.root.querySelector("[data-gk-postage]");
      this.eventDateInput = this.root.querySelector("[data-gk-event-date]");
      this.damageCheckbox = this.root.querySelector("[data-gk-damage-protection]");
      if (this.damageCheckbox) {
        this.damageCheckbox.checked = true;
      }
      this.damageInfoLink = this.root.querySelector("[data-gk-damage-info]");
      this.calendarGrid = this.root.querySelector("[data-gk-calendar-grid]");
      this.calendarWeekdaysRow = this.root.querySelector("[data-gk-calendar-weekdays]");
      this.calendarShell = this.root.querySelector(".gk-drobe-booking__calendar");
      this.calendarTooltip = this.root.querySelector("[data-gk-day-tooltip]");
      this.calendarLabel = this.root.querySelector("[data-gk-calendar-label]");
      this.prevMonthButton = this.root.querySelector("[data-gk-prev-month]");
      this.nextMonthButton = this.root.querySelector("[data-gk-next-month]");
      this.deliveryDateEl = this.root.querySelector("[data-gk-delivery-date-display]");
      this.returnDateEl = this.root.querySelector("[data-gk-return-date-display]");
      this.hireCostEl = this.root.querySelector("[data-gk-hire-cost]");
      this.damagePriceEl = this.root.querySelector("[data-gk-damage-price]");
      this.submitButton = this.root.querySelector("[data-gk-submit]");
      this.errorEl = this.root.querySelector("[data-gk-error]");
      this.loadingEl = this.root.querySelector("[data-gk-loading]");
      this.sizeGroupEl = this.root.querySelector("[data-gk-size-group]");
      this.colorGroupEl = this.root.querySelector("[data-gk-color-group]");
      this.durationGroupEl = this.root.querySelector("[data-gk-duration-group]");
      this.deliveryGroupEl = this.root.querySelector("[data-gk-delivery-group]");
      this.termsGroupEl = this.root.querySelector("[data-gk-terms-group]");
      this.termsEl = this.root.querySelector("[data-gk-terms]");
      this.addOnsGroupEl = this.root.querySelector("[data-gk-addons-group]");
      this.addOnsHeadingEl = this.root.querySelector("[data-gk-addons-heading]");
      this.addOnsListEl = this.root.querySelector("[data-gk-addons-list]");
      this.waitlistEl = this.root.querySelector("[data-gk-waitlist]");
      this.waitlistToggle = this.root.querySelector("[data-gk-waitlist-toggle]");
      this.waitlistForm = this.root.querySelector("[data-gk-waitlist-form]");
      this.waitlistEmailInput = this.root.querySelector("[data-gk-waitlist-email]");
      this.waitlistPhoneInput = this.root.querySelector("[data-gk-waitlist-phone]");
      this.waitlistNameInput = this.root.querySelector("[data-gk-waitlist-name]");
      this.waitlistPronounsInput = this.root.querySelector("[data-gk-waitlist-pronouns]");
      this.waitlistNotesInput = this.root.querySelector("[data-gk-waitlist-notes]");
      this.waitlistSubmitButton = this.root.querySelector("[data-gk-waitlist-submit]");
      this.waitlistMessageEl = this.root.querySelector("[data-gk-waitlist-message]");
      this.waitlistClaimEl = this.root.querySelector("[data-gk-waitlist-claim]");
      this.waitlistDateInput = this.root.querySelector("[data-gk-waitlist-date]");
    }

    resolveColors() {
      if (Array.isArray(this.colorPattern) && this.colorPattern.length) {
        return this.colorPattern.map((entry) => ({
          name: entry.label || entry.name || String(entry),
          hex: entry.color || entry.hex || this.guessColorHex(entry.label || entry.name),
        }));
      }

      const colorValues = this.getOptionValues("Color");
      const colourValues = colorValues.length
        ? colorValues
        : this.getOptionValues("Colour");

      return colourValues.map((name) => ({
        name,
        hex: this.guessColorHex(name),
      }));
    }

    guessColorHex(name) {
      const normalized = String(name || "").trim().toLowerCase();
      const known = {
        espresso: "#3d2314",
        black: "#111111",
        white: "#f5f5f5",
        ivory: "#fffff0",
        champagne: "#f7e7ce",
        gold: "#d4af37",
        silver: "#c0c0c0",
        navy: "#001f3f",
        blue: "#1e6bb8",
        red: "#b00020",
        pink: "#f4c2c2",
        green: "#2d6a4f",
      };

      return known[normalized] || "#cccccc";
    }

    updateColorGroupVisibility() {
      if (!this.colorGroupEl) {
        return;
      }
      const showColor = this.config?.visibleFields?.showColor !== false;
      this.colorGroupEl.hidden = !showColor || this.colors.length === 0;
    }

    applyVisibleFields() {
      const fields = this.config?.visibleFields || {};

      if (this.sizeGroupEl) {
        this.sizeGroupEl.hidden = fields.showSize === false;
      }
      if (this.durationGroupEl) {
        if (fields.showDuration === false) {
          this.durationGroupEl.hidden = true;
        } else {
          this.updateDurationGroupVisibility();
        }
      }
      if (this.deliveryGroupEl) {
        this.deliveryGroupEl.hidden = fields.showDeliveryMethod === false;
      }
      this.updateColorGroupVisibility();
    }

    bindEvents() {
      this.eventDateInput?.addEventListener("change", () => {
        const value = this.eventDateInput.value;
        this.eventDateInput.min = todayLocalIso();
        if (isPastIsoDate(value)) {
          this.eventDateInput.value = "";
          this.state.eventDate = "";
          this.showError("Please choose an event date that is today or later.");
          this.updateSummary();
          return;
        }
        if (
          this.state.deliveryDate &&
          this.state.returnDate &&
          !eventDateIsWithinRentalPeriod(value, this.state.deliveryDate, this.state.returnDate)
        ) {
          this.state.eventDate = value;
          this.showError("Please choose an event date within your rental period.");
          this.updateSummary();
          return;
        }
        this.clearError();
        this.state.eventDate = value;
        this.updateSummary();
      });

      this.damageCheckbox?.addEventListener("change", () => {
        this.state.damageProtection = this.damageCheckbox.checked;
        this.updateSummary();
      });

      this.prevMonthButton?.addEventListener("click", () => {
        this.shiftMonth(-1);
      });

      this.nextMonthButton?.addEventListener("click", () => {
        this.shiftMonth(1);
      });

      this.calendarShell?.addEventListener("mouseleave", () => {
        this.hideDayTooltip();
        this.state.previewStartDate = "";
        this.updateCalendarHighlights();
      });

      this.submitButton?.addEventListener("click", () => {
        this.addToCart();
      });

      this.waitlistToggle?.addEventListener("click", () => {
        this.toggleWaitlistForm();
      });

      this.waitlistDateInput?.addEventListener("change", () => {
        this.applyWaitlistDateFromInput();
      });

      this.waitlistSubmitButton?.addEventListener("click", () => {
        this.submitWaitlist();
      });
    }

    async loadConfig() {
      try {
        const response = await fetch(`${this.proxyBase}/api/config`);
        if (!response.ok) return;
        const data = await readJsonResponse(response);
        this.config = { ...this.config, ...data };

        if (this.instructionsEl) {
          this.instructionsEl.textContent = this.config.deliveryInstructions;
          this.instructionsEl.hidden = !this.config.deliveryInstructions;
        }

        if (this.postageEl) {
          this.postageEl.textContent = this.config.postageNote;
          this.postageEl.hidden = !this.config.postageNote;
        }

        if (this.damageInfoLink && this.config.damageProtectionMoreInfoUrl) {
          this.damageInfoLink.href = this.config.damageProtectionMoreInfoUrl;
          this.damageInfoLink.hidden = false;
          this.damageInfoLink.target = "_blank";
          this.damageInfoLink.rel = "noopener noreferrer";
        }

        if (this.damageInfoLink && this.config.moreInfoLabel) {
          this.damageInfoLink.textContent = this.config.moreInfoLabel;
        }

        const damageLabel = this.root.querySelector("[data-gk-damage-label]");
        if (damageLabel && this.config.damageProtectionLabel) {
          damageLabel.textContent = this.config.damageProtectionLabel;
        }

        if (window.GkDrobeTheme) {
          window.GkDrobeTheme.apply(
            this.root,
            this.config.colors,
            this.config.fontFamily,
            {
              fieldRadius: this.config.fieldRadius,
              widgetBackgroundColor: this.config.widgetBackgroundColor,
              headingFontFamily: this.config.headingFontFamily,
              headingFontSize: this.config.headingFontSize,
            },
            this.config.fontSize,
          );
        }

        this.applyVisibleFields();
        this.renderHireTerms();
        this.renderAddOns();
        this.updateWaitlistVisibility();
      } catch {
        // Storefront still works with block defaults.
      }
    }

    formatAddOnPrice(displayPrice) {
      const raw = String(displayPrice ?? "").trim();
      if (!raw) {
        return "";
      }
      return raw.startsWith("$") ? raw : `$${raw}`;
    }

    renderHireTerms() {
      if (!this.termsEl) {
        return;
      }

      const terms = Array.isArray(this.config.hireTerms)
        ? this.config.hireTerms.filter((entry) => entry?.label)
        : [];

      this.termsEl.innerHTML = "";
      this.state.acceptedTerms = {};

      if (!terms.length) {
        if (this.termsGroupEl) {
          this.termsGroupEl.hidden = true;
        }
        return;
      }

      if (this.termsGroupEl) {
        this.termsGroupEl.hidden = false;
      }

      terms.forEach((term, index) => {
        const termId = term.id || `term-${index + 1}`;
        const label = document.createElement("label");
        label.className = "gk-drobe-booking__term";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.dataset.termId = termId;
        checkbox.addEventListener("change", () => {
          this.state.acceptedTerms[termId] = checkbox.checked;
          this.updateSummary();
        });

        const text = document.createElement("span");
        text.textContent = term.label;

        label.appendChild(checkbox);
        label.appendChild(text);
        this.termsEl.appendChild(label);
      });
    }

    renderAddOns() {
      if (!this.addOnsGroupEl || !this.addOnsListEl) {
        return;
      }

      const addOns = Array.isArray(this.config.hireAddOns)
        ? this.config.hireAddOns.filter((entry) => entry?.variantId && entry?.title)
        : [];

      this.addOnsListEl.innerHTML = "";
      this.state.selectedAddOnVariants = new Set();

      if (!addOns.length) {
        this.addOnsGroupEl.hidden = true;
        return;
      }

      this.addOnsGroupEl.hidden = false;
      if (this.addOnsHeadingEl) {
        this.addOnsHeadingEl.textContent =
          this.config.hireAddOnsHeading || "Need Fashion Tape";
      }

      addOns.forEach((addOn, index) => {
        const row = document.createElement("label");
        row.className = "gk-drobe-booking__addon";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "gk-drobe-booking__addon-checkbox";
        checkbox.dataset.addOnVariantId = String(addOn.variantId);
        checkbox.addEventListener("change", () => {
          const variantId = String(addOn.variantId);
          if (checkbox.checked) {
            this.state.selectedAddOnVariants.add(variantId);
          } else {
            this.state.selectedAddOnVariants.delete(variantId);
          }
        });

        const body = document.createElement("span");
        body.className = "gk-drobe-booking__addon-body";

        if (addOn.imageUrl) {
          const image = document.createElement("img");
          image.className = "gk-drobe-booking__addon-image";
          image.src = addOn.imageUrl;
          image.alt = "";
          image.width = 48;
          image.height = 48;
          image.loading = "lazy";
          body.appendChild(image);
        }

        const meta = document.createElement("span");
        meta.className = "gk-drobe-booking__addon-meta";

        const title = document.createElement("span");
        title.className = "gk-drobe-booking__addon-title";
        title.textContent = addOn.title;
        meta.appendChild(title);

        body.appendChild(meta);
        row.appendChild(checkbox);
        row.appendChild(body);

        const price = this.formatAddOnPrice(addOn.displayPrice);
        if (price) {
          const priceEl = document.createElement("span");
          priceEl.className = "gk-drobe-booking__addon-price";
          priceEl.textContent = price;
          row.appendChild(priceEl);
        }

        this.addOnsListEl.appendChild(row);
      });
    }

    allTermsAccepted() {
      const terms = Array.isArray(this.config.hireTerms)
        ? this.config.hireTerms.filter((entry) => entry?.label)
        : [];

      if (!terms.length) {
        return true;
      }

      return terms.every((term, index) => {
        const termId = term.id || `term-${index + 1}`;
        return Boolean(this.state.acceptedTerms[termId]);
      });
    }

    async checkAvailabilityBeforeCart() {
      const variant = this.getSelectedVariant();
      if (!variant || !this.state.deliveryDate) {
        return { available: false, reason: "Please select size and delivery date." };
      }

      const params = new URLSearchParams({
        productId: this.productId,
        variantId: normalizeShopifyId(variant.id),
        deliveryDate: this.state.deliveryDate,
        durationDays: String(this.state.durationDays),
        deliveryMethod: this.state.deliveryMethod,
      });

      const response = await fetch(`${this.proxyBase}/api/availability?${params.toString()}`);
      const data = await readJsonResponse(response);

      if (!response.ok) {
        throw new Error(data.error || "Could not verify availability.");
      }

      return data;
    }

    async submitWaitlist() {
      const email = this.waitlistEmailInput?.value?.trim();
      const variant = this.getSelectedVariant();
      const waitlistDelivery = this.state.waitlistDeliveryDate;

      if (!waitlistDelivery) {
        this.showWaitlistMessage(
          "Please enter your event date for a booked hire period.",
          true,
        );
        this.waitlistDateInput?.focus();
        return;
      }

      if (!email) {
        this.showWaitlistMessage("Please enter your email address.", true);
        return;
      }

      const phoneRaw = this.waitlistPhoneInput?.value?.trim() || "";
      if (!phoneRaw) {
        this.showWaitlistMessage("Please enter your mobile number.", true);
        this.waitlistPhoneInput?.focus();
        return;
      }
      const phone = this.formatWaitlistPhone(phoneRaw);
      if (!phone) {
        this.showWaitlistMessage("Enter a valid Australian mobile number.", true);
        this.waitlistPhoneInput?.focus();
        return;
      }

      if (!variant) {
        this.showWaitlistMessage("Select your size and hire duration first.", true);
        return;
      }

      this.waitlistSubmitButton.disabled = true;
      this.showWaitlistMessage("");

      const eventDate = eventDateFromDeliveryDate(waitlistDelivery);
      const deliveryNote = `Delivery start: ${formatDisplayDate(waitlistDelivery)}`;
      const extraNotes = this.waitlistNotesInput?.value?.trim() || "";
      const notes = extraNotes ? `${deliveryNote}\n${extraNotes}` : deliveryNote;

      const formData = new FormData();
      formData.set("productId", this.productId);
      formData.set("productTitle", this.productTitle || "");
      formData.set("variantId", variant ? String(variant.id) : "");
      formData.set("size", this.state.size || "");
      formData.set("eventDate", eventDate);
      formData.set("email", email);
      formData.set("phone", phone);
      formData.set("name", this.waitlistNameInput?.value || "");
      formData.set("pronouns", this.waitlistPronounsInput?.value || "");
      formData.set("notes", notes);

      try {
        const response = await fetch(`${this.proxyBase}/api/waitlist`, {
          method: "POST",
          body: formData,
        });
        const data = await readJsonResponse(response);

        if (!response.ok || !data.ok) {
          throw new Error(data.error || "Could not join waitlist.");
        }

        this.showWaitlistMessage(data.message || "Added to waitlist.", false);
        this.closeWaitlistForm();
      } catch (error) {
        this.showWaitlistMessage(error.message, true);
      } finally {
        this.waitlistSubmitButton.disabled = false;
      }
    }

    showWaitlistMessage(message, isError) {
      if (!this.waitlistMessageEl) {
        return;
      }

      this.waitlistMessageEl.textContent = message;
      this.waitlistMessageEl.hidden = !message;
      this.waitlistMessageEl.style.background = isError
        ? "rgba(176, 0, 32, 0.06)"
        : "rgba(0, 128, 96, 0.08)";
      this.waitlistMessageEl.style.color = isError ? "#8a0018" : "#004c3f";
    }

    updateWaitlistVisibility() {
      if (!this.waitlistEl) {
        return;
      }

      this.waitlistEl.hidden = false;
    }

    toggleWaitlistForm(forceOpen) {
      if (!this.waitlistForm || !this.waitlistToggle) {
        return;
      }

      const opening =
        typeof forceOpen === "boolean" ? forceOpen : this.waitlistForm.hidden;
      this.waitlistForm.hidden = !opening;
      this.waitlistToggle.setAttribute("aria-expanded", String(opening));
      this.waitlistForm.classList.toggle("is-open", opening);
    }

    openWaitlistForm() {
      this.toggleWaitlistForm(true);
    }

    closeWaitlistForm() {
      this.toggleWaitlistForm(false);
    }

    setWaitlistDeliveryDate(deliveryIso) {
      if (!deliveryIso) {
        this.state.waitlistDeliveryDate = "";
        if (this.waitlistDateInput) {
          this.waitlistDateInput.value = "";
        }
        return;
      }

      this.state.waitlistDeliveryDate = deliveryIso;
      if (this.waitlistDateInput) {
        this.waitlistDateInput.value = eventDateFromDeliveryDate(deliveryIso);
      }
    }

    applyWaitlistDateFromInput() {
      const eventIso = this.waitlistDateInput?.value?.trim() || "";
      if (!eventIso) {
        this.state.waitlistDeliveryDate = "";
        return;
      }

      const deliveryIso = deliveryDateFromEventDate(eventIso);
      if (!this.state.unavailableDates.has(deliveryIso)) {
        this.state.waitlistDeliveryDate = "";
        if (this.waitlistDateInput) {
          this.waitlistDateInput.value = "";
        }
        this.showWaitlistMessage(
          "That event date is still available for hire. Choose a date when delivery is already booked — use the hire calendar above for booked (grey) days.",
          true,
        );
        return;
      }

      this.state.waitlistDeliveryDate = deliveryIso;
      this.clearWaitlistMessage();
    }

    clearWaitlistMessage() {
      this.showWaitlistMessage("");
    }

    formatWaitlistPhone(raw) {
      const digits = String(raw || "").replace(/\D/g, "");
      if (!digits) {
        return "";
      }
      let national = digits;
      if (national.startsWith("61")) {
        national = national.slice(2);
      }
      national = national.replace(/^0+/, "");
      if (national.length < 8 || national.length > 10) {
        return "";
      }
      return `+61${national}`;
    }

    async loadWaitlistClaimFromUrl() {
      const params = new URLSearchParams(window.location.search);
      const claimToken = params.get("gk_claim")?.trim();
      if (!claimToken || !this.waitlistClaimEl) {
        return;
      }

      try {
        const response = await fetch(
          `${this.proxyBase}/api/waitlist-claim?token=${encodeURIComponent(claimToken)}&format=json`,
        );
        const data = await readJsonResponse(response);
        if (!data.valid) {
          this.waitlistClaimEl.textContent =
            data.error || "This priority access link is no longer valid.";
          this.waitlistClaimEl.hidden = false;
          return;
        }

        this.state.waitlistClaim = data;
        if (this.waitlistEmailInput && data.email) {
          this.waitlistEmailInput.value = data.email;
        }
        if (data.size && !this.state.size) {
          this.state.size = data.size;
          this.renderSizeButtons();
        }

        const expires = data.expiresAt
          ? new Date(data.expiresAt).toLocaleString("en-AU", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })
          : "soon";

        this.waitlistClaimEl.textContent = `You have priority access to book this gown until ${expires}.`;
        this.waitlistClaimEl.hidden = false;
      } catch {
        // Ignore claim validation errors on storefront.
      }
    }

    getOptionIndex(optionName) {
      return this.options.findIndex(
        (entry) => entry.name.toLowerCase() === optionName.toLowerCase(),
      );
    }

    getDurationOptionIndex() {
      const exact = this.getOptionIndex("Duration");
      if (exact >= 0) {
        return exact;
      }
      return this.options.findIndex((entry) =>
        /duration|hire\s*period|rental\s*period/i.test(String(entry?.name ?? "")),
      );
    }

    getVariantOptionValue(variant, optionIndex) {
      if (optionIndex === 0) return variant.option1;
      if (optionIndex === 1) return variant.option2;
      if (optionIndex === 2) return variant.option3;
      return null;
    }

    getOptionValues(optionName) {
      const option = this.options.find(
        (entry) => entry.name.toLowerCase() === optionName.toLowerCase(),
      );
      return option ? option.values : [];
    }

    getDurationOptions() {
      const durationIndex = this.getDurationOptionIndex();
      if (durationIndex >= 0) {
        const values = this.options[durationIndex]?.values ?? [];
        if (values.length) {
          return values.map((label) => ({
            label,
            days: parseDurationDays(label) || 4,
          }));
        }
      }

      return [
        { label: "4 Days", days: 4 },
        { label: "8 Days", days: 8 },
      ];
    }

    updateDurationGroupVisibility() {
      const durations = this.getDurationOptions();
      if (this.durationGroupEl) {
        this.durationGroupEl.hidden = durations.length <= 1;
      }
    }

    syncDurationSelection() {
      const durations = this.getDurationOptions();
      if (!durations.length) {
        return;
      }

      const current =
        durations.find((entry) => entry.days === this.state.durationDays) ||
        durations.find((entry) => entry.label === this.state.durationLabel) ||
        durations[0];

      this.state.durationLabel = current.label;
      this.state.durationDays = current.days;
    }

    isStandardHireVariant(variant) {
      const hireIndex = this.getOptionIndex("Hire pricing");
      if (hireIndex < 0) {
        return true;
      }
      const value = String(this.getVariantOptionValue(variant, hireIndex) ?? "")
        .trim()
        .toLowerCase();
      if (!value) {
        return true;
      }
      return !/backup|80%/.test(value);
    }

    hideNativeBackupHireChoices() {
      const optionIndex = this.getOptionIndex("Hire pricing");
      if (optionIndex < 0) {
        return;
      }
      const pattern = /backup|80%/;
      const removeMatchingOptions = (select) => {
        if (!select || !select.options) {
          return;
        }
        Array.from(select.options).forEach((option) => {
          if (pattern.test(String(option.textContent ?? option.value ?? "").toLowerCase())) {
            option.remove();
          }
        });
      };

      removeMatchingOptions(
        this.root.querySelector(
          `select[name="options[${this.options[optionIndex]?.name ?? "Hire pricing"}]"]`,
        ),
      );
      const productForm =
        this.root.closest("form[action*='/cart/add']") ??
        document.querySelector("form[action*='/cart/add']");
      productForm
        ?.querySelectorAll("select")
        .forEach((select) => {
          const label = select.getAttribute("name") ?? "";
          if (/hire\s*pricing/i.test(label) || select.id.toLowerCase().includes("hire")) {
            removeMatchingOptions(select);
          }
        });
    }

    findVariantForSizeAndDays(size, days) {
      const sizeIndex = this.getOptionIndex("Size");
      const durationIndex = this.getDurationOptionIndex();
      const durationLabel = String(this.state.durationLabel ?? "")
        .trim()
        .toLowerCase();

      return this.variants.find((variant) => {
        if (!this.isStandardHireVariant(variant)) {
          return false;
        }
        const variantSize =
          sizeIndex >= 0 ? this.getVariantOptionValue(variant, sizeIndex) : null;
        const variantDuration =
          durationIndex >= 0
            ? this.getVariantOptionValue(variant, durationIndex)
            : null;
        const variantDays = parseDurationDays(variantDuration);
        const variantDurationLabel = String(variantDuration ?? "")
          .trim()
          .toLowerCase();

        const sizeMatch = !size || variantSize === size;
        const durationMatch =
          durationIndex < 0 ||
          !days ||
          variantDays === days ||
          (variantDays == null &&
            durationLabel &&
            variantDurationLabel === durationLabel);

        return sizeMatch && durationMatch;
      });
    }

    getVariantsForSize(size) {
      const sizeIndex = this.getOptionIndex("Size");
      return this.variants.filter((variant) => {
        if (!size) return true;
        const variantSize =
          sizeIndex >= 0 ? this.getVariantOptionValue(variant, sizeIndex) : null;
        return variantSize === size;
      });
    }

    getSelectedVariant() {
      return this.findVariantForSizeAndDays(this.state.size, this.state.durationDays);
    }

    buildItemDescriptor() {
      const descriptorParts = [this.state.size, this.state.durationLabel];
      if (this.state.color) {
        descriptorParts.push(this.state.color);
      }

      return `${this.productTitle} [${descriptorParts.join(" / ")}]`;
    }

    createBookingId() {
      if (window.crypto?.randomUUID) {
        return window.crypto.randomUUID();
      }

      return `gk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    }

    createChoiceButton(label, selected, onClick, extraClass) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `gk-drobe-booking__choice${selected ? " gk-drobe-booking__choice--selected" : ""}${extraClass ? ` ${extraClass}` : ""}`;
      button.textContent = label;
      button.addEventListener("click", onClick);
      return button;
    }

    renderSizeButtons() {
      if (!this.sizeButtonsEl) return;
      const sizes = this.getOptionValues("Size");
      this.sizeButtonsEl.innerHTML = "";

      sizes.forEach((size) => {
        const button = this.createChoiceButton(
          size,
          this.state.size === size,
          () => {
            this.state.size = size;
            this.state.deliveryDate = "";
            this.state.returnDate = "";
            this.state.previewStartDate = "";
            this.renderSizeButtons();
            this.renderDurationButtons();
            this.onSelectionChanged();
          },
        );
        this.sizeButtonsEl.appendChild(button);
      });
    }

    renderDurationButtons() {
      if (!this.durationButtonsEl) return;
      const durations = this.getDurationOptions();
      this.durationButtonsEl.innerHTML = "";

      durations.forEach(({ label, days }) => {
        const variant = this.findVariantForSizeAndDays(this.state.size, days);

        const priceLabel = variant
          ? `${label} – ${formatVariantMoney(variant)}`
          : label;

        const button = this.createChoiceButton(
          priceLabel,
          this.state.durationLabel
            ? this.state.durationLabel === label
            : this.state.durationDays === days,
          () => {
            this.state.durationLabel = label;
            this.state.durationDays = days;
            this.state.deliveryDate = "";
            this.state.returnDate = "";
            this.state.previewStartDate = "";
            this.renderDurationButtons();
            this.onSelectionChanged();
          },
        );

        if (!variant) {
          button.disabled = true;
          button.title =
            "No product variant matches this hire duration. Add a matching Duration variant in Shopify.";
        }

        this.durationButtonsEl.appendChild(button);
      });
    }

    renderColorButtons() {
      if (!this.colorButtonsEl) return;
      this.colorButtonsEl.innerHTML = "";

      this.colors.forEach((color) => {
        const button = this.createChoiceButton(
          color.name,
          this.state.color === color.name,
          () => {
            this.state.color = color.name;
            this.renderColorButtons();
          },
          "gk-drobe-booking__choice--color",
        );

        const swatch = document.createElement("span");
        swatch.className = "gk-drobe-booking__swatch";
        swatch.style.backgroundColor = color.hex || "#ccc";
        button.prepend(swatch);

        this.colorButtonsEl.appendChild(button);
      });
    }

    renderDeliveryButtons() {
      if (!this.deliveryButtonsEl) return;
      this.deliveryButtonsEl.innerHTML = "";

      const methods = [
        { id: "post", label: this.config.postLabel || "Post" },
        { id: "pickup", label: this.config.pickupLabel || "Local Pickup" },
      ];

      methods.forEach((method) => {
        const button = this.createChoiceButton(
          method.label,
          this.state.deliveryMethod === method.id,
          () => {
            this.state.deliveryMethod = method.id;
            this.renderDeliveryButtons();
            this.loadCalendarAvailability();
          },
        );
        this.deliveryButtonsEl.appendChild(button);
      });
    }

    applyUrlPrefill() {
      const params = new URLSearchParams(window.location.search);
      const eventDate = params.get("eventDate") || params.get("date");
      const deliveryMethod = params.get("deliveryMethod");
      const size = params.get("size");
      const durationDays = params.get("durationDays");

      if (eventDate && this.eventDateInput && !isPastIsoDate(eventDate)) {
        this.eventDateInput.value = eventDate;
        this.state.eventDate = eventDate;
      }

      if (deliveryMethod === "pickup" || deliveryMethod === "post") {
        this.state.deliveryMethod = deliveryMethod;
      }

      if (size) {
        this.state.size = size;
      }

      if (durationDays) {
        const parsedDays = Number.parseInt(durationDays, 10);
        const durations = this.getDurationOptions();
        const match = durations.find((entry) => entry.days === parsedDays);
        if (match) {
          this.state.durationDays = match.days;
          this.state.durationLabel = match.label;
        }
      }

      this.syncEventDateMin();
    }

    syncEventDateMin() {
      if (!this.eventDateInput) return;
      const today = todayLocalIso();
      const deliveryDate = this.state.deliveryDate || "";
      const returnDate = this.state.returnDate || "";
      const minDate = deliveryDate && deliveryDate > today ? deliveryDate : today;
      this.eventDateInput.min = minDate;
      if (returnDate) {
        this.eventDateInput.max = returnDate;
      } else {
        this.eventDateInput.removeAttribute("max");
      }
      if (isPastIsoDate(this.eventDateInput.value)) {
        this.eventDateInput.value = "";
        this.state.eventDate = "";
      }
    }

    eventDateOutsideRentalPeriod() {
      if (!this.state.eventDate || !this.state.deliveryDate || !this.state.returnDate) {
        return false;
      }
      return !eventDateIsWithinRentalPeriod(
        this.state.eventDate,
        this.state.deliveryDate,
        this.state.returnDate,
      );
    }

    applyDefaults() {
      const sizes = this.getOptionValues("Size");
      if (sizes.length && !this.state.size) {
        const firstAvailable =
          sizes.find((size) =>
            this.getVariantsForSize(size).some((variant) => variant.available),
          ) || sizes[0];
        this.state.size = firstAvailable;
      }

      const durations = this.getDurationOptions();
      if (durations.length && !this.state.durationLabel) {
        this.state.durationLabel = durations[0].label;
        this.state.durationDays = durations[0].days;
      }

      if (this.colors.length && !this.state.color) {
        this.state.color = this.colors[0].name;
      }

      this.renderSizeButtons();
      this.renderDurationButtons();
      this.updateDurationGroupVisibility();
      this.renderColorButtons();
      this.renderDeliveryButtons();
    }

    async onSelectionChanged() {
      this.syncEventDateMin();
      this.updateSummary();
      await this.loadCalendarAvailability();
    }

    canGoToPreviousMonth() {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      return (
        this.state.calendarYear > currentYear ||
        (this.state.calendarYear === currentYear &&
          this.state.calendarMonth > currentMonth)
      );
    }

    updatePrevMonthButton() {
      if (!this.prevMonthButton) return;
      const canGoBack = this.canGoToPreviousMonth();
      this.prevMonthButton.classList.toggle(
        "gk-drobe-booking__nav--spacer",
        !canGoBack,
      );
      this.prevMonthButton.disabled = !canGoBack;
      this.prevMonthButton.tabIndex = canGoBack ? 0 : -1;
      this.prevMonthButton.setAttribute("aria-hidden", canGoBack ? "false" : "true");
    }

    shiftMonth(delta) {
      let month = this.state.calendarMonth + delta;
      let year = this.state.calendarYear;

      if (month < 1) {
        month = 12;
        year -= 1;
      } else if (month > 12) {
        month = 1;
        year += 1;
      }

      if (delta < 0) {
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth() + 1;
        if (
          year < currentYear ||
          (year === currentYear && month < currentMonth)
        ) {
          this.updatePrevMonthButton();
          return;
        }
      }

      this.state.calendarMonth = month;
      this.state.calendarYear = year;
      this.state.previewStartDate = "";
      this.updatePrevMonthButton();
      this.loadCalendarAvailability();
    }

    async loadCalendarAvailability() {
      const variant = this.getSelectedVariant();
      if (!variant) {
        this.state.unavailableDates = new Set();
        this.state.unavailableReasons = {};
        this.state.loadingCalendar = false;
        if (this.loadingEl) {
          this.loadingEl.hidden = true;
        }
        this.showError(
          "No variant matches this size and hire duration. Update Shopify Duration variants or your hire duration settings.",
        );
        return;
      }

      const requestId = ++this.calendarRequestId;
      const variantId = normalizeShopifyId(variant.id);

      this.state.loadingCalendar = true;
      if (this.loadingEl) {
        this.loadingEl.hidden = false;
      }
      this.clearError();

      const params = new URLSearchParams({
        productId: this.productId,
        variantId,
        durationDays: String(this.state.durationDays),
        deliveryMethod: this.state.deliveryMethod,
        year: String(this.state.calendarYear),
        month: String(this.state.calendarMonth),
      });

      try {
        const response = await fetch(
          `${this.proxyBase}/api/availability-calendar?${params.toString()}`,
        );
        const data = await readJsonResponse(response);

        if (requestId !== this.calendarRequestId) {
          return;
        }

        if (!response.ok) {
          throw new Error(data.error || "Could not load availability");
        }

        this.state.unavailableDates = new Set(data.unavailableDates || []);
        this.state.unavailableReasons = data.unavailableReasons || {};
        if (
          this.state.waitlistDeliveryDate &&
          !this.state.unavailableDates.has(this.state.waitlistDeliveryDate)
        ) {
          this.setWaitlistDeliveryDate("");
        }
      } catch (error) {
        if (requestId !== this.calendarRequestId) {
          return;
        }
        this.showError(error.message);
        this.state.unavailableDates = new Set();
        this.state.unavailableReasons = {};
      } finally {
        if (requestId === this.calendarRequestId) {
          this.state.loadingCalendar = false;
          if (this.loadingEl) {
            this.loadingEl.hidden = true;
          }
          this.updateWaitlistVisibility();
          this.renderCalendar();
        }
      }
    }

    showDayTooltip(button, message) {
      if (!this.calendarTooltip || !message) {
        return;
      }
      this.calendarTooltip.textContent = message;
      this.calendarTooltip.hidden = false;
    }

    hideDayTooltip() {
      if (!this.calendarTooltip) {
        return;
      }
      this.calendarTooltip.hidden = true;
      this.calendarTooltip.textContent = "";
    }

    updateCalendarHighlights() {
      const selectedEndDate = this.state.deliveryDate
        ? computeReturnDate(this.state.deliveryDate, this.state.durationDays)
        : "";
      const previewEnd = this.state.previewStartDate
        ? computeReturnDate(this.state.previewStartDate, this.state.durationDays)
        : "";

      this.calendarGrid.querySelectorAll("[data-gk-date]").forEach((button) => {
        const iso = button.dataset.gkDate;
        button.classList.remove(
          "gk-drobe-booking__day--selected-range",
          "gk-drobe-booking__day--preview-range",
          "gk-drobe-booking__day--range-start",
          "gk-drobe-booking__day--range-end",
        );

        const inSelectedRange = isBetweenInclusive(
          iso,
          this.state.deliveryDate,
          selectedEndDate,
        );
        const inPreviewRange =
          this.state.previewStartDate &&
          isBetweenInclusive(iso, this.state.previewStartDate, previewEnd);

        if (inSelectedRange) {
          button.classList.add("gk-drobe-booking__day--selected-range");
          if (iso === this.state.deliveryDate) {
            button.classList.add("gk-drobe-booking__day--range-start");
          }
          if (iso === selectedEndDate) {
            button.classList.add("gk-drobe-booking__day--range-end");
          }
        } else if (inPreviewRange) {
          button.classList.add("gk-drobe-booking__day--preview-range");
        }
      });
    }

    renderCalendar() {
      if (!this.calendarGrid || !this.calendarLabel) return;

      const monthDate = new Date(
        Date.UTC(this.state.calendarYear, this.state.calendarMonth - 1, 1),
      );
      const monthName = monthDate.toLocaleString("en-AU", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      this.calendarLabel.textContent = monthName;
      this.updatePrevMonthButton();

      const calendar = window.GkCalendarMonth;
      if (!calendar) {
        this.showError("Calendar failed to load. Refresh the page.");
        return;
      }

      const year = Number(this.state.calendarYear);
      const month = Number(this.state.calendarMonth);
      const { leadingDays, daysInMonth } = calendar.buildSundayStartMonthCells(
        year,
        month,
      );

      this.hideDayTooltip();
      this.calendarGrid.innerHTML = "";
      this.calendarGrid.dataset.gkMonthStartDow = String(leadingDays);

      for (let cellDay = 1; cellDay <= daysInMonth; cellDay += 1) {
        const iso = calendar.formatCalendarIso(year, month, cellDay);
        const weekdayName = calendar.weekdayNameForDay(year, month, cellDay);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "gk-drobe-booking__day";
        button.dataset.gkDate = iso;
        button.dataset.gkWeekday = weekdayName;
        button.setAttribute("aria-label", `${weekdayName} ${cellDay}`);
        button.textContent = String(cellDay);
        if (cellDay === 1 && leadingDays > 0) {
          button.style.gridColumnStart = String(leadingDays + 1);
        }

        const unavailable = this.state.unavailableDates.has(iso);
        if (unavailable) {
          button.classList.add("gk-drobe-booking__day--unavailable");
          button.setAttribute("aria-disabled", "true");
          const reason =
            this.state.unavailableReasons[iso] ||
            "This date is not available as your delivery start date.";
          button.dataset.gkUnavailableReason = reason;
        }

        button.addEventListener("mouseenter", () => {
          if (unavailable) {
            this.showDayTooltip(button, button.dataset.gkUnavailableReason);
            return;
          }
          this.hideDayTooltip();
          this.state.previewStartDate = iso;
          this.updateCalendarHighlights();
        });

        button.addEventListener("mouseleave", () => {
          if (unavailable) {
            this.hideDayTooltip();
          }
        });

        button.addEventListener("click", () => {
          if (unavailable) {
            this.setWaitlistDeliveryDate(iso);
            this.openWaitlistForm();
            this.clearWaitlistMessage();
            return;
          }
          this.selectDeliveryDate(iso);
        });

        this.calendarGrid.appendChild(button);
      }

      this.updateCalendarHighlights();
    }

    selectDeliveryDate(iso) {
      if (this.state.deliveryDate) {
        const selectedEndDate = computeReturnDate(
          this.state.deliveryDate,
          this.state.durationDays,
        );

        if (isBetweenInclusive(iso, this.state.deliveryDate, selectedEndDate)) {
          this.clearDeliveryDate();
          return;
        }
      }

      this.state.deliveryDate = iso;
      this.state.returnDate = computeReturnDate(iso, this.state.durationDays);
      this.state.previewStartDate = "";
      this.syncEventDateMin();
      this.updateCalendarHighlights();
      this.updateSummary();
      this.updateWaitlistVisibility();
      if (this.eventDateOutsideRentalPeriod()) {
        this.showError("Please choose an event date within your rental period.");
      } else {
        this.clearError();
      }
    }

    clearDeliveryDate() {
      this.state.deliveryDate = "";
      this.state.returnDate = "";
      this.state.previewStartDate = "";
      this.syncEventDateMin();
      this.updateCalendarHighlights();
      this.updateSummary();
      this.updateWaitlistVisibility();
      this.clearError();
    }

    ensureHireCostEl() {
      const existing = this.root.querySelector("[data-gk-hire-cost]");
      if (existing) {
        return existing;
      }

      const item = this.root.querySelector(".gk-drobe-booking__summary-item--right");
      if (!item) {
        return null;
      }

      const label =
        item.querySelector(".gk-drobe-booking__summary-label")?.textContent?.trim() ||
        "Hire Cost";
      item.replaceChildren();
      const labelEl = document.createElement("span");
      labelEl.className = "gk-drobe-booking__summary-label";
      labelEl.textContent = label;
      const valueEl = document.createElement("strong");
      valueEl.setAttribute("data-gk-hire-cost", "");
      valueEl.textContent = "—";
      item.append(labelEl, valueEl);
      return valueEl;
    }

    updateSummary() {
      const variant = this.getSelectedVariant();
      this.hireCostEl = this.ensureHireCostEl();
      this.damagePriceEl =
        this.root.querySelector("[data-gk-damage-price]") || this.damagePriceEl;

      this.deliveryDateEl.textContent = formatDisplayDate(this.state.deliveryDate);
      this.returnDateEl.textContent = formatDisplayDate(this.state.returnDate);

      if (this.hireCostEl) {
        this.hireCostEl.textContent = variant ? formatVariantMoney(variant) : "—";
      }

      if (this.damagePriceEl) {
        const protectionPrice = this.formatAddOnPrice(this.config.damageProtectionPrice);
        this.damagePriceEl.textContent = protectionPrice || "—";
      }

      const ready = this.canSubmit();
      this.submitButton.disabled = !ready;
      this.submitButton.textContent = ready
        ? this.config.buttonLabelReady || "Add hire to cart"
        : this.config.buttonLabelPending || "Select dates first";

      this.updateWaitlistVisibility();
    }

    canSubmit() {
      return Boolean(
        this.getSelectedVariant() &&
          this.state.deliveryDate &&
          this.state.eventDate &&
          !isPastIsoDate(this.state.eventDate) &&
          eventDateIsWithinRentalPeriod(
            this.state.eventDate,
            this.state.deliveryDate,
            this.state.returnDate,
          ) &&
          this.allTermsAccepted(),
      );
    }

    showError(message) {
      this.errorEl.textContent = message;
      this.errorEl.hidden = !message;
    }

    clearError() {
      this.showError("");
    }

    async addToCart() {
      const variant = this.getSelectedVariant();
      if (!variant) {
        this.showError("Please select a size and duration.");
        return;
      }

      if (!this.state.deliveryDate) {
        this.showError("Please choose a delivery date.");
        return;
      }

      if (!this.state.eventDate) {
        this.showError("Please enter your event date.");
        return;
      }

      if (isPastIsoDate(this.state.eventDate)) {
        this.showError("Please choose an event date that is today or later.");
        return;
      }

      if (
        !eventDateIsWithinRentalPeriod(
          this.state.eventDate,
          this.state.deliveryDate,
          this.state.returnDate,
        )
      ) {
        this.showError("Please choose an event date within your rental period.");
        return;
      }

      if (!this.allTermsAccepted()) {
        this.showError("Please accept all hire terms before continuing.");
        return;
      }

      if (
        this.state.damageProtection &&
        !this.config.damageProtectionVariantId
      ) {
        this.showError(
          "Damage protection is not configured yet. Ask the store admin to choose a protection product in Gown Hire settings.",
        );
        return;
      }

      this.submitButton.disabled = true;
      this.clearError();

      try {
        const availability = await this.checkAvailabilityBeforeCart();
        if (!availability.available) {
          throw new Error(
            availability.reason ||
              "Those dates are no longer available. Please choose different dates or join the waitlist.",
          );
        }
      } catch (error) {
        this.showError(error.message);
        this.updateSummary();
        return;
      }

      const bookingId = this.createBookingId();

      const properties = {
        _Size: this.state.size,
        _Duration: this.state.durationLabel,
        ...(this.state.color ? { Color: this.state.color } : {}),
        "Delivery Method":
          this.state.deliveryMethod === "pickup"
            ? this.config.pickupLabel || "Local Pickup"
            : this.config.postLabel || "Post",
        "Delivery Date": formatDisplayDate(this.state.deliveryDate),
        "Return Date": formatDisplayDate(this.state.returnDate),
        "Event Date": formatDisplayDate(this.state.eventDate),
        _gk_booking_id: bookingId,
      };

      const items = [
        {
          id: variant.id,
          quantity: 1,
          properties,
        },
      ];

      if (this.state.damageProtection && this.config.damageProtectionVariantId) {
        items.push({
          id: Number(this.config.damageProtectionVariantId),
          quantity: 1,
          properties: {
            "For item": this.productTitle,
            Size: this.state.size,
            Duration: this.state.durationLabel,
            ...(this.state.color ? { Color: this.state.color } : {}),
            _gk_linked_booking_id: bookingId,
          },
        });
      }

      const linkedDescriptor = this.buildItemDescriptor();
      const addOns = Array.isArray(this.config.hireAddOns) ? this.config.hireAddOns : [];
      for (const addOn of addOns) {
        const variantId = String(addOn.variantId ?? "");
        if (!variantId || !this.state.selectedAddOnVariants.has(variantId)) {
          continue;
        }
        items.push({
          id: Number(variantId),
          quantity: 1,
          properties: {
            "For item": linkedDescriptor,
            _gk_linked_booking_id: bookingId,
          },
        });
      }

      try {
        await postCartAddJson(items);

        try {
          sessionStorage.setItem("gkDrobeCartBackupPricing", String(Date.now()));
        } catch {
          /* ignore */
        }
        window.location.href = `${window.Shopify?.routes?.root || "/"}cart`;
      } catch (error) {
        this.showError(error.message);
        this.updateSummary();
      }
    }
  }

  function showBootstrapBookingError(root, message) {
    const errorEl = root.querySelector("[data-gk-error]");
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = !message;
    }
  }

  async function fetchProductRentalStatus(root) {
    const productId = root.dataset.productId;
    if (!productId) {
      throw new Error("Missing product on this booking block.");
    }

    const proxyBase = root.dataset.proxyBase || "/apps/gk-drobe";
    const response = await fetch(
      `${proxyBase}/api/product-rental-status?productId=${encodeURIComponent(productId)}`,
    );
    const data = await readJsonResponse(response);

    if (!response.ok) {
      throw new Error(data.error || "Could not load rental status.");
    }

    return {
      imported: Boolean(data.imported),
      rentalEnabled: Boolean(data.rentalEnabled),
    };
  }

  function removeBookingShell(root) {
    const shell = root.closest("[data-gk-booking-shell]") || root;
    shell.remove();
  }

  async function initWidgets() {
    const roots = document.querySelectorAll("[data-gk-drobe-booking]");

    for (const root of roots) {
      if (root.dataset.initialized) {
        continue;
      }

      root.dataset.initialized = "true";
      const shell = root.closest("[data-gk-booking-shell]") || root;

      try {
        const status = await fetchProductRentalStatus(root);

        if (!status.rentalEnabled) {
          if (!status.imported) {
            removeBookingShell(root);
            continue;
          }

          showBootstrapBookingError(
            root,
            "Hire is not enabled for this gown yet. In DrobeBook admin open Products, import this product, and turn on rental.",
          );
          shell.hidden = false;
          continue;
        }

        shell.hidden = false;
        new GkDrobeBookingWidget(root);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Could not load the booking widget.";
        showBootstrapBookingError(root, message);
        shell.hidden = false;
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      void initWidgets();
    });
  } else {
    void initWidgets();
  }
})();
