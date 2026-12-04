import type { CSSProperties } from "react";

import type { ClutchUpsellConfig } from "../lib/cart/clutch-upsell-config";
import { clutchDesignPreviewStyle } from "../lib/cart/clutch-upsell-design";

export function ClutchUpsellPreview({ config }: { config: ClutchUpsellConfig }) {
  const enabled = config.enabled && Boolean(config.collectionId || config.collectionHandle);
  const promoCode = config.discountCodeDisplay.trim();
  const promoLineTemplate =
    config.discountPromoText.trim() || "Enjoy 15% off accessories with code {code}";
  const promoParts = promoCode ? promoLineTemplate.split(/\{code\}/i) : null;
  const designStyle = clutchDesignPreviewStyle(config.design);

  return (
    <div style={{ minWidth: 0, maxWidth: "100%", width: "100%" }}>
      <s-box padding="large" background="base" border="base" borderRadius="large">
        <s-stack direction="block" gap="large">
          <s-stack direction="block" gap="small">
            <s-stack direction="inline" gap="small" alignItems="center">
              <s-icon type="view" />
              <s-text type="strong">Checkout pop-up preview</s-text>
            </s-stack>
            <s-paragraph tone="neutral" color="subdued">
              Shown on the cart page when customers tap checkout with a gown hire line.
            </s-paragraph>
          </s-stack>

          <div className="gk-clutch-admin-preview">
            <div className="gk-clutch-admin-preview__backdrop" />
            <div
              className={`gk-clutch-admin-preview__shell${enabled ? "" : " gk-clutch-admin-preview__shell--disabled"}`}
              style={designStyle as CSSProperties}
              role="presentation"
            >
              <aside className="gk-clutch-admin-preview__aside">
                <span className="gk-clutch-admin-preview__eyebrow">Styling add-on</span>
                <h3 className="gk-clutch-admin-preview__title">
                  {config.modalTitle || "Add a Clutch to Your Hire"}
                </h3>
                <p className="gk-clutch-admin-preview__subtitle">
                  {config.modalSubtitle ||
                    "Curated evening pieces available for your selected dates."}
                </p>
                <hr className="gk-clutch-admin-preview__rule" />
                <p className="gk-clutch-admin-preview__dates">9 Dec — 12 Dec 2026</p>
                {promoCode ? (
                  <div className="gk-clutch-admin-preview__promo-pill">
                    <span>CODE: {promoCode.toUpperCase()}</span>
                    <span className="gk-clutch-admin-preview__promo-copy">Copy</span>
                  </div>
                ) : null}
                <span className="gk-clutch-admin-preview__skip">
                  {config.skipButtonLabel || "Skip & checkout"} →
                </span>
              </aside>
              {enabled ? (
                <div className="gk-clutch-admin-preview__main">
                  <span className="gk-clutch-admin-preview__close" aria-hidden="true">
                    ×
                  </span>
                  {promoCode && promoParts ? (
                    <p className="gk-clutch-admin-preview__promo-line">
                      {promoParts[0]}
                      <strong>{promoCode.toUpperCase()}</strong>
                      {promoParts[1] ?? ""}
                    </p>
                  ) : null}
                  <div className="gk-clutch-admin-preview__card">
                    <div className="gk-clutch-admin-preview__thumb" />
                    <div className="gk-clutch-admin-preview__card-body">
                      <div className="gk-clutch-admin-preview__card-title">Sample clutch</div>
                      <div className="gk-clutch-admin-preview__card-meta">One Size</div>
                    </div>
                    <div className="gk-clutch-admin-preview__card-side">
                      <strong>$45.00</strong>
                      <span className="gk-clutch-admin-preview__add">
                        {config.addToCartLabel || "Add to Cart"}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="gk-clutch-admin-preview__main gk-clutch-admin-preview__main--empty">
                  <s-banner tone="warning">
                    Turn on the pop-up and connect a clutch collection to preview the storefront
                    experience.
                  </s-banner>
                </div>
              )}
            </div>
          </div>
        </s-stack>
      </s-box>
    </div>
  );
}