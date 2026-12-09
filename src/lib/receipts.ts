import { Prisma, type RoomType } from "@prisma/client";
import { prisma } from "./prisma";

/** US-13: receipts are numbered "REC-000001", "REC-000002", … (six digits, grows beyond). */
export const RECEIPT_NUMBER_PREFIX = "REC";
export const RECEIPT_NUMBER_PAD = 6;

export function formatReceiptNumber(number: number): string {
  return `${RECEIPT_NUMBER_PREFIX}-${String(number).padStart(RECEIPT_NUMBER_PAD, "0")}`;
}

export type ReceiptDTO = {
  id: string;
  number: number;
  numberLabel: string;
  bookingId: string;
  amountMillimes: number;
  issuedAt: string;
  issuedById: string;
  issuedByName: string;
  booking: {
    roomName: string;
    roomType: RoomType;
    clientName: string;
    startAt: string;
    endAt: string;
    participants: number;
  };
};

export type PayableBooking = {
  id: string;
  roomName: string;
  roomType: RoomType;
  clientName: string;
  startAt: string;
  endAt: string;
  participants: number;
  totalMillimes: number | null;
  paymentStatus: string;
  paidAt: string | null;
  paymentMethod: string | null;
  paidByName: string | null;
  receipt: { id: string; number: number; numberLabel: string; issuedAt: string } | null;
};

const receiptInclude = {
  issuedBy: { select: { fullName: true } },
  booking: {
    select: {
      id: true,
      startAt: true,
      endAt: true,
      participants: true,
      room: { select: { name: true, type: true } },
      user: { select: { fullName: true } },
    },
  },
} satisfies Prisma.ReceiptInclude;

type ReceiptWithRelations = Prisma.ReceiptGetPayload<{ include: typeof receiptInclude }>;

const payableInclude = {
  room: { select: { name: true, type: true } },
  user: { select: { fullName: true } },
  paidBy: { select: { fullName: true } },
  receipt: { select: { id: true, number: true, issuedAt: true } },
} satisfies Prisma.BookingInclude;

type PayableBookingRow = Prisma.BookingGetPayload<{ include: typeof payableInclude }>;

function toReceiptDTO(receipt: ReceiptWithRelations): ReceiptDTO {
  return {
    id: receipt.id,
    number: receipt.number,
    numberLabel: formatReceiptNumber(receipt.number),
    bookingId: receipt.bookingId,
    amountMillimes: receipt.amountMillimes,
    issuedAt: receipt.issuedAt.toISOString(),
    issuedById: receipt.issuedById,
    issuedByName: receipt.issuedBy.fullName,
    booking: {
      roomName: receipt.booking.room.name,
      roomType: receipt.booking.room.type,
      clientName: receipt.booking.user.fullName,
      startAt: receipt.booking.startAt.toISOString(),
      endAt: receipt.booking.endAt.toISOString(),
      participants: receipt.booking.participants,
    },
  };
}

function toPayableBooking(row: PayableBookingRow): PayableBooking {
  return {
    id: row.id,
    roomName: row.room.name,
    roomType: row.room.type,
    clientName: row.user.fullName,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    participants: row.participants,
    totalMillimes: row.totalMillimes ?? null,
    paymentStatus: row.paymentStatus,
    paidAt: row.paidAt?.toISOString() ?? null,
    paymentMethod: row.paymentMethod,
    paidByName: row.paidBy?.fullName ?? null,
    receipt: row.receipt
      ? {
          id: row.receipt.id,
          number: row.receipt.number,
          numberLabel: formatReceiptNumber(row.receipt.number),
          issuedAt: row.receipt.issuedAt.toISOString(),
        }
      : null,
  };
}

/** Confirmed bookings, newest first, each with the receipt already issued (if any). */
export async function getPayableBookings(): Promise<PayableBooking[]> {
  const rows = await prisma.booking.findMany({
    where: { status: "CONFIRMED" },
    include: payableInclude,
    orderBy: { startAt: "desc" },
  });
  return rows.map(toPayableBooking);
}

export type IssueReceiptResult =
  | { ok: true; receipt: ReceiptDTO }
  | {
      ok: false;
      reason: "booking_not_found" | "not_confirmed" | "not_paid" | "missing_amount" | "already_issued";
    };

/**
 * US-13: issues exactly one numbered receipt per confirmed booking.
 * The number is allocated inside the transaction from the ReceiptCounter row,
 * so concurrent agents cannot print the same number.
 */
export async function issueReceipt(bookingId: string, issuedById: string): Promise<IssueReceiptResult> {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { receipt: { select: { id: true } } },
    });
    if (!booking) return { ok: false, reason: "booking_not_found" };
    if (booking.status !== "CONFIRMED") return { ok: false, reason: "not_confirmed" };
    // US-13: a receipt proves a payment. Issuing one for an unpaid booking would
    // print an "amount paid" that was never collected.
    if (booking.paymentStatus !== "PAID") return { ok: false, reason: "not_paid" };
    if (booking.totalMillimes == null) return { ok: false, reason: "missing_amount" };
    if (booking.receipt) return { ok: false, reason: "already_issued" };

    const counter = await tx.receiptCounter.upsert({
      where: { id: "receipt" },
      update: { lastNumber: { increment: 1 } },
      create: { id: "receipt", lastNumber: 1 },
    });

    const receipt = await tx.receipt.create({
      data: {
        number: counter.lastNumber,
        bookingId: booking.id,
        amountMillimes: booking.totalMillimes ?? 0,
        issuedById,
      },
      include: receiptInclude,
    });
    return { ok: true, receipt: toReceiptDTO(receipt) };
  });
}

/** The receipt already issued for a booking, or null. Used by the print page. */
export async function getReceiptByBookingId(bookingId: string): Promise<ReceiptDTO | null> {
  const receipt = await prisma.receipt.findUnique({
    where: { bookingId },
    include: receiptInclude,
  });
  return receipt ? toReceiptDTO(receipt) : null;
}
