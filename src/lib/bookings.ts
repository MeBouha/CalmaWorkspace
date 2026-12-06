import type { RoomType } from "@prisma/client";
import { prisma } from "./prisma";

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  CONFIRMED: "Confirmée",
  CANCELLED: "Annulée",
};

export type ClientBooking = {
  id: string;
  roomName: string;
  roomType: RoomType;
  startAt: Date;
  endAt: Date;
  participants: number;
  status: string;
};

/**
 * US-09: the client's own bookings, split into upcoming (not finished yet, soonest first)
 * and past (most recent first). A booking in progress counts as upcoming.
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
  }));
  return {
    upcoming: bookings.filter((b) => b.endAt > now),
    past: bookings.filter((b) => b.endAt <= now).reverse(),
  };
}
