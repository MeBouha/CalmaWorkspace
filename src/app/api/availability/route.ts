import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { jsonError, validationError } from "@/lib/api";
import { availabilityQuerySchema } from "@/lib/validation";
import { getCenterSettings } from "@/lib/settings";
import { buildSlot, filterFreeRooms, validateSlot } from "@/lib/availability";
import { toRoomDTO } from "@/lib/rooms";
import { computePrice, getRateMap } from "@/lib/rates";
import { getActiveSubscription } from "@/lib/subscriptions";
import { priceWithSubscription, toBenefit } from "@/lib/subscription-plans";
import { addMinutes } from "date-fns";

// US-06/US-07/US-11: read-only search of free rooms with a computed price per room.
// No booking is created here.
export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["CLIENT"]);
  if (guard.response) return guard.response;

  const parsed = availabilityQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return validationError(parsed.error);
  const query = parsed.data;

  const [rules, rateMap, subscription] = await Promise.all([
    getCenterSettings(),
    getRateMap(),
    getActiveSubscription(guard.user.id),
  ]);
  const benefit = toBenefit(subscription);
  const ruleError = validateSlot(query, rules);
  if (ruleError) return jsonError(400, ruleError);

  const slot = buildSlot(query.date, query.startTime, query.durationMinutes);
  const windowStart = addMinutes(slot.startAt, -rules.bufferMinutes);
  const windowEnd = addMinutes(slot.endAt, rules.bufferMinutes);

  const rooms = await prisma.room.findMany({
    where: {
      active: true,
      capacity: { gte: query.participants },
      ...(query.roomType ? { type: query.roomType } : {}),
    },
    include: {
      bookings: {
        where: { status: { not: "CANCELLED" }, startAt: { lt: windowEnd }, endAt: { gt: windowStart } },
        select: { startAt: true, endAt: true },
      },
    },
    orderBy: [{ capacity: "asc" }, { name: "asc" }],
  });

  const free = filterFreeRooms(rooms, slot, query.participants, rules.bufferMinutes);
  return NextResponse.json({
    slot: { startAt: slot.startAt.toISOString(), endAt: slot.endAt.toISOString() },
    subscription: benefit
      ? { discountPercent: benefit.discountPercent, hoursRemaining: benefit.hoursRemaining }
      : null,
    rooms: free.map(({ bookings: _bookings, ...room }) => {
      const baseMillimes = computePrice(rateMap[room.type], query.durationMinutes, rules.maxDurationMinutes);
      const priced = priceWithSubscription(baseMillimes, query.durationMinutes, benefit);
      return {
        ...toRoomDTO(room),
        totalMillimes: priced.totalMillimes,
        discountMillimes: priced.discountMillimes,
        subscriptionApplied: priced.hoursCovered > 0,
      };
    }),
  });
}
