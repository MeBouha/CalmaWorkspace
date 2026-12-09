import type { RoomType } from "@prisma/client";
import { differenceInMinutes } from "date-fns";
import { prisma } from "./prisma";
import { computeRefund } from "./refunds";
import { refundSubscriptionHours } from "./subscriptions";

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  CONFIRMED: "Confirmée",
  CANCELLED: "Annulée",
};

/** A client may cancel up to this many hours before the booking starts. */
export const CANCELLATION_MIN_HOURS = 2;

export type ClientBooking = {
  id: string;
  roomName: string;
  roomType: RoomType;
  startAt: Date;
  endAt: Date;
  participants: number;
  status: string;
  totalMillimes: number | null;
  refundStatus: string;
  refundMillimes: number;
};

/**
 * US-09: the client's own bookings, split into upcoming (not finished yet, soonest first),
 * past (most recent first) and cancelled (most recent first, whatever the date).
 * A booking in progress counts as upcoming. Cancelled bookings never count as upcoming.
 */
export async function getClientBookings(userId: string, now: Date = new Date()) {
  const rows = await prisma.booking.findMany({
    where: { userId },
    include: { room: { select: { name: true, type: true } } },
    orderBy: { startAt: "asc" },
  });
  const bookings: ClientBooking[] = rows.map((b) => ({
    id: b.id,
    roomName: b.room.name,
    roomType: b.room.type,
    startAt: b.startAt,
    endAt: b.endAt,
    participants: b.participants,
    status: b.status,
    totalMillimes: b.totalMillimes ?? null,
    refundStatus: b.refundStatus,
    refundMillimes: b.refundMillimes,
  }));
  const cancelled = bookings.filter((b) => b.status === "CANCELLED").reverse();
  const active = bookings.filter((b) => b.status !== "CANCELLED");
  return {
    upcoming: active.filter((b) => b.endAt > now),
    past: active.filter((b) => b.endAt <= now).reverse(),
    cancelled,
  };
}

/** True when the booking can still be cancelled: confirmed, and at least CANCELLATION_MIN_HOURS away. */
export function canCancelBooking(
  booking: { status: string; startAt: Date },
  now: Date = new Date(),
): boolean {
  if (booking.status !== "CONFIRMED") return false;
  return differenceInMinutes(booking.startAt, now) >= CANCELLATION_MIN_HOURS * 60;
}

export type CancelResult =
  | { ok: true; booking: ClientBooking }
  | { ok: false; reason: "not_found" | "already_cancelled" | "too_late" };

/**
 * Cancels a booking owned by `userId`. Never hard-deletes: the row is kept with
 * status CANCELLED so the history survives and the slot is freed for availability.
 * Ownership is part of the query, so another client's booking is indistinguishable
 * from a missing one. B-01: subscription hours used by the booking are refunded.
 */
export async function cancelBooking(
  userId: string,
  bookingId: string,
  now: Date = new Date(),
): Promise<CancelResult> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.booking.findFirst({
      where: { id: bookingId, userId },
      include: { room: { select: { name: true, type: true } } },
    });
    if (!existing) return { ok: false, reason: "not_found" };
    if (existing.status === "CANCELLED") return { ok: false, reason: "already_cancelled" };
    if (!canCancelBooking(existing, now)) return { ok: false, reason: "too_late" };

    const refund = computeRefund(existing, now);

    // Claim the cancellation atomically so two concurrent calls cannot refund twice.
    const claimed = await tx.booking.updateMany({
      where: { id: existing.id, userId, status: { not: "CANCELLED" } },
      data: {
        status: "CANCELLED",
        refundStatus: refund.refundStatus,
        refundMillimes: refund.refundMillimes,
      },
    });
    if (claimed.count === 0) return { ok: false, reason: "already_cancelled" };

    if (existing.subscriptionId) {
      await refundSubscriptionHours(tx, existing.subscriptionId, existing.subscriptionHoursUsed);
    }

    const updated = await tx.booking.findUniqueOrThrow({
      where: { id: existing.id },
      include: { room: { select: { name: true, type: true } } },
    });

    return {
      ok: true,
      booking: {
        id: updated.id,
        roomName: updated.room.name,
        roomType: updated.room.type,
        startAt: updated.startAt,
        endAt: updated.endAt,
        participants: updated.participants,
        status: updated.status,
        totalMillimes: updated.totalMillimes ?? null,
        refundStatus: updated.refundStatus,
        refundMillimes: updated.refundMillimes,
      },
    };
  });
}
