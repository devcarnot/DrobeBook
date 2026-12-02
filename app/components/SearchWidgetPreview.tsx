import type { CSSProperties, ReactNode } from "react";

import {
  LANDING_FORM_MAX_WIDTH_VALUES,
  searchLayoutToCssVariables,
} from "../lib/search-layout";
import type { SearchConfig } from "../lib/shop-config";
import { searchColorsToCssVariables } from "../lib/search-colors";

function PreviewFrame({
  themeStyle,
  children,
}: {
  themeStyle: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div style={{ minWidth: 0, maxWidth: "100%", width: "100%" }}>
      <s-box padding="large" background="base" border="base" borderRadius="large">
        <s-stack direction="block" gap="large">
          <s-stack direction="block" gap="small">
            <s-stack direction="inline" gap="small" alignItems="center">
              <s-icon type="view" />
              <s-text type="strong">Search preview</s-text>
            </s-stack>
            <s-paragraph tone="neutral" color="subdued">
              Matches the live Search By Date panel: delivery toggle, fields, CTA,
              and your saved labels.
            </s-paragraph>
          </s-stack>

          <div
            className="gk-admin-search-preview"
            style={{
              ...themeStyle,
              background: "var(--gk-search-section-bg, #f9f6f1)",
              width: "100%",
              maxWidth: "100%",
              minWidth: 0,
              overflowX: "hidden",
              overflowY: "auto",
              maxHeight: "min(72vh, 720px)",
              padding: "1.5rem 0.75rem",
              boxSizing: "border-box",
              fontFamily:
                'var(--font-body-family, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif)',
              fontSize: "1rem",
              lineHeight: 1.5,
              color: "#1a1a1a",
            }}
          >
            <style>{`
              .gk-admin-search-preview__panel-row {
                display: flex;
                flex-direction: column;
                align-items: stretch;
                gap: 0.85rem;
              }
              .gk-admin-search-preview__method {
                display: flex;
                gap: 0.15rem;
                padding: 0.3rem;
                background: #f2ebe3;
                border-radius: 999px;
                width: 100%;
                box-sizing: border-box;
                overflow: hidden;
              }
              .gk-admin-search-preview__method-btn {
                flex: 1 1 0;
                min-width: 0;
                border: 0;
                margin: 0;
                padding: 0.65rem 0.55rem;
                font-size: 11px;
                font-weight: 600;
                line-height: 1.25;
                border-radius: 999px;
                cursor: default;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
              }
              .gk-admin-search-preview__method-btn--active {
                color: #fff;
                background: var(--gk-search-accent, #4a0e1c);
              }
              .gk-admin-search-preview__method-btn--idle {
                color: #3a2f2f;
                background: transparent;
              }
              .gk-admin-search-preview__fields {
                display: flex;
                flex-direction: column;
                gap: 0.75rem;
                width: 100%;
              }
              .gk-admin-search-preview__field {
                display: flex;
                flex-direction: column;
                gap: 0.35rem;
                padding: 0.85rem 1rem;
                border: 1px solid #e0dcd6;
                border-radius: 12px;
                background: #fff;
                min-height: 3.35rem;
                justify-content: center;
                box-sizing: border-box;
              }
              .gk-admin-search-preview__field-label {
                font-size: 12px;
                color: var(--gk-label-text, #6b6560);
                text-align: center;
              }
              .gk-admin-search-preview__field-value {
                font-size: 15px;
                font-weight: 600;
                text-align: center;
                color: #1a1a1a;
              }
              .gk-admin-search-preview__submit {
                width: 100%;
                border: 0;
                margin: 0;
                padding: 0.95rem 1.25rem;
                min-height: 3.35rem;
                font: inherit;
                font-size: 10px;
                font-weight: 700;
                line-height: 1.25;
                letter-spacing: 0.05em;
                text-transform: uppercase;
                color: #fff;
                background: var(--gk-search-accent, #4a0e1c);
                border-radius: 999px;
                cursor: default;
                white-space: normal;
                text-align: center;
                box-sizing: border-box;
              }
              .gk-admin-search-preview__timeline {
                margin-top: 0.25rem;
                padding-top: 0.5rem;
                display: flex;
                flex-direction: column;
                gap: 0.75rem;
                align-items: center;
              }
              .gk-admin-search-preview__timeline-step {
                text-align: center;
                font-size: 12px;
                color: var(--gk-muted-text, rgba(26, 26, 26, 0.55));
              }
              .gk-admin-search-preview__timeline-date {
                display: block;
                font-size: 14px;
                font-weight: 700;
                color: #1a1a1a;
              }
              @media (min-width: 520px) {
                .gk-admin-search-preview__panel-row {
                  display: grid;
                  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
                  align-items: center;
                  column-gap: 0.75rem;
                  row-gap: 0.85rem;
                }
                .gk-admin-search-preview__method {
                  grid-column: 1 / -1;
                }
                .gk-admin-search-preview__fields {
                  flex-direction: row;
                  flex-wrap: nowrap;
                  grid-column: 1;
                }
                .gk-admin-search-preview__field {
                  flex: 1 1 0;
                  min-width: 0;
                  align-items: flex-start;
                  text-align: left;
                  padding: 0.65rem 0.85rem;
                }
                .gk-admin-search-preview__field-label,
                .gk-admin-search-preview__field-value {
                  text-align: left;
                }
                .gk-admin-search-preview__submit {
                  grid-column: 2;
                  grid-row: 2;
                  width: auto;
                  min-width: 6.75rem;
                  max-width: 11.5rem;
                  justify-self: end;
                  font-size: 10px;
                }
                .gk-admin-search-preview__timeline {
                  flex-direction: row;
                  justify-content: space-between;
                  width: 100%;
                  grid-column: 1 / -1;
                }
              }
              @media (min-width: 720px) {
                .gk-admin-search-preview__panel-row {
                  grid-template-columns: minmax(12rem, 1.25fr) minmax(0, 1.5fr) auto;
                }
                .gk-admin-search-preview__method {
                  grid-column: 1;
                  grid-row: 1;
                }
                .gk-admin-search-preview__fields {
                  grid-column: 2;
                }
                .gk-admin-search-preview__submit {
                  grid-column: 3;
                  font-size: 11px;
                  max-width: 12.5rem;
                }
                .gk-admin-search-preview__method-btn {
                  font-size: 12px;
                  padding: 0.68rem 0.75rem;
                }
              }
            `}</style>
            {children}
          </div>
        </s-stack>
      </s-box>
    </div>
  );
}

