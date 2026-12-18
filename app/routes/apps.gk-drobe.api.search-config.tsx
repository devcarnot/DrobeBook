import type { LoaderFunctionArgs } from "react-router";

import { withAppProxyLoader } from "../lib/app-proxy.server";
import { getShopConfig } from "../lib/shop-settings.server";

export const loader = async ({ request }: LoaderFunctionArgs) =>
  withAppProxyLoader(request, async (shop) => {
    const { search, widget } = await getShopConfig(shop);
    return {
      ...search,
      fieldRadius: widget.fieldRadius,
      widgetBackgroundColor: widget.widgetBackgroundColor,
      fontFamily: widget.fontFamily,
      fontSize: widget.fontSize,
      headingFontFamily: widget.headingFontFamily,
      headingFontSize: widget.headingFontSize,
    };
  });
