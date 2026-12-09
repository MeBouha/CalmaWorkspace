import type { RoomType } from "@prisma/client";
import { differenceInMinutes } from "date-fns";
import { prisma } from "./prisma";

/** B-02b: full refund when cancelled at least 24h before start; 50% between 2h and 24h. */
export const FULL_REFUND_MIN_HOURS = 24;
export const PARTIAL_REFUND_MIN_HOURS = 2;
export const PARTIAL_REFUND_PERCENT = 50;

export const REFUND_STATUS_LABELS: Record<string, string> = {
  NONE: "Aucun remboursement",
  PENDING: "Remboursement en attente",
  REFUNDED: "Remboursé",
};

export type RefundComputation = {
  refundPercent: 0 | 50 | 100;
  refundMillimes: number;
  refundStatus: "NONE" | "PENDING";
};

/**
 * B-02b pure refund rule:
 * - Unpaid or zero-amount bookings produce no monetary refund.
 * - >= 24h before start: 100% of totalMillimes.
 * - >= 2h and < 24h before start: 50% of totalMillimes (rounded to nearest millime).
 * - < 2h before start: 0%.
 */
export function computeRefund(
  booking: { paymentStatus: string; totalMillimes: number | null; startAt: Date },
  now: Date = new Date(),
): RefundComputation {
  const total = booking.totalMillimes ?? 0;
  if (booking.paymentStatus !== "PAID" || total <= 0) {
    return { refundPercent: 0, refundMillimes: 0, refundStatus: "NONE" };
  }

  const minutesBefore = differenceInMinutes(booking.startAt, now);
  if (minutesBefore >= FULL_REFUND_MIN_HOURS * 60) {
    return { refundPercent: 100, refundMillimes: total, refundStatus: "PENDING" };
  }
  if (minutesBefore >= PARTIAL_REFUND_MIN_HOURS * 60) {
    const refundMillimes = Math.round((total * PARTIAL_REFUND_PERCENT) / 100);
    return {
      refundPercent: 50,
      refundMillimes,
      refundStatus: refundMillimes > 0 ? "PENDING" : "NONE",
    };
  }
  return { refundPercent: 0, refundMillimes: 0, refundStatus: "NONE" };
}

export type RefundableBooking = {
  id: string;
  roomName: string;
  roomType: RoomType;
  clientName: string;
  startAt: string;
  endAt: string;
  totalMillimes: number | null;
  paymentMethod: string | null;
  refundStatus: string;
  refundMillimes: number;
  refundedAt: string | null;
  refundedByName: string | null;
};

/** Cancelled paid bookings that require or received a refund, newest first. */
export async function getRefundableBookings(): Promise<RefundableBooking[]> {
  const rows = await prisma.booking.findMany({
    where: { status: "CANCELLED", refundStatus: { in: ["PENDING", "REFUNDED"] } },
    include: {
      room: { select: { name: true, type: true } },
      user: { select: { fullName: true } },
      refundedBy: { select: { fullName: true } },
    },
    orderBy: { startAt: "desc" },
  });

  return rows.map((row) => ({
    id: row.id,
    roomName: row.room.name,
    roomType: row.room.type,
    clientName: row.user.fullName,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    totalMillimes: row.totalMillimes ?? null,
    paymentMethod: row.paymentMethod,
    refundStatus: row.refundStatus,
    refundMillimes: row.refundMillimes,
    refundedAt: row.refundedAt?.toISOString() ?? null,
    refundedByName: row.refundedBy?.fullName ?? null,
  }));
}

export type ProcessedRefundDTO = {
  bookingId: string;
  refundStatus: string;
  refundMillimes: number;
  refundedAt: string;
  refundedByName: string;
};

export type ProcessRefundResult =
  | { ok: true; refund: ProcessedRefundDTO }
  | { ok: false; reason: "not_found" | "not_cancelled" | "no_refund" | "already_refunded" };

/**
 * B-02b: payment agent marks a pending refund as paid back to the client.
 * Atomic guarded update prevents double-refunds on concurrent clicks.
 */
export async function processRefund(
  bookingId: string,
  refundedById: string,
  now: Date = new Date(),
): Promise<ProcessRefundResult> {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, status: true, refundStatus: true, refundMillimes: true },
    });
    if (!booking) return { ok: false as const, reason: "not_found" as const };
    if (booking.status !== "CANCELLED") return { ok: false as const, reason: "not_cancelled" as const };
    if (booking.refundStatus === "REFUNDED") return { ok: false as const, reason: "already_refunded" as const };
    if (booking.refundStatus !== "PENDING" || booking.refundMillimes <= 0) {
      return { ok: false as const, reason: "no_refund" as const };
    }

    const updated = await tx.booking.updateMany({
      where: { id: booking.id, status: "CANCELLED", refundStatus: "PENDING" },
      data: { refundStatus: "REFUNDED", refundedAt: now, refundedById },
    });
    if (updated.count === 0) return { ok: false as const, reason: "already_refunded" as const };

    const saved = await tx.booking.findUniqueOrThrow({
      where: { id: booking.id },
      include: { refundedBy: { select: { fullName: true } } },
    });
    return {
      ok: true as const,
      refund: {
        bookingId: saved.id,
        refundStatus: saved.refundStatus,
        refundMillimes: saved.refundMillimes,
        refundedAt: saved.refundedAt!.toISOString(),
        refundedByName: saved.refundedBy?.fullName ?? "",
      },
    };
  });
}
