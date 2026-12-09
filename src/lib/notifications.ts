import type { Prisma } from "@prisma/client";
import { addHours, format } from "date-fns";
import { fr } from "date-fns/locale";
import { prisma } from "./prisma";

export const NOTIFICATION_TYPES = ["CONFIRMATION", "REMINDER"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** B-03: a reminder is sent when the session starts within 24 hours. */
export const REMINDER_LEAD_HOURS = 24;

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  CONFIRMATION: "Réservation confirmée",
  REMINDER: "Rappel avant la séance",
};

export type SessionMessageInput = {
  roomName: string;
  startAt: Date;
  endAt: Date;
};

export function buildConfirmationMessage({ roomName, startAt, endAt }: SessionMessageInput): string {
  const day = format(startAt, "EEEE d MMMM yyyy", { locale: fr });
  return `Votre réservation de ${roomName} est confirmée pour le ${day}, de ${format(startAt, "HH:mm")} à ${format(endAt, "HH:mm")}.`;
}

export function buildReminderMessage({ roomName, startAt }: SessionMessageInput): string {
  const day = format(startAt, "EEEE d MMMM yyyy", { locale: fr });
  return `Rappel : votre réservation de ${roomName} commence le ${day} à ${format(startAt, "HH:mm")}.`;
}

/** True when a confirmed booking is still upcoming and starts within the reminder window. */
export function isReminderDue(
  booking: { status: string; startAt: Date; endAt: Date },
  now: Date = new Date(),
): boolean {
  if (booking.status !== "CONFIRMED") return false;
  if (booking.endAt <= now) return false;
  return booking.startAt > now && booking.startAt <= addHours(now, REMINDER_LEAD_HOURS);
}

export type NotificationDTO = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  bookingId: string | null;
  roomName: string | null;
  startAt: string | null;
  endAt: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationList = {
  notifications: NotificationDTO[];
  unreadCount: number;
};

type NotificationRow = Prisma.NotificationGetPayload<{
  include: { booking: { include: { room: { select: { name: true } } } } };
}>;

function toNotificationDTO(row: NotificationRow): NotificationDTO {
  const type = row.type as NotificationType;
  return {
    id: row.id,
    type,
    title: NOTIFICATION_TYPE_LABELS[type] ?? row.type,
    message: row.message,
    bookingId: row.bookingId,
    roomName: row.booking?.room.name ?? null,
    startAt: row.booking?.startAt.toISOString() ?? null,
    endAt: row.booking?.endAt.toISOString() ?? null,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * B-03: creates the confirmation message inside the booking transaction, so a
 * booking never exists without its confirmation.
 */
export async function createBookingConfirmation(
  tx: Prisma.TransactionClient,
  booking: { id: string; userId: string; startAt: Date; endAt: Date },
  roomName: string,
): Promise<void> {
  await tx.notification.create({
    data: {
      userId: booking.userId,
      bookingId: booking.id,
      type: "CONFIRMATION",
      message: buildConfirmationMessage({ roomName, startAt: booking.startAt, endAt: booking.endAt }),
    },
  });
}

/**
 * B-03: creates the missing reminders for the client's sessions starting within
 * 24 hours. The unique (bookingId, type) key keeps this idempotent, so it is safe
 * to call on every page load. Cancelled and past sessions are ignored.
 */
export async function syncBookingReminders(userId: string, now: Date = new Date()): Promise<void> {
  const due = await prisma.booking.findMany({
    where: {
      userId,
      status: "CONFIRMED",
      startAt: { gt: now, lte: addHours(now, REMINDER_LEAD_HOURS) },
      endAt: { gt: now },
    },
    include: { room: { select: { name: true } } },
  });

  for (const booking of due) {
    await prisma.notification.upsert({
      where: { bookingId_type: { bookingId: booking.id, type: "REMINDER" } },
      update: {},
      create: {
        userId,
        bookingId: booking.id,
        type: "REMINDER",
        message: buildReminderMessage({
          roomName: booking.room.name,
          startAt: booking.startAt,
          endAt: booking.endAt,
        }),
      },
    });
  }
}

/** B-03: the client's latest notifications (reminders are synced first). */
export async function getClientNotifications(
  userId: string,
  now: Date = new Date(),
  limit = 50,
): Promise<NotificationList> {
  await syncBookingReminders(userId, now);
  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      include: { booking: { include: { room: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { notifications: rows.map(toNotificationDTO), unreadCount };
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

/** B-03: marks one notification, or every notification, as read for this client only. */
export async function markNotificationsRead(
  userId: string,
  id: string | undefined,
  now: Date = new Date(),
): Promise<{ updated: number; unreadCount: number }> {
  const updated = await prisma.notification.updateMany({
    where: { userId, readAt: null, ...(id ? { id } : {}) },
    data: { readAt: now },
  });
  return { updated: updated.count, unreadCount: await countUnreadNotifications(userId) };
}
