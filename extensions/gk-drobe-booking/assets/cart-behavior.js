(() => {
  if (window.__gkDrobeCartBehaviorInit) {
    return;
  }
  window.__gkDrobeCartBehaviorInit = true;

  const BOOKING_ID_KEY = "_gk_booking_id";
  const LINKED_BOOKING_ID_KEY = "_gk_linked_booking_id";
  const ROOT = window.Shopify?.routes?.root || "/";
  let syncing = false;
  let refreshTimer = 0;

  function getBookingSize(properties) {
    return properties?._Size ?? properties?.Size ?? null;
  }

  function getBookingDuration(properties) {
    return properties?._Duration ?? properties?.Duration ?? null;
  }

  function isDamageProtectionOrLinkedAddon(item) {
    const title = String(item?.product_title || item?.title || "");
    if (/damage\s*protection/i.test(title)) {
      return true;
    }
    const properties = item?.properties ?? {};
    if (properties["For item"]) {
      return true;
    }
    if (properties._gk_linked_booking_id && !properties["Delivery Date"]) {
      return true;
    }
    return false;
  }

  function isBookingItem(item) {
    if (isDamageProtectionOrLinkedAddon(item) || isClutchUpsellItem(item)) {
      return false;
    }

    return Boolean(getBookingSize(item.properties) && getBookingDuration(item.properties));
  }

  function hirePeriodGroupKey(properties) {
    const delivery = String(properties?.["Delivery Date"] ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    const returnDate = String(properties?.["Return Date"] ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    const duration = String(properties?._Duration ?? properties?.Duration ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    if (!delivery || !returnDate) {
      return null;
    }
    return `${delivery}|${returnDate}|${duration}`;
  }

  function catalogHirePriceCents(item) {
    const original = Number(item?.original_price ?? 0);
    const current = Number(item?.final_price ?? item?.price ?? 0);
    const variantBits = [
      item?.variant_title,
      item?.title,
      ...(Array.isArray(item?.options_with_values)
        ? item.options_with_values.map((row) => row?.value)
        : []),
    ]
      .filter(Boolean)
      .join(" ");
    if (/backup|80%/i.test(variantBits) && current > 0) {
      return Math.round(current / 0.2);
    }
    return original > current ? original : current || original;
  }

  function computeIntendedHireTiers(cart) {
    const tiers = new Map();
    const groups = new Map();
    (cart?.items ?? []).forEach((item) => {
      if (!isBookingItem(item)) {
        return;
      }
      const groupKey = hirePeriodGroupKey(item.properties);
      if (!groupKey) {
        return;
      }
      const bucket = groups.get(groupKey) ?? [];
      bucket.push(item);
      groups.set(groupKey, bucket);
    });

    groups.forEach((groupItems) => {
      if (groupItems.length < 2) {
        groupItems.forEach((item) => tiers.set(item.key, "main"));
        return;
      }
      const sorted = [...groupItems].sort((a, b) => {
        const priceDelta = catalogHirePriceCents(b) - catalogHirePriceCents(a);
        if (priceDelta !== 0) {
          return priceDelta;
        }
        return String(a.key).localeCompare(String(b.key));
      });
      const fullPriceCount = Math.ceil(sorted.length / 2);
      sorted.forEach((item, index) => {
        tiers.set(item.key, index < fullPriceCount ? "main" : "backup");
      });
    });

    return tiers;
  }

  function protectionMatchesBooking(protection, booking) {
    const forItem = protection.properties?.["For item"];
    if (!forItem || !isBookingItem(booking)) {
      return false;
    }

    const descriptor = buildMainDescriptor(booking);
    if (descriptor && normalizeDescriptor(forItem) === normalizeDescriptor(descriptor)) {
      return true;
    }

    const size = protection.properties?.Size;
    const duration = protection.properties?.Duration;
    if (!size || !duration) {
      return false;
    }

    return (
      normalizeDescriptor(forItem) === normalizeDescriptor(booking.product_title) &&
      normalizeDescriptor(size) === normalizeDescriptor(getBookingSize(booking.properties) || "") &&
      normalizeDescriptor(duration) ===
        normalizeDescriptor(getBookingDuration(booking.properties) || "")
    );
  }

  function isClutchUpsellItem(item) {
    return String(item.properties?._gk_clutch_upsell ?? "").toLowerCase() === "true";
  }

  function formatMoneyFromCents(cents) {
    return `$${(Math.max(0, cents) / 100).toFixed(2)}`;
  }

  function clutchTargetUnitCents(item) {
    const hireRaw = item.properties?._gk_clutch_hire_price;
    const hire = Number.parseFloat(String(hireRaw ?? ""));
    if (Number.isFinite(hire) && hire > 0) {
      return Math.round(hire * 100);
    }
    const pct = Number.parseFloat(String(item.properties?._gk_clutch_discount_pct ?? ""));
    const unitCents = item.price ?? item.original_price ?? 0;
    if (Number.isFinite(pct) && pct > 0 && unitCents > 0) {
      return Math.round(unitCents * (1 - pct / 100));
    }
    return null;
  }

  function applyClutchCartLinePricing(row, item) {
    if (!row || !isClutchUpsellItem(item)) {
      return;
    }

    const targetUnitCents = clutchTargetUnitCents(item);
    const listUnitCents = item.original_price || item.price || 0;
    if (targetUnitCents == null || targetUnitCents >= listUnitCents) {
      return;
    }

    const qty = item.quantity ?? 1;
    const lineListCents = listUnitCents * qty;
    const lineSaleCents = targetUnitCents * qty;

    const totals =
      row.querySelector(
        ".cart-item__totals, .cart-items__totals, .cart__item-totals, [class*='item__totals']",
      ) ?? row;

    if (totals.dataset.gkClutchPriceLine === `${item.key || item.id}`) {
      return;
    }
    totals.dataset.gkClutchPriceLine = String(item.key || item.id);

    const priceNodes = totals.querySelectorAll(
      ".price, .price-item, .cart-item__price, .cart-items__price, [class*='line-price']",
    );

    const host =
      priceNodes.length > 0 ? priceNodes[0].parentElement : totals;
    if (!host) {
      return;
    }

    let wrap = host.querySelector(".gk-drobe-clutch-price");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "gk-drobe-clutch-price cart-item__discounted-prices";
      host.prepend(wrap);
    }

    wrap.innerHTML = `<s class="gk-drobe-clutch-price__compare" style="opacity:0.55;margin-right:0.35rem;">${formatMoneyFromCents(lineListCents)}</s><span class="gk-drobe-clutch-price__sale">${formatMoneyFromCents(lineSaleCents)}</span>`;

    priceNodes.forEach((node) => {
      if (node.closest(".gk-drobe-clutch-price")) {
        return;
      }
      node.classList.add("gk-drobe-hide-line-detail-price");
      hideNode(node);
    });
  }

  function normalizeToken(value) {
    return String(value ?? "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeDescriptor(value) {
    return String(value || "")
      .replace(/\(\d+\)/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function buildMainDescriptor(item) {
    if (!isBookingItem(item)) {
      return null;
    }

    const parts = [getBookingSize(item.properties), getBookingDuration(item.properties)];
    if (item.properties.Color) {
      parts.push(item.properties.Color);
    }

    return `${item.product_title} [${parts.join(" / ")}]`;
  }

  function findOrphanedProtectionKeys(cart) {
    const bookingIds = new Set(
      cart.items
        .map((item) => item.properties?.[BOOKING_ID_KEY])
        .filter(Boolean),
    );

    const mainDescriptors = new Set(
      cart.items
        .map((item) => buildMainDescriptor(item))
        .filter(Boolean)
        .map(normalizeDescriptor),
    );

    return cart.items
      .filter((item) => {
        const forItem = item.properties?.["For item"];
        if (!forItem) {
          return false;
        }

        if (item.properties?._gk_clutch_upsell === "true") {
          return !mainDescriptors.has(normalizeDescriptor(forItem));
        }

        const linkedId = item.properties?.[LINKED_BOOKING_ID_KEY];
        if (linkedId) {
          return !bookingIds.has(linkedId);
        }

        if (mainDescriptors.has(normalizeDescriptor(forItem))) {
          return false;
        }

        return !cart.items.some((booking) => protectionMatchesBooking(item, booking));
      })
      .map((item) => item.key);
  }

  const BACKUP_HIDDEN_PROPERTIES = new Set([
    "_gk_hire_tier",
    "_gk_hire_group",
    "Backup discount",
  ]);

  function shouldHideLineProperty(name) {
    return BACKUP_HIDDEN_PROPERTIES.has(String(name ?? "").trim());
  }

  function looksLikeVariantSummary(text) {
    const normalized = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!normalized) {
      return false;
    }

    return (
      /^\d/.test(normalized) &&
      (/,/.test(normalized) || /\//.test(normalized) || /day/i.test(normalized))
    );
  }

  async function fetchCart() {
    const response = await fetch(`${ROOT}cart.js`);
    if (!response.ok) {
      throw new Error("Could not load cart");
    }
    return response.json();
  }

  function isCartPage() {
    return /\/cart(\/|$|\?)/i.test(`${window.location.pathname}${window.location.search}`);
  }

  let userActionPricingTimer = 0;

  function pauseBackupForUserAction() {
    if (typeof window.__gkDrobePauseBackupPricing === "function") {
      window.__gkDrobePauseBackupPricing(2500);
    } else {
      window.__gkDrobePauseBackupPricingUntil = Date.now() + 2500;
    }
    window.__gkDrobeIgnoreCartMutationsUntil = Date.now() + 2500;
    setCheckoutBlockedForLoneBackup(true);
    window.clearTimeout(userActionPricingTimer);
    userActionPricingTimer = window.setTimeout(() => {
      if (typeof window.__gkDrobeScheduleBackupPricing === "function") {
        window.__gkDrobeScheduleBackupPricing();
      }
      void enhanceCartUi();
    }, 2700);
  }

  async function removeLines(keys) {
    if (!keys.length) {
      return null;
    }

    const updates = Object.fromEntries(keys.map((key) => [key, 0]));
    const sectionIds = collectCartSectionIds();
    const body = { updates };

    if (sectionIds.length) {
      body.sections = sectionIds.join(",");
      body.sections_url = getSectionsUrl();
    }

    const response = await fetch(`${ROOT}cart/update.js`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error("Could not update cart");
    }

    const cart = await response.json();
    applySectionsHtml(cart.sections);
    return cart;
  }

  function getSectionsUrl() {
    return `${window.location.pathname}${window.location.search}` || "/";
  }

  function applySectionsHtml(sections) {
    if (!sections || typeof sections !== "object") {
      return;
    }

    Object.entries(sections).forEach(([sectionId, html]) => {
      if (typeof html !== "string") {
        return;
      }

      const container = document.getElementById(`shopify-section-${sectionId}`);
      if (!container) {
        return;
      }

      const parsed = new DOMParser().parseFromString(html, "text/html");
      const inner =
        parsed.querySelector(".shopify-section")?.innerHTML || parsed.body.innerHTML;
      container.innerHTML = inner;
    });

    const storedCount = Number(document.documentElement.dataset.gkDrobeCartCount);
    if (!Number.isNaN(storedCount)) {
      updateCartCount(storedCount);
    }
  }

  const CART_COUNT_TEXT_SELECTORS = [
    ".cart-count-bubble span[aria-hidden='true']",
    ".cart-count-bubble .count",
    ".cart-count",
    "#cart-icon-bubble .count",
    ".header__icon--cart .count",
    ".cart-link__bubble",
    "#CartCount span",
    ".header__cart-count",
  ].join(", ");

  const CART_BADGE_SELECTORS = [
    ".cart-count-bubble",
    ".cart-link__bubble",
    ".header__cart-count",
    ".icon-cart__count",
    "[class*='cart-count-bubble']",
    "[class*='cart__count']:not([class*='account'])",
  ].join(", ");

  function findCartBadgeFromCountNode(node) {
    if (!(node instanceof Element)) {
      return null;
    }

    const badge = node.closest(CART_BADGE_SELECTORS);
    if (badge && !badge.matches('a[href="/cart"], a[href*="/cart"]')) {
      return badge;
    }

    const parent = node.parentElement;
    if (
      parent &&
      parent !== node.closest('a[href="/cart"], a[href*="/cart"]') &&
      parent.childElementCount <= 2
    ) {
      return parent;
    }

    return null;
  }

  function setCartBadgeVisible(badge, visible) {
    if (!(badge instanceof Element) || badge.matches('a[href="/cart"], a[href*="/cart"]')) {
      return;
    }

    badge.classList.toggle("gk-drobe-cart-empty", !visible);
    badge.toggleAttribute("hidden", !visible);
    badge.style.display = visible ? "" : "none";
    badge.style.visibility = visible ? "" : "hidden";
    badge.style.opacity = visible ? "" : "0";
  }

  function collectCartBadgeElements() {
    const badges = new Set();

    document.querySelectorAll(CART_BADGE_SELECTORS).forEach((badge) => {
      if (!badge.matches('a[href="/cart"], a[href*="/cart"]')) {
        badges.add(badge);
      }
    });

    document.querySelectorAll("[data-cart-count]").forEach((badge) => {
      if (!badge.matches('a[href="/cart"], a[href*="/cart"]')) {
        badges.add(badge);
      }
    });

    document.querySelectorAll(CART_COUNT_TEXT_SELECTORS).forEach((node) => {
      const badge = findCartBadgeFromCountNode(node);
      if (badge) {
        badges.add(badge);
      }
    });

    document.querySelectorAll('a[href="/cart"], a[href*="/cart"]').forEach((cartLink) => {
      cartLink.querySelectorAll("sup, span, small, em, strong, div").forEach((node) => {
        if (node.closest("svg") || node.querySelector("svg")) {
          return;
        }

        const text = node.textContent.trim();
        if (/^\d{0,3}$/.test(text)) {
          const badge = findCartBadgeFromCountNode(node);
          if (badge) {
            badges.add(badge);
          }
        }
      });
    });

    return badges;
  }

  function patchCartCountNearIcon(count) {
    const countText = count > 0 ? String(count) : "";

    document.querySelectorAll('a[href="/cart"], a[href*="/cart"]').forEach((cartLink) => {
      const scope =
        cartLink.closest(
          'li, [class*="header"], [class*="cart"], nav, .site-header, .header',
        ) || cartLink.parentElement;

      if (!scope) {
        return;
      }

      scope.querySelectorAll("sup, span, small, em, strong, div").forEach((node) => {
        if (node.closest("svg") || node.querySelector("svg")) {
          return;
        }

        if (node.childElementCount > 0) {
          return;
        }

        const text = node.textContent.trim();
        if (/^\d{0,3}$/.test(text)) {
          node.textContent = countText;
          node.style.visibility = count > 0 ? "" : "hidden";
          node.style.opacity = count > 0 ? "" : "0";
          node.style.display = count > 0 ? "" : "none";

          const badge = findCartBadgeFromCountNode(node);
          setCartBadgeVisible(badge, count > 0);
        }
      });
    });
  }

  function updateCartCount(count) {
    const countText = count > 0 ? String(count) : "";
    const showBadge = count > 0;

    if (window.Shopify) {
      window.Shopify.cartCount = count;
    }

    document.documentElement.dataset.gkDrobeCartCount = String(count);

    document.querySelectorAll(CART_COUNT_TEXT_SELECTORS).forEach((node) => {
      if (node.childElementCount === 0) {
        node.textContent = countText;
        node.style.visibility = showBadge ? "" : "hidden";
        node.style.opacity = showBadge ? "" : "0";
        node.style.display = showBadge ? "" : "none";
      }
    });

    document.querySelectorAll("[data-cart-count]").forEach((node) => {
      node.setAttribute("data-cart-count", String(count));
      if (!node.matches('a[href="/cart"], a[href*="/cart"]')) {
        setCartBadgeVisible(node, showBadge);
      }
    });

    collectCartBadgeElements().forEach((badge) => {
      setCartBadgeVisible(badge, showBadge);
    });

    patchCartCountNearIcon(count);

    document.querySelectorAll("h1.title, h1.main-page-title, .cart__title").forEach((title) => {
      const text = title.textContent || "";
      if (/cart/i.test(text)) {
        title.textContent = count > 0 ? `Cart ${countText}` : "Cart";
      }
    });
  }

  function collectCartSectionIds() {
    const ids = new Set();

    document.querySelectorAll('a[href="/cart"], a[href*="/cart"]').forEach((link) => {
      const section = link.closest('[id^="shopify-section-"]');
      if (section?.id) {
        ids.add(section.id.replace("shopify-section-", ""));
      }
    });

    document.querySelectorAll('[id^="shopify-section-group-"]').forEach((group) => {
      if (/header/i.test(group.id)) {
        group.querySelectorAll('[id^="shopify-section-"]').forEach((section) => {
          ids.add(section.id.replace("shopify-section-", ""));
        });
      }
    });

    document.querySelectorAll('[id^="shopify-section-"]').forEach((section) => {
      const id = section.id.replace("shopify-section-", "");
      if (/header|cart|icon-bubble|drawer/i.test(id)) {
        ids.add(id);
      }
    });

    [
      "header",
      "cart-icon-bubble",
      "cart-drawer",
      "main-cart-items",
      "main-cart-footer",
      "cart-live-region-text",
      "cart-items",
    ].forEach((name) => {
      document.querySelectorAll(`[id*="${name}"], [data-section-id*="${name}"]`).forEach((node) => {
        const section = node.closest('[id^="shopify-section-"]');
        if (section?.id) {
          ids.add(section.id.replace("shopify-section-", ""));
        }
        if (node.dataset.sectionId) {
          ids.add(node.dataset.sectionId);
        }
      });
    });

    return [...ids].slice(0, 10);
  }

  async function fetchSectionsFromUrl(sectionIds, sectionsUrl) {
    const separator = sectionsUrl.includes("?") ? "&" : "?";
    const response = await fetch(`${sectionsUrl}${separator}sections=${sectionIds.join(",")}`);
    if (!response.ok) {
      throw new Error("Could not refresh cart sections");
    }
    return response.json();
  }

  async function refreshCartSections() {
    const sectionIds = collectCartSectionIds();
    if (!sectionIds.length) {
      return false;
    }

    const base = ROOT.endsWith("/") ? ROOT.slice(0, -1) : ROOT;
    const urls = [...new Set([getSectionsUrl(), `${base}/cart`, base || "/"])];

    for (const sectionsUrl of urls) {
      try {
        const sections = await fetchSectionsFromUrl(sectionIds, sectionsUrl);
        applySectionsHtml(sections);
        return true;
      } catch {
        // Try the next URL — some themes only render sections from specific pages.
      }
    }

    return false;
  }

  function removeRowsForKeys(keys) {
    keys.forEach((key) => {
      const marker = document.querySelector(
        `[data-cart-item-key="${key}"], input[name="updates[${key}]"], quantity-input[data-key="${key}"]`,
      );
      const row = marker?.closest(
        ".cart-item, cart-items-component cart-item, .cart-items__row, tr.cart-item, .cart__item, [data-cart-item], .cart-drawer__item, .line-item, [class*='cart-item'], tbody tr",
      );
      row?.remove();
    });
  }

  function publishCartUpdate(cart) {
    const detail = { cart, __gkDrobeInternal: true };
    document.documentElement.dispatchEvent(
      new CustomEvent("cart:refresh", { bubbles: true }),
    );
    document.dispatchEvent(
      new CustomEvent("cart:updated", { bubbles: true, detail }),
    );
    document.dispatchEvent(
      new CustomEvent("cart:change", { bubbles: true, detail }),
    );
  }

  async function applyCartUiUpdate(cart, removedKeys = []) {
    removeRowsForKeys(removedKeys);

    if (cart.sections) {
      applySectionsHtml(cart.sections);
    } else {
      await refreshCartSections().catch(() => undefined);
    }

    updateCartCount(cart.item_count);
    publishCartUpdate(cart);
    await enhanceCartUi();
    if (
      cart.item_count > 0 &&
      typeof window.__gkDrobeScheduleBackupPricing === "function" &&
      !window.__gkDrobeBackupPricingMutating
    ) {
      window.__gkDrobeScheduleBackupPricing();
    }
  }

  let mutationChain = Promise.resolve();

  function enqueueCartMutation(cart) {
    mutationChain = mutationChain
      .then(() => processCartMutation(cart))
      .catch(() => refreshCartExperience());
  }

  async function processCartMutation(cart) {
    if (!cart || !Array.isArray(cart.items)) {
      await refreshCartExperience();
      return;
    }

    if (cart.sections) {
      applySectionsHtml(cart.sections);
    }

    const synced = await syncLinkedProtectionItemsFromCart(cart);
    if (synced) {
      return;
    }

    await applyCartUiUpdate(cart);
  }

  async function syncLinkedProtectionItemsFromCart(cart) {
    if (syncing) {
      return false;
    }

    syncing = true;
    try {
      const orphanedKeys = findOrphanedProtectionKeys(cart);
      if (!orphanedKeys.length) {
        return false;
      }

      const updatedCart = await removeLines(orphanedKeys);
      if (updatedCart) {
        await applyCartUiUpdate(updatedCart, orphanedKeys);
      }
      return Boolean(updatedCart);
    } finally {
      syncing = false;
    }
  }

  async function syncLinkedProtectionItems() {
    const cart = await fetchCart();
    return syncLinkedProtectionItemsFromCart(cart);
  }

  function findCartRow(item, index) {
    const selectors = [
      item.key ? `[data-cart-item-key="${item.key}"]` : null,
      item.key ? `input[name="updates[${item.key}]"]` : null,
      item.key ? `quantity-input[data-key="${item.key}"]` : null,
      `#CartItem-${index + 1}`,
      `#CartDrawer-Item-${index + 1}`,
      `[data-index="${index}"]`,
    ].filter(Boolean);

    for (const selector of selectors) {
      const node = document.querySelector(selector);
      if (!node) {
        continue;
      }
      const row = node.closest(
        ".cart-item, cart-items-component cart-item, .cart-items__row, tr.cart-item, .cart__item, [data-cart-item], .cart-drawer__item, .line-item, [class*='cart-item'], tbody tr",
      );
      if (row && cartRowMatchesItem(row, item)) {
        return row;
      }
    }

    return null;
  }

  function cartRowMatchesItem(row, item) {
    if (!row || !item) {
      return false;
    }
    const text = String(row.textContent || "");
    const title = String(item.product_title || "");
    if (title && !text.includes(title)) {
      return false;
    }
    if (isDamageProtectionOrLinkedAddon(item)) {
      return /damage\s*protection/i.test(text) || text.includes("For item");
    }
    return !/damage\s*protection/i.test(text);
  }

  function buildVariantSummaryTexts(item) {
    if (!isBookingItem(item)) {
      return [];
    }

    const size = getBookingSize(item.properties);
    const duration = getBookingDuration(item.properties);
    const durationShort = duration.replace(/\bdays?\b/i, "Days");

    return [
      `${size}, ${duration}`,
      `${size}, ${durationShort}`,
      `${size} / ${duration}`,
      `${size}/${duration}`,
      `${size}, ${duration.replace(/\s+/g, " ")}`,
    ];
  }

  function shouldHideVariantLine(text, item) {
    const normalized = String(text || "")
      .replace(/\s+/g, " ")
      .trim();

    if (!normalized || normalized.length > 80) {
      return false;
    }

    if (
      /size\s*:|duration\s*:|delivery|event date|return date|color\s*:|for item|price\s*:/i.test(
        normalized,
      )
    ) {
      return false;
    }

    if (item) {
      const summaries = buildVariantSummaryTexts(item);
      const lower = normalized.toLowerCase();
      if (summaries.some((summary) => summary.toLowerCase() === lower)) {
        return true;
      }
    }

    return looksLikeVariantSummary(normalized);
  }

  function hideNode(node) {
    node.setAttribute("hidden", "hidden");
    node.style.display = "none";
    node.classList.add("gk-drobe-hide-variant-summary");
  }

  function looksLikeMoneyOnly(text) {
    return /^\$[\d,]+(\.\d{2})?$/.test(String(text || "").replace(/\s+/g, " ").trim());
  }

  /** Hide unit price under the title in line details (totals column keeps line price). */
  function hideInlineListPrice(row) {
    if (!row) {
      return;
    }

    const details = row.querySelector(
      ".cart-item__details, .cart-items__details, .cart-item__info, .cart-items__info",
    );
    if (!details) {
      return;
    }

    details.querySelectorAll(".price, .price-item, .cart-item__discounted-prices").forEach((node) => {
      if (node.closest(".cart-item__totals, .cart-items__totals")) {
        return;
      }
      node.classList.add("gk-drobe-hide-line-detail-price");
      hideNode(node);
    });

    const title =
      details.querySelector(
        'a[href*="/products/"], .cart-item__name, .cart-item__title, .cart-items__title',
      ) ?? null;

    let sibling = title?.nextElementSibling ?? null;
    while (sibling && sibling.parentElement === details) {
      if (sibling.matches("dl, ul, [class*='properties']")) {
        break;
      }
      const text = sibling.textContent.replace(/\s+/g, " ").trim();
      if (looksLikeMoneyOnly(text) && sibling.childElementCount <= 2) {
        sibling.classList.add("gk-drobe-hide-line-detail-price");
        hideNode(sibling);
        break;
      }
      sibling = sibling.nextElementSibling;
    }

    details.querySelectorAll("div, p, span").forEach((node) => {
      if (node.closest("dl, ul, .cart-item__totals, .cart-items__totals")) {
        return;
      }
      if (node.querySelector("dl, ul, table")) {
        return;
      }
      const text = node.textContent.replace(/\s+/g, " ").trim();
      if (looksLikeMoneyOnly(text) && node.children.length === 0) {
        node.classList.add("gk-drobe-hide-line-detail-price");
        hideNode(node);
      }
    });
  }

  function hideClutchUpsellPropertyLines(row, item) {
    if (!row || !isClutchUpsellItem(item)) {
      return;
    }

    row.querySelectorAll("dt, dd, li, p, span, div").forEach((node) => {
      const text = node.textContent.replace(/\s+/g, " ").trim();
      if (!/^Color:\s*.+$/i.test(text)) {
        return;
      }

      hideNode(node);
      if (node.matches("dt")) {
        const next = node.nextElementSibling;
        if (next?.matches("dd")) {
          hideNode(next);
        }
      }
    });
  }

  function hideDuplicateBookingLabels(row) {
    if (!row) {
      return;
    }

    row.querySelectorAll("dt, dd, li, p, span, div").forEach((node) => {
      if (node.closest('[class*="properties"]') === null && !node.matches("dt, dd, li")) {
        return;
      }

      const text = node.textContent.replace(/\s+/g, " ").trim();
      if (/^Size:\s*.+$/i.test(text) && text.length < 40) {
        hideNode(node);
        if (node.matches("dt")) {
          const next = node.nextElementSibling;
          if (next?.matches("dd")) {
            hideNode(next);
          }
        }
      }

      if (/^Duration:\s*.+$/i.test(text) && text.length < 50) {
        hideNode(node);
        if (node.matches("dt")) {
          const next = node.nextElementSibling;
          if (next?.matches("dd")) {
            hideNode(next);
          }
        }
      }

      if (/^Hire pricing:\s*standard\s*$/i.test(text)) {
        hideNode(node);
        if (node.matches("dt")) {
          const next = node.nextElementSibling;
          if (next?.matches("dd")) {
            hideNode(next);
          }
        }
      }

      if (
        /^Backup discount:/i.test(text) ||
        shouldHideLineProperty(text.split(":")[0])
      ) {
        hideNode(node);
        if (node.matches("dt")) {
          const next = node.nextElementSibling;
          if (next?.matches("dd")) {
            hideNode(next);
          }
        }
      }
    });
  }

  function hideVariantSummaryInRow(row, item) {
    if (!row) {
      return;
    }

    row.classList.add("gk-drobe-cart-item--booking");
    row.setAttribute("data-gk-drobe-booking", "true");

    const propertyContainers =
      ".cart-item__properties, [data-cart-item-properties], .cart-items__properties, .line-item-property, ul.discounts, .product-option dd, dl, .cart-item__details dl";

    row.querySelectorAll(
      [
        "p",
        "div",
        "span",
        "li",
        "dd",
        "dt",
        "small",
        ".cart-item__variant",
        ".cart-item__options",
        ".product-option",
        ".product-option--inline",
        ".caption-with-letter-spacing",
        ".cart-item__details > *",
        ".cart-items__details > *",
      ].join(", "),
    ).forEach((node) => {
      if (node === row || node.closest(propertyContainers) !== null) {
        return;
      }

      if (node.matches('a[href*="/products/"], .cart-item__name, .cart-item__title')) {
        return;
      }

      if (node.querySelector('dl, ul, [class*="properties"], a[href*="/products/"]')) {
        return;
      }

      const text = node.textContent.replace(/\s+/g, " ").trim();
      if (shouldHideVariantLine(text, item)) {
        hideNode(node);
      }
    });

    const titleNode = row.querySelector(
      ".cart-item__name, .cart-item__details > a, .cart-items__title, .cart-item__title, a[href*='/products/']",
    );

    if (titleNode) {
      let sibling = titleNode.nextElementSibling;
      while (sibling) {
        if (
          sibling.matches(
            ".cart-item__properties, [data-cart-item-properties], .cart-items__properties, ul.discounts, dl",
          )
        ) {
          break;
        }

        const text = sibling.textContent.replace(/\s+/g, " ").trim();
        if (shouldHideVariantLine(text, item)) {
          hideNode(sibling);
        }

        sibling = sibling.nextElementSibling;
      }
    }

    hideDuplicateBookingLabels(row);
    hideInlineListPrice(row);
    syncHireTierPill(row, item);
  }

  function isHirePricingLabel(text) {
    return /^Hire pricing:?\s*$/i.test(
      String(text || "")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/:$/, ""),
    );
  }

  function detectBackupHireItem(item, row) {
    if (row?.dataset?.gkHireTier === "backup" || row?.dataset?.gkDrobeHireType === "backup") {
      return true;
    }
    const props = item?.properties ?? {};
    if (props._gk_hire_tier === "backup") {
      return true;
    }
    if (/backup/i.test(String(props["Hire type"] ?? ""))) {
      return true;
    }
    const variantBits = [
      item?.variant_title,
      item?.title,
      ...(Array.isArray(item?.options_with_values)
        ? item.options_with_values.map((row) => row?.value)
        : []),
    ]
      .filter(Boolean)
      .join(" ");
    return /backup|80%/i.test(variantBits);
  }

  function applyHireTierBadge(node, label, isBackup) {
    const wrap = node.closest("dd, li, div.product-option, .product-option");
    if (wrap && wrap !== node) {
      wrap.classList.add("gk-drobe-hire-type-wrap");
    }
    node.classList.add("gk-drobe-hire-type-line", "gk-drobe-hire-tier-badge");
    node.classList.toggle("gk-drobe-hire-type-label--backup", isBackup);
    node.classList.toggle("gk-drobe-hire-type-label--main", !isBackup);
    node.textContent = label;
  }

  function resolveHireTierDisplay(row, item) {
    if (!item || !isBookingItem(item)) {
      return null;
    }
    const intended = window.__gkDrobeIntendedHireTiers?.get?.(item.key);
    const isBackup = gownLooksLikeBackupVariant(item)
      ? true
      : intended
        ? intended === "backup"
        : detectBackupHireItem(item, row);
    if (isBackup) {
      return { label: "Backup dress · 80% off", isBackup: true };
    }
    const hireType = normalizeToken(item.properties?.["Hire type"]);
    return {
      label: hireType && !/backup/i.test(hireType) ? hireType : "Main Hire",
      isBackup: false,
    };
  }

  function hideHireTierSourceLines(row) {
    if (!row) {
      return;
    }

    row.querySelectorAll("dt").forEach((dt) => {
      const label = normalizeToken(dt.textContent).replace(/:$/, "");
      if (/^Hire type$/i.test(label) || isHirePricingLabel(dt.textContent)) {
        hideNode(dt);
        const dd = dt.nextElementSibling;
        if (dd?.matches("dd")) {
          hideNode(dd);
        }
      }
    });

    row.querySelectorAll("li, p, span").forEach((node) => {
      const text = node.textContent.replace(/\s+/g, " ").trim();
      if (/^Hire type:\s+/i.test(text) || /^Hire pricing:\s+/i.test(text)) {
        hideNode(node);
      }
    });

    row.querySelectorAll(".product-option, [class*='product-option']").forEach((block) => {
      if (/hire pricing/i.test(block.textContent)) {
        hideNode(block);
      }
    });
  }

  function hideOriginalHirePriceRow(row) {
    if (!row) {
      return;
    }

    row.querySelectorAll("dt, li, p, span, dd").forEach((node) => {
      const text = normalizeToken(node.textContent);
      if (/^Original hire price:/i.test(text) || /^Original hire price$/i.test(text)) {
        hideNode(node);
        if (node.matches("dt")) {
          const next = node.nextElementSibling;
          if (next?.matches("dd")) {
            hideNode(next);
          }
        }
      }
    });
  }

  function paintBackupComparePrice(row, item) {
    if (!row || !item) {
      return;
    }

    const tier = resolveHireTierDisplay(row, item);
    if (!tier?.isBackup) {
      return;
    }

    const originalCents = catalogHirePriceCents(item);
    const chargedCents = Math.round(originalCents * 0.2);
    if (originalCents <= chargedCents) {
      return;
    }

    const originalText = formatMoneyFromCents(originalCents);
    const chargedText = formatMoneyFromCents(chargedCents);
    if (item.product_title && !String(row.textContent || "").includes(item.product_title)) {
      return;
    }

    const hosts = [
      ...row.querySelectorAll(
        ".cart-item__totals .price, .cart-item__price-wrapper .price, td:last-child .price, .price",
      ),
    ].filter((node) => !node.closest(".gk-backup-dress-price-wrap, .cart-item__details"));

    hosts.forEach((node) => {
      const current = node.textContent.replace(/\s+/g, " ").trim();
      if (current.includes(originalText) && current.includes(chargedText) && node.querySelector("s")) {
        return;
      }
      node.innerHTML = `<s class="gk-backup-dress-original-price">${originalText}</s> <span class="gk-backup-dress-charged-price">${chargedText}</span>`;
    });
  }

  function gownLooksLikeBackupVariant(item) {
    const variantBits = [
      item?.variant_title,
      item?.title,
      ...(Array.isArray(item?.options_with_values)
        ? item.options_with_values.map((row) => row?.value)
        : []),
    ]
      .filter(Boolean)
      .join(" ");
    return /backup|80%/i.test(variantBits);
  }

  function cartHasLoneBackupDress(cart) {
    const groups = new Map();
    (cart?.items ?? []).forEach((item) => {
      if (!isBookingItem(item)) {
        return;
      }
      const groupKey = hirePeriodGroupKey(item.properties);
      if (!groupKey) {
        return;
      }
      const bucket = groups.get(groupKey) ?? [];
      bucket.push(item);
      groups.set(groupKey, bucket);
    });

    for (const groupItems of groups.values()) {
      const backupCount = groupItems.filter((item) => gownLooksLikeBackupVariant(item)).length;
      const allowedBackup = Math.floor(groupItems.length / 2);
      if (backupCount > allowedBackup) {
        return true;
      }
    }

    return (cart?.items ?? []).some(
      (item) => isBookingItem(item) && gownLooksLikeBackupVariant(item) && !hirePeriodGroupKey(item.properties),
    );
  }

  function setCheckoutBlockedForLoneBackup(blocked) {
    document
      .querySelectorAll(
        'button[name="checkout"], input[name="checkout"], .cart__checkout-button, [data-cart-checkout]',
      )
      .forEach((node) => {
        if (!(node instanceof HTMLButtonElement || node instanceof HTMLInputElement)) {
          node.toggleAttribute("aria-disabled", blocked);
          node.classList.toggle("gk-drobe-checkout-blocked", blocked);
          return;
        }
        node.disabled = blocked;
        node.classList.toggle("gk-drobe-checkout-blocked", blocked);
      });
  }

  function syncHireTierPill(row, item) {
    const tier = resolveHireTierDisplay(row, item);
    if (!tier) {
      return;
    }

    row.querySelectorAll(".gk-drobe-hire-tier-foot").forEach((node) => node.remove());
    row.querySelectorAll(".gk-drobe-hire-tier-badge").forEach((badge) => {
      if (!badge.closest(".gk-drobe-hire-tier-foot")) {
        badge.remove();
      }
    });

    hideHireTierSourceLines(row);

    const host =
      row.querySelector("dl, .cart-item__properties, ul.discounts, .cart-items__properties") ??
      row.querySelector(".cart-item__details");
    if (!host) {
      return;
    }

    const foot = document.createElement("div");
    foot.className = "gk-drobe-hire-type-wrap gk-drobe-hire-tier-foot";
    const pill = document.createElement("span");
    foot.appendChild(pill);
    applyHireTierBadge(pill, tier.label, tier.isBackup);
    host.appendChild(foot);

    row.dataset.gkDrobeHireType = tier.isBackup ? "backup" : "main";
    hideOriginalHirePriceRow(row);
    paintBackupComparePrice(row, item);
  }

  function findCartRowFallback(item) {
    const rowSelectors = [
      ".cart-item",
      "cart-items-component cart-item",
      ".cart-items__row",
      "tr.cart-item",
      ".cart__item",
      "[data-cart-item]",
      ".cart-drawer__item",
      ".line-item",
      "[class*='cart-item']",
      "tbody tr",
    ].join(", ");

    for (const row of document.querySelectorAll(rowSelectors)) {
      const text = row.textContent || "";
      if (
        text.includes(item.product_title) &&
        text.includes("Size:") &&
        text.includes("Duration:") &&
        !text.includes("For item") &&
        text.includes("Delivery Date")
      ) {
        return row;
      }
    }

    return null;
  }

  async function enhanceCartUi() {
    try {
      const cart = await fetchCart();
      window.__gkDrobeLastCart = cart;
      window.__gkDrobeIntendedHireTiers = computeIntendedHireTiers(cart);

      cart.items.forEach((item, index) => {
        const row = findCartRow(item, index) || findCartRowFallback(item);
        if (isClutchUpsellItem(item)) {
          applyClutchCartLinePricing(row, item);
          hideClutchUpsellPropertyLines(row, item);
        }
        if (!isBookingItem(item)) {
          row?.querySelectorAll(".gk-drobe-hire-tier-badge, .gk-drobe-hire-tier-foot").forEach((node) => {
            node.remove();
          });
          return;
        }

        hideVariantSummaryInRow(row, item);
      });
      const loneBackup = cartHasLoneBackupDress(cart);
      setCheckoutBlockedForLoneBackup(loneBackup);
      if (
        loneBackup &&
        typeof window.__gkDrobeScheduleBackupPricing === "function" &&
        !window.__gkDrobeBackupPricingMutating
      ) {
        window.__gkDrobeScheduleBackupPricing();
      }
    } catch {
      document
        .querySelectorAll(
          ".cart-item, cart-items-component cart-item, .cart__item, [class*='cart-item'], tbody tr",
        )
        .forEach((row) => {
          const text = row.textContent || "";
          if (
            text.includes("Size:") &&
            text.includes("Duration:") &&
            !text.includes("For item") &&
            text.includes("Delivery Date")
          ) {
            hideVariantSummaryInRow(row);
          }
        });
    }
  }

  function scheduleRefresh(delay = 0) {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      refreshCartExperience().catch(() => {
        enhanceCartUi();
      });
    }, delay);
  }

  async function refreshCartExperience() {
    await syncLinkedProtectionItems();
    const cart = await fetchCart().catch(() => null);
    if (!cart) {
      await enhanceCartUi();
      return;
    }

    await refreshCartSections().catch(() => undefined);

    updateCartCount(cart.item_count);
    publishCartUpdate(cart);
    await enhanceCartUi();
    if (
      cart.item_count > 0 &&
      typeof window.__gkDrobeScheduleBackupPricing === "function" &&
      !window.__gkDrobeBackupPricingMutating
    ) {
      window.__gkDrobeScheduleBackupPricing();
    }
  }

  window.__gkDrobeRefreshCartAfterBackupPricing = async function refreshCartAfterBackupPricing(
    cart,
  ) {
    if (cart?.sections) {
      applySectionsHtml(cart.sections);
    } else if (isCartPage()) {
      await refreshCartSections().catch(() => undefined);
    }

    const fresh = await fetchCart().catch(() => cart);
    if (!fresh) {
      await enhanceCartUi();
      return;
    }

    updateCartCount(fresh.item_count);
    publishCartUpdate(fresh);
    await enhanceCartUi();
  };

  function shouldIgnoreCartMutationHandling() {
    return (
      syncing ||
      window.__gkDrobeBackupPricingMutating ||
      Date.now() < (window.__gkDrobeIgnoreCartMutationsUntil || 0)
    );
  }

  function handleCartMutationResponse(response) {
    response
      .clone()
      .json()
      .then((cart) => {
        enqueueCartMutation(cart);
      })
      .catch(() => {
        scheduleRefresh(0);
      });
  }

  function isCartMutationUrl(url) {
    const normalized = String(url || "");
    return (
      /\/cart(\.js)?(\/|$)/.test(normalized) &&
      /\/cart(\/|\.)(add|change|update|clear)/.test(normalized)
    );
  }

  function watchCartRequests() {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      const request = args[0];
      const url =
        typeof request === "string"
          ? request
          : request instanceof Request
            ? request.url
            : "";

      const requestInit = args[1];
      const backupHeader =
        requestInit?.headers &&
        (requestInit.headers["X-Gk-Drobe-Backup"] === "1" ||
          requestInit.headers.get?.("X-Gk-Drobe-Backup") === "1");
      if (isCartMutationUrl(url) && !backupHeader && !shouldIgnoreCartMutationHandling()) {
        handleCartMutationResponse(response);
      }

      return response;
    };

    const originalOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function open(method, url, ...rest) {
      this.addEventListener("loadend", () => {
        if (typeof url !== "string" || !isCartMutationUrl(url) || shouldIgnoreCartMutationHandling()) {
          return;
        }

        try {
          const cart = JSON.parse(this.responseText);
          enqueueCartMutation(cart);
        } catch {
          scheduleRefresh(0);
        }
      });
      return originalOpen.call(this, method, url, ...rest);
    };
  }

  function watchCartInteractions() {
    document.addEventListener(
      "submit",
      (event) => {
        const form = event.target;
        if (form instanceof HTMLFormElement && form.action.includes("/cart")) {
          scheduleRefresh(0);
        }
      },
      true,
    );

    document.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) {
          return;
        }

        if (
          target.closest(
            'a[href*="/cart/change"], cart-remove-button, [data-cart-remove], button[name="remove"], .cart-remove-button, .cart-item__remove, [data-index], .quantity__button',
          )
        ) {
          pauseBackupForUserAction();
          scheduleRefresh(300);
        }
      },
      true,
    );
  }

  let cartDomRefreshTimer = 0;

  function observeCartDom() {
    const observer = new MutationObserver((records) => {
      const onlyBackupTweaks = records.every((record) => {
        const target = record.target;
        if (!(target instanceof Element)) {
          return false;
        }
        return Boolean(
          target.closest?.(
            ".gk-backup-dress-pill, .gk-backup-dress-price-wrap, [data-gk-backup-pill], [data-gk-backup-price]",
          ),
        );
      });
      if (onlyBackupTweaks) {
        return;
      }

      window.clearTimeout(cartDomRefreshTimer);
      cartDomRefreshTimer = window.setTimeout(() => {
        void enhanceCartUi();
      }, 120);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  window.__gkDrobeEnhanceCartUi = enhanceCartUi;

  function guardCheckoutForLoneBackup(event) {
    const cart = window.__gkDrobeLastCart;
    const checkoutAlreadyBlocked = Boolean(
      document.querySelector(".gk-drobe-checkout-blocked, button[name='checkout'][disabled]"),
    );
    if (!cartHasLoneBackupDress(cart) && !checkoutAlreadyBlocked) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setCheckoutBlockedForLoneBackup(true);
    if (typeof window.__gkDrobeScheduleBackupPricing === "function") {
      window.__gkDrobeScheduleBackupPricing();
    }
    void fetchCart()
      .then((fresh) => {
        window.__gkDrobeLastCart = fresh;
        if (!cartHasLoneBackupDress(fresh)) {
          setCheckoutBlockedForLoneBackup(false);
        }
      })
      .catch(() => undefined);
  }

  function init() {
    watchCartRequests();
    watchCartInteractions();
    observeCartDom();
    document.addEventListener("submit", guardCheckoutForLoneBackup, true);
    document.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) {
          return;
        }
        if (
          target.closest(
            'button[name="checkout"], input[name="checkout"], .cart__checkout-button, [data-cart-checkout]',
          )
        ) {
          guardCheckoutForLoneBackup(event);
        }
      },
      true,
    );
    scheduleRefresh(0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();