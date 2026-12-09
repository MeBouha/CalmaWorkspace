import type { RoomType } from "@prisma/client";
import { addDays, startOfDay } from "date-fns";
import { prisma } from "./prisma";

/** French labels for the payment state shown to the follow-up agent. */
export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PAID: "Payé",
  UNPAID: "Non payé",
};

export type PlanningBooking = {
  id: string;
  clientName: string;
  startAt: Date;
  endAt: Date;
  participants: number;
  paymentStatus: string;
  totalMillimes: number | null;
};

export type PlanningRoom = {
  id: string;
  name: string;
  type: RoomType;
  capacity: number;
  active: boolean;
  bookings: PlanningBooking[];
};

export type DailyPlanning = {
  date: Date;
  rooms: PlanningRoom[];
  totalBookings: number;
};

/**
 * US-14: the day's schedule grouped by room, for the follow-up agent.
 * Cancelled bookings are hidden (they no longer occupy the room). A room is kept
 * when it is active, or when it still has bookings that day so nothing disappears
 * after the manager deactivates it. Only bookings starting during the day count:
 * the center never opens across midnight.
 */
export async function getDailyPlanning(day: Date): Promise<DailyPlanning> {
  const dayStart = startOfDay(day);
  const nextDayStart = addDays(dayStart, 1);

  const rooms = await prisma.room.findMany({
    orderBy: { name: "asc" },
    include: {
      bookings: {
        where: {
          status: { not: "CANCELLED" },
          startAt: { gte: dayStart, lt: nextDayStart },
        },
        orderBy: { startAt: "asc" },
        include: { user: { select: { fullName: true } } },
      },
    },
  });

  const plannedRooms: PlanningRoom[] = rooms
    .map((room) => ({
      id: room.id,
      name: room.name,
      type: room.type,
      capacity: room.capacity,
      active: room.active,
      bookings: room.bookings.map((booking) => ({
        id: booking.id,
        clientName: booking.user.fullName,
        startAt: booking.startAt,
        endAt: booking.endAt,
        participants: booking.participants,
        paymentStatus: booking.paymentStatus,
        totalMillimes: booking.totalMillimes ?? null,
      })),
    }))
    .filter((room) => room.active || room.bookings.length > 0);

  return {
    date: dayStart,
    rooms: plannedRooms,
    totalBookings: plannedRooms.reduce((count, room) => count + room.bookings.length, 0),
  };
}
