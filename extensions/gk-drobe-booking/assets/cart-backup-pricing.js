(() => {
  if (window.__gkDrobeBackupPricingInit) {
    return;
  }
  window.__gkDrobeBackupPricingInit = true;

  const ROOT = window.Shopify?.routes?.root || "/";
  const PROXY_BASE = `${ROOT}apps/gk-drobe`;
  const MAIN_TIER = "main";
  const BACKUP_TIER = "backup";
  const TIER_PROP = "_gk_hire_tier";
  const GROUP_PROP = "_gk_hire_group";
  const TYPE_PROP = "Hire type";
  const MAIN_LABEL = "Main Hire";
  const BACKUP_LABEL = "Backup Dress · 80% OFF";
  const PAY_FRACTION = 0.2;
  const MIN_GROUP_FOR_BACKUP = 2;

  let syncing = false;
  let variantMapCache = null;
  let variantMapFetchedAt = 0;
  let pricingRunLock = false;
  let pricingScheduleTimer = 0;
  let pricingFollowUpTimer = 0;
  let pricingFollowUpsLeft = 0;
  const PRICING_DEBOUNCE_MS = 350;
  const PRICING_MUTATION_GAP_MS = 900;
  const MAX_PRICING_FOLLOW_UPS = 5;
  const PRIORITY_STORAGE_KEY = "gkDrobeCartBackupPricing";
  const IGNORE_MUTATION_MS = 3200;
  const RATE_LIMIT_PAUSE_MS = 90_000;
  let lastPricingMutationAt = 0;
  let pricingPausedUntil = 0;

  function isCartPage() {
    return /\/cart(\/|$|\?)/i.test(`${window.location.pathname}${window.location.search}`);
  }

  function setPricingMutating(active) {
    window.__gkDrobeBackupPricingMutating = Boolean(active);
  }

  function markIgnoreStorefrontCartHandlers(ms = IGNORE_MUTATION_MS) {
    const until = Date.now() + ms;
    window.__gkDrobeIgnoreCartMutationsUntil = until;
    window.__gkDrobeLastPricingMutationAt = Date.now();
    lastPricingMutationAt = Date.now();
  }

  function isRateLimited() {
    return Date.now() < pricingPausedUntil;
  }

  function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  async function postCartChange(payload, attempt = 0) {
    if (isRateLimited()) {
      throw new Error("Cart rate limit — wait a minute and refresh.");
    }
    markIgnoreStorefrontCartHandlers();
    setPricingMutating(true);
    const response = await fetch(`${ROOT}cart/change.js`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Gk-Drobe-Backup": "1",
      },
      credentials: "same-origin",
      body: JSON.stringify(payload),
    });
    if (response.status === 429) {
      pricingPausedUntil = Date.now() + RATE_LIMIT_PAUSE_MS;
      pricingFollowUpsLeft = 0;
      if (attempt < 1) {
        await sleep(4000);
        setPricingMutating(false);
        return postCartChange(payload, attempt + 1);
      }
      throw new Error("Please try again in a few minutes");
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const message =
        body?.description || body?.message || `cart change failed (${response.status})`;
      throw new Error(message);
    }
    const json = await response.json();
    window.setTimeout(() => setPricingMutating(false), IGNORE_MUTATION_MS);
    return json;
  }

  function normalizeProperties(properties) {
    if (!properties) {
      return {};
    }
    if (Array.isArray(properties)) {
      const normalized = {};
      properties.forEach((entry) => {
        if (entry?.name != null) {
          normalized[String(entry.name)] = entry.value == null ? "" : String(entry.value);
        }
      });
      return normalized;
    }
    return { ...properties };
  }

  function normalizeToken(value) {
    return String(value ?? "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isDamageProtectionOrLinkedAddon(itemOrProperties, productTitle) {
    const properties =
      itemOrProperties?.properties && typeof itemOrProperties.properties === "object"
        ? normalizeProperties(itemOrProperties.properties)
        : itemOrProperties ?? {};
    const title = String(
      productTitle ?? itemOrProperties?.product_title ?? itemOrProperties?.title ?? "",
    );
    if (/damage\s*protection/i.test(title)) {
      return true;
    }
    if (properties["For item"]) {
      return true;
    }
    if (properties._gk_linked_booking_id && !properties["Delivery Date"]) {
      return true;
    }
    return false;
  }

  function isGownHireLine(properties, productTitle) {
    if (properties._gk_clutch_upsell === "true") {
      return false;
    }
    if (isDamageProtectionOrLinkedAddon(properties, productTitle)) {
      return false;
    }
    const size = properties._Size ?? properties.Size;
    const duration = properties._Duration ?? properties.Duration;
    if (!size || !duration) {
      return false;
    }
    return Boolean(properties["Delivery Date"] && properties["Return Date"]);
  }

  function hirePeriodGroupKey(properties) {
    const delivery = normalizeToken(properties["Delivery Date"]);
    const returnDate = normalizeToken(properties["Return Date"]);
    const duration = normalizeToken(properties._Duration ?? properties.Duration);
    if (!delivery || !returnDate) {
      return null;
    }
    return `${delivery.toLowerCase()}|${returnDate.toLowerCase()}|${duration.toLowerCase()}`;
  }

  function allocateHireTierCounts(total) {
    if (total <= 0) {
      return { fullPriceCount: 0, backupCount: 0 };
    }
    return {
      fullPriceCount: Math.ceil(total / 2),
      backupCount: Math.floor(total / 2),
    };
  }

  function formatMoney(cents) {
    return new Intl.NumberFormat("en-AU", {
      style: "currency",
      currency: "AUD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cents / 100);
  }

  function itemLooksLikeBackupVariant(item) {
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

  function catalogPriceCents(item, variantMap) {
    const entry = variantMap?.variants?.[String(item.variant_id)];
    if (entry?.mainPriceCents) {
      return entry.mainPriceCents;
    }
    const original = item.original_price ?? item.price ?? 0;
    const charged = item.final_price ?? item.price ?? original;
    const looksLikeBackup = Boolean(entry?.isBackupVariant) || itemLooksLikeBackupVariant(item);
    if (looksLikeBackup) {
      const backupUnit = charged > 0 ? charged : original;
      return Math.round(backupUnit / PAY_FRACTION);
    }
    return original || charged;
  }

  async function fetchVariantMap(cartItems) {
    const ids = [
      ...new Set(
        (cartItems ?? [])
          .filter((item) =>
            isGownHireLine(
              normalizeProperties(item.properties),
              item.product_title || item.title || "",
            ),
          )
          .map((item) => String(item.variant_id))
          .filter(Boolean),
      ),
    ];
    const query = ids.length
      ? `variantIds=${encodeURIComponent(ids.join(","))}`
      : "variantIds=";

    const now = Date.now();
    if (variantMapCache && now - variantMapFetchedAt < 60_000) {
      const missing = ids.length
        ? ids.some((id) => {
            const entry = variantMapCache.variants?.[id];
            return !entry || (entry.isBackupVariant && !entry.mainVariantId);
          })
        : false;
      if (!missing) {
        return variantMapCache;
      }
    }

    const response = await fetch(`${PROXY_BASE}/api/backup-variant-map?${query}`, {
      credentials: "same-origin",
    });
    if (!response.ok) {
      return variantMapCache ?? { enabled: true, variants: {} };
    }
    const data = await response.json();
    const normalized = {
      enabled: data?.enabled !== false,
      variants: data?.variants ?? {},
    };
    variantMapCache = normalized;
    variantMapFetchedAt = now;
    return normalized;
  }

  function targetVariantId(item, tier, variantMap) {
    const entry = variantMap?.variants?.[String(item.variant_id)];
    if (!entry) {
      return null;
    }
    if (tier === BACKUP_TIER) {
      return entry.backupVariantId;
    }
    return entry.mainVariantId;
  }

  function findExcessBackupLine(cart, variantMap) {
    const groups = new Map();
    uniqueGownCartItems(cart.items ?? []).forEach((item) => {
      const groupKey = hirePeriodGroupKey(normalizeProperties(item.properties));
      if (!groupKey) {
        return;
      }
      const bucket = groups.get(groupKey) ?? [];
      bucket.push(item);
      groups.set(groupKey, bucket);
    });

    for (const groupItems of groups.values()) {
      const allowedBackup = Math.floor(groupItems.length / 2);
      const backupLines = groupItems
        .filter((item) => {
          const entry = variantMap?.variants?.[String(item.variant_id)];
          return Boolean(entry?.isBackupVariant) || itemLooksLikeBackupVariant(item);
        })
        .sort((a, b) => catalogPriceCents(b, variantMap) - catalogPriceCents(a, variantMap));
      if (backupLines.length > allowedBackup) {
        return backupLines[0];
      }
    }
    return null;
  }

  function uniqueGownCartItems(cartItems) {
    const keptByBookingId = new Map();
    const withoutBookingId = [];

    (cartItems ?? []).forEach((item) => {
      const properties = normalizeProperties(item.properties);
      if (!isGownHireLine(properties, item.product_title || item.title || "")) {
        return;
      }
      const bookingId = normalizeToken(properties._gk_booking_id);
      if (!bookingId) {
        withoutBookingId.push(item);
        return;
      }
      const existing = keptByBookingId.get(bookingId);
      if (!existing) {
        keptByBookingId.set(bookingId, item);
        return;
      }
      if (!itemLooksLikeBackupVariant(existing) && itemLooksLikeBackupVariant(item)) {
        keptByBookingId.set(bookingId, item);
      }
    });

    return [...keptByBookingId.values(), ...withoutBookingId];
  }

  function computeAssignments(cartItems, variantMap) {
    const lines = uniqueGownCartItems(cartItems).map((item) => ({
      key: item.key,
      variantId: String(item.variant_id),
      priceCents: catalogPriceCents(item, variantMap),
      productTitle: item.product_title || item.title || "",
      properties: normalizeProperties(item.properties),
    }));

    const eligible = lines.filter((line) =>
      isGownHireLine(line.properties, line.productTitle),
    );
    const byGroup = new Map();

    eligible.forEach((line) => {
      const groupKey = hirePeriodGroupKey(line.properties);
      if (!groupKey) {
        return;
      }
      const bucket = byGroup.get(groupKey) ?? [];
      bucket.push(line);
      byGroup.set(groupKey, bucket);
    });

    const assignments = [];

    for (const [groupKey, groupLines] of byGroup) {
      if (groupLines.length < MIN_GROUP_FOR_BACKUP) {
        continue;
      }
      const sorted = [...groupLines].sort((a, b) => b.priceCents - a.priceCents);
      const { fullPriceCount } = allocateHireTierCounts(sorted.length);

      sorted.forEach((line, index) => {
        const isBackup = index >= fullPriceCount;
        const tier = isBackup ? BACKUP_TIER : MAIN_TIER;
        const originalCents = line.priceCents;
        const chargedCents = isBackup ? Math.round(originalCents * PAY_FRACTION) : originalCents;

        const merged = {
          ...line.properties,
          [TIER_PROP]: tier,
          [GROUP_PROP]: groupKey,
          [TYPE_PROP]: tier === BACKUP_TIER ? BACKUP_LABEL : MAIN_LABEL,
        };

        delete merged["Backup discount"];
        delete merged[TIER_PROP];
        delete merged[GROUP_PROP];
        if (isBackup) {
          merged["Original hire price"] = formatMoney(originalCents);
        } else {
          delete merged["Original hire price"];
        }

        assignments.push({
          key: line.key,
          variantId: line.variantId,
          tier,
          targetVariantId: null,
          originalCents,
          chargedCents,
          discountCents: isBackup ? originalCents - chargedCents : 0,
          properties: merged,
        });
      });
    }

    const itemsByKey = new Map(
      (cartItems ?? []).map((item) => [item.key, item]),
    );

    for (const assignment of assignments) {
      const item = itemsByKey.get(assignment.key);
      if (!item) {
        continue;
      }
      assignment.targetVariantId = targetVariantId(item, assignment.tier, variantMap);
    }

    return assignments;
  }

  function planKeepsBackupLimit(plan, cart, variantMap) {
    const local = computeAssignments(cart.items ?? [], variantMap);
    const localBackup = local
      .filter((row) => row.tier === BACKUP_TIER)
      .map((row) => row.key)
      .sort();
    const planBackup = (plan ?? [])
      .filter((row) => row.tier === BACKUP_TIER)
      .map((row) => row.key)
      .sort();
    if (localBackup.length !== planBackup.length) {
      return false;
    }
    return localBackup.every((key, index) => key === planBackup[index]);
  }

  function propertiesNeedUpdate(current, next) {
    const keys = new Set([...Object.keys(current), ...Object.keys(next)]);
    for (const key of keys) {
      if (normalizeToken(current[key]) !== normalizeToken(next[key])) {
        return true;
      }
    }
    return false;
  }

  function cleanupSoloGownProperties(properties) {
    const next = { ...properties };
    delete next[TIER_PROP];
    delete next[GROUP_PROP];
    delete next[TYPE_PROP];
    delete next["Original hire price"];
    delete next["Backup discount"];
    return next;
  }

  function soloGownHasBackupArtifacts(properties) {
    const cleaned = cleanupSoloGownProperties(properties);
    return propertiesNeedUpdate(properties, cleaned);
  }

  async function changeLineProperties(key, quantity, properties) {
    return postCartChange({ id: key, quantity, properties });
  }

  function duplicateBookingLineKeys(cart) {
    const keptKeys = new Set(uniqueGownCartItems(cart.items ?? []).map((item) => item.key));
    return (cart.items ?? [])
      .filter((item) => {
        const props = normalizeProperties(item.properties);
        if (!isGownHireLine(props, item.product_title || item.title || "")) {
          return false;
        }
        const bookingId = normalizeToken(props._gk_booking_id);
        return Boolean(bookingId) && !keptKeys.has(item.key);
      })
      .map((item) => item.key);
  }

  async function swapLineVariant(item, targetVariantId, properties) {
    if (isRateLimited()) {
      throw new Error("Cart rate limit — wait a minute and refresh.");
    }
    markIgnoreStorefrontCartHandlers();
    setPricingMutating(true);
    const quantity = item.quantity ?? 1;
    const variantId = Number.parseInt(String(targetVariantId), 10);
    const bookingId = normalizeToken(
      properties?._gk_booking_id ?? normalizeProperties(item.properties)._gk_booking_id,
    );

    try {
      let cart = await refreshCartState(null);
      const existingTarget = (cart?.items ?? []).find((row) => {
        if (String(row.variant_id) !== String(variantId) || row.key === item.key) {
          return false;
        }
        const rowBookingId = normalizeToken(normalizeProperties(row.properties)._gk_booking_id);
        return Boolean(bookingId) && rowBookingId === bookingId;
      });

      if (!existingTarget) {
        const addResponse = await fetch(`${ROOT}cart/add.js`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gk-Drobe-Backup": "1",
          },
          credentials: "same-origin",
          body: JSON.stringify({
            items: [
              {
                id: variantId,
                quantity,
                properties,
              },
            ],
          }),
        });
        if (!addResponse.ok) {
          const body = await addResponse.json().catch(() => ({}));
          const message =
            body?.description || body?.message || `cart add failed (${addResponse.status})`;
          throw new Error(message);
        }
      }

      cart = await refreshCartState(cart);
      const oldStillThere = (cart?.items ?? []).some((row) => row.key === item.key);
      if (oldStillThere) {
        return await postCartChange({ id: item.key, quantity: 0 });
      }
      return cart;
    } finally {
      window.setTimeout(() => setPricingMutating(false), IGNORE_MUTATION_MS);
    }
  }

  async function fetchServerCartPlan(cart, variantMap) {
    if (variantMap?.enabled === false) {
      return [];
    }
    const lines = uniqueGownCartItems(cart.items ?? [])
      .map((item, index) => ({
        key: item.key,
        variantId: String(item.variant_id),
        quantity: Math.min(1, item.quantity ?? 1),
        priceCents: catalogPriceCents(item, variantMap),
        createdAt: index,
        productTitle: item.product_title || item.title || "",
        properties: normalizeProperties(item.properties),
      }));
    if (!lines.length) {
      return [];
    }
    try {
      const response = await fetch(`${PROXY_BASE}/api/backup-cart-plan`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines }),
      });
      if (!response.ok) {
        return null;
      }
      const plan = await response.json();
      return (plan.actions ?? []).map((action) => ({
        key: action.lineKey,
        tier: action.tier,
        targetVariantId: action.targetVariantId,
        properties: action.displayProperties ?? {},
      }));
    } catch {
      return null;
    }
  }

  async function syncBackupDressCartOnce(cart, variantMap) {
    if (syncing) {
      return { cart, changed: false };
    }

    const localAssignments = computeAssignments(cart.items ?? [], variantMap);
    const serverPlan = await fetchServerCartPlan(cart, variantMap);
    const assignments =
      serverPlan === null || !planKeepsBackupLimit(serverPlan, cart, variantMap)
        ? localAssignments
        : serverPlan;

    const itemsByKey = new Map(
      (cart.items ?? []).map((item) => [
        item.key,
        {
          properties: normalizeProperties(item.properties),
          quantity: item.quantity ?? 1,
          variantId: String(item.variant_id),
          raw: item,
        },
      ]),
    );

    const assignedKeys = new Set(assignments.map((row) => row.key));
    let changed = false;
    syncing = true;
    try {
      const duplicateKeys = duplicateBookingLineKeys(cart);
      if (duplicateKeys.length) {
        cart = await postCartChange({ id: duplicateKeys[0], quantity: 0 });
        return { cart, changed: true };
      }

      for (const assignment of assignments) {
        const current = itemsByKey.get(assignment.key);
        if (!current) {
          continue;
        }

        const needsVariantSwap =
          assignment.targetVariantId &&
          String(assignment.targetVariantId) !== current.variantId;
        const needsProps = propertiesNeedUpdate(
          current.properties,
          assignment.properties,
        );

        if (!needsVariantSwap && !needsProps) {
          continue;
        }

        if (needsVariantSwap) {
          cart = await swapLineVariant(
            current.raw,
            assignment.targetVariantId,
            assignment.properties,
          );
        } else {
          cart = await changeLineProperties(
            assignment.key,
            current.quantity,
            assignment.properties,
          );
        }
        return { cart, changed: true };
      }

      const excessBackup = findExcessBackupLine(cart, variantMap);
      if (excessBackup) {
        const entry = variantMap?.variants?.[String(excessBackup.variant_id)];
        const mainVariantId = entry?.mainVariantId ?? null;
        if (mainVariantId && String(mainVariantId) !== String(excessBackup.variant_id)) {
          cart = await swapLineVariant(
            excessBackup,
            mainVariantId,
            cleanupSoloGownProperties(normalizeProperties(excessBackup.properties)),
          );
          return { cart, changed: true };
        }
      }

      for (const item of cart.items ?? []) {
        if (assignedKeys.has(item.key)) {
          continue;
        }
        const props = normalizeProperties(item.properties);
        if (!isGownHireLine(props, item.product_title || item.title || "")) {
          continue;
        }

        const current = itemsByKey.get(item.key);
        if (!current) {
          continue;
        }

        const cleaned = cleanupSoloGownProperties(props);
        const entry = variantMap?.variants?.[String(item.variant_id)];
        const onBackupVariant =
          Boolean(entry?.isBackupVariant) || itemLooksLikeBackupVariant(item);
        const mainVariantId = entry?.mainVariantId ?? null;
        if (!onBackupVariant && !soloGownHasBackupArtifacts(props)) {
          continue;
        }

        if (onBackupVariant) {
          if (!mainVariantId || String(mainVariantId) === String(item.variant_id)) {
            continue;
          }
          cart = await swapLineVariant(item, mainVariantId, cleaned);
        } else {
          cart = await changeLineProperties(item.key, item.quantity ?? 1, cleaned);
        }
        return { cart, changed: true };
      }
    } finally {
      syncing = false;
    }

    return { cart, changed };
  }

  async function syncBackupDressCart(cart, variantMap) {
    let currentCart = cart;
    let currentMap = variantMap;
    let changed = false;

    for (let step = 0; step < 10; step += 1) {
      const result = await syncBackupDressCartOnce(currentCart, currentMap);
      currentCart = result.cart;
      if (!result.changed) {
        break;
      }
      changed = true;
      currentCart = await refreshCartState(currentCart);
      currentMap = await fetchVariantMap(currentCart.items ?? []);
      enhanceBackupDressUi(currentCart, currentMap);
    }

    return { cart: currentCart, variantMap: currentMap, changed };
  }

  function rowMatchesCartItem(row, item) {
    if (!row || !item) {
      return false;
    }
    const text = String(row.textContent || "");
    const title = String(item.product_title || item.title || "");
    if (title && !text.includes(title)) {
      return false;
    }
    if (isDamageProtectionOrLinkedAddon(item)) {
      return /damage\s*protection/i.test(text) || text.includes("For item");
    }
    return !/damage\s*protection/i.test(text);
  }

  function findCartRow(item, index) {
    const selectors = [
      `[data-cart-item-key="${item.key}"]`,
      `[data-key="${item.key}"]`,
      `[data-cart-item="${index + 1}"]`,
      `[data-line="${index + 1}"]`,
      `#CartItem-${index + 1}`,
    ];
    for (const selector of selectors) {
      const node = document.querySelector(selector);
      const row =
        node?.closest?.(
          ".cart-item, .cart__item, cart-items-component cart-item, tbody tr",
        ) ?? node;
      if (row && rowMatchesCartItem(row, item)) {
        return row;
      }
    }
    const rows = [
      ...document.querySelectorAll(
        ".cart-item, .cart__item, cart-items-component cart-item, tbody tr",
      ),
    ];
    return rows.find((row) => rowMatchesCartItem(row, item)) ?? null;
  }

  function findPillHost(row) {
    const name =
      row.querySelector(
        ".cart-item__name, .cart-item__details > a, .cart-item__details > h2, .cart-item__details > h3",
      ) ?? row.querySelector(".cart-item__details");
    return name?.parentElement ?? name ?? row;
  }

  function findTotalsHost(row) {
    return (
      row.querySelector(".cart-item__totals, .cart-items__totals, td:last-child") ??
      row
    );
  }

  function hideStrayPricesInDetails(row) {
    const details = row.querySelector(".cart-item__details, .cart-item__info");
    if (!details) {
      return;
    }
    details.querySelectorAll(".price, .product-option").forEach((node) => {
      if (node.closest(".gk-backup-dress-price-wrap")) {
        return;
      }
      node.classList.add("gk-backup-dress-price--hidden");
    });
  }

  function pricingIsLive(assignment, item, variantMap) {
    if (assignment.tier !== BACKUP_TIER) {
      return true;
    }
    const mapEntry = variantMap?.variants?.[String(item.variant_id)];
    if (mapEntry?.isBackupVariant) {
      return true;
    }
    return (
      assignment.targetVariantId &&
      String(assignment.targetVariantId) === String(item.variant_id)
    );
  }

  function clearBackupUiArtifacts() {
    document
      .querySelectorAll(".gk-backup-dress-subtotal-note, .gk-backup-dress-setup-note")
      .forEach((node) => node.remove());
  }

  function clearRowBackupDressUi(row) {
    if (!row) {
      return;
    }
    row.classList.remove("gk-backup-dress-row");
    delete row.dataset.gkHireTier;
    row.querySelector(".gk-backup-dress-pill")?.remove();
    row.querySelector(".gk-backup-dress-price-wrap")?.remove();
    row.querySelectorAll(".gk-backup-dress-price--hidden").forEach((node) => {
      node.classList.remove("gk-backup-dress-price--hidden");
    });
  }

  function patchIntendedBackupPrice(row, assignment) {
    if (!row || !assignment) {
      return;
    }
    const chargedText = formatMoney(assignment.chargedCents);
    const originalText = formatMoney(assignment.originalCents);
    const hosts = [
      ...row.querySelectorAll(
        ".cart-item__totals .price, .cart-item__price-wrapper .price, td:last-child .price, .price",
      ),
    ].filter((node) => !node.closest(".gk-backup-dress-price-wrap"));

    hosts.forEach((node) => {
      if (assignment.tier === BACKUP_TIER) {
        node.innerHTML = `<s class="gk-backup-dress-original-price">${originalText}</s> <span class="gk-backup-dress-charged-price">${chargedText}</span>`;
      } else if (!/\$/.test(node.textContent || "")) {
        node.textContent = chargedText;
      }
    });
  }

  function intendedSubtotalCents(cart, assignments) {
    const byKey = new Map((assignments ?? []).map((row) => [row.key, row]));
    return (cart.items ?? []).reduce((sum, item) => {
      const assignment = byKey.get(item.key);
      const quantity = item.quantity ?? 1;
      if (assignment) {
        return sum + assignment.chargedCents * quantity;
      }
      return sum + (item.final_line_price ?? item.line_price ?? (item.final_price ?? 0) * quantity);
    }, 0);
  }

  function patchThemeSubtotals(cart, assignments) {
    if (!cart) {
      return;
    }
    const intendedCents = assignments?.length
      ? intendedSubtotalCents(cart, assignments)
      : cart.items_subtotal_price ?? 0;
    const liveMatchesIntent =
      !assignments?.length || intendedCents === (cart.items_subtotal_price ?? intendedCents);
    const subtotalCents = liveMatchesIntent
      ? cart.items_subtotal_price ?? intendedCents
      : intendedCents;
    const totalCents = liveMatchesIntent
      ? cart.total_price ?? subtotalCents
      : intendedCents;
    const subtotalText = formatMoney(subtotalCents);
    const totalText = formatMoney(totalCents);

    const subtotalSelectors = [
      ".totals__subtotal-value",
      ".cart__subtotal .price",
      "[data-cart-subtotal]",
      "#main-cart-footer .totals .product-option",
    ];
    subtotalSelectors.forEach((selector) => {
      document.querySelectorAll(selector).forEach((node) => {
        node.textContent = subtotalText;
      });
    });

    document.querySelectorAll(".totals__total-value, .cart__total .price").forEach((node) => {
      node.textContent = totalText;
    });
  }

  function setCartPricingBusy(active) {
    document.documentElement.classList.toggle("gk-backup-pricing-busy", Boolean(active));
  }

  function consumePriorityPricingRun() {
    try {
      if (!sessionStorage.getItem(PRIORITY_STORAGE_KEY)) {
        return false;
      }
      sessionStorage.removeItem(PRIORITY_STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  function enhanceBackupDressUi(cart, variantMap) {
    clearBackupUiArtifacts();
    document.querySelectorAll(".gk-backup-dress-pill, .gk-backup-dress-price-wrap").forEach((node) => {
      node.remove();
    });
    const assignmentRows = computeAssignments(cart.items ?? [], variantMap);
    const assignments = new Map(assignmentRows.map((row) => [row.key, row]));
    window.__gkDrobeIntendedHireTiers = new Map(
      assignmentRows.map((row) => [row.key, row.tier]),
    );

    (cart.items ?? []).forEach((item, index) => {
      const assignment = assignments.get(item.key);
      const row = findCartRow(item, index);
      if (!row) {
        return;
      }
      row.classList.remove("gk-backup-dress-row");
      delete row.dataset.gkHireTier;
      if (!assignment) {
        return;
      }
      row.classList.add("gk-backup-dress-row");
      row.dataset.gkHireTier = assignment.tier;
      patchIntendedBackupPrice(row, assignment);
    });

    patchThemeSubtotals(cart, assignmentRows);

    if (typeof window.__gkDrobeEnhanceCartUi === "function") {
      window.__gkDrobeEnhanceCartUi();
    }
  }

  async function refreshCartState(cart) {
    try {
      const response = await fetch(`${ROOT}cart.js`, { credentials: "same-origin" });
      if (response.ok) {
        return response.json();
      }
    } catch {
      /* ignore */
    }
    return cart;
  }

  async function revertAllBackupPricing(cart, variantMap) {
    if (syncing) {
      return { cart, changed: false };
    }
    syncing = true;
    let changed = false;
    try {
      const itemsByKey = new Map(
        (cart.items ?? []).map((item) => [
          item.key,
          {
            properties: normalizeProperties(item.properties),
            quantity: item.quantity ?? 1,
            variantId: String(item.variant_id),
            raw: item,
          },
        ]),
      );

      for (const item of cart.items ?? []) {
        const props = normalizeProperties(item.properties);
        if (
          !isGownHireLine(props, item.product_title || item.title || "") &&
          !props[TYPE_PROP]
        ) {
          continue;
        }
        const current = itemsByKey.get(item.key);
        if (!current) {
          continue;
        }
        const cleaned = cleanupSoloGownProperties(props);
        const entry = variantMap?.variants?.[String(item.variant_id)];
        const onBackupVariant =
          Boolean(entry?.isBackupVariant) || itemLooksLikeBackupVariant(item);
        const mainVariantId = entry?.mainVariantId ?? null;
        if (!onBackupVariant && !soloGownHasBackupArtifacts(props)) {
          continue;
        }
        if (onBackupVariant && (!mainVariantId || String(mainVariantId) === String(item.variant_id))) {
          continue;
        }
        changed = true;
        if (onBackupVariant) {
          cart = await swapLineVariant(item, mainVariantId, cleaned);
        } else {
          cart = await changeLineProperties(item.key, item.quantity ?? 1, cleaned);
        }
        return { cart, changed: true };
      }
    } finally {
      syncing = false;
    }
    return { cart, changed };
  }

  function schedulePricingFollowUp() {
    if (pricingFollowUpsLeft <= 0) {
      return;
    }
    window.clearTimeout(pricingFollowUpTimer);
    pricingFollowUpTimer = window.setTimeout(() => {
      pricingFollowUpsLeft -= 1;
      void executeBackupPricingRun({ uiOnly: false, fromFollowUp: true });
    }, PRICING_MUTATION_GAP_MS);
  }

  function pauseBackupPricing(ms = 180_000) {
    window.__gkDrobePauseBackupPricingUntil = Date.now() + ms;
    pricingFollowUpsLeft = 0;
    window.clearTimeout(pricingScheduleTimer);
    window.clearTimeout(pricingFollowUpTimer);
  }

  function isBackupPricingPaused() {
    return Date.now() < (window.__gkDrobePauseBackupPricingUntil || 0);
  }

  function scheduleBackupPricingRun(delay = PRICING_DEBOUNCE_MS, priority = false) {
    if (!isCartPage()) {
      return;
    }
    if (isRateLimited()) {
      return;
    }
    const pauseWait = isBackupPricingPaused()
      ? Math.max(0, (window.__gkDrobePauseBackupPricingUntil || 0) - Date.now() + 50)
      : 0;
    window.clearTimeout(pricingScheduleTimer);
    pricingScheduleTimer = window.setTimeout(() => {
      void executeBackupPricingRun({ uiOnly: false, priority });
    }, Math.max(delay, pauseWait));
  }

  async function executeBackupPricingRun(options = {}) {
    if (!isCartPage() && !options.cart) {
      if (!options.uiOnly) {
        return null;
      }
    }
    if ((isRateLimited() || isBackupPricingPaused()) && !options.uiOnly) {
      if (options.cart || isCartPage()) {
        enhanceBackupDressUi(
          options.cart ?? null,
          variantMapCache ?? { enabled: true, variants: {} },
        );
      }
      return null;
    }
    if (pricingRunLock || window.__gkDrobeBackupPricingMutating) {
      if (!options.uiOnly) {
        scheduleBackupPricingRun(PRICING_DEBOUNCE_MS);
      }
      return null;
    }

    const sinceMutation = Date.now() - lastPricingMutationAt;
    if (
      !options.uiOnly &&
      !options.fromFollowUp &&
      !options.priority &&
      sinceMutation < PRICING_MUTATION_GAP_MS
    ) {
      scheduleBackupPricingRun(PRICING_MUTATION_GAP_MS - sinceMutation);
      return null;
    }

    pricingRunLock = true;
    if (!options.uiOnly) {
      setCartPricingBusy(true);
    }
    let cart = options.cart;
    try {
    if (!cart) {
        const response = await fetch(`${ROOT}cart.js`, { credentials: "same-origin" });
        if (!response.ok) {
          return null;
        }
        cart = await response.json();
      }

      let variantMap = await fetchVariantMap(cart.items ?? []);
      let synced = cart;
      const discountOn = variantMap.enabled !== false;
      let didChange = false;

      enhanceBackupDressUi(synced, variantMap);

      if (!options.uiOnly && discountOn && (cart.items ?? []).length > 0) {
        const syncResult = await syncBackupDressCart(synced, variantMap);
        synced = syncResult.cart;
        variantMap = syncResult.variantMap ?? variantMap;
        didChange = syncResult.changed;
      }

      if (!options.uiOnly && didChange) {
        variantMapCache = null;
        synced = await refreshCartState(synced);
        variantMap = await fetchVariantMap(synced.items ?? []);
        if (typeof window.__gkDrobeRefreshCartAfterBackupPricing === "function") {
          await window.__gkDrobeRefreshCartAfterBackupPricing(synced);
          synced = await refreshCartState(synced);
          variantMap = await fetchVariantMap(synced.items ?? []);
        }
        pricingFollowUpsLeft = MAX_PRICING_FOLLOW_UPS;
        schedulePricingFollowUp();
        if (options.priority || options.fromFollowUp) {
          scheduleBackupPricingRun(PRICING_DEBOUNCE_MS, true);
        }
      } else if (options.fromFollowUp) {
        pricingFollowUpsLeft = 0;
      }

      enhanceBackupDressUi(synced, variantMap);
      return synced;
    } catch (error) {
      console.warn("[gk backup pricing]", error);
      enhanceBackupDressUi(cart, variantMapCache ?? { enabled: true, variants: {} });
      return cart ?? null;
    } finally {
      pricingRunLock = false;
      setCartPricingBusy(false);
    }
  }

  window.__gkRunBackupDressPricing = executeBackupPricingRun;
  window.__gkDrobeScheduleBackupPricing = () => scheduleBackupPricingRun(PRICING_DEBOUNCE_MS);
  window.__gkDrobePauseBackupPricing = pauseBackupPricing;

  function bootBackupPricingOnCart() {
    if (!isCartPage()) {
      return;
    }
    const priority = consumePriorityPricingRun();
    if (priority) {
      void executeBackupPricingRun({ priority: true });
      return;
    }
    void executeBackupPricingRun({ priority: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootBackupPricingOnCart);
  } else {
    bootBackupPricingOnCart();
  }
})();