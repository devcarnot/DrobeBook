import { useEffect, useState } from "react";
import { Form, useSearchParams } from "react-router";

import { ResponsiveGrid } from "./ResponsiveGrid";
import type { OperationalDashboardData } from "../lib/dashboard-operational.server";
import {
  DASHBOARD_DATE_PRESETS,
  RENTAL_STATUS_LABELS,
  RENTAL_STATUS_TONES,
  type RentalDatePreset,
} from "../lib/rental/rental.types";

type SyncSummary = {
  ordersChecked: number;
  bookingsConfirmed: number;
  requiresProtectedCustomerData?: boolean;
  errorMessage?: string;
} | null;

function formatDisplayDate(iso: string) {
  const date = new Date(`${iso}T12:00:00.000Z`);
  return date.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function deliveryLabel(method: string) {
  if (method === "pickup" || method === "local") {
    return "Studio pickup";
  }
  return "Postage";
}

function formatMoney(amount: string | null) {
  if (!amount) {
    return "—";
  }
  const value = Number.parseFloat(amount);
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(value);
}

function KpiCard({
  label,
  value,
  sublabel,
  href,
  emphasis = "default",
}: {
  label: string;
  value: string;
  sublabel?: string;
  href: string;
  emphasis?: "default" | "warning" | "critical";
}) {
  return (
    <s-clickable
      href={href}
      padding="large"
      background="base"
      border="base"
      borderRadius="large"
    >
      <div
        className={`gk-dashboard-kpi${emphasis !== "default" ? ` gk-dashboard-kpi--${emphasis}` : ""}`}
      >
        <span className="gk-dashboard-kpi__label">{label}</span>
        <span className="gk-dashboard-kpi__value">{value}</span>
        {sublabel ? (
          <span className="gk-dashboard-kpi__sublabel">{sublabel}</span>
        ) : null}
      </div>
    </s-clickable>
  );
}

export function OperationsDashboard({
  operational,
  syncSummary,
  storefrontUrl,
  firstRentalProductTitle,
}: {
  operational: OperationalDashboardData;
  syncSummary: SyncSummary;
  storefrontUrl: string;
  firstRentalProductTitle: string | null;
}) {
  const [searchParams] = useSearchParams();
  const rangePreset =
    (searchParams.get("range") as RentalDatePreset | null) ?? operational.rangePreset;
  const customFrom = searchParams.get("dateFrom") ?? operational.rangeFrom;
  const customTo = searchParams.get("dateTo") ?? operational.rangeTo;
  const [rangeDraft, setRangeDraft] = useState<RentalDatePreset>(rangePreset);

  useEffect(() => {
    setRangeDraft(rangePreset);
  }, [rangePreset]);

  const showCustomRange = rangeDraft === "custom";

  return (
    <s-stack direction="block" gap="large">
      <s-box padding="large" background="subdued" borderRadius="large">
        <div className="gk-dashboard-header">
          <s-stack direction="block" gap="small">
            <s-heading>Operations dashboard</s-heading>
            <s-text tone="neutral" color="subdued">
              Rentals, dispatch, returns, and try-ons — aligned with your Rentals list
              filters.
            </s-text>
          </s-stack>
          <div className="gk-dashboard-header__actions">
            {syncSummary ? (
              <span className="gk-dashboard-sync-chip">
                {syncSummary.errorMessage
                  ? "Order sync issue"
                  : `Synced ${syncSummary.ordersChecked} orders · ${syncSummary.bookingsConfirmed} bookings updated`}
              </span>
            ) : null}
            <Form method="get" className="gk-dashboard-range-form">
              <label className="gk-dashboard-range-form__label">
                <span>Reporting range</span>
                <select
                  name="range"
                  value={rangeDraft}
                  onChange={(event) =>
                    setRangeDraft(event.currentTarget.value as RentalDatePreset)
                  }
                >
                  {DASHBOARD_DATE_PRESETS.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
              {showCustomRange ? (
                <div className="gk-dashboard-range-custom">
                  <label className="gk-dashboard-range-form__label">
                    <span>From</span>
                    <input
                      type="date"
                      name="dateFrom"
                      required
                      defaultValue={customFrom}
                      key={`from-${customFrom}`}
                    />
                  </label>
                  <label className="gk-dashboard-range-form__label">
                    <span>To</span>
                    <input
                      type="date"
                      name="dateTo"
                      required
                      defaultValue={customTo}
                      key={`to-${customTo}`}
                    />
                  </label>
                </div>
              ) : null}
              <button type="submit" className="gk-dashboard-btn gk-dashboard-btn--secondary">
                Apply
              </button>
            </Form>
            <Form method="post" className="gk-dashboard-header__guide-form">
              <input type="hidden" name="intent" value="show-setup-guide" />
              <button type="submit" className="gk-dashboard-btn gk-dashboard-btn--secondary">
                Setup guide
              </button>
            </Form>
          </div>
        </div>
        <s-text tone="neutral" color="subdued">
          Showing {operational.rangeLabel} ({operational.rangeFrom} – {operational.rangeTo})
        </s-text>
      </s-box>

      {syncSummary?.errorMessage ? (
        <s-banner tone="warning">{syncSummary.errorMessage}</s-banner>
      ) : null}
      {syncSummary?.requiresProtectedCustomerData ? (
        <s-banner tone="info">
          Some order customer fields need protected customer data access in Shopify.
        </s-banner>
      ) : null}

      <ResponsiveGrid layout="4">
        {operational.kpis.map((kpi) => (
          <KpiCard key={kpi.id} {...kpi} />
        ))}
      </ResponsiveGrid>

      <s-box padding="base" background="base" border="base" borderRadius="large">
        <s-stack direction="block" gap="small">
          <s-text type="strong">Quick filters</s-text>
          <div className="gk-dashboard-chips">
            {operational.quickFilters.map((chip) => (
              <s-link key={chip.id} href={chip.href}>
                <span className="gk-dashboard-chip">{chip.label}</span>
              </s-link>
            ))}
          </div>
        </s-stack>
      </s-box>

      <div className="gk-grid gk-gap-large gk-grid--split">
        <s-box padding="large" background="base" border="base" borderRadius="large">
          <s-stack direction="block" gap="base">
            <s-stack
              direction="inline"
              gap="base"
              alignItems="center"
              justifyContent="space-between"
            >
              <s-heading>Recent bookings</s-heading>
              <s-link href="/app/rentals">View all rentals</s-link>
            </s-stack>
            {operational.recentBookings.length === 0 ? (
              <s-text tone="neutral" color="subdued">
                No bookings yet. Orders with hire line items will appear here after sync.
              </s-text>
            ) : (
              <div className="gk-dashboard-table-wrap">
                <table className="gk-dashboard-table">
                  <thead>
                    <tr>
                      <th>Created</th>
                      <th>Customer</th>
                      <th>Product</th>
                      <th>Hire dates</th>
                      <th>Delivery</th>
                      <th>Status</th>
                      <th>Paid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {operational.recentBookings.map((rental) => (
                      <tr key={rental.id}>
                        <td>
                          <s-link href={`/app/rentals/${rental.id}`}>
                            {formatDisplayDate(rental.createdAt.slice(0, 10))}
                          </s-link>
                        </td>
                        <td>{rental.customerName ?? rental.customerEmail ?? "—"}</td>
                        <td>{rental.productTitle ?? rental.productId}</td>
                        <td>
                          {formatDisplayDate(rental.rentalStart)} –{" "}
                          {formatDisplayDate(rental.rentalEnd)}
                        </td>
                        <td>{deliveryLabel(rental.deliveryMethod)}</td>
                        <td>
                          <s-badge tone={RENTAL_STATUS_TONES[rental.workflowStatus]}>
                            {RENTAL_STATUS_LABELS[rental.workflowStatus]}
                          </s-badge>
                        </td>
                        <td>{formatMoney(rental.pricePaid)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </s-stack>
        </s-box>

        <s-box padding="large" background="base" border="base" borderRadius="large">
          <s-stack direction="block" gap="base">
            <s-stack
              direction="inline"
              gap="base"
              alignItems="center"
              justifyContent="space-between"
            >
              <s-heading>This week</s-heading>
              <s-link href="/app/bookings">Full calendar</s-link>
            </s-stack>
            <div className="gk-dashboard-week">
              {operational.weekDays.map((day) => (
                <div key={day.iso} className="gk-dashboard-week__day">
                  <div
                    className={`gk-dashboard-week__head${day.isToday ? " gk-dashboard-week__head--today" : ""}`}
                  >
                    <span>{day.weekday}</span>
                    <strong>{day.dayLabel}</strong>
                  </div>
                  <ul className="gk-dashboard-week__list">
                    {day.items.length === 0 ? (
                      <li className="gk-dashboard-week__empty">—</li>
                    ) : (
                      day.items.slice(0, 4).map((item) => (
                        <li key={`${item.kind}-${item.id}`}>
                          <s-link href={item.href}>
                            <span className="gk-dashboard-week__item">
                              <span
                                className={`gk-dashboard-week__dot gk-dashboard-week__dot--${item.kind}`}
                              />
                              <span>
                                <strong>{item.label}</strong>
                                <small>{item.sublabel}</small>
                              </span>
                            </span>
                          </s-link>
                        </li>
                      ))
                    )}
                    {day.items.length > 4 ? (
                      <li className="gk-dashboard-week__more">
                        +{day.items.length - 4} more
                      </li>
                    ) : null}
                  </ul>
                </div>
              ))}
            </div>
          </s-stack>
        </s-box>
      </div>

      <ResponsiveGrid layout="3">
        <s-clickable href="/app/rentals" padding="large" background="subdued" borderRadius="large">
          <s-text type="strong">Rentals</s-text>
          <s-paragraph tone="neutral">
            Fulfillment, tracking, returns, and manual hires.
          </s-paragraph>
        </s-clickable>
        <s-clickable href="/app/products" padding="large" background="subdued" borderRadius="large">
          <s-text type="strong">Products</s-text>
          <s-paragraph tone="neutral">Catalog and gown hire widgets.</s-paragraph>
        </s-clickable>
        <s-link href={storefrontUrl} target="_blank">
          <s-box padding="large" background="subdued" borderRadius="large">
            <s-text type="strong">Storefront</s-text>
            <s-paragraph tone="neutral">
              Preview live store
              {firstRentalProductTitle ? ` · ${firstRentalProductTitle}` : ""}.
            </s-paragraph>
          </s-box>
        </s-link>
      </ResponsiveGrid>
    </s-stack>
  );
}