function PreviewField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="gk-admin-search-preview__field">
      <span className="gk-admin-search-preview__field-label">{label}</span>
      <span className="gk-admin-search-preview__field-value">{value}</span>
    </div>
  );
}

export function SearchWidgetPreview({ config }: { config: SearchConfig }) {
  const themeStyle = {
    ...searchColorsToCssVariables(config.colors),
    ...searchLayoutToCssVariables(config.layout),
  } as CSSProperties;

  const titleSize =
    config.layout.titleSize === "small"
      ? "clamp(1.5rem, 3vw, 2rem)"
      : config.layout.titleSize === "large"
        ? "clamp(2.25rem, 5vw, 3.25rem)"
        : "clamp(2rem, 4vw, 2.75rem)";

  const layoutCss = searchLayoutToCssVariables(config.layout);
  const contentMaxWidth = layoutCss["--gk-search-content-max-width"];

  const sectionPadding =
    config.layout.sectionPadding === "compact"
      ? "1.5rem 0.75rem"
      : config.layout.sectionPadding === "spacious"
        ? "3rem 1rem"
        : "2rem 0.75rem";

  const durationLabel = config.defaultDurationDays === 8 ? "8 Days" : "4 Days";

  return (
    <PreviewFrame themeStyle={themeStyle}>
      <div style={{ padding: sectionPadding, boxSizing: "border-box" }}>
        <header style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          <h1
            style={{
              margin: 0,
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize: titleSize,
              fontWeight: 400,
              lineHeight: 1.15,
              color: "var(--gk-search-title-text, #1a1a1a)",
            }}
          >
            {config.pageTitle}
          </h1>
        </header>

        <div style={{ width: "100%", maxWidth: contentMaxWidth, margin: "0 auto" }}>
          <div
            style={{
              width: "100%",
              maxWidth: LANDING_FORM_MAX_WIDTH_VALUES[config.layout.contentWidth],
              marginInline: "auto",
              padding: "1.25rem 1.15rem 1.35rem",
              background: "#ffffff",
              border: "1px solid rgba(26, 26, 26, 0.08)",
              borderRadius: "20px",
              boxShadow: "0 12px 36px rgba(26, 26, 26, 0.07)",
              boxSizing: "border-box",
            }}
          >
            <div className="gk-admin-search-preview__panel-row">
              <div
                className="gk-admin-search-preview__method"
                role="group"
                aria-label="Delivery method"
              >
                <span
                  className="gk-admin-search-preview__method-btn gk-admin-search-preview__method-btn--active"
                >
                  {config.deliveryExpressLabel || "Express Post"}
                </span>
                <span
                  className="gk-admin-search-preview__method-btn gk-admin-search-preview__method-btn--idle"
                >
                  {config.deliveryStudioLabel || "Sydney Studio Pickup"}
                </span>
              </div>

              <div className="gk-admin-search-preview__fields">
                <PreviewField
                  label={config.eventDateLabel || "Event Date:"}
                  value="mm/dd/yyyy"
                />
                <PreviewField
                  label={config.sizeLabel || "Size:"}
                  value="All sizes"
                />
                <PreviewField label="Duration:" value={durationLabel} />
              </div>

              <button type="button" className="gk-admin-search-preview__submit">
                {config.formButtonLabel}
              </button>
            </div>

            <div className="gk-admin-search-preview__timeline" aria-hidden="true">
              <div className="gk-admin-search-preview__timeline-step">
                Arrives
                <span className="gk-admin-search-preview__timeline-date">30 Dec 2026</span>
              </div>
              <div className="gk-admin-search-preview__timeline-step">
                Your Event
                <span className="gk-admin-search-preview__timeline-date">31 Dec 2026</span>
              </div>
              <div className="gk-admin-search-preview__timeline-step">
                Return By
                <span className="gk-admin-search-preview__timeline-date">2 Jan 2027</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PreviewFrame>
  );
}