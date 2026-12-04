import type { LoaderFunctionArgs } from "react-router";

import { clutchCollectionConfigured } from "../lib/cart/clutch-upsell-config";
import { getShopClutchUpsellConfig } from "../lib/shop-settings.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.public.appProxy(request);

  if (!session?.shop) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const config = await getShopClutchUpsellConfig(session.shop);

  return Response.json({
    enabled: config.enabled && clutchCollectionConfigured(config),
    discountCodeDisplay: config.discountCodeDisplay,
    collectionHandle: config.collectionHandle,
    collectionId: config.collectionId,
  });
};