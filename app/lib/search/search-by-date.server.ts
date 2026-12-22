import {
  addDays,
  computeReturnDate,
  formatDateIso,
  type HireDurationDays,
  toDateOnly,
} from "../booking/availability";
import { meetsDeliveryLeadTime } from "../booking/buffer";
import prisma from "../../db.server";
import {
  evaluateProductAvailability,
  loadShopAvailabilityData,
  parseHireDuration,
  parseIsoDate,
} from "../booking/availability.server";
import {
  isCustomerFacingHireVariant,
  normalizeSelectedOption,
} from "../booking/backup-dress-variant.logic";
import type { SearchConfig } from "../shop-config";
import {
  classifySearchCategories,
  classifySearchOccasions,
} from "./search-filters";

export type SearchByDateParams = {
  shop: string;
  eventDate: string;
  /** Preferred size from the landing form — used to pre-select the sidebar filter. */
  size?: string | null;
  durationDays: HireDurationDays;
  deliveryMethod?: "post" | "pickup";
  collectionHandle: string;
  today?: Date;
};

export type SearchProductResult = {
  id: string;
  title: string;
  handle: string;
  vendor: string;
  productType: string | null;
  imageUrl: string | null;
  priceFrom: string;
  availableVariantId: string;
  /** Primary size (preferred match, else first available). */
  availableSize: string;
  /** All sizes available for this event date. */
  availableSizes: string[];
  colour: string | null;
  /** Distinct colours across available variants (for filters). */
  colours: string[];
  tags: string[];
  collections: string[];
  categories: string[];
  occasions: string[];
  createdAt: string | null;
};

export type SearchByDateResult = {
  eventDate: string;
  deliveryDate: string;
  returnDate: string;
  durationDays: number;
  size: string;
  /** Unique sizes across all matching products (for sidebar). */
  availableSizes: string[];
  products: SearchProductResult[];
  total: number;
};

type ShopifyProductNode = {
  id: string;
  title: string;
  handle: string;
  vendor: string;
  productType: string | null;
  tags?: string[] | null;
  createdAt?: string | null;
  collections?: { nodes?: Array<{ handle?: string | null } | null> | null } | null;
  featuredImage: { url: string } | null;
  options: Array<{ name: string; values: string[] }>;
  colorPatternMetafield?: ColorPatternMetafieldNode | null;
  variants: {
    nodes: Array<{
      id: string;
      title: string;
      availableForSale: boolean;
      price: string;
      selectedOptions: Array<{ name: string; value: string }>;
    }>;
  };
};

type ShopifyVariantNode = ShopifyProductNode["variants"]["nodes"][number];

type ColorPatternMetafieldNode = {
  type?: string;
  jsonValue?: unknown;
  value?: string | null;
  references?: {
    nodes?: Array<{
      displayName?: string | null;
      fields?: Array<{ key: string; value?: string | null }>;
    } | null> | null;
  } | null;
};

function deliveryDateFromEventDate(eventDate: Date): Date {
  return addDays(toDateOnly(eventDate), -1);
}

function normalizeSizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Match storefront search size with variant Size option (e.g. AU 6 ↔ 6, M ↔ m). */
export function isAllSizesSearch(size: string | null | undefined): boolean {
  const token = size?.trim().toLowerCase();
  return (
    !token ||
    token === "all" ||
    token === "__all__" ||
    token === "all sizes"
  );
}

export function sizesMatch(preferred: string, variantSize: string): boolean {
  const a = normalizeSizeToken(preferred);
  const b = normalizeSizeToken(variantSize);
  if (!a || !b) {
    return false;
  }
  if (a === b) {
    return true;
  }
  const stripAu = (token: string) => token.replace(/^au\s*/, "");
  if (stripAu(a) === stripAu(b)) {
    return true;
  }
  if (stripAu(a) === b || a === stripAu(b)) {
    return true;
  }
  return false;
}

export function resolveSearchPreferredSize<T>(
  preferredSize: string,
  availableBySize: Map<string, T>,
): T | null {
  const preferred = preferredSize.trim();
  if (!preferred) {
    return null;
  }
  for (const [size, entry] of availableBySize) {
    if (sizesMatch(preferred, size)) {
      return entry;
    }
  }
  return null;
}

function extractVariantDurationDays(variant: ShopifyVariantNode): number | null {
  const option = variant.selectedOptions.find((entry) =>
    /duration/i.test(entry.name),
  );
  if (!option?.value?.trim()) {
    return null;
  }
  const parsed = parseHireDuration(option.value.trim());
  return parsed ?? null;
}

