import { prisma } from "./prisma";
import type { PaymentMethod } from "./payment-methods";

export type RecordedPaymentDTO = {
  bookingId: string;
  paymentStatus: string;
  paidAt: string;
  paymentMethod: string;
  paidByName: string;
};

export type RecordPaymentResult =
  | { ok: true; payment: RecordedPaymentDTO }
  | { ok: false; reason: "not_found" | "cancelled" | "already_paid" };

/**
 * US-12: records the payment of a confirmed booking. The amount is the price
 * snapshot already stored on the booking, so the agent cannot change it here.
 * The guarded update makes concurrent submissions safe: only one wins.
 */
export async function recordPayment(
  bookingId: string,
  paidById: string,
  method: PaymentMethod,
  now: Date = new Date(),
): Promise<RecordPaymentResult> {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, status: true, paymentStatus: true },
    });
    if (!booking) return { ok: false as const, reason: "not_found" as const };
    if (booking.status === "CANCELLED") return { ok: false as const, reason: "cancelled" as const };
    if (booking.paymentStatus === "PAID") return { ok: false as const, reason: "already_paid" as const };

    const updated = await tx.booking.updateMany({
      where: { id: booking.id, status: { not: "CANCELLED" }, paymentStatus: { not: "PAID" } },
      data: { paymentStatus: "PAID", paidAt: now, paymentMethod: method, paidById },
    });
    if (updated.count === 0) return { ok: false as const, reason: "already_paid" as const };

    const saved = await tx.booking.findUniqueOrThrow({
      where: { id: booking.id },
      include: { paidBy: { select: { fullName: true } } },
    });
    return {
      ok: true as const,
      payment: {
        bookingId: saved.id,
        paymentStatus: saved.paymentStatus,
        paidAt: saved.paidAt!.toISOString(),
        paymentMethod: saved.paymentMethod!,
        paidByName: saved.paidBy?.fullName ?? "",
      },
    };
  });
}
