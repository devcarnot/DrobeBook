/** Merchant storefront landing (GK Drobe homepage page template). */
export const DEFAULT_STOREFRONT_HOME_PATH = "/pages/gk-drobe-homepage";

export function buildStorefrontHomeUrl(shop: string): string {
  const host = shop.includes("://") ? shop : `https://${shop}`;
  try {
    const url = new URL(host);
    return `${url.origin}${DEFAULT_STOREFRONT_HOME_PATH}`;
  } catch {
    return `https://${shop.replace(/^https?:\/\//, "")}${DEFAULT_STOREFRONT_HOME_PATH}`;
  }
}