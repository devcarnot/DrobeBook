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
  const CLUTCH_MODAL_UI_PIN_MS = 10 * 60 * 1000;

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
  let clutchOfferPromiseKey = null;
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

  function formatCompactHireRange(deliveryIso, returnIso) {
    const start = new Date(`${deliveryIso}T12:00:00.000Z`);
    const end = new Date(`${returnIso}T12:00:00.000Z`);
    const startLabel = start.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    const endLabel = end.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    return `${startLabel} — ${endLabel}`;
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

  function parseVariantIdForCart(raw) {
    const digits = String(raw ?? "").replace(/\D/g, "");
    const id = Number.parseInt(digits, 10);
    if (!Number.isFinite(id) || id < 1) {
      throw new Error("This clutch variant could not be added. Refresh and try again.");
    }
    return id;
  }

  function pauseCartSyncBriefly() {
    window.__gkDrobeIgnoreCartMutationsUntil = Date.now() + 4_000;
    if (typeof window.__gkDrobePauseBackupPricing === "function") {
      window.__gkDrobePauseBackupPricing(4_000);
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
    const foot = modal.querySelector(".gk-clutch-modal__aside-foot");
    if (skipBtn) {
      skipBtn.hidden = false;
    }
    if (continueBtn) {
      continueBtn.hidden = true;
    }
    foot?.classList.remove("gk-clutch-modal__aside-foot--solo");
    continueBtn?.classList.remove("gk-clutch-modal__checkout--solo");
  }

  function isModalClutchUiPinned(modal) {
    if (!modal) {
      return false;
    }
    const until = Number(modal.dataset.gkClutchUiPinnedUntil || 0);
    return until > Date.now();
  }

  function pinModalClutchUi(modal) {
    if (!modal) {
      return;
    }
    modal.dataset.gkClutchUiPinnedUntil = String(Date.now() + CLUTCH_MODAL_UI_PIN_MS);
  }

  function clearModalClutchUiPin(modal) {
    if (!modal) {
      return;
    }
    delete modal.dataset.gkClutchUiPinnedUntil;
    modal.querySelectorAll(".gk-clutch-card[data-gk-modal-pinned]").forEach((card) => {
      delete card.dataset.gkModalPinned;
    });
  }

  function pinClutchCardUi(card) {
    if (card) {
      card.dataset.gkModalPinned = "1";
    }
  }

  function showCheckoutOnlyFooter(modal) {
    const skipBtn = modal.querySelector("[data-gk-clutch-skip]");
    const continueBtn = modal.querySelector("[data-gk-clutch-continue]");
    const foot = modal.querySelector(".gk-clutch-modal__aside-foot");
    if (skipBtn) {
      skipBtn.hidden = true;
    }
    if (continueBtn) {
      continueBtn.hidden = false;
      continueBtn.classList.add("gk-clutch-modal__checkout--solo");
    }
    foot?.classList.add("gk-clutch-modal__aside-foot--solo");
  }

  function modalHasAddedOrPinnedCards(modal) {
    if (!modal) {
      return false;
    }
    return Boolean(
      modal.querySelector(".gk-clutch-card--added, .gk-clutch-card[data-gk-modal-pinned='1']"),
    );
  }

  function applyClutchModalFooterMode(modal, mode) {
    if (mode === "checkout-only") {
      showCheckoutOnlyFooter(modal);
    } else {
      resetModalFooterActions(modal);
    }
  }

  function resolveGownBookingId(booking, modal) {
    return String(
      booking?.properties?.[BOOKING_ID_KEY] || modal?.dataset?.gkGownBookingId || "",
    ).trim();
  }

  function updateFooterFromCart(modal, cart, booking) {
    if (!modal || !booking) {
      return;
    }

    const mode =
      isModalClutchUiPinned(modal) ||
      cartHasLinkedUpsellClutch(cart, booking, modal) ||
      modalHasAddedOrPinnedCards(modal)
        ? "checkout-only"
        : "skip-only";

    applyClutchModalFooterMode(modal, mode);
  }

  function normalizedVariantId(raw) {
    const digits = String(raw ?? "").replace(/\D/g, "");
    return digits || String(raw ?? "");
  }

  function findLinkedClutchLineForVariant(cart, booking, variantId, modal = null) {
    if (!cart?.items?.length) {
      return null;
    }

    const gownBookingId = resolveGownBookingId(booking, modal);
    const target = normalizedVariantId(variantId);

    return (
      cart.items.find((item) => {
        const props = item.properties || {};
        if (props._gk_clutch_upsell !== "true") {
          return false;
        }
        if (normalizedVariantId(item.variant_id) !== target) {
          return false;
        }
        if (!gownBookingId) {
          return true;
        }
        const linked = String(props._gk_linked_booking_id ?? "");
        return !linked || linked === gownBookingId;
      }) ?? null
    );
  }

  function syncClutchCardStatesFromCart(modal, cart, booking, config) {
    if (!modal || !cart || !booking) {
      return;
    }

    const addLabel = config?.addToCartLabel || modal.dataset.gkAddLabel || "Add to cart";
    const removeLabel = config?.removeFromCartLabel || modal.dataset.gkRemoveLabel || "Remove";
    const modalPinned = isModalClutchUiPinned(modal);

    modal.querySelectorAll(".gk-clutch-card").forEach((card) => {
      const variantId = card.dataset.gkVariantId;
      if (!variantId) {
        return;
      }

      const line = findLinkedClutchLineForVariant(cart, booking, variantId, modal);
      const addBtn = card.querySelector(".gk-clutch-card__add");
      const removeBtn = card.querySelector(".gk-clutch-card__remove");
      const addedLabel = card.querySelector(".gk-clutch-card__added-label");
      const cardPinned = card.dataset.gkModalPinned === "1";

      if (line) {
        card.classList.add("gk-clutch-card--added");
        card.dataset.gkClutchLineKey = line.key;
        pinClutchCardUi(card);
        if (addBtn) {
          addBtn.hidden = true;
        }
        if (addedLabel) {
          addedLabel.hidden = false;
        }
        if (removeBtn) {
          removeBtn.hidden = false;
          removeBtn.disabled = false;
          removeBtn.textContent = removeLabel;
        }
        return;
      }

      if (cardPinned && modalPinned) {
        return;
      }

      card.classList.remove("gk-clutch-card--added");
      delete card.dataset.gkClutchLineKey;
      delete card.dataset.gkModalPinned;
      if (addBtn) {
        addBtn.hidden = false;
        addBtn.disabled = false;
        addBtn.textContent = addLabel;
      }
      if (addedLabel) {
        addedLabel.hidden = true;
      }
      if (removeBtn) {
        removeBtn.hidden = true;
        removeBtn.disabled = false;
      }
    });

    updateFooterFromCart(modal, cart, booking);
  }

  function formatSkipLabel(label) {
    const text = String(label || "Skip & checkout").trim();
    return /→|->/.test(text) ? text : `${text} →`;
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

  function clearSkipForBooking(bookingId) {
    if (!bookingId) {
      return;
    }
    try {
      sessionStorage.removeItem(skipKey(bookingId));
    } catch {
      // ignore
    }
  }

  function cartHasLinkedUpsellClutch(cart, booking, modal = null) {
    if (!cart?.items?.length) {
      return false;
    }

    const gownBookingId = resolveGownBookingId(booking, modal);

    return cart.items.some((item) => {
      const props = item.properties || {};
      if (props._gk_clutch_upsell !== "true") {
        return false;
      }
      if (!gownBookingId) {
        return true;
      }
      const linked = String(props._gk_linked_booking_id ?? "");
      return !linked || linked === gownBookingId;
    });
  }

  function syncClutchUpsellAfterCartChange(cart) {
    if (!cart?.items) {
      return;
    }

    const booking = getPrimaryBooking(cart);
    const bookingId = resolveGownBookingId(booking, modalEl);
    if (!bookingId) {
      if (modalEl && !modalEl.hidden && isModalClutchUiPinned(modalEl)) {
        updateFooterFromCart(modalEl, cart, booking);
      }
      return;
    }

    if (!cartHasLinkedUpsellClutch(cart, booking, modalEl) && !isModalClutchUiPinned(modalEl)) {
      clearSkipForBooking(bookingId);
    }

    if (modalEl && !modalEl.hidden) {
      if (booking) {
        syncClutchCardStatesFromCart(modalEl, cart, booking);
      } else if (isModalClutchUiPinned(modalEl)) {
        applyClutchModalFooterMode(modalEl, "checkout-only");
      }
    } else if (
      modalEl &&
      !cartHasLinkedUpsellClutch(cart, booking, modalEl) &&
      !isModalClutchUiPinned(modalEl)
    ) {
      resetModalFooterActions(modalEl);
    }
  }

  function handleCartSyncEvent(event) {
    const cart = event?.detail?.cart;
    const modalOpen = modalEl && !modalEl.hidden;
    const modalPinned = modalOpen && isModalClutchUiPinned(modalEl);

    if (!modalPinned) {
      invalidateClutchOfferCache();
    }

    if (cart?.items) {
      lastCartSnapshot = hydrateCart(cart);
      lastCartSnapshotAt = Date.now();
      syncClutchUpsellAfterCartChange(lastCartSnapshot);
    } else if (!modalPinned) {
      lastCartSnapshot = null;
      lastCartSnapshotAt = 0;
    }

    if (!modalPinned) {
      warmClutchOfferCache();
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
      Date.now() - clutchOfferCache.at < 10_000 &&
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
      skipBtn.textContent = formatSkipLabel(
        copy.skipButtonLabel || fresh.config?.skipButtonLabel,
      );
    }

    renderProducts(
      fresh.config,
      fresh.products,
      booking,
      fresh.deliveryDate,
      fresh.returnDate,
      cart,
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
      skipBtn.textContent = formatSkipLabel(copy.skipButtonLabel);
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
      <motion-div class="gk-clutch-modal__panel" role="dialog" aria-modal="true" aria-labelledby="gk-clutch-dialog-title">
        <button type="button" class="gk-clutch-modal__close" data-gk-clutch-close aria-label="Close">&times;</button>
        <aside class="gk-clutch-modal__aside">
          <p class="gk-clutch-modal__eyebrow">Styling add-on</p>
          <h2 class="gk-clutch-modal__title" id="gk-clutch-dialog-title" data-gk-clutch-title></h2>
          <p class="gk-clutch-modal__subtitle" data-gk-clutch-subtitle></p>
          <hr class="gk-clutch-modal__rule" aria-hidden="true" />
          <p class="gk-clutch-modal__dates" data-gk-clutch-dates hidden></p>
          <motion-div class="gk-clutch-modal__promo" data-gk-clutch-promo hidden>
            <div class="gk-clutch-modal__promo-pill">
              <span class="gk-clutch-modal__promo-code" data-gk-clutch-promo-code></span>
              <button type="button" class="gk-clutch-modal__promo-copy" data-gk-clutch-promo-copy>
                Copy
              </button>
            </div>
            <p class="gk-clutch-modal__promo-toast" data-gk-clutch-promo-toast hidden aria-live="polite">
              Code copied!
            </p>
          </motion-div>
        </aside>
        <motion-div class="gk-clutch-modal__main">
          <div class="gk-clutch-modal__main-promo" data-gk-clutch-main-promo hidden>
            <p class="gk-clutch-modal__promo-line" data-gk-clutch-promo-line></p>
          </div>
          <p class="gk-clutch-modal__status" data-gk-clutch-status hidden></p>
          <div class="gk-clutch-modal__list" data-gk-clutch-list></div>
        </motion-div>
        <motion-div class="gk-clutch-modal__aside-foot">
          <button type="button" class="gk-clutch-modal__checkout" data-gk-clutch-continue hidden></button>
          <button type="button" class="gk-clutch-modal__skip" data-gk-clutch-skip></button>
        </motion-div>
      </motion-div>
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

    modalEl.querySelector("[data-gk-clutch-promo-copy]")?.addEventListener("click", () => {
      const code =
        modalEl.querySelector("[data-gk-clutch-promo-code]")?.dataset?.gkCode || "";
      if (code) {
        void copyDiscountCodeToClipboard(modalEl, code);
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
      clearModalClutchUiPin(modalEl);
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
    clutchOfferPromiseKey = null;
  }

  function normalizeDiscountCodeDisplay(raw) {
    return String(raw ?? "").trim();
  }

  const POPUP_DESIGN_CSS_VARS = {
    fontFamily: "--gk-clutch-font-family",
    headingFontSize: "--gk-clutch-heading-size",
    productTitleFontSize: "--gk-clutch-product-title-size",
    productPriceFontSize: "--gk-clutch-product-price-size",
    descriptionFontSize: "--gk-clutch-description-size",
    buttonFontSize: "--gk-clutch-button-size",
    popupBackgroundColor: "--gk-clutch-main-bg",
    asideBackgroundColor: "--gk-clutch-aside-bg",
    headingColor: "--gk-clutch-heading-color",
    productTitleColor: "--gk-clutch-product-title-color",
    productPriceColor: "--gk-clutch-product-price-color",
    descriptionColor: "--gk-clutch-description-color",
    buttonBackgroundColor: "--gk-clutch-button-bg",
    buttonTextColor: "--gk-clutch-button-text",
    textColor: "--gk-clutch-text-color",
    borderColor: "--gk-clutch-border-color",
  };

  function cssDesignToken(value) {
    return String(value ?? "")
      .replace(/[{};<>\\]/g, "")
      .trim()
      .slice(0, 160);
  }

  function applyPopupDesign(modal, config) {
    if (!modal?.style) {
      return;
    }

    const design = config?.design && typeof config.design === "object" ? config.design : {};

    Object.entries(POPUP_DESIGN_CSS_VARS).forEach(([key, cssVar]) => {
      const value = String(design[key] ?? "").trim();
      if (value) {
        modal.style.setProperty(cssVar, value);
      } else {
        modal.style.removeProperty(cssVar);
      }
    });

    const rules = [];
    const declare = (selectors, property, value) => {
      const safe = cssDesignToken(value);
      if (safe) {
        rules.push(`${selectors}{${property}:${safe} !important;}`);
      }
    };

    const family = cssDesignToken(design.fontFamily);
    if (family) {
      rules.push(
        `.gk-clutch-modal,.gk-clutch-modal button,.gk-clutch-modal h2,.gk-clutch-modal p,.gk-clutch-modal div{font-family:${family} !important;}`,
      );
    }

    declare(".gk-clutch-modal .gk-clutch-modal__title", "font-size", design.headingFontSize);
    declare(".gk-clutch-modal .gk-clutch-modal__title", "color", design.headingColor);
    declare(
      ".gk-clutch-modal .gk-clutch-modal__subtitle,.gk-clutch-modal .gk-clutch-modal__dates,.gk-clutch-modal .gk-clutch-modal__promo-line,.gk-clutch-modal .gk-clutch-modal__promo-code,.gk-clutch-modal .gk-clutch-modal__promo-copy",
      "font-size",
      design.descriptionFontSize,
    );
    declare(".gk-clutch-modal .gk-clutch-modal__subtitle", "color", design.descriptionColor);
    declare(".gk-clutch-modal .gk-clutch-card__title", "font-size", design.productTitleFontSize);
    declare(".gk-clutch-modal .gk-clutch-card__title", "color", design.productTitleColor);
    declare(
      ".gk-clutch-modal .gk-clutch-card__price,.gk-clutch-modal .gk-clutch-card__price strong",
      "font-size",
      design.productPriceFontSize,
    );
    declare(".gk-clutch-modal .gk-clutch-card__price", "color", design.productPriceColor);
    declare(
      ".gk-clutch-modal .gk-clutch-card__add,.gk-clutch-modal .gk-clutch-card__remove,.gk-clutch-modal .gk-clutch-modal__skip,.gk-clutch-modal .gk-clutch-modal__checkout,.gk-clutch-modal .gk-clutch-card__added-label",
      "font-size",
      design.buttonFontSize,
    );
    declare(".gk-clutch-modal .gk-clutch-card__add", "background-color", design.buttonBackgroundColor);
    declare(".gk-clutch-modal .gk-clutch-card__add", "color", design.buttonTextColor);
    declare(
      ".gk-clutch-modal .gk-clutch-modal__aside,.gk-clutch-modal .gk-clutch-modal__aside-foot",
      "background-color",
      design.asideBackgroundColor,
    );
    declare(
      ".gk-clutch-modal .gk-clutch-modal__panel,.gk-clutch-modal .gk-clutch-modal__main",
      "background-color",
      design.popupBackgroundColor,
    );
    declare(
      ".gk-clutch-modal .gk-clutch-modal__main,.gk-clutch-modal .gk-clutch-modal__promo-line",
      "color",
      design.textColor,
    );

    let styleEl = modal.querySelector("style[data-gk-clutch-design]");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.setAttribute("data-gk-clutch-design", "true");
      modal.appendChild(styleEl);
    }
    styleEl.textContent = rules.join("");
  }

  async function copyDiscountCodeToClipboard(modal, code) {
    const toast = modal.querySelector("[data-gk-clutch-promo-toast]");
    const copyBtn = modal.querySelector("[data-gk-clutch-promo-copy]");

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = code;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand("copy");
        textarea.remove();
      } catch {
        copied = false;
      }
    }

    if (copied && toast) {
      toast.hidden = false;
      if (copyBtn) {
        copyBtn.textContent = "Copied!";
      }
      window.setTimeout(() => {
        toast.hidden = true;
        if (copyBtn) {
          copyBtn.textContent = "Copy";
        }
      }, 2000);
    } else if (statusElFallback(modal)) {
      statusElFallback(modal).textContent =
        "Could not copy — select the code and copy manually.";
      statusElFallback(modal).hidden = false;
    }
  }

  function statusElFallback(modal) {
    return modal.querySelector("[data-gk-clutch-status]");
  }

  function updateDiscountCodePromo(modal, config) {
    const wrap = modal.querySelector("[data-gk-clutch-promo]");
    const codeEl = modal.querySelector("[data-gk-clutch-promo-code]");
    if (!wrap || !codeEl) {
      return;
    }

    const code = normalizeDiscountCodeDisplay(config?.discountCodeDisplay);
    const mainPromo = modal.querySelector("[data-gk-clutch-main-promo]");
    if (!code) {
      wrap.hidden = true;
      codeEl.textContent = "";
      codeEl.dataset.gkCode = "";
      if (mainPromo) {
        mainPromo.hidden = true;
      }
      return;
    }

    wrap.hidden = false;
    codeEl.dataset.gkCode = code;
    codeEl.textContent = `CODE: ${code.toUpperCase()}`;

    const lineEl = modal.querySelector("[data-gk-clutch-promo-line]");
    const template =
      String(config?.discountPromoText ?? "").trim() ||
      "Enjoy 15% off accessories with code {code}";
    const codeUpper = code.toUpperCase();
    if (mainPromo && lineEl) {
      mainPromo.hidden = false;
      lineEl.replaceChildren();
      const chunks = template.split(/\{code\}/i);
      if (chunks[0]) {
        lineEl.append(document.createTextNode(chunks[0]));
      }
      const codeStrong = document.createElement("strong");
      codeStrong.textContent = codeUpper;
      lineEl.append(codeStrong);
      if (chunks[1]) {
        lineEl.append(document.createTextNode(chunks[1]));
      }
    }

    const toast = modal.querySelector("[data-gk-clutch-promo-toast]");
    if (toast) {
      toast.hidden = true;
    }
    const copyBtn = modal.querySelector("[data-gk-clutch-promo-copy]");
    if (copyBtn) {
      copyBtn.textContent = "Copy";
    }
  }

  function setModalDates(modal, deliveryIso, returnIso) {
    const datesEl = modal.querySelector("[data-gk-clutch-dates]");
    if (!datesEl) {
      return;
    }
    if (deliveryIso && returnIso) {
      datesEl.textContent = formatCompactHireRange(deliveryIso, returnIso);
      datesEl.hidden = false;
    } else {
      datesEl.hidden = true;
      datesEl.textContent = "";
    }
  }

  function showLoadingState(modal, options = {}) {
    const { booking } = options;
    stopLoadingStepTimer();
    modal.classList.add("gk-clutch-modal--loading", "gk-clutch-modal--curating");

    if (booking) {
      const deliveryIso = parseDisplayDate(booking.properties?.["Delivery Date"]);
      const returnIso = parseDisplayDate(booking.properties?.["Return Date"]);
      setModalDates(modal, deliveryIso, returnIso);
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
      if (clutchOfferCache?.key === key && Date.now() - clutchOfferCache.at < 10000) {
        return;
      }

      clutchOfferPromiseKey = key;
      clutchOfferPromise = loadClutchOffer(booking, cart)
        .then((data) => {
          if (clutchOfferPromiseKey === key) {
            clutchOfferCache = { key, data, at: Date.now() };
          }
          return data;
        })
        .catch(() => null);
    } catch {
      // optional prefetch only
    }
  }

  async function resolveClutchOffer(booking, cart) {
    const key = clutchOfferClientCacheKey(booking, cart);
    if (clutchOfferCache?.key === key && Date.now() - clutchOfferCache.at < 10000) {
      return clutchOfferCache.data;
    }

    if (clutchOfferPromise && clutchOfferPromiseKey === key) {
      return clutchOfferPromise;
    }

    clutchOfferPromiseKey = key;
    clutchOfferPromise = loadClutchOffer(booking, cart).then((data) => {
      clutchOfferCache = { key, data, at: Date.now() };
      clutchOfferPromise = null;
      clutchOfferPromiseKey = null;
      return data;
    });

    return clutchOfferPromise;
  }

  function renderProducts(config, products, booking, deliveryIso, returnIso, cart = null) {
    const modal = ensureModal();
    const titleEl = modal.querySelector("[data-gk-clutch-title]");
    const subtitleEl = modal.querySelector("[data-gk-clutch-subtitle]");
    const datesEl = modal.querySelector("[data-gk-clutch-dates]");
    const statusEl = modal.querySelector("[data-gk-clutch-status]");
    const listEl = modal.querySelector("[data-gk-clutch-list]");
    const skipBtn = modal.querySelector("[data-gk-clutch-skip]");
    const continueBtn = modal.querySelector("[data-gk-clutch-continue]");

    const gownBookingId = booking.properties?.[BOOKING_ID_KEY] || "";
    modal.dataset.bookingId = gownBookingId;
    modal.dataset.gkGownBookingId = gownBookingId;
    modal.dataset.gkAddLabel = config.addToCartLabel || "Add to cart";
    modal.dataset.gkRemoveLabel = config.removeFromCartLabel || "Remove";

    if (titleEl) titleEl.textContent = config.modalTitle || "Add a clutch to your hire";
    if (subtitleEl) {
      subtitleEl.textContent =
        config.modalSubtitle || "Complete your look for these hire dates.";
    }
    applyPopupDesign(modal, config);
    updateDiscountCodePromo(modal, config);
    setModalDates(modal, deliveryIso, returnIso);
    if (skipBtn) {
      skipBtn.textContent = formatSkipLabel(config.skipButtonLabel);
    }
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

    const activeCart = cart || lastCartSnapshot;

    products.forEach((product) => {
      const card = document.createElement("div");
      card.className = "gk-clutch-card";
      card.dataset.gkVariantId = normalizedVariantId(product.variantId);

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
      meta.textContent = product.size || "";

      body.appendChild(name);
      if (product.size) {
        body.appendChild(meta);
      }

      const actions = document.createElement("div");
      actions.className = "gk-clutch-card__actions";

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

      const buttonRow = document.createElement("div");
      buttonRow.className = "gk-clutch-card__buttons";

      const addedLabel = document.createElement("span");
      addedLabel.className = "gk-clutch-card__added-label";
      addedLabel.textContent = config.addedLabel || "Added";
      addedLabel.hidden = true;

      const addButton = document.createElement("button");
      addButton.type = "button";
      addButton.className = "gk-clutch-card__add";
      addButton.textContent = config.addToCartLabel || "Add to Cart";

      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "gk-clutch-card__remove";
      removeButton.textContent = config.removeFromCartLabel || "Remove";
      removeButton.hidden = true;

      addButton.addEventListener("click", async () => {
        addButton.disabled = true;
        addButton.textContent = "Adding…";
        try {
          const gownBookingId = await ensureGownBookingId(booking);
          modal.dataset.gkGownBookingId = gownBookingId;
          const lineKey = await addClutchToCart({
            product,
            booking,
            gownBookingId,
            linkedDescriptor,
            durationLabel,
            deliveryMethodLabel,
            deliveryIso,
            returnIso,
          });
          if (lineKey) {
            card.dataset.gkClutchLineKey = lineKey;
          }
          addButton.hidden = true;
          addedLabel.hidden = false;
          removeButton.hidden = false;
          card.classList.add("gk-clutch-card--added");
          pinClutchCardUi(card);
          pinModalClutchUi(modal);
          applyClutchModalFooterMode(modal, "checkout-only");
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

      removeButton.addEventListener("click", async () => {
        const lineKey =
          card.dataset.gkClutchLineKey ||
          findLinkedClutchLineForVariant(lastCartSnapshot, booking, product.variantId)?.key;
        if (!lineKey) {
          return;
        }

        removeButton.disabled = true;
        try {
          await removeClutchLineFromCart(lineKey);
          card.classList.remove("gk-clutch-card--added");
          delete card.dataset.gkClutchLineKey;
          delete card.dataset.gkModalPinned;
          addButton.hidden = false;
          addButton.disabled = false;
          addButton.textContent = config.addToCartLabel || "Add to cart";
          addedLabel.hidden = true;
          removeButton.hidden = true;
          removeButton.disabled = false;

          const freshCart = await fetchCartSnapshot({ preferCache: false });
          if (!cartHasLinkedUpsellClutch(freshCart, booking, modal) && !modalHasAddedOrPinnedCards(modal)) {
            clearModalClutchUiPin(modal);
          }
          updateFooterFromCart(modal, freshCart, booking);
        } catch (error) {
          removeButton.disabled = false;
          if (statusEl) {
            statusEl.textContent =
              error?.message || "Could not remove this clutch. Try again.";
            statusEl.hidden = false;
          }
        }
      });

      buttonRow.appendChild(addedLabel);
      buttonRow.appendChild(addButton);
      buttonRow.appendChild(removeButton);

      const existingLine =
        activeCart &&
        findLinkedClutchLineForVariant(activeCart, booking, product.variantId, modal);
      if (existingLine) {
        card.classList.add("gk-clutch-card--added");
        card.dataset.gkClutchLineKey = existingLine.key;
        pinClutchCardUi(card);
        addButton.hidden = true;
        addedLabel.hidden = false;
        removeButton.hidden = false;
      }

      actions.appendChild(price);
      actions.appendChild(buttonRow);
      card.appendChild(image);
      card.appendChild(body);
      card.appendChild(actions);
      listEl.appendChild(card);
    });

    if (modalHasAddedOrPinnedCards(modal)) {
      pinModalClutchUi(modal);
    }
    updateFooterFromCart(modal, activeCart, booking);
  }

  async function removeClutchLineFromCart(lineKey) {
    pauseCartSyncBriefly();

    const response = await fetch(`${ROOT}cart/change.js`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ id: lineKey, quantity: 0 }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.description || data.message || "Could not remove from cart");
    }

    invalidateClutchOfferCache();
    lastCartSnapshot = hydrateCart(data);
    lastCartSnapshotAt = Date.now();

    document.dispatchEvent(
      new CustomEvent("cart:updated", {
        bubbles: true,
        detail: { cart: lastCartSnapshot, __gkDrobeInternal: true },
      }),
    );

    return lastCartSnapshot;
  }

  async function addClutchToCart(input) {
    pauseCartSyncBriefly();

    const clutchBookingId = createBookingId();
    const properties = {
      _Size: input.product.size || "One Size",
      _Duration: input.durationLabel,
      "Delivery Method": input.deliveryMethodLabel,
      "Delivery Date": formatDisplayDate(input.deliveryIso),
      "Return Date": formatDisplayDate(input.returnIso),
      "Event Date": input.booking.properties?.["Event Date"] || "",
      "For item": input.linkedDescriptor,
      _gk_booking_id: clutchBookingId,
      _gk_linked_booking_id: input.gownBookingId,
      _gk_clutch_upsell: "true",
    };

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

    const addedItems = Array.isArray(data.items) ? data.items : [];
    const lineKey = addedItems[0]?.key ?? null;

    invalidateClutchOfferCache();
    lastCartSnapshotAt = 0;

    void fetchCartSnapshot({ preferCache: false })
      .then((cart) => {
        document.dispatchEvent(
          new CustomEvent("cart:updated", {
            bubbles: true,
            detail: { cart, __gkDrobeInternal: true },
          }),
        );
      })
      .catch(() => {
        document.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
      });

    return lineKey;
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

    const response = await fetch(`${PROXY_BASE}/api/cart-clutches?${params.toString()}`, {
      cache: "no-store",
      credentials: "same-origin",
    });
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
        cart,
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

    try {
      invalidateClutchOfferCache();
      let cart;
      try {
        cart = await fetchCartSnapshot({ preferCache: false });
      } catch {
        hideModal();
        return false;
      }

      const booking = getPrimaryBooking(cart);
      if (!booking) {
        debugLog("intercept: no gown hire line detected", cart?.items);
        hideModal();
        return false;
      }

      const bookingId = booking.properties?.[BOOKING_ID_KEY];
      if (bookingId && wasSkippedForBooking(bookingId)) {
        hideModal();
        return false;
      }

      if (tryInstantClutchModal(checkoutUrl, booking, cart)) {
        return true;
      }

      openClutchModalShell(booking);
      debugLog("intercept: gown hire line", booking);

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

  function init() {
    attachCheckoutInterceptor();
    warmClutchOfferCache();
    document.addEventListener("cart:updated", handleCartSyncEvent);
    document.addEventListener("cart:change", handleCartSyncEvent);
    const onCartRefresh = () => {
      invalidateClutchOfferCache();
      lastCartSnapshot = null;
      lastCartSnapshotAt = 0;
    };
    document.addEventListener("cart:refresh", onCartRefresh);
    debugLog("init", { cartPage: isCartPage(), proxy: PROXY_BASE, embed: window.__gkDrobeCartUpsell });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();