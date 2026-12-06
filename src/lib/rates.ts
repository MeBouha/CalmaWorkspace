import type { RoomType } from "@prisma/client";
import { prisma } from "./prisma";
import { ROOM_TYPES } from "./roles";

/** 1 TND = 1000 millimes. Money is stored and computed as integers. */
export const MILLIMES_PER_TND = 1000;

export type RoomRateDTO = {
  type: RoomType;
  hourlyMillimes: number;
  dailyMillimes: number;
};

/** Default grid, used until the manager sets their own. */
export const DEFAULT_RATES: Record<RoomType, { hourlyMillimes: number; dailyMillimes: number }> = {
  INDIVIDUAL: { hourlyMillimes: 3000, dailyMillimes: 15000 },
  MULTI_PERSON: { hourlyMillimes: 5000, dailyMillimes: 25000 },
  MEETING: { hourlyMillimes: 8000, dailyMillimes: 40000 },
  TRAINING: { hourlyMillimes: 12000, dailyMillimes: 60000 },
};

/** Millimes -> "12,500 TND". */
export function formatTND(millimes: number): string {
  return `${(millimes / MILLIMES_PER_TND).toFixed(3).replace(".", ",")} TND`;
}

/**
 * US-10/US-11: the price of a booking.
 * A slot of `maxDurationMinutes` or more is billed at the daily rate; below that,
 * the hourly rate is applied pro rata per started hour.
 */
export function computePrice(
  rate: { hourlyMillimes: number; dailyMillimes: number },
  durationMinutes: number,
  maxDurationMinutes: number,
): number {
  if (durationMinutes <= 0) return 0;
  if (durationMinutes >= maxDurationMinutes) return rate.dailyMillimes;
  const hours = Math.ceil(durationMinutes / 60);
  return hours * rate.hourlyMillimes;
}

/** All four room types, with defaults filled in for any row not yet stored. */
export async function getRoomRates(): Promise<RoomRateDTO[]> {
  const rows = await prisma.roomRate.findMany();
  const byType = new Map(rows.map((r) => [r.type, r]));
  return ROOM_TYPES.map((type) => {
    const row = byType.get(type);
    return {
      type,
      hourlyMillimes: row?.hourlyMillimes ?? DEFAULT_RATES[type].hourlyMillimes,
      dailyMillimes: row?.dailyMillimes ?? DEFAULT_RATES[type].dailyMillimes,
    };
  });
}

/** The grid as a lookup, for pricing a single room. */
export async function getRateMap(): Promise<Record<RoomType, { hourlyMillimes: number; dailyMillimes: number }>> {
  const rates = await getRoomRates();
  return rates.reduce(
    (acc, r) => {
      acc[r.type] = { hourlyMillimes: r.hourlyMillimes, dailyMillimes: r.dailyMillimes };
      return acc;
    },
    {} as Record<RoomType, { hourlyMillimes: number; dailyMillimes: number }>,
  );
}

/** Upserts the whole grid in one transaction. */
export async function saveRoomRates(rates: RoomRateDTO[]): Promise<RoomRateDTO[]> {
  await prisma.$transaction(
    rates.map((r) =>
      prisma.roomRate.upsert({
        where: { type: r.type },
        update: { hourlyMillimes: r.hourlyMillimes, dailyMillimes: r.dailyMillimes },
        create: { type: r.type, hourlyMillimes: r.hourlyMillimes, dailyMillimes: r.dailyMillimes },
      }),
    ),
  );
  return getRoomRates();
}
