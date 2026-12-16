import type { Prisma } from "@prisma/client";

import { toDateOnly } from "../booking/availability";
import type { RentalOpsLens } from "./rental.types";
import { startOfDayUtc } from "./date-range";

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function endOfDayFromIso(iso: string): Date {
  const date = startOfDayUtc(iso);
  date.setUTCHours(23, 59, 59, 999);
  return date;
}

function todayBounds() {
  const today = toDateOnly(new Date());
  const iso = isoDate(today);
  return {
    startToday: startOfDayUtc(iso),
    endToday: endOfDayFromIso(iso),
    iso,
  };
}

function currentWeekRange(): { weekStartIso: string; weekEndIso: string } {
  const today = toDateOnly(new Date());
  const day = today.getUTCDay();
  const daysSinceMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(today);
  monday.setUTCDate(monday.getUTCDate() - daysSinceMonday);
  const weekStart = toDateOnly(monday);
  const sunday = new Date(weekStart);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  return { weekStartIso: isoDate(weekStart), weekEndIso: isoDate(sunday) };
}

const activeHireWhere: Prisma.BookingWhereInput = {
  workflowStatus: { notIn: ["cancelled", "returned"] },
  status: { not: "cancelled" },
};

export function bookingWhereForOpsLens(lens: RentalOpsLens): Prisma.BookingWhereInput {
  const { startToday, endToday } = todayBounds();
  const { weekStartIso, weekEndIso } = currentWeekRange();

  switch (lens) {
    case "awaiting_dispatch":
      return {
        ...activeHireWhere,
        deliveryMethod: "post",
        workflowStatus: { in: ["reserved", "confirmed", "packed"] },
      };
    case "upcoming_pickup":
      return {
        ...activeHireWhere,
        deliveryMethod: { in: ["pickup", "local"] },
        startDate: { gte: startToday },
      };
    case "on_hire":
      return {
        ...activeHireWhere,
        startDate: { lte: endToday },
        endDate: { gte: startToday },
      };
    case "overdue":
      return {
        ...activeHireWhere,
        endDate: { lt: startToday },
      };
    case "returns_this_week":
      return {
        ...activeHireWhere,
        endDate: {
          gte: startOfDayUtc(weekStartIso),
          lte: endOfDayFromIso(weekEndIso),
        },
      };
    case "upcoming_hire":
      return {
        ...activeHireWhere,
        startDate: { gt: endToday },
      };
    case "postage":
      return {
        workflowStatus: { not: "cancelled" },
        deliveryMethod: "post",
      };
    case "studio_pickup":
      return {
        workflowStatus: { not: "cancelled" },
        deliveryMethod: { in: ["pickup", "local"] },
      };
    case "returned":
      return { workflowStatus: "returned" };
    default:
      return {};
  }
}

export function currentWeekIsoRange(): { from: string; to: string } {
  const { weekStartIso, weekEndIso } = currentWeekRange();
  return { from: weekStartIso, to: weekEndIso };
}