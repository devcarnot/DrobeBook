import { useEffect, useMemo, useState } from "react";
import { Form, Link, useSearchParams } from "react-router";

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

function KpiIcon({ id }: { id: string }) {
  const props = {
    viewBox: "0 0 24 24",
    width: 18,
    height: 18,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (id === "revenue") {
    return (
      <svg {...props}>
        <path d="M12 2v20" />
        <path d="M17 6.5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H7" />
      </svg>
    );
  }
  if (id === "awaiting_dispatch") {
    return (
      <svg {...props}>
        <path d="M3 11 21 3l-8 18-2.5-7.5L3 11z" />
      </svg>
    );
  }
  if (id === "upcoming_pickup") {
    return (
      <svg {...props}>
        <path d="M3 7h13v10H3z" />
        <path d="M16 10h3l2 3v4h-5" />
        <circle cx="7" cy="18" r="1.4" />
        <circle cx="17" cy="18" r="1.4" />
      </svg>
    );
  }
  if (id === "on_hire") {
    return (
      <svg {...props}>
        <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
      </svg>
    );
  }
  if (id === "overdue") {
    return (
      <svg {...props}>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 4v6h6" />
      </svg>
    );
  }
  if (id === "returns_week") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="8" />
        <path d="m8.5 12.5 2.2 2.2 4.8-5" />
      </svg>
    );
  }
  if (id === "try_ons") {
    return (
      <svg {...props}>
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
        <circle cx="12" cy="12" r="2.5" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </svg>
  );
}