function variantMatchesDuration(
  variant: ShopifyVariantNode,
  durationDays: HireDurationDays,
): boolean {
  const variantDays = extractVariantDurationDays(variant);
  if (variantDays == null) {
    return true;
  }
  return variantDays === durationDays;
}

const SEARCH_PRODUCT_NODES_QUERY = `#graphql
  query SearchRentalProductsByIds($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Product {
        id
        title
        handle
        vendor
        productType
        tags
        createdAt
        collections(first: 30) {
          nodes {
            handle
          }
        }
        featuredImage {
          url
        }
        options {
          name
          values
        }
        colorPatternMetafield: metafield(namespace: "shopify", key: "color-pattern") {
          type
          jsonValue
          value
        }
        variants(first: 100) {
          nodes {
            id
            title
            availableForSale
            price
            selectedOptions {
              name
              value
            }
          }
        }
      }
    }
  }
`;

const COLLECTION_PRODUCT_IDS_QUERY = `#graphql
  query SearchCollectionProductIds($handle: String!) {
    collection(handle: $handle) {
      products(first: 250) {
        nodes {
          id
        }
      }
    }
  }
`;

async function fetchCollectionProductIds(
  admin: { graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response> },
  handle: string,
): Promise<Set<string>> {
  const response = await admin.graphql(COLLECTION_PRODUCT_IDS_QUERY, {
    variables: { handle },
  });
  const payload = await response.json();
  const nodes = payload.data?.collection?.products?.nodes ?? [];
  return new Set(
    nodes.map((row: { id: string }) => extractNumericId(row.id)),
  );
}

async function fetchShopifyProductsByIds(
  admin: { graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response> },
  productIds: string[],
): Promise<ShopifyProductNode[]> {
  const products: ShopifyProductNode[] = [];
  const chunkSize = 50;

  for (let index = 0; index < productIds.length; index += chunkSize) {
    const chunk = productIds.slice(index, index + chunkSize);
    const gids = chunk.map((id) => `gid://shopify/Product/${id}`);
    const response = await admin.graphql(SEARCH_PRODUCT_NODES_QUERY, {
      variables: { ids: gids },
    });
    const payload = await response.json();
    const nodes = payload.data?.nodes ?? [];

    for (const node of nodes) {
      if (node?.id && node?.variants) {
        products.push(node as ShopifyProductNode);
      }
    }
  }

  return products;
}

async function loadRentalEnabledProductIds(shop: string): Promise<Set<string>> {
  const rows = await prisma.rentalProduct.findMany({
    where: {
      shop,
      removedAt: null,
      rentalEnabled: true,
    },
    select: { shopifyProductId: true },
  });
  return new Set(
    rows.map((row) => extractNumericId(String(row.shopifyProductId))),
  );
}

async function loadInventoryQuantityByVariant(
  shop: string,
): Promise<Map<string, number>> {
  const rows = await prisma.rentalProductVariant.findMany({
    where: {
      shop,
      rentalProduct: {
        removedAt: null,
        rentalEnabled: true,
      },
    },
    select: {
      shopifyVariantId: true,
      inventoryQuantity: true,
      rentalProduct: { select: { shopifyProductId: true } },
    },
  });

  const map = new Map<string, number>();
  for (const row of rows) {
    const productId = row.rentalProduct.shopifyProductId;
    const qty = row.inventoryQuantity;
    const capacity = qty != null && qty > 0 ? qty : 1;
    map.set(`${productId}:${row.shopifyVariantId}`, capacity);
  }
  return map;
}

function extractVariantSize(
  variant: ShopifyProductNode["variants"]["nodes"][number],
): string | null {
  const option = variant.selectedOptions.find((entry) => /size/i.test(entry.name));
  const value = option?.value?.trim();
  return value || null;
}

function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  );
}

function isColourOptionName(name: string): boolean {
  return /^colou?rs?$/i.test(name.trim());
}

/** Prefer the matched variant's Color/Colour option; fall back to product option values. */
export function extractProductColour(
  product: Pick<ShopifyProductNode, "options">,
  variant: Pick<ShopifyVariantNode, "selectedOptions">,
): string | null {
  const fromVariant = variant.selectedOptions.find((option) =>
    isColourOptionName(option.name),
  );
  if (fromVariant?.value?.trim()) {
    return fromVariant.value.trim();
  }

  const colourOption = product.options.find((option) =>
    isColourOptionName(option.name),
  );
  const values = (colourOption?.values ?? [])
    .map((value) => value.trim())
    .filter(Boolean);
  if (values.length === 1) {
    return values[0];
  }

  return null;
}

