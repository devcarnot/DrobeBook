import type { Prisma } from "@prisma/client";
import { Prisma as PrismaClient } from "@prisma/client";

import prisma from "../db.server";
import { toDateOnly } from "./booking/availability";
import { resolveDatePresetRange } from "./rental/date-range";
import {
  bookingWhereForOpsLens,
  currentWeekIsoRange,
} from "./rental/ops-lens";
import type {
  RentalDatePreset,
  RentalListItem,
  RentalWorkflowStatus,
} from "./rental/rental.types";
import { parseTags, rentalsListHref } from "./rental/rental.types";

export type DashboardKpi = {
  id: string;
  label: string;
  value: string;
  sublabel?: string;
  href: string;
  emphasis?: "default" | "warning" | "critical";
};

export type DashboardWeekItem = {
  id: string;
  kind: "rental" | "appointment";
  label: string;
  sublabel: string;
  href: string;
};

export type DashboardWeekDay = {
  iso: string;
  weekday: string;
  dayLabel: string;
  isToday: boolean;
  items: DashboardWeekItem[];
};

export type OperationalDashboardData = {
  rangePreset: RentalDatePreset;
  rangeLabel: string;
  rangeFrom: string;
  rangeTo: string;
  kpis: DashboardKpi[];
  quickFilters: Array<{ id: string; label: string; href: string }>;
  recentBookings: RentalListItem[];
  weekDays: DashboardWeekDay[];
};

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function endOfDayFromIso(iso: string): Date {
  const date = toDateOnly(new Date(`${iso}T12:00:00.000Z`));
  date.setUTCHours(23, 59, 59, 999);
  return date;
}

function mapBooking(booking: {
  id: string;
  status: string;
  workflowStatus: string;
  customerName: string | null;
  customerEmail: string | null;
  productTitle: string | null;
  productId: string;
  variantId: string;
  size: string;
  deliveryMethod: string;
  startDate: Date;
  endDate: Date;
  eventDate: Date;
  orderId: string | null;
  pricePaid: PrismaClient.Decimal | null;
  bufferBeforeDays: number | null;
  bufferAfterDays: number | null;
  createdAt: Date;
  tags: string | null;
}): RentalListItem {
  return {
    id: booking.id,
    workflowStatus: booking.workflowStatus as RentalWorkflowStatus,
    status: booking.status,
    customerName: booking.customerName,
    customerEmail: booking.customerEmail,
    productTitle: booking.productTitle,
    productId: booking.productId,
    variantId: booking.variantId,
    size: booking.size,
    deliveryMethod: booking.deliveryMethod,
    rentalStart: isoDate(booking.startDate),
    rentalEnd: isoDate(booking.endDate),
    eventDate: isoDate(booking.eventDate),
    orderId: booking.orderId,
    pricePaid: booking.pricePaid?.toString() ?? null,
    bufferBeforeDays: booking.bufferBeforeDays,
    bufferAfterDays: booking.bufferAfterDays,
    createdAt: booking.createdAt.toISOString(),
    tags: parseTags(booking.tags),
  };
}