function KpiCard({
  id,
  label,
  value,
  sublabel,
  href,
  emphasis = "default",
}: {
  id: string;
  label: string;
  value: string;
  sublabel?: string;
  href: string;
  emphasis?: "default" | "warning" | "critical";
}) {
  return (
    <Link
      to={href}
      className={`gk-dashboard-kpi-card${emphasis !== "default" ? ` gk-dashboard-kpi-card--${emphasis}` : ""}`}
    >
      <span className="gk-dashboard-kpi-card__icon">
        <KpiIcon id={id} />
      </span>
      <span className="gk-dashboard-kpi-card__body">
        <span className="gk-dashboard-kpi-card__label">{label}</span>
        <span className="gk-dashboard-kpi-card__value">{value}</span>
        {sublabel ? (
          <span className="gk-dashboard-kpi-card__meta">{sublabel}</span>
        ) : null}
      </span>
      <span className="gk-dashboard-kpi-card__chevron" aria-hidden="true">
        ›
      </span>
    </Link>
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

  const activePeriodLabel = useMemo(() => {
    const from = formatDisplayDate(operational.rangeFrom);
    const to = formatDisplayDate(operational.rangeTo);
    return `${operational.rangeLabel} · ${from} – ${to}`;
  }, [operational.rangeFrom, operational.rangeTo, operational.rangeLabel]);

  const syncLine = syncSummary?.errorMessage
    ? "Order sync needs attention"
    : syncSummary
      ? `${syncSummary.ordersChecked} recent orders checked · ${syncSummary.bookingsConfirmed} booking updates`
      : null;

  return (
    <s-stack direction="block" gap="large">
      <div className="gk-dashboard-hero">
        <div className="gk-dashboard-hero__top">
          <div className="gk-dashboard-hero__intro">
            <h1 className="gk-dashboard-hero__title">
              Operations <em>dashboard</em>
            </h1>
            <p className="gk-dashboard-hero__lede">
              Hire pipeline, revenue for the selected period, and this week&apos;s schedule.
            </p>
          </div>
          <Form method="post" className="gk-dashboard-hero__guide">
            <input type="hidden" name="intent" value="show-setup-guide" />
            <button type="submit" className="gk-dashboard-btn gk-dashboard-btn--ghost">
              Setup guide
            </button>
          </Form>
        </div>

        <div className="gk-dashboard-toolbar">
          <div className="gk-dashboard-toolbar__status">
            {syncLine ? (
              <div
                className={`gk-dashboard-sync${syncSummary?.errorMessage ? " gk-dashboard-sync--warn" : ""}`}
              >
                <span className="gk-dashboard-sync__indicator" aria-hidden="true" />
                <span>{syncLine}</span>
              </div>
            ) : null}
            <p className="gk-dashboard-period">
              <span className="gk-dashboard-period__eyebrow">Active report period</span>
              <span className="gk-dashboard-period__value">{activePeriodLabel}</span>
            </p>
          </div>

          <Form method="get" className="gk-dashboard-toolbar__form">
            <div className="gk-dashboard-field">
              <span className="gk-dashboard-field__label">Period</span>
              <select
                name="range"
                className="gk-dashboard-field__control"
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
            </div>
            {showCustomRange ? (
              <>
                <div className="gk-dashboard-field">
                  <span className="gk-dashboard-field__label">From</span>
                  <input
                    type="date"
                    name="dateFrom"
                    className="gk-dashboard-field__control"
                    required
                    defaultValue={customFrom}
                    key={`from-${customFrom}`}
                  />
                </div>
                <div className="gk-dashboard-field">
                  <span className="gk-dashboard-field__label">To</span>
                  <input
                    type="date"
                    name="dateTo"
                    className="gk-dashboard-field__control"
                    required
                    defaultValue={customTo}
                    key={`to-${customTo}`}
                  />
                </div>
              </>
            ) : null}
            <div className="gk-dashboard-toolbar__submit">
              <button type="submit" className="gk-dashboard-btn gk-dashboard-btn--primary">
                Update period
              </button>
            </div>
          </Form>
        </div>
      </div>

      {syncSummary?.errorMessage ? (
        <s-banner tone="warning">{syncSummary.errorMessage}</s-banner>
      ) : null}
      {syncSummary?.requiresProtectedCustomerData ? (
        <s-banner tone="info">
          Some order customer fields need protected customer data access in Shopify.
        </s-banner>
      ) : null}

      <section className="gk-dashboard-section">
        <div className="gk-dashboard-section__head">
          <h2 className="gk-dashboard-section__title">Key metrics</h2>
          <p className="gk-dashboard-section__hint">Click a card to open the matching Rentals view.</p>
        </div>
        <ResponsiveGrid layout="4">
          {operational.kpis.map((kpi) => (
            <KpiCard key={kpi.id} {...kpi} />
          ))}
        </ResponsiveGrid>
      </section>

      <section className="gk-dashboard-section gk-dashboard-section--compact">
        <div className="gk-dashboard-section__head gk-dashboard-section__head--inline">
          <h2 className="gk-dashboard-section__title">Rentals filters</h2>
        </div>
        <div className="gk-dashboard-chips">
          {operational.quickFilters.map((chip) => (
            <Link key={chip.id} to={chip.href} className="gk-dashboard-chip">
              {chip.label}
            </Link>
          ))}
        </div>
      </section>

      <div className="gk-grid gk-gap-large gk-grid--split">
        <section className="gk-dashboard-panel">
          <div className="gk-dashboard-panel__head">
            <h2 className="gk-dashboard-panel__title">Recent bookings</h2>
            <Link to="/app/rentals" className="gk-dashboard-panel__link">
              View all
            </Link>
          </div>
          {operational.recentBookings.length === 0 ? (
            <p className="gk-dashboard-empty">
              No bookings yet. Hire line items from Shopify orders appear here after sync.
            </p>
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
                        <Link to={`/app/rentals/${rental.id}`} className="gk-dashboard-table__link">
                          {formatDisplayDate(rental.createdAt.slice(0, 10))}
                        </Link>
                      </td>
                      <td>{rental.customerName ?? rental.customerEmail ?? "—"}</td>
                      <td className="gk-dashboard-table__product">
                        {rental.productTitle ?? rental.productId}
                      </td>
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
                      <td className="gk-dashboard-table__money">{formatMoney(rental.pricePaid)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="gk-dashboard-panel">
          <div className="gk-dashboard-panel__head">
            <h2 className="gk-dashboard-panel__title">This week</h2>
            <Link to="/app/bookings" className="gk-dashboard-panel__link">
              Full calendar
            </Link>
          </div>
          <div className="gk-dashboard-week">
            {operational.weekDays.map((day) => (
              <div
                key={day.iso}
                className={`gk-dashboard-week__day${day.isToday ? " gk-dashboard-week__day--today" : ""}`}
              >
                <div
                  className={`gk-dashboard-week__head${day.isToday ? " gk-dashboard-week__head--today" : ""}`}
                >
                  <span className="gk-dashboard-week__weekday">{day.weekday}</span>
                  <span className="gk-dashboard-week__date">{day.dayLabel}</span>
                </div>
                <ul className="gk-dashboard-week__list">
                  {day.items.length === 0 ? (
                    <li className="gk-dashboard-week__empty">No events</li>
                  ) : (
                    day.items.slice(0, 4).map((item) => (
                      <li key={`${item.kind}-${item.id}`}>
                        <Link to={item.href} className="gk-dashboard-week__item">
                          <span
                            className={`gk-dashboard-week__dot gk-dashboard-week__dot--${item.kind}`}
                          />
                          <span className="gk-dashboard-week__copy">
                            <strong>{item.label}</strong>
                            <small>{item.sublabel}</small>
                          </span>
                        </Link>
                      </li>
                    ))
                  )}
                  {day.items.length > 4 ? (
                    <li className="gk-dashboard-week__more">+{day.items.length - 4} more</li>
                  ) : null}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>

      <ResponsiveGrid layout="3">
        <Link to="/app/rentals" className="gk-dashboard-shortcut">
          <span className="gk-dashboard-shortcut__icon" aria-hidden="true">
            <KpiIcon id="rentals" />
          </span>
          <span className="gk-dashboard-shortcut__copy">
            <strong>Rentals</strong>
            <span>Fulfillment, tracking, and returns.</span>
          </span>
          <span className="gk-dashboard-shortcut__arrow" aria-hidden="true">
            →
          </span>
        </Link>
        <Link to="/app/products" className="gk-dashboard-shortcut">
          <span className="gk-dashboard-shortcut__icon" aria-hidden="true">
            <KpiIcon id="upcoming_pickup" />
          </span>
          <span className="gk-dashboard-shortcut__copy">
            <strong>Products</strong>
            <span>Catalog and gown hire widgets.</span>
          </span>
          <span className="gk-dashboard-shortcut__arrow" aria-hidden="true">
            →
          </span>
        </Link>
        <a href={storefrontUrl} className="gk-dashboard-shortcut" target="_blank" rel="noreferrer">
          <span className="gk-dashboard-shortcut__icon" aria-hidden="true">
            <KpiIcon id="try_ons" />
          </span>
          <span className="gk-dashboard-shortcut__copy">
            <strong>Storefront</strong>
            <span>
              Preview live store
              {firstRentalProductTitle ? ` · ${firstRentalProductTitle}` : ""}.
            </span>
          </span>
          <span className="gk-dashboard-shortcut__arrow" aria-hidden="true">
            →
          </span>
        </a>
      </ResponsiveGrid>
    </s-stack>
  );
}