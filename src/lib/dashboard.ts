import { addDays, startOfDay, subDays } from "date-fns";
import type { RoomType } from "@prisma/client";
import { prisma } from "./prisma";
import { getCenterSettings } from "./settings";
import { timeToMinutes } from "./availability";

export type DashboardPeriod = { from: Date; to: Date; days: number };

export type AnalyticsBooking = {
  id: string;
  roomId: string;
  roomName: string;
  roomType: RoomType;
  startAt: Date;
  endAt: Date;
  status: string;
  totalMillimes: number | null;
};

export type AnalyticsRoom = { id: string; active: boolean };

export type RoomDemand = {
  roomId: string;
  name: string;
  type: RoomType;
  bookingCount: number;
  bookedMinutes: number;
  revenueMillimes: number;
};

export type DashboardStats = {
  period: { from: string; to: string; days: number };
  /** 0–100, one decimal. */
  occupancyRate: number;
  bookedMinutes: number;
  availableMinutes: number;
  revenueMillimes: number;
  bookingCount: number;
  mostRequestedRooms: RoomDemand[];
};

const MINUTES_PER_MS = 60_000;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * B-04: the analysis window. `days` full days ending tonight at midnight,
 * so a 7-day window today is the previous 6 days plus today.
 */
export function buildPeriod(days: number, now: Date = new Date()): DashboardPeriod {
  const safeDays = Math.max(1, Math.trunc(days));
  const to = addDays(startOfDay(now), 1);
  const from = subDays(to, safeDays);
  return { from, to, days: safeDays };
}

/** Minutes shared by two intervals, 0 when they do not touch. */
export function overlapMinutes(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): number {
  const start = Math.max(aStart.getTime(), bStart.getTime());
  const end = Math.min(aEnd.getTime(), bEnd.getTime());
  return end > start ? Math.round((end - start) / MINUTES_PER_MS) : 0;
}

/**
 * B-04 pure calculation.
 * - Occupancy is booked minutes on active rooms over their opening minutes for the period.
 * - Revenue is the snapshot total of non-cancelled bookings that overlap the period.
 * - Most requested rooms rank by number of bookings, then revenue.
 */
export function computeDashboard(params: {
  bookings: AnalyticsBooking[];
  rooms: AnalyticsRoom[];
  period: DashboardPeriod;
  openMinutesPerDay: number;
  limit?: number;
}): DashboardStats {
  const { bookings, rooms, period, openMinutesPerDay } = params;
  const limit = params.limit ?? 5;

  const activeRoomIds = new Set(rooms.filter((r) => r.active).map((r) => r.id));
  const inPeriod = bookings.filter(
    (b) => b.status !== "CANCELLED" && b.startAt < period.to && b.endAt > period.from,
  );

  let bookedMinutes = 0;
  let revenueMillimes = 0;
  const demand = new Map<string, RoomDemand>();

  for (const booking of inPeriod) {
    const minutes = overlapMinutes(booking.startAt, booking.endAt, period.from, period.to);
    if (activeRoomIds.has(booking.roomId)) bookedMinutes += minutes;
    revenueMillimes += booking.totalMillimes ?? 0;

    const row =
      demand.get(booking.roomId) ??
      {
        roomId: booking.roomId,
        name: booking.roomName,
        type: booking.roomType,
        bookingCount: 0,
        bookedMinutes: 0,
        revenueMillimes: 0,
      };
    row.bookingCount += 1;
    row.bookedMinutes += minutes;
    row.revenueMillimes += booking.totalMillimes ?? 0;
    demand.set(booking.roomId, row);
  }

  const availableMinutes = activeRoomIds.size * Math.max(0, openMinutesPerDay) * period.days;
  const occupancyRate =
    availableMinutes > 0 ? round1(Math.min(100, (bookedMinutes / availableMinutes) * 100)) : 0;

  const mostRequestedRooms = [...demand.values()]
    .sort(
      (a, b) =>
        b.bookingCount - a.bookingCount ||
        b.revenueMillimes - a.revenueMillimes ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit);

  return {
    period: { from: period.from.toISOString(), to: period.to.toISOString(), days: period.days },
    occupancyRate,
    bookedMinutes,
    availableMinutes,
    revenueMillimes,
    bookingCount: inPeriod.length,
    mostRequestedRooms,
  };
}

/** B-04: reads the data for the last `days` days and calculates the dashboard. */
export async function getDashboardStats(days = 30, now: Date = new Date()): Promise<DashboardStats> {
  const period = buildPeriod(days, now);
  const [rows, rooms, settings] = await Promise.all([
    prisma.booking.findMany({
      where: {
        status: { not: "CANCELLED" },
        startAt: { lt: period.to },
        endAt: { gt: period.from },
      },
      include: { room: { select: { name: true, type: true } } },
    }),
    prisma.room.findMany({ select: { id: true, active: true } }),
    getCenterSettings(),
  ]);

  const bookings: AnalyticsBooking[] = rows.map((b) => ({
    id: b.id,
    roomId: b.roomId,
    roomName: b.room.name,
    roomType: b.room.type,
    startAt: b.startAt,
    endAt: b.endAt,
    status: b.status,
    totalMillimes: b.totalMillimes ?? null,
  }));

  const openMinutesPerDay = timeToMinutes(settings.closingTime) - timeToMinutes(settings.openingTime);

  return computeDashboard({ bookings, rooms, period, openMinutesPerDay });
}
