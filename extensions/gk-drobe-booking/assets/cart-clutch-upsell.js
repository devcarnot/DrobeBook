(() => {
  if (window.__gkDrobeClutchUpsellInit) {
    return;
  }
  window.__gkDrobeClutchUpsellInit = true;

  const PROXY_BASE =
    window.__gkDrobeCartUpsell?.proxyBase || "/apps/gk-drobe";
  const ROOT = window.Shopify?.routes?.root || "/";
  const DEBUG =
    typeof window !== "undefined" &&
    (window.location.search.includes("gk_clutch_debug=1") ||
      window.localStorage?.getItem("gk_clutch_debug") === "1");
  const BOOKING_ID_KEY = "_gk_booking_id";
  const SKIP_STORAGE_KEY = "gk-drobe-clutch-skipped";

  const MONTHS = {
    january: 0,
    february: 1,
    march: 2,
    april: 3,
    may: 4,
    june: 5,
    july: 6,
    august: 7,
    september: 8,
    october: 9,
    november: 10,
    december: 11,
  };

  let pendingCheckoutUrl = null;
  let modalEl = null;
  let checkoutListenerAttached = false;
  let clutchOfferCache = null;
  let clutchOfferPromise = null;
  let lastCartSnapshot = null;
  let lastCartSnapshotAt = 0;
  let checkoutUpsellActive = false;
  let loadingStepTimer = null;

  function debugLog(...args) {
    if (DEBUG) {
      console.info("[gk-clutch]", ...args);
    }
  }

  function isCartPage() {
    return /(^|\/)cart\/?$/i.test(window.location.pathname);
  }

  function normalizeProperties(properties) {
    if (!properties) {
      return {};
    }

    if (Array.isArray(properties)) {
      const normalized = {};
      properties.forEach((entry) => {
        if (entry && entry.name != null) {
          normalized[String(entry.name)] =
            entry.value == null ? "" : String(entry.value);
        }
      });
      return normalized;
    }

    return { ...properties };
  }

  function hydrateCart(cart) {
    if (!cart?.items) {
      return cart;
    }

    cart.items = cart.items.map((item) => ({
      ...item,
      properties: normalizeProperties(item.properties),
    }));
    return cart;
  }

  function getBookingSize(properties) {
    return properties?._Size ?? properties?.Size ?? null;
  }

  function getBookingDuration(properties) {
    return properties?._Duration ?? properties?.Duration ?? null;
  }

  function hasHireDates(properties) {
    return Boolean(properties?.["Delivery Date"] && properties?.["Return Date"]);
  }

  function isBookingItem(item) {
    const properties = item.properties || {};
    if (properties[BOOKING_ID_KEY]) {
      return true;
    }

    const hasSize = Boolean(getBookingSize(properties));
    const hasDuration = Boolean(getBookingDuration(properties));

    if (hasSize && (hasDuration || hasHireDates(properties))) {
      return true;
    }

    return hasHireDates(properties) && Boolean(properties["Delivery Method"]);
  }

  function resolveDurationDays(properties) {
    const fromLabel = parseDurationDays(getBookingDuration(properties));
    if (fromLabel) {
      return fromLabel;
    }

    const deliveryIso = parseDisplayDate(properties?.["Delivery Date"]);
    const returnIso = parseDisplayDate(properties?.["Return Date"]);
    if (!deliveryIso || !returnIso) {
      return null;
    }

    const start = new Date(`${deliveryIso}T12:00:00.000Z`);
    const end = new Date(`${returnIso}T12:00:00.000Z`);
    const diffDays = Math.round((end - start) / 86400000) + 1;
    if (diffDays >= 1 && diffDays <= 90) {
      return diffDays;
    }

    return null;
  }

  function parseIsoDate(value) {
    if (!value) {
      return null;
    }
    const match = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) {
      return null;
    }
    return `${match[1]}-${match[2]}-${match[3]}`;
  }

  function parseDisplayDate(value) {
    if (!value) {
      return null;
    }
    const iso = parseIsoDate(value);
    if (iso) {
      return iso;
    }

    const match = String(value)
      .trim()
      .match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (!match) {
      return null;
    }

    const day = Number.parseInt(match[1], 10);
    const month = MONTHS[match[2].toLowerCase()];
    const year = Number.parseInt(match[3], 10);
    if (month == null || Number.isNaN(day) || Number.isNaN(year)) {
      return null;
    }

    const monthText = String(month + 1).padStart(2, "0");
    const dayText = String(day).padStart(2, "0");
    return `${year}-${monthText}-${dayText}`;
  }

  function parseDurationDays(value) {
    const match = String(value || "").match(/(\d+)/);
    return match ? Number(match[1]) : null;
  }

  function parseDeliveryMethod(value) {
    return /pickup/i.test(String(value || "")) ? "pickup" : "post";
  }

  function formatDisplayDate(iso) {
    const date = new Date(`${iso}T12:00:00.000Z`);
    return date.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  function buildItemDescriptor(item) {
    const parts = [getBookingSize(item.properties), getBookingDuration(item.properties)];
    if (item.properties?.Color) {
      parts.push(item.properties.Color);
    }
    return `${item.product_title} [${parts.join(" / ")}]`;
  }

  function createBookingId() {
    if (window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }
    return `gk-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function clutchHirePriceAmount(product) {
    const raw =
      product.checkoutHirePrice ||
      String(product.displayPrice ?? "")
        .replace(/[^\d.]/g, "")
        .trim();
    const value = Number.parseFloat(raw);
    return Number.isFinite(value) && value > 0 ? value.toFixed(2) : "";
  }

  function parseVariantIdForCart(raw) {
    const digits = String(raw ?? "").replace(/\D/g, "");
    const id = Number.parseInt(digits, 10);
    if (!Number.isFinite(id) || id < 1) {
      throw new Error("This clutch variant could not be added. Refresh and try again.");
    }
    return id;
  }

  function pauseCartSyncBriefly() {
    window.__gkDrobeIgnoreCartMutationsUntil = Date.now() + 10_000;
    if (typeof window.__gkDrobePauseBackupPricing === "function") {
      window.__gkDrobePauseBackupPricing(10_000);
    }
  }

  async function ensureGownBookingId(booking) {
    const existing = booking.properties?.[BOOKING_ID_KEY];
    if (existing) {
      return String(existing);
    }

    if (!booking.key) {
      throw new Error("Could not link clutch to your gown — refresh the cart and try again.");
    }

    const bookingId = createBookingId();
    const properties = {
      ...booking.properties,
      [BOOKING_ID_KEY]: bookingId,
    };

    const response = await fetch(`${ROOT}cart/change.js`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        id: booking.key,
        quantity: booking.quantity ?? 1,
        properties,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.description || data.message || "Could not prepare your gown line item");
    }

    booking.properties[BOOKING_ID_KEY] = bookingId;
    lastCartSnapshot = hydrateCart(data);
    lastCartSnapshotAt = Date.now();
    return bookingId;
  }

  function resetModalFooterActions(modal) {
    const skipBtn = modal.querySelector("[data-gk-clutch-skip]");
    const continueBtn = modal.querySelector("[data-gk-clutch-continue]");
    const actions = modal.querySelector(".gk-clutch-modal__actions");
    if (skipBtn) {
      skipBtn.hidden = false;
    }
    if (continueBtn) {
      continueBtn.hidden = true;
    }
    actions?.classList.remove("gk-clutch-modal__actions--solo");
    continueBtn?.classList.remove("gk-clutch-modal__checkout--solo");
  }

  function showContinueCheckoutOnly(modal) {
    const skipBtn = modal.querySelector("[data-gk-clutch-skip]");
    const continueBtn = modal.querySelector("[data-gk-clutch-continue]");
    const actions = modal.querySelector(".gk-clutch-modal__actions");
    if (skipBtn) {
      skipBtn.hidden = true;
    }
    if (continueBtn) {
      continueBtn.hidden = false;
      continueBtn.classList.add("gk-clutch-modal__checkout--solo");
    }
    actions?.classList.add("gk-clutch-modal__actions--solo");
  }

  function isLinkedLine(properties) {
    return Boolean(properties?.["For item"]) && !properties?.["Delivery Date"];
  }

  function getPrimaryBooking(cart) {
    hydrateCart(cart);
    const candidates = cart.items.filter((item) => {
      if (isLinkedLine(item.properties)) {
        return false;
      }
      return isBookingItem(item);
    });

    debugLog("booking candidates", candidates.length, candidates);

    const withDates = candidates.find((item) =>
      Boolean(item.properties?.["Delivery Date"] && item.properties?.["Return Date"]),
    );
    return withDates ?? candidates[0] ?? null;
  }

  function skipKey(bookingId) {
    return `${SKIP_STORAGE_KEY}:${bookingId}`;
  }

  function wasSkippedForBooking(bookingId) {
    try {
      return sessionStorage.getItem(skipKey(bookingId)) === "1";
    } catch {
      return false;
    }
  }

  function markSkipped(bookingId) {
    try {
      sessionStorage.setItem(skipKey(bookingId), "1");
    } catch {
      // ignore
    }
  }

  function findCheckoutTarget(node) {
    if (!(node instanceof Element)) {
      return null;
    }

    const selector = [
      'button[name="checkout"]',
      'input[name="checkout"]',
      'a[href*="/checkout"]',
      '[data-cart-checkout]',
      "[data-checkout-button]",
      ".cart__checkout-button",
      ".cart__checkout",
      ".cart__ctas button",
      "#checkout",
      'button[type="submit"][formaction*="checkout"]',
      "shopify-accelerated-checkout button",
    ].join(",");

    const direct = node.closest(selector);
    if (direct) {
      return direct;
    }

    const clickable =
      node instanceof Element ? node : null;
    if (!clickable) {
      return null;
    }

    const button =
      clickable.closest("button, a, input[type='submit'], [role='button']") || clickable;
    const label = (button.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (label === "check out" || label === "checkout" || label === "proceed to checkout") {
      return button;
    }

    return null;
  }

  function checkoutLoadingTargets(triggerEl) {
    if (!(triggerEl instanceof Element)) {
      return [];
    }

    if (
      triggerEl.matches(
        'button[name="checkout"], input[name="checkout"], #checkout, .cart__checkout-button',
      )
    ) {
      return [triggerEl];
    }

    const nested = triggerEl.querySelectorAll(
      'button[name="checkout"], input[name="checkout"], #checkout, .cart__checkout-button',
    );
    if (nested.length) {
      return Array.from(nested);
    }

    if (triggerEl.matches("button, input[type='submit'], a")) {
      return [triggerEl];
    }

    return [];
  }

  function setCheckoutButtonLoading(triggerEl, loading) {
    const targets = checkoutLoadingTargets(triggerEl);
    targets.forEach((el) => {
      if (!(el instanceof HTMLElement)) {
        return;
      }

      if (loading) {
        el.classList.add("gk-checkout-btn--loading");
        el.setAttribute("aria-busy", "true");
        if (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) {
          el.dataset.gkClutchWasDisabled = el.disabled ? "1" : "0";
          el.disabled = true;
        }
      } else {
        el.classList.remove("gk-checkout-btn--loading");
        el.removeAttribute("aria-busy");
        if (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) {
          if (el.dataset.gkClutchWasDisabled !== "1") {
            el.disabled = false;
          }
          delete el.dataset.gkClutchWasDisabled;
        }
      }
    });
  }

  function storefrontUpsellCopy() {
    return window.__gkDrobeCartUpsell || {};
  }

  function stopLoadingStepTimer() {
    if (loadingStepTimer) {
      clearInterval(loadingStepTimer);
      loadingStepTimer = null;
    }
  }

  function tryInstantClutchModal(checkoutUrl, booking, cart) {
    if (!booking) {
      return false;
    }

    const key = clutchOfferClientCacheKey(booking, cart);
    const fresh =
      clutchOfferCache?.key === key &&
      Date.now() - clutchOfferCache.at < 120_000 &&
      clutchOfferCache.data;

    if (!fresh?.enabled) {
      return false;
    }

    pendingCheckoutUrl = checkoutUrl;
    const copy = storefrontUpsellCopy();
    const modal = ensureModal();
    const titleEl = modal.querySelector("[data-gk-clutch-title]");
    const subtitleEl = modal.querySelector("[data-gk-clutch-subtitle]");
    const skipBtn = modal.querySelector("[data-gk-clutch-skip]");

    if (titleEl) {
      titleEl.textContent = copy.modalTitle || fresh.config?.modalTitle || "Complete your look";
    }
    if (subtitleEl) {
      subtitleEl.textContent =
        copy.modalSubtitle ||
        fresh.config?.modalSubtitle ||
        "Hand-picked clutches at hire rates for your dates.";
    }
    if (skipBtn) {
      skipBtn.textContent =
        copy.skipButtonLabel || fresh.config?.skipButtonLabel || "Skip & checkout";
    }

    renderProducts(
      fresh.config,
      fresh.products,
      booking,
      fresh.deliveryDate,
      fresh.returnDate,
    );
    showModal();
    debugLog("instant modal from prefetch cache", fresh.products?.length);
    return true;
  }

  function openClutchModalShell(booking) {
    const modal = ensureModal();
    const copy = storefrontUpsellCopy();
    const titleEl = modal.querySelector("[data-gk-clutch-title]");
    const subtitleEl = modal.querySelector("[data-gk-clutch-subtitle]");
    const skipBtn = modal.querySelector("[data-gk-clutch-skip]");

    if (titleEl) {
      titleEl.textContent = copy.modalTitle || "Complete your look";
    }
    if (subtitleEl) {
      subtitleEl.textContent =
        copy.modalSubtitle ||
        "We're matching clutches to your hire — one moment.";
    }
    if (skipBtn) {
      skipBtn.textContent = copy.skipButtonLabel || "Skip & checkout";
    }

    showLoadingState(modal, { booking });
    showModal();
  }

  async function fetchCartSnapshot({ preferCache = true } = {}) {
    const freshEnough =
      preferCache &&
      lastCartSnapshot &&
      Date.now() - lastCartSnapshotAt < 30_000;

    if (freshEnough) {
      fetch(`${ROOT}cart.js`, { credentials: "same-origin" })
        .then((response) => (response.ok ? response.json() : null))
        .then((cart) => {
          if (cart) {
            lastCartSnapshot = hydrateCart(cart);
            lastCartSnapshotAt = Date.now();
          }
        })
        .catch(() => {});

      return lastCartSnapshot;
    }

    const response = await fetch(`${ROOT}cart.js`, { credentials: "same-origin" });
    if (!response.ok) {
      throw new Error("cart");
    }

    const cart = hydrateCart(await response.json());
    lastCartSnapshot = cart;
    lastCartSnapshotAt = Date.now();
    return cart;
  }

  function resolveCheckoutUrl(target) {
    if (!(target instanceof Element)) {
      return `${ROOT}checkout`;
    }

    if (target instanceof HTMLAnchorElement && target.href) {
      return target.href;
    }

    const form = target.closest("form");
    if (form?.action) {
      const action = form.getAttribute("action") || "";
      if (/checkout/i.test(action)) {
        return action;
      }
    }

    return `${ROOT}checkout`;
  }

  function ensureModal() {
    if (modalEl) {
      return modalEl;
    }

    modalEl = document.createElement("div");
    modalEl.className = "gk-clutch-modal";
    modalEl.hidden = true;
    modalEl.innerHTML = `
      <div class="gk-clutch-modal__backdrop" data-gk-clutch-close></div>
      <motion-div class="gk-clutch-modal__panel" role="dialog" aria-modal="true">
        <button type="button" class="gk-clutch-modal__close" data-gk-clutch-close aria-label="Close">&times;</button>
        <h2 class="gk-clutch-modal__title" data-gk-clutch-title></h2>
        <p class="gk-clutch-modal__subtitle" data-gk-clutch-subtitle></p>
        <p class="gk-clutch-modal__dates" data-gk-clutch-dates hidden></p>
        <p class="gk-clutch-modal__status" data-gk-clutch-status hidden></p>
        <div class="gk-clutch-modal__list" data-gk-clutch-list></div>
        <motion-div class="gk-clutch-modal__actions">
          <button type="button" class="gk-clutch-modal__skip" data-gk-clutch-skip></button>
          <button type="button" class="gk-clutch-modal__checkout" data-gk-clutch-continue hidden></button>
        </div>
      </div>
    `.replace(/motion-div/g, "div");

    document.body.appendChild(modalEl);

    modalEl.querySelectorAll("[data-gk-clutch-close]").forEach((button) => {
      button.addEventListener("click", () => hideModal());
    });

    modalEl.querySelector("[data-gk-clutch-skip]")?.addEventListener("click", () => {
      const bookingId = modalEl.dataset.bookingId;
      if (bookingId) {
        markSkipped(bookingId);
      }
      hideModal();
      if (pendingCheckoutUrl) {
        window.location.href = pendingCheckoutUrl;
      }
    });

    modalEl.querySelector("[data-gk-clutch-continue]")?.addEventListener("click", () => {
      hideModal();
      if (pendingCheckoutUrl) {
        window.location.href = pendingCheckoutUrl;
      }
    });

    return modalEl;
  }

  function hideModal() {
    stopLoadingStepTimer();
    if (modalEl) {
      modalEl.hidden = true;
      modalEl.classList.remove("gk-clutch-modal--curating");
      document.documentElement.classList.remove("gk-clutch-modal-open");
    }
  }

  function bookingCacheKey(booking) {
    const properties = booking.properties || {};
    return [
      parseDisplayDate(properties["Delivery Date"]),
      resolveDurationDays(properties),
      parseDeliveryMethod(properties["Delivery Method"]),
    ].join("|");
  }

  function cartExcludeSignature(cart) {
    return (cart?.items ?? [])
      .map((item) => String(item.product_id))
      .filter(Boolean)
      .sort()
      .join(",");
  }

  function clutchOfferClientCacheKey(booking, cart) {
    return `${bookingCacheKey(booking)}|ex:${cartExcludeSignature(cart)}`;
  }

  function invalidateClutchOfferCache() {
    clutchOfferCache = null;
    clutchOfferPromise = null;
  }

  function showLoadingState(modal, options = {}) {
    const { booking } = options;
    stopLoadingStepTimer();
    modal.classList.add("gk-clutch-modal--loading", "gk-clutch-modal--curating");

    const datesEl = modal.querySelector("[data-gk-clutch-dates]");
    if (datesEl) {
      const deliveryIso = booking ? parseDisplayDate(booking.properties?.["Delivery Date"]) : null;
      const returnIso = booking ? parseDisplayDate(booking.properties?.["Return Date"]) : null;
      if (deliveryIso && returnIso) {
        datesEl.innerHTML = `<span class="gk-clutch-modal__dates-pill">Hire window</span> ${formatDisplayDate(deliveryIso)} <span class="gk-clutch-modal__dates-arrow" aria-hidden="true">→</span> ${formatDisplayDate(returnIso)}`;
        datesEl.hidden = false;
      } else {
        datesEl.hidden = true;
        datesEl.textContent = "";
      }
    }

    const statusEl = modal.querySelector("[data-gk-clutch-status]");
    if (statusEl) {
      statusEl.hidden = true;
      statusEl.innerHTML = "";
    }

    const listEl = modal.querySelector("[data-gk-clutch-list]");
    if (!listEl) {
      return;
    }

    const copy = storefrontUpsellCopy();
    const loadingHint =
      copy.loadingLabel || "Finding clutches that match your gown dates…";

    listEl.innerHTML = `
      <div class="gk-clutch-curate" role="status" aria-live="polite">
        <div class="gk-clutch-curate__hero" aria-hidden="true">
          <motion-div class="gk-clutch-curate__glow"></div>
          <svg class="gk-clutch-curate__icon" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="10" y="22" width="44" height="30" rx="8" stroke="currentColor" stroke-width="2.2"/>
            <path d="M24 22v-4a8 8 0 0 1 16 0v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M22 36h20" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.55"/>
          </svg>
        </div>
        <p class="gk-clutch-curate__lead">${loadingHint}</p>
        <ol class="gk-clutch-curate__steps">
          <li class="gk-clutch-curate__step is-active is-done" data-gk-clutch-step>Your hire dates</li>
          <li class="gk-clutch-curate__step is-active" data-gk-clutch-step>Checking stock</li>
          <li class="gk-clutch-curate__step" data-gk-clutch-step>Curating clutches</li>
        </ol>
        <div class="gk-clutch-curate__previews" aria-hidden="true">
          <div class="gk-clutch-curate__preview" style="--gk-delay: 0ms"></div>
          <div class="gk-clutch-curate__preview" style="--gk-delay: 120ms"></div>
          <div class="gk-clutch-curate__preview" style="--gk-delay: 240ms"></div>
        </div>
      </div>
    `.replace(/motion-div/g, "div");

    const steps = listEl.querySelectorAll("[data-gk-clutch-step]");
    let stepIndex = 0;
    loadingStepTimer = setInterval(() => {
      steps.forEach((el, index) => {
        el.classList.toggle("is-active", index === stepIndex);
        el.classList.toggle("is-done", index < stepIndex);
      });
      stepIndex = (stepIndex + 1) % steps.length;
    }, 1100);
  }

  function showModal() {
    const modal = ensureModal();
    modal.hidden = false;
    modal.classList.remove("gk-clutch-modal--closing");
    modal.classList.add("gk-clutch-modal--visible");
    document.documentElement.classList.add("gk-clutch-modal-open");
  }

  async function warmClutchOfferCache() {
    if (!isCartPage()) {
      return;
    }

    try {
      const cart = await fetchCartSnapshot({ preferCache: false });
      const booking = getPrimaryBooking(cart);
      if (!booking) {
        return;
      }

      const key = clutchOfferClientCacheKey(booking, cart);
      if (clutchOfferCache?.key === key && Date.now() - clutchOfferCache.at < 120000) {
        return;
      }

      clutchOfferPromise = loadClutchOffer(booking, cart)
        .then((data) => {
          clutchOfferCache = { key, data, at: Date.now() };
          return data;
        })
        .catch(() => null);
    } catch {
      // optional prefetch only
    }
  }

  async function resolveClutchOffer(booking, cart) {
    const key = clutchOfferClientCacheKey(booking, cart);
    if (clutchOfferCache?.key === key && Date.now() - clutchOfferCache.at < 120000) {
      return clutchOfferCache.data;
    }

    if (clutchOfferPromise) {
      const data = await clutchOfferPromise;
      clutchOfferPromise = null;
      if (data) {
        return data;
      }
    }

    return loadClutchOffer(booking, cart);
  }

  function renderProducts(config, products, booking, deliveryIso, returnIso) {
    const modal = ensureModal();
    const titleEl = modal.querySelector("[data-gk-clutch-title]");
    const subtitleEl = modal.querySelector("[data-gk-clutch-subtitle]");
    const datesEl = modal.querySelector("[data-gk-clutch-dates]");
    const statusEl = modal.querySelector("[data-gk-clutch-status]");
    const listEl = modal.querySelector("[data-gk-clutch-list]");
    const skipBtn = modal.querySelector("[data-gk-clutch-skip]");
    const continueBtn = modal.querySelector("[data-gk-clutch-continue]");

    modal.dataset.bookingId = booking.properties?.[BOOKING_ID_KEY] || "";

    if (titleEl) titleEl.textContent = config.modalTitle || "Add a clutch to your hire";
    if (subtitleEl) {
      subtitleEl.textContent =
        config.modalSubtitle ||
        "Complete your look — discounted hire rates for these dates.";
    }
    if (datesEl) {
      datesEl.innerHTML = `<span class="gk-clutch-modal__dates-pill">Hire window</span> ${formatDisplayDate(deliveryIso)} <span class="gk-clutch-modal__dates-arrow" aria-hidden="true">→</span> ${formatDisplayDate(returnIso)}`;
      datesEl.hidden = false;
    }
    resetModalFooterActions(modal);
    if (skipBtn) skipBtn.textContent = config.skipButtonLabel || "Skip & checkout";
    if (continueBtn) {
      continueBtn.textContent = config.continueCheckoutLabel || "Continue to checkout";
    }

    listEl.innerHTML = "";

    stopLoadingStepTimer();
    modal.classList.remove("gk-clutch-modal--loading", "gk-clutch-modal--curating");

    if (!products.length) {
      if (statusEl) {
        statusEl.className = "gk-clutch-modal__status";
        statusEl.textContent =
          config.emptyLabel || "No clutches are available for your hire dates.";
        statusEl.hidden = false;
      }
      return;
    }

    if (statusEl) {
      statusEl.hidden = true;
      statusEl.className = "gk-clutch-modal__status";
      statusEl.innerHTML = "";
    }

    const linkedDescriptor = buildItemDescriptor(booking);
    const durationDaysResolved = resolveDurationDays(booking.properties);
    const durationLabel =
      getBookingDuration(booking.properties) ||
      (durationDaysResolved ? `${durationDaysResolved} Day Hire` : "");
    const deliveryMethodLabel = booking.properties?.["Delivery Method"] || "Post";

    products.forEach((product) => {
      const card = document.createElement("div");
      card.className = "gk-clutch-card";

      const image = document.createElement("img");
      image.className = "gk-clutch-card__image gk-clutch-card__image--loading";
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("load", () => {
        image.classList.remove("gk-clutch-card__image--loading");
      });
      if (product.imageUrl) {
        image.src = product.imageUrl;
      } else {
        image.removeAttribute("src");
        image.classList.remove("gk-clutch-card__image--loading");
      }

      const body = document.createElement("div");
      body.className = "gk-clutch-card__body";

      const name = document.createElement("div");
      name.className = "gk-clutch-card__title";
      name.textContent = product.title;

      const meta = document.createElement("div");
      meta.className = "gk-clutch-card__meta";
      meta.textContent = product.size ? `Size ${product.size}` : "";

      body.appendChild(name);
      if (product.size) {
        body.appendChild(meta);
      }

      const price = document.createElement("div");
      price.className = "gk-clutch-card__price";

      if (
        product.originalDisplayPrice &&
        product.originalDisplayPrice !== product.displayPrice
      ) {
        const compare = document.createElement("span");
        compare.className = "gk-clutch-card__compare";
        compare.textContent = product.originalDisplayPrice;
        price.appendChild(compare);
      }

      const current = document.createElement("strong");
      current.textContent = product.displayPrice;
      price.appendChild(current);

      const addButton = document.createElement("button");
      addButton.type = "button";
      addButton.className = "gk-clutch-card__add";
      addButton.textContent = config.addToCartLabel || "Add to cart";
      addButton.addEventListener("click", async () => {
        addButton.disabled = true;
        addButton.textContent = "Adding…";
        try {
          const gownBookingId = await ensureGownBookingId(booking);
          await addClutchToCart({
            product,
            booking,
            gownBookingId,
            linkedDescriptor,
            durationLabel,
            deliveryMethodLabel,
            deliveryIso,
            returnIso,
            configDiscountPercent: Number(config.discountPercent) || 0,
          });
          addButton.textContent = "Added";
          card.classList.add("gk-clutch-card--added");
          listEl.querySelectorAll(".gk-clutch-card__add").forEach((btn) => {
            if (btn !== addButton) {
              btn.disabled = true;
            }
          });
          showContinueCheckoutOnly(modal);
        } catch (error) {
          addButton.disabled = false;
          addButton.textContent = config.addToCartLabel || "Add to cart";
          if (statusEl) {
            statusEl.textContent =
              error?.message || "Could not add this clutch. Try again or skip to checkout.";
            statusEl.hidden = false;
          }
        }
      });

      card.appendChild(image);
      card.appendChild(body);
      card.appendChild(price);
      card.appendChild(addButton);
      listEl.appendChild(card);
    });
  }

  async function addClutchToCart(input) {
    pauseCartSyncBriefly();

    const clutchBookingId = createBookingId();
    const properties = {
      _Size: input.product.size || "One Size",
      _Duration: input.durationLabel,
      Color: input.booking.properties?.Color || "",
      "Delivery Method": input.deliveryMethodLabel,
      "Delivery Date": formatDisplayDate(input.deliveryIso),
      "Return Date": formatDisplayDate(input.returnIso),
      "Event Date": input.booking.properties?.["Event Date"] || "",
      "For item": input.linkedDescriptor,
      _gk_booking_id: clutchBookingId,
      _gk_linked_booking_id: input.gownBookingId,
      _gk_clutch_upsell: "true",
    };

    const lineDiscountPct = Number(input.product.checkoutDiscountPercent);
    const discountPct = Number.isFinite(lineDiscountPct) && lineDiscountPct > 0
      ? lineDiscountPct
      : Number(input.configDiscountPercent) > 0
        ? Number(input.configDiscountPercent)
        : 0;
    if (discountPct > 0) {
      properties._gk_clutch_discount_pct = String(discountPct);
    }

    const hirePrice = clutchHirePriceAmount(input.product);
    if (hirePrice) {
      properties._gk_clutch_hire_price = hirePrice;
    }

    Object.keys(properties).forEach((key) => {
      if (!properties[key]) {
        delete properties[key];
      }
    });

    const variantId = parseVariantIdForCart(input.product.variantId);

    const response = await fetch(`${ROOT}cart/add.js`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        items: [
          {
            id: variantId,
            quantity: 1,
            properties,
          },
        ],
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.description || data.message || "Could not add to cart");
    }

    const cart = await fetchCartSnapshot({ preferCache: false });
    const clutchLine = cart?.items?.find((item) => {
      const props = item.properties || {};
      return (
        props._gk_clutch_upsell === "true" &&
        props._gk_linked_booking_id === input.gownBookingId &&
        String(item.variant_id) === String(variantId)
      );
    });

    if (!clutchLine) {
      throw new Error("Clutch was not added to your cart. Try again or skip to checkout.");
    }

    invalidateClutchOfferCache();
    lastCartSnapshotAt = 0;
    document.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
  }

  async function loadClutchOffer(booking, cart) {
    const deliveryIso = parseDisplayDate(booking.properties?.["Delivery Date"]);
    const durationDays = resolveDurationDays(booking.properties);
    const deliveryMethod = parseDeliveryMethod(booking.properties?.["Delivery Method"]);

    if (!deliveryIso || !durationDays) {
      return {
        enabled: false,
        reason: "missing_dates",
        message:
          "Could not read hire dates from your gown cart item. Refresh the cart and try again.",
      };
    }

    const excludeIds = cart.items.map((item) => String(item.product_id)).join(",");

    const params = new URLSearchParams({
      deliveryDate: deliveryIso,
      durationDays: String(durationDays),
      deliveryMethod,
      excludeProductIds: excludeIds,
    });

    const response = await fetch(`${PROXY_BASE}/api/cart-clutches?${params.toString()}`);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Could not load clutches");
    }

    if (!data.enabled) {
      return {
        enabled: false,
        reason: "disabled",
        message:
          "Clutch upsell is off or no collection is selected in DrobeBook → Settings → Cart.",
      };
    }

    return data;
  }

  async function populateClutchModal(cart) {
    hydrateCart(cart);
    const booking = getPrimaryBooking(cart);
    if (!booking) {
      return { show: false, reason: "no_booking" };
    }

    const bookingId = booking.properties?.[BOOKING_ID_KEY];
    if (bookingId && wasSkippedForBooking(bookingId)) {
      return { show: false, reason: "skipped" };
    }

    const modal = ensureModal();
    const statusEl = modal.querySelector("[data-gk-clutch-status]");

    try {
      const offer = await resolveClutchOffer(booking, cart);
      if (!offer || offer.enabled === false) {
        stopLoadingStepTimer();
        modal.classList.remove("gk-clutch-modal--loading", "gk-clutch-modal--curating");
        modal.querySelector("[data-gk-clutch-list]").innerHTML = "";
        if (statusEl) {
          statusEl.className = "gk-clutch-modal__status";
          statusEl.textContent =
            offer?.message ||
            "Clutch offer is not available right now. Use Skip to continue to checkout.";
          statusEl.hidden = false;
        }
        return { show: true, reason: "offer_disabled" };
      }

      renderProducts(
        offer.config,
        offer.products,
        booking,
        offer.deliveryDate,
        offer.returnDate,
      );

      if (!offer.products.length && statusEl) {
        statusEl.className = "gk-clutch-modal__status";
        statusEl.textContent =
          offer.config?.emptyLabel ||
          "No clutches are available for your hire dates.";
        statusEl.hidden = false;
      }

      return { show: true, reason: "ready" };
    } catch (error) {
      stopLoadingStepTimer();
      modal.classList.remove("gk-clutch-modal--loading", "gk-clutch-modal--curating");
      modal.querySelector("[data-gk-clutch-list]").innerHTML = "";
      if (statusEl) {
        statusEl.className = "gk-clutch-modal__status";
        statusEl.textContent =
          error?.message || "Could not load clutches. Skip to continue to checkout.";
        statusEl.hidden = false;
      }
      return { show: true, reason: "error" };
    }
  }

  function blockCheckoutNavigation(event) {
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") {
      event.stopImmediatePropagation();
    }
  }

  async function handleCheckoutAttempt(checkoutUrl, triggerEl) {
    if (checkoutUpsellActive) {
      return true;
    }

    checkoutUpsellActive = true;
    pendingCheckoutUrl = checkoutUrl;

    setCheckoutButtonLoading(triggerEl, true);

    const previewBooking = lastCartSnapshot
      ? getPrimaryBooking(lastCartSnapshot)
      : null;

    if (
      previewBooking &&
      tryInstantClutchModal(checkoutUrl, previewBooking, lastCartSnapshot)
    ) {
      setCheckoutButtonLoading(triggerEl, false);
      checkoutUpsellActive = false;
      fetchCartSnapshot()
        .then((cart) => populateClutchModal(cart))
        .catch(() => {});
      return true;
    }

    openClutchModalShell(previewBooking);

    try {
      let cart;
      try {
        invalidateClutchOfferCache();
        cart = await fetchCartSnapshot({ preferCache: false });
      } catch {
        hideModal();
        return false;
      }

      const booking = getPrimaryBooking(cart);
      if (!booking) {
        debugLog("intercept: no gown hire line detected", cart.items);
        hideModal();
        return false;
      }

      if (
        tryInstantClutchModal(checkoutUrl, booking, cart)
      ) {
        setCheckoutButtonLoading(triggerEl, false);
        return true;
      }

      debugLog("intercept: gown hire line", booking);
      setCheckoutButtonLoading(triggerEl, false);

      const result = await populateClutchModal(cart);
      if (!result?.show) {
        hideModal();
        return false;
      }

      return true;
    } finally {
      checkoutUpsellActive = false;
      setCheckoutButtonLoading(triggerEl, false);
    }
  }

  function attachCheckoutPrefetch() {
    document.addEventListener(
      "pointerenter",
      (event) => {
        if (!isCartPage()) {
          return;
        }
        const target = findCheckoutTarget(event.target);
        if (target) {
          warmClutchOfferCache();
        }
      },
      true,
    );
  }

  function attachCheckoutInterceptor() {
    if (checkoutListenerAttached) {
      return;
    }
    checkoutListenerAttached = true;
    attachCheckoutPrefetch();

    document.addEventListener(
      "click",
      async (event) => {
        if (!isCartPage()) {
          return;
        }

        const target = findCheckoutTarget(event.target);
        if (!target) {
          return;
        }

        const checkoutUrl = resolveCheckoutUrl(target);
        debugLog("checkout click", target, checkoutUrl);
        blockCheckoutNavigation(event);

        const handled = await handleCheckoutAttempt(checkoutUrl, target);
        if (!handled) {
          window.location.href = checkoutUrl;
        }
      },
      true,
    );

    document.addEventListener(
      "click",
      async (event) => {
        if (!isCartPage()) {
          return;
        }

        const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
        if (!link || !/\/checkout/i.test(link.getAttribute("href") || "")) {
          return;
        }

        if (link.getAttribute("target") === "_blank") {
          return;
        }

        const checkoutUrl = link.href;
        debugLog("checkout link", checkoutUrl);
        blockCheckoutNavigation(event);

        const handled = await handleCheckoutAttempt(checkoutUrl, link);
        if (!handled) {
          window.location.href = checkoutUrl;
        }
      },
      true,
    );

    document.addEventListener(
      "submit",
      async (event) => {
        if (!isCartPage()) {
          return;
        }

        const form = event.target;
        if (!(form instanceof HTMLFormElement)) {
          return;
        }

        const action = form.getAttribute("action") || "";
        const isCheckoutForm =
          /checkout/i.test(action) ||
          form.querySelector('[name="checkout"]') ||
          form.id === "cart" ||
          /cart/i.test(action);

        if (!isCheckoutForm) {
          return;
        }

        const submitter = event.submitter;
        if (submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement) {
          const name = (submitter.getAttribute("name") || "").toLowerCase();
          if (name && name !== "checkout" && name !== "update") {
            return;
          }
          if (name === "update") {
            return;
          }
        } else if (!/checkout/i.test(action)) {
          return;
        }

        const checkoutUrl = action.includes("checkout")
          ? action
          : `${ROOT}checkout`;

        debugLog("checkout submit", checkoutUrl, submitter);
        blockCheckoutNavigation(event);

        const handled = await handleCheckoutAttempt(
          checkoutUrl,
          submitter instanceof Element ? submitter : form,
        );
        if (!handled) {
          window.location.href = checkoutUrl;
        }
      },
      true,
    );
  }

  function computeHirePriceFromUnitCents(unitCents, discountPercent) {
    const pct = Number(discountPercent);
    if (!Number.isFinite(pct) || pct <= 0 || !unitCents) {
      return null;
    }
    return ((unitCents / 100) * (1 - pct / 100)).toFixed(2);
  }

  async function fetchUpsellAdminConfig() {
    const response = await fetch(`${PROXY_BASE}/api/cart-upsell-config`, {
      credentials: "same-origin",
    });
    if (!response.ok) {
      return null;
    }
    return response.json();
  }

  let repairingClutchDiscount = false;

  async function repairClutchLinesDiscountProperties() {
    if (!isCartPage() || repairingClutchDiscount) {
      return;
    }
    repairingClutchDiscount = true;

    try {
    let config;
    try {
      config = await fetchUpsellAdminConfig();
    } catch {
      return;
    }

    if (!config?.enabled || !config.discountPercent) {
      return;
    }

    let cart;
    try {
      cart = await fetchCartSnapshot({ preferCache: false });
    } catch {
      return;
    }

    const discountPercent = String(config.discountPercent);
    const pending = cart.items.filter((item) => {
      const props = normalizeProperties(item.properties);
      if (String(props._gk_clutch_upsell) !== "true") {
        return false;
      }
      return (
        props._gk_clutch_discount_pct !== discountPercent || !props._gk_clutch_hire_price
      );
    });

    if (!pending.length) {
      return;
    }

    pauseCartSyncBriefly();

    let repaired = 0;

    for (const item of pending) {
      const unitCents = item.price ?? item.original_price;
      const hirePrice = computeHirePriceFromUnitCents(unitCents, config.discountPercent);
      if (!hirePrice) {
        continue;
      }

      const properties = {
        ...normalizeProperties(item.properties),
        _gk_clutch_upsell: "true",
        _gk_clutch_discount_pct: discountPercent,
        _gk_clutch_hire_price: hirePrice,
      };

      try {
        const response = await fetch(`${ROOT}cart/change.js`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            id: item.key,
            quantity: item.quantity ?? 1,
            properties,
          }),
        });
        if (!response.ok) {
          continue;
        }
        repaired += 1;
      } catch {
        continue;
      }
    }

    if (repaired > 0) {
      invalidateClutchOfferCache();
      lastCartSnapshotAt = 0;
      document.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
    }
    } finally {
      repairingClutchDiscount = false;
    }
  }

  function init() {
    attachCheckoutInterceptor();
    warmClutchOfferCache();
    if (isCartPage()) {
      void repairClutchLinesDiscountProperties();
    }
    document.addEventListener("cart:updated", () => {
      clutchOfferCache = null;
      clutchOfferPromise = null;
      lastCartSnapshot = null;
      lastCartSnapshotAt = 0;
      warmClutchOfferCache();
    });
    document.addEventListener("cart:change", () => {
      invalidateClutchOfferCache();
      lastCartSnapshot = null;
      lastCartSnapshotAt = 0;
      warmClutchOfferCache();
    });
    document.addEventListener("cart:refresh", () => {
      invalidateClutchOfferCache();
      lastCartSnapshotAt = 0;
      if (isCartPage()) {
        void repairClutchLinesDiscountProperties();
      }
    });
    debugLog("init", { cartPage: isCartPage(), proxy: PROXY_BASE, embed: window.__gkDrobeCartUpsell });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();