/** All values on a Color/Colour product option (when the product is not sized by colour). */
export function extractProductOptionColours(
  product: Pick<ShopifyProductNode, "options">,
): string[] {
  const colourOption = product.options.find((option) =>
    isColourOptionName(option.name),
  );
  return (colourOption?.values ?? [])
    .map((value) => value.trim())
    .filter(Boolean);
}

type ColorPatternMetaobjectNode = {
  displayName?: string | null;
  fields?: Array<{ key: string; value?: string | null }>;
};

export function isShopifyGid(value: string): boolean {
  return /^gid:\/\/shopify\//i.test(value.trim());
}

function readMetaobjectColourLabel(node: ColorPatternMetaobjectNode | null): string | null {
  if (!node || typeof node !== "object") return null;
  const fields = node.fields ?? [];
  for (const key of ["label", "name", "color_taxonomy_value", "base_color", "colour", "color"]) {
    const match = fields.find((field) => field.key === key);
    const raw = match?.value?.trim();
    if (!raw || isShopifyGid(raw)) continue;
    if (raw.startsWith("{")) {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const nested = parsed.label ?? parsed.name;
        if (typeof nested === "string" && nested.trim() && !isShopifyGid(nested)) {
          return nested.trim();
        }
      } catch {
        // ignore
      }
    }
    if (!/^#[\da-f]{3,8}$/i.test(raw)) {
      return raw;
    }
  }
  const display = node.displayName?.trim();
  return display && !isShopifyGid(display) ? display : null;
}

const COLOR_METAOBJECT_NODES_QUERY = `#graphql
  query ColorMetaobjectLabels($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Metaobject {
        id
        displayName
        fields {
          key
          value
        }
      }
    }
  }
`;

function collectColorPatternGids(
  metafield: ColorPatternMetafieldNode | null | undefined,
): string[] {
  if (!metafield) return [];
  const gids: string[] = [];
  const fromArray = (entries: unknown[]) => {
    for (const entry of entries) {
      if (typeof entry === "string" && isShopifyGid(entry)) {
        gids.push(entry.trim());
      }
    }
  };
  if (Array.isArray(metafield.jsonValue)) {
    fromArray(metafield.jsonValue);
  }
  if (metafield.value?.trim()) {
    try {
      const parsed = JSON.parse(metafield.value) as unknown;
      if (Array.isArray(parsed)) {
        fromArray(parsed);
      }
    } catch {
      if (isShopifyGid(metafield.value)) {
        gids.push(metafield.value.trim());
      }
    }
  }
  return gids;
}

async function loadColorMetaobjectLabelMap(
  admin: { graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response> },
  products: ShopifyProductNode[],
): Promise<Map<string, string>> {
  const ids = [
    ...new Set(
      products.flatMap((product) =>
        collectColorPatternGids(product.colorPatternMetafield),
      ),
    ),
  ];
  const map = new Map<string, string>();
  if (ids.length === 0) return map;

  try {
    const chunkSize = 50;
    for (let index = 0; index < ids.length; index += chunkSize) {
      const chunk = ids.slice(index, index + chunkSize);
      const response = await admin.graphql(COLOR_METAOBJECT_NODES_QUERY, {
        variables: { ids: chunk },
      });
      const payload = await response.json();
      if (payload.errors?.length) {
        console.warn(
          "[search-by-date] colour metaobject lookup skipped:",
          payload.errors.map((e: { message?: string }) => e.message).join("; "),
        );
        break;
      }
      const nodes = payload.data?.nodes ?? [];
      for (const node of nodes) {
        if (!node?.id) continue;
        const label = readMetaobjectColourLabel(node as ColorPatternMetaobjectNode);
        if (label) {
          map.set(String(node.id), label);
        }
      }
    }
  } catch (error) {
    console.warn("[search-by-date] colour metaobject lookup failed:", error);
  }
  return map;
}

/** Shopify standard category metafield: shopify.color-pattern (taxonomy colours). */
function resolveColourToken(
  raw: string,
  gidLabelMap?: Map<string, string>,
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isShopifyGid(trimmed)) {
    return gidLabelMap?.get(trimmed) ?? null;
  }
  return trimmed;
}