function formatMoneyAud(total: PrismaClient.Decimal | null | undefined): string {
  const amount = total ? Number.parseFloat(total.toString()) : 0;
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function bookingsCalendarHref(forDate = new Date()): string {
  const anchor = toDateOnly(forDate);
  const year = anchor.getUTCFullYear();
  const month = anchor.getUTCMonth() + 1;
  return `/app/bookings?year=${year}&month=${month}`;
}

function rangeQuery(
  preset: RentalDatePreset,
  dateFrom?: string,
  dateTo?: string,
): Record<string, string> {
  const params: Record<string, string> = {
    datePreset: preset,
    dateField: "dateCreated",
  };
  if (preset === "custom" && dateFrom && dateTo) {
    params.dateFrom = dateFrom;
    params.dateTo = dateTo;
  }
  return params;
}

async function countLens(shop: string, lens: Parameters<typeof bookingWhereForOpsLens>[0]) {
  return prisma.booking.count({
    where: { shop, ...bookingWhereForOpsLens(lens) },
  });
}

export async function getOperationalDashboardData(
  shop: string,
  input: {
    rangePreset: RentalDatePreset;
    dateFrom?: string;
    dateTo?: string;
  },
): Promise<OperationalDashboardData> {
  const range = resolveDatePresetRange(
    input.rangePreset,
    input.dateFrom,
    input.dateTo,
  );
  const rangeFrom = isoDate(range.from);
  const rangeTo = isoDate(range.to);

  const createdInRange: Prisma.BookingWhereInput = {
    workflowStatus: { not: "cancelled" },
    createdAt: { gte: range.from, lte: range.to },
  };

  const rangeParams = rangeQuery(input.rangePreset, input.dateFrom, input.dateTo);

  const [
    rentalsInRange,
    revenueAgg,
    awaitingDispatch,
    upcomingPickups,
    onHire,
    overdue,
    returnsThisWeek,
    upcomingTryOns,
    recentRows,
    weekBookings,
    weekAppointments,
  ] = await Promise.all([
    prisma.booking.count({ where: { shop, ...createdInRange } }),
    prisma.booking.aggregate({
      where: { shop, ...createdInRange },
      _sum: { pricePaid: true },
    }),
    countLens(shop, "awaiting_dispatch"),
    countLens(shop, "upcoming_pickup"),
    countLens(shop, "on_hire"),
    countLens(shop, "overdue"),
    countLens(shop, "returns_this_week"),
    (async () => {
      const { from, to } = currentWeekIsoRange();
      const fromDate = toDateOnly(new Date(`${from}T12:00:00.000Z`));
      const toDate = endOfDayFromIso(to);
      return prisma.appointmentBooking.count({
        where: {
          shop,
          date: { gte: fromDate, lte: toDate },
        },
      });
    })(),
    prisma.booking.findMany({
      where: { shop, workflowStatus: { not: "cancelled" } },
      orderBy: { createdAt: "desc" },
      take: 18,
    }),
    (async () => {
      const { from, to } = currentWeekIsoRange();
      const weekStart = toDateOnly(new Date(`${from}T12:00:00.000Z`));
      const weekEnd = endOfDayFromIso(to);
      return prisma.booking.findMany({
        where: {
          shop,
          workflowStatus: { notIn: ["cancelled"] },
          startDate: { lte: weekEnd },
          endDate: { gte: weekStart },
        },
        orderBy: { startDate: "asc" },
        take: 80,
      });
    })(),
    (async () => {
      const { from, to } = currentWeekIsoRange();
      const weekStart = toDateOnly(new Date(`${from}T12:00:00.000Z`));
      const weekEnd = endOfDayFromIso(to);
      return prisma.appointmentBooking.findMany({
        where: {
          shop,
          date: { gte: weekStart, lte: weekEnd },
        },
        orderBy: [{ date: "asc" }, { time: "asc" }],
        take: 40,
      });
    })(),
  ]);

  const kpis: DashboardKpi[] = [
    {
      id: "rentals",
      label: "Rentals booked",
      value: String(rentalsInRange),
      sublabel: range.label,
      href: rentalsListHref(rangeParams),
    },
    {
      id: "revenue",
      label: "Hire revenue",
      value: formatMoneyAud(revenueAgg._sum.pricePaid),
      sublabel: range.label,
      href: rentalsListHref(rangeParams),
    },
    {
      id: "awaiting_dispatch",
      label: "Awaiting dispatch",
      value: String(awaitingDispatch),
      href: rentalsListHref({ lens: "awaiting_dispatch" }),
    },
    {
      id: "upcoming_pickup",
      label: "Upcoming pickups",
      value: String(upcomingPickups),
      href: rentalsListHref({ lens: "upcoming_pickup" }),
    },
    {
      id: "on_hire",
      label: "On hire now",
      value: String(onHire),
      href: rentalsListHref({ lens: "on_hire" }),
    },
    {
      id: "overdue",
      label: "Overdue returns",
      value: String(overdue),
      href: rentalsListHref({ lens: "overdue" }),
      emphasis: overdue > 0 ? "critical" : "default",
    },
    {
      id: "returns_week",
      label: "Returns this week",
      value: String(returnsThisWeek),
      href: rentalsListHref({ lens: "returns_this_week" }),
    },
    {
      id: "try_ons",
      label: "Try-ons this week",
      value: String(upcomingTryOns),
      href: bookingsCalendarHref(),
    },
  ];

  const quickFilters = [
    {
      id: "postage",
      label: "Postage",
      href: rentalsListHref({ lens: "postage" }),
    },
    {
      id: "pickup",
      label: "Studio pickup",
      href: rentalsListHref({ lens: "studio_pickup" }),
    },
    {
      id: "on_hire",
      label: "On hire",
      href: rentalsListHref({ lens: "on_hire" }),
    },
    {
      id: "overdue",
      label: "Overdue",
      href: rentalsListHref({ lens: "overdue" }),
    },
    {
      id: "returned",
      label: "Returned",
      href: rentalsListHref({ lens: "returned" }),
    },
  ];

  const todayIso = isoDate(toDateOnly(new Date()));
  const weekDays: DashboardWeekDay[] = [];
  const { from: weekFromIso } = currentWeekIsoRange();
  const monday = toDateOnly(new Date(`${weekFromIso}T12:00:00.000Z`));

  for (let offset = 0; offset < 7; offset += 1) {
    const day = new Date(monday);
    day.setUTCDate(day.getUTCDate() + offset);
    const iso = isoDate(day);
    const weekday = day.toLocaleDateString("en-AU", {
      weekday: "short",
      timeZone: "UTC",
    });
    const dayLabel = day.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });

    const items: DashboardWeekItem[] = [];

    for (const booking of weekBookings) {
      const startIso = isoDate(booking.startDate);
      const endIso = isoDate(booking.endDate);
      if (iso < startIso || iso > endIso) {
        continue;
      }
      items.push({
        id: booking.id,
        kind: "rental",
        label: booking.productTitle ?? "Rental",
        sublabel: `${booking.customerName ?? "Customer"} · ${booking.workflowStatus}`,
        href: `/app/rentals/${booking.id}`,
      });
    }

    for (const appointment of weekAppointments) {
      const apptIso = isoDate(appointment.date);
      if (apptIso !== iso) {
        continue;
      }
      items.push({
        id: appointment.id,
        kind: "appointment",
        label: "Try-on",
        sublabel: `${appointment.time} · ${appointment.customerName ?? "Customer"}`,
        href: bookingsCalendarHref(appointment.date),
      });
    }

    weekDays.push({
      iso,
      weekday,
      dayLabel,
      isToday: iso === todayIso,
      items,
    });
  }

  return {
    rangePreset: input.rangePreset,
    rangeLabel: range.label,
    rangeFrom,
    rangeTo,
    kpis,
    quickFilters,
    recentBookings: recentRows.map(mapBooking),
    weekDays,
  };
}