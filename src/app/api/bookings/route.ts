import { NextResponse, type NextRequest } from "next/server";
import { addMinutes } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { jsonError, readJson, validationError } from "@/lib/api";
import { createBookingSchema } from "@/lib/validation";
import { getCenterSettings } from "@/lib/settings";
import { buildSlot } from "@/lib/availability";
import { checkBooking } from "@/lib/booking-rules";
import { computePrice, getRateMap } from "@/lib/rates";
import { consumeSubscriptionHours } from "@/lib/subscriptions";
import { priceWithSubscription, toBenefit } from "@/lib/subscription-plans";
import { createBookingConfirmation } from "@/lib/notifications";

// US-07/US-11: create the reservation and snapshot its price.
// US-08: every refusal rule lives in checkBooking, evaluated inside the transaction.
// B-01: an active subscription can discount the booking and consume hours atomically.
export async function POST(req: NextRequest) {
  const guard = await requireRole(req, ["CLIENT"]);
  if (guard.response) return guard.response;

  const parsed = createBookingSchema.safeParse(await readJson(req));
  if (!parsed.success) return validationError(parsed.error);
  const input = parsed.data;
  const now = new Date();

  const [rules, rateMap] = await Promise.all([getCenterSettings(), getRateMap()]);
  const slot = buildSlot(input.date, input.startTime, input.durationMinutes);
  const windowStart = addMinutes(slot.startAt, -rules.bufferMinutes);
  const windowEnd = addMinutes(slot.endAt, rules.bufferMinutes);

  const result = await prisma.$transaction(async (tx) => {
    // Cancelled bookings never block a room; only bookings near the slot can conflict.
    const room = await tx.room.findUnique({
      where: { id: input.roomId },
      include: {
        bookings: {
          where: { status: { not: "CANCELLED" }, startAt: { lt: windowEnd }, endAt: { gt: windowStart } },
          select: { startAt: true, endAt: true },
        },
      },
    });

    const check = checkBooking({ query: input, slot, rules, room });
    if (!check.ok) return { ok: false as const, rejection: check.rejection };

    const baseMillimes = computePrice(rateMap[check.room.type], input.durationMinutes, rules.maxDurationMinutes);
    const subscription = await tx.subscription.findFirst({
      where: { userId: guard.user.id, status: "ACTIVE", startAt: { lte: now }, endAt: { gt: now } },
      orderBy: { endAt: "desc" },
    });

    let priced = priceWithSubscription(baseMillimes, input.durationMinutes, toBenefit(subscription, now));
    let appliedSubscriptionId: string | null = null;
    if (subscription && priced.hoursCovered > 0) {
      // Guarded update: if another request drained the balance, bill at the normal rate.
      const consumed = await consumeSubscriptionHours(tx, subscription, priced.hoursCovered);
      if (consumed) {
        appliedSubscriptionId = subscription.id;
      } else {
        priced = priceWithSubscription(baseMillimes, input.durationMinutes, null);
      }
    }

    const booking = await tx.booking.create({
      data: {
        roomId: check.room.id,
        userId: guard.user.id,
        startAt: slot.startAt,
        endAt: slot.endAt,
        participants: input.participants,
        status: "CONFIRMED",
        totalMillimes: priced.totalMillimes,
        discountMillimes: priced.discountMillimes,
        subscriptionId: appliedSubscriptionId,
        subscriptionHoursUsed: priced.hoursCovered,
      },
      include: { room: { select: { name: true, type: true } } },
    });
    // B-03: the confirmation is part of the same transaction as the booking.
    await createBookingConfirmation(tx, booking, booking.room.name);
    return { ok: true as const, booking };
  });

  if (!result.ok) return jsonError(result.rejection.status, result.rejection.message);

  const { booking } = result;
  return NextResponse.json(
    {
      booking: {
        id: booking.id,
        roomId: booking.roomId,
        roomName: booking.room.name,
        roomType: booking.room.type,
        startAt: booking.startAt.toISOString(),
        endAt: booking.endAt.toISOString(),
        participants: booking.participants,
        status: booking.status,
        totalMillimes: booking.totalMillimes,
        discountMillimes: booking.discountMillimes,
        subscriptionHoursUsed: booking.subscriptionHoursUsed,
      },
    },
    { status: 201 },
  );
}