export function extractColoursFromColorPatternMetafield(
  metafield: ColorPatternMetafieldNode | null | undefined,
  gidLabelMap?: Map<string, string>,
): string[] {
  if (!metafield) return [];

  const fromReferences = (metafield.references?.nodes ?? [])
    .map((node) => readMetaobjectColourLabel(node))
    .filter((value): value is string => Boolean(value?.trim()));

  if (fromReferences.length > 0) {
    return [...new Set(fromReferences)];
  }

  const json = metafield.jsonValue;
  if (Array.isArray(json)) {
    const labels = json
      .map((entry) => {
        if (typeof entry === "string") {
          return resolveColourToken(entry, gidLabelMap);
        }
        if (entry && typeof entry === "object") {
          const row = entry as Record<string, unknown>;
          const label = String(row.label ?? row.name ?? row.colour ?? "").trim();
          if (label) return resolveColourToken(label, gidLabelMap);
          const color = String(row.color ?? "").trim();
          if (color && !/^#[\da-f]{3,8}$/i.test(color)) {
            return resolveColourToken(color, gidLabelMap);
          }
        }
        return null;
      })
      .filter((value): value is string => Boolean(value?.trim()));
    if (labels.length > 0) return [...new Set(labels)];
  }

  if (typeof json === "string" && json.trim()) {
    const resolved = resolveColourToken(json, gidLabelMap);
    return resolved ? [resolved] : [];
  }

  if (metafield.value?.trim()) {
    try {
      const parsed = JSON.parse(metafield.value) as unknown;
      if (Array.isArray(parsed)) {
        return extractColoursFromColorPatternMetafield(
          {
            ...metafield,
            jsonValue: parsed,
            references: null,
          },
          gidLabelMap,
        );
      }
    } catch {
      const resolved = resolveColourToken(metafield.value, gidLabelMap);
      if (resolved) return [resolved];
    }
  }

  return [];
}

export function mergeProductColours(input: {
  product: Pick<ShopifyProductNode, "options" | "colorPatternMetafield">;
  variantColours: string[];
  gidLabelMap?: Map<string, string>;
}): string[] {
  const meta = extractColoursFromColorPatternMetafield(
    input.product.colorPatternMetafield,
    input.gidLabelMap,
  );
  const options = extractProductOptionColours(input.product)
    .map((value) => resolveColourToken(value, input.gidLabelMap))
    .filter((value): value is string => Boolean(value));
  const variants = input.variantColours
    .map((value) => resolveColourToken(value, input.gidLabelMap))
    .filter((value): value is string => Boolean(value));
  return [...new Set([...variants, ...meta, ...options])].sort((a, b) =>
    a.localeCompare(b),
  );
}

function formatMoney(amount: string): string {
  const value = Number.parseFloat(amount);
  if (Number.isNaN(value)) {
    return amount;
  }
  return `$${value.toFixed(2)}`;
}

function extractNumericId(gid: string): string {
  const match = gid.match(/\/(\d+)$/);
  return match ? match[1] : gid;
}

export async function searchProductsByDate(
  admin: { graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response> },
  params: SearchByDateParams,
): Promise<SearchByDateResult> {
  const eventDate = parseIsoDate(params.eventDate);
  if (!eventDate) {
    throw new Error("Invalid event date");
  }

  const deliveryDate = deliveryDateFromEventDate(eventDate);
  const returnDate = computeReturnDate(deliveryDate, params.durationDays);
  const today = params.today ?? new Date();
  const deliveryMethod = params.deliveryMethod ?? "post";

  const availabilityData = await loadShopAvailabilityData(params.shop);

  if (
    !meetsDeliveryLeadTime(
      deliveryDate,
      deliveryMethod,
      availabilityData.bufferConfig,
      today,
      availabilityData.holidays,
    )
  ) {
    return {
      eventDate: formatDateIso(eventDate),
      deliveryDate: formatDateIso(deliveryDate),
      returnDate: formatDateIso(returnDate),
      durationDays: params.durationDays,
      size: params.size?.trim() || "",
      availableSizes: [],
      products: [],
      total: 0,
    };
  }

  const [rentalProductIds, inventoryByVariant] = await Promise.all([
    loadRentalEnabledProductIds(params.shop),
    loadInventoryQuantityByVariant(params.shop),
  ]);

  let productIds = [...rentalProductIds];
  const collectionHandle = params.collectionHandle?.trim();
  if (collectionHandle && collectionHandle !== "all") {
    const inCollection = await fetchCollectionProductIds(admin, collectionHandle);
    productIds = productIds.filter((id) => inCollection.has(id));
  }

  if (productIds.length === 0) {
    return {
      eventDate: formatDateIso(eventDate),
      deliveryDate: formatDateIso(deliveryDate),
      returnDate: formatDateIso(returnDate),
      durationDays: params.durationDays,
      size: params.size?.trim() || "",
      availableSizes: [],
      products: [],
      total: 0,
    };
  }

  const products = await fetchShopifyProductsByIds(admin, productIds);
  const colourGidLabelMap = await loadColorMetaobjectLabelMap(admin, products);

  const results: SearchProductResult[] = [];
  const preferredSize = params.size?.trim() || "";

  for (const product of products) {
    const productId = extractNumericId(product.id);

    const availableBySize = new Map<
      string,
      { variant: ShopifyVariantNode; variantId: string }
    >();

    for (const variant of product.variants.nodes) {
      if (!variant.availableForSale) {
        continue;
      }

      const normalizedOptions = variant.selectedOptions.map((row) =>
        normalizeSelectedOption(row),
      );
      if (!isCustomerFacingHireVariant(normalizedOptions)) {
        continue;
      }

      if (!variantMatchesDuration(variant, params.durationDays)) {
        continue;
      }

      const sizeValue = extractVariantSize(variant);
      if (!sizeValue) {
        continue;
      }

      const variantId = extractNumericId(variant.id);
      const availability = evaluateProductAvailability(
        {
          shop: params.shop,
          productId,
          variantId,
          deliveryDate,
          durationDays: params.durationDays,
          deliveryMethod: params.deliveryMethod ?? "post",
          today,
        },
        {
          bufferConfig: availabilityData.bufferConfig,
          holidays: availabilityData.holidays,
          bookings:
            availabilityData.bookingsByVariant.get(`${productId}:${variantId}`) ??
            [],
          blockedDates: availabilityData.blockedDates,
          inventoryQuantity: inventoryByVariant.get(`${productId}:${variantId}`),
        },
      );

      if (!availability.available) {
        continue;
      }

      const existing = availableBySize.get(sizeValue);
      if (!existing) {
        availableBySize.set(sizeValue, { variant, variantId });
        continue;
      }

      const existingOptions = existing.variant.selectedOptions.map((row) =>
        normalizeSelectedOption(row),
      );
      if (
        !isCustomerFacingHireVariant(existingOptions) &&
        isCustomerFacingHireVariant(normalizedOptions)
      ) {
        availableBySize.set(sizeValue, { variant, variantId });
      }
    }

    if (availableBySize.size === 0) {
      continue;
    }

    const availableSizes = sortSizes([...availableBySize.keys()]);

    let chosen: { variant: ShopifyVariantNode; variantId: string } | undefined;

    if (preferredSize && !isAllSizesSearch(preferredSize)) {
      chosen = resolveSearchPreferredSize(preferredSize, availableBySize) ?? undefined;
      if (!chosen) {
        continue;
      }
    } else {
      chosen = [...availableBySize.values()].sort(
        (a, b) =>
          Number.parseFloat(a.variant.price) - Number.parseFloat(b.variant.price),
      )[0];
    }

    if (!chosen) {
      continue;
    }

    const chosenSize =
      extractVariantSize(chosen.variant) ?? availableSizes[0] ?? preferredSize;

    const variantColours = [
      ...new Set(
        [...availableBySize.values()]
          .map((entry) => extractProductColour(product, entry.variant))
          .filter((value): value is string => Boolean(value?.trim())),
      ),
    ];
    const colours = mergeProductColours({
      product,
      variantColours,
      gidLabelMap: colourGidLabelMap,
    });

    const tags = (product.tags ?? []).map((tag) => String(tag).trim()).filter(Boolean);
    const collections = (product.collections?.nodes ?? [])
      .map((node) => node?.handle?.trim() || "")
      .filter(Boolean);

    results.push({
      id: productId,
      title: product.title,
      handle: product.handle,
      vendor: product.vendor,
      productType: product.productType?.trim() || null,
      imageUrl: product.featuredImage?.url ?? null,
      priceFrom: formatMoney(chosen.variant.price),
      availableVariantId: chosen.variantId,
      availableSize: chosenSize,
      availableSizes,
      colour: colours[0] ?? extractProductColour(product, chosen.variant),
      colours,
      tags,
      collections,
      categories: classifySearchCategories({ tags, collections }),
      occasions: classifySearchOccasions(tags),
      createdAt: product.createdAt ?? null,
    });
  }

  const availableSizes = sortSizes([
    ...new Set(results.flatMap((product) => product.availableSizes)),
  ]);

  return {
    eventDate: formatDateIso(eventDate),
    deliveryDate: formatDateIso(deliveryDate),
    returnDate: formatDateIso(returnDate),
    durationDays: params.durationDays,
    size: isAllSizesSearch(preferredSize) ? "" : preferredSize,
    availableSizes,
    products: results,
    total: results.length,
  };
}

export function searchConfigWithOverrides(
  config: SearchConfig,
  collectionHandle?: string | null,
): SearchConfig {
  return {
    ...config,
    collectionHandle: collectionHandle?.trim() || config.collectionHandle,
  };
}
