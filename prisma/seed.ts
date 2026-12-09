import { PrismaClient, type ClientType, type Role, type RoomType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, setHours, setMinutes, startOfDay } from "date-fns";
import { buildConfirmationMessage, buildReminderMessage, isReminderDue } from "../src/lib/notifications";

const prisma = new PrismaClient();

const USERS: { email: string; password: string; fullName: string; role: Role; clientType?: ClientType }[] = [
  { email: "manager@calma.tn", password: "Manager123!", fullName: "Gérant Calma", role: "MANAGER" },
  { email: "suivi@calma.tn", password: "Agent123!", fullName: "Sami Suivi", role: "FOLLOW_UP_AGENT" },
  { email: "paiement@calma.tn", password: "Agent123!", fullName: "Paula Paiement", role: "PAYMENT_AGENT" },
  { email: "etudiant@calma.tn", password: "Client123!", fullName: "Emna Étudiante", role: "CLIENT", clientType: "STUDENT" },
  { email: "eleve@calma.tn", password: "Client123!", fullName: "Elyes Élève", role: "CLIENT", clientType: "HIGH_SCHOOL_STUDENT" },
  { email: "dev@calma.tn", password: "Client123!", fullName: "Dora Développeuse", role: "CLIENT", clientType: "DEVELOPER" },
  { email: "entrepreneur@calma.tn", password: "Client123!", fullName: "Eya Entrepreneure", role: "CLIENT", clientType: "ENTREPRENEUR" },
];

const ROOMS: { name: string; type: RoomType; capacity: number; equipment: string[] }[] = [
  { name: "Salle Solo 1", type: "INDIVIDUAL", capacity: 1, equipment: ["table", "prise", "Wi-Fi"] },
  { name: "Salle Duo", type: "MULTI_PERSON", capacity: 2, equipment: ["table", "prise", "Wi-Fi"] },
  { name: "Salle Réunion A", type: "MEETING", capacity: 8, equipment: ["projecteur", "tableau blanc", "visio"] },
  { name: "Salle Formation", type: "TRAINING", capacity: 20, equipment: ["projecteur", "sonorisation"] },
];

/** Date relative to today at the given local time. */
function at(daysFromToday: number, hour: number, minute = 0) {
  return setMinutes(setHours(addDays(startOfDay(new Date()), daysFromToday), hour), minute);
}

async function main() {
  const userIds: Record<string, string> = {};
  for (const u of USERS) {
    const passwordHash = await bcrypt.hash(u.password, 12);
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName, role: u.role, clientType: u.clientType ?? null, active: true, passwordHash },
      create: { email: u.email, fullName: u.fullName, role: u.role, clientType: u.clientType, passwordHash },
    });
    userIds[u.email] = user.id;
  }

  const roomIds: Record<string, string> = {};
  for (const r of ROOMS) {
    const existing = await prisma.room.findFirst({ where: { name: r.name } });
    const data = { type: r.type, capacity: r.capacity, equipment: JSON.stringify(r.equipment), active: true };
    const room = existing
      ? await prisma.room.update({ where: { id: existing.id }, data })
      : await prisma.room.create({ data: { name: r.name, ...data } });
    roomIds[r.name] = room.id;
  }

  await prisma.centerSettings.upsert({
    where: { id: "singleton" },
    update: { openingTime: "08:00", closingTime: "20:00", maxDurationMinutes: 240, bufferMinutes: 15 },
    create: { id: "singleton", openingTime: "08:00", closingTime: "20:00", maxDurationMinutes: 240, bufferMinutes: 15 },
  });

  // US-10: default price grid, in millimes (1 TND = 1000 millimes).
  const RATES: { type: RoomType; hourlyMillimes: number; dailyMillimes: number }[] = [
    { type: "INDIVIDUAL", hourlyMillimes: 3000, dailyMillimes: 15000 },
    { type: "MULTI_PERSON", hourlyMillimes: 5000, dailyMillimes: 25000 },
    { type: "MEETING", hourlyMillimes: 8000, dailyMillimes: 40000 },
    { type: "TRAINING", hourlyMillimes: 12000, dailyMillimes: 60000 },
  ];
  for (const r of RATES) {
    await prisma.roomRate.upsert({
      where: { type: r.type },
      update: { hourlyMillimes: r.hourlyMillimes, dailyMillimes: r.dailyMillimes },
      create: r,
    });
  }

  // Demo bookings, relative to today. Search tomorrow 10:00–11:00 for 5 people:
  // "Salle Réunion A" is taken, only "Salle Formation" shows up.
  // etudiant@calma.tn has upcoming and past bookings for "Mes réservations" (US-09).
  // Today's rows are the US-14 planning demo: several rooms, paid and unpaid.
  const student = userIds["etudiant@calma.tn"];
  const pupil = userIds["eleve@calma.tn"];
  const dev = userIds["dev@calma.tn"];
  const entrepreneur = userIds["entrepreneur@calma.tn"];
  const paymentAgent = userIds["paiement@calma.tn"];

  // Receipts and notifications reference bookings, so clear them first.
  await prisma.receipt.deleteMany();
  await prisma.receiptCounter.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.subscription.deleteMany();
  const studentSubscription = await prisma.subscription.create({
    data: {
      userId: student,
      plan: "MONTHLY",
      startAt: at(-5, 0),
      endAt: at(25, 23, 59),
      hoursIncluded: 30,
      hoursUsed: 3,
      priceMillimes: 20000,
      discountPercent: 20,
    },
  });

  const BOOKINGS = [
    { userId: entrepreneur, roomId: roomIds["Salle Réunion A"], startAt: at(1, 10), endAt: at(1, 12), participants: 6, totalMillimes: 16000 },
    { userId: student, roomId: roomIds["Salle Solo 1"], startAt: at(1, 14), endAt: at(1, 16), participants: 1, totalMillimes: 6000 },
    { userId: dev, roomId: roomIds["Salle Formation"], startAt: at(2, 9), endAt: at(2, 13), participants: 15, totalMillimes: 48000 },
    { userId: student, roomId: roomIds["Salle Duo"], startAt: at(0, 18), endAt: at(0, 20), participants: 2, totalMillimes: 10000 },
    { userId: student, roomId: roomIds["Salle Duo"], startAt: at(5, 10), endAt: at(5, 12), participants: 2, status: "CANCELLED", totalMillimes: 10000 },
    { userId: student, roomId: roomIds["Salle Solo 1"], startAt: at(-3, 9), endAt: at(-3, 11), participants: 1, totalMillimes: 6000 },
    { userId: student, roomId: roomIds["Salle Réunion A"], startAt: at(-10, 14), endAt: at(-10, 16), participants: 5, totalMillimes: 16000 },
    // Today — planning (US-14)
    { userId: pupil, roomId: roomIds["Salle Solo 1"], startAt: at(0, 9), endAt: at(0, 11), participants: 1, totalMillimes: 6000, paymentStatus: "PAID", paidAt: at(0, 8, 45), paymentMethod: "CASH", paidById: paymentAgent },
    { userId: student, roomId: roomIds["Salle Duo"], startAt: at(0, 9, 30), endAt: at(0, 12, 30), participants: 2, totalMillimes: 12000, discountMillimes: 3000, subscriptionId: studentSubscription.id, subscriptionHoursUsed: 3, paymentStatus: "PAID", paidAt: at(0, 9), paymentMethod: "CARD", paidById: paymentAgent },
    { userId: entrepreneur, roomId: roomIds["Salle Réunion A"], startAt: at(0, 14), endAt: at(0, 16), participants: 6, totalMillimes: 16000 },
    { userId: dev, roomId: roomIds["Salle Formation"], startAt: at(0, 14), endAt: at(0, 18), participants: 15, totalMillimes: 48000 },
    { userId: student, roomId: roomIds["Salle Réunion A"], startAt: at(0, 16, 30), endAt: at(0, 18), participants: 4, totalMillimes: 16000, paymentStatus: "PAID", paidAt: at(0, 16), paymentMethod: "CASH", paidById: paymentAgent },
  ];
  await prisma.booking.createMany({ data: BOOKINGS });

  // TS-02: one confirmed, paid booking already owns receipt #1, so the demo can
  // open a printable receipt immediately and the next receipt issued is #2.
  const receipted = await prisma.booking.findFirstOrThrow({
    where: {
      userId: student,
      roomId: roomIds["Salle Réunion A"],
      startAt: at(0, 16, 30),
      paymentStatus: "PAID",
    },
    select: { id: true, totalMillimes: true, paidAt: true },
  });
  await prisma.receipt.create({
    data: {
      number: 1,
      bookingId: receipted.id,
      amountMillimes: receipted.totalMillimes ?? 0,
      issuedById: paymentAgent,
      issuedAt: receipted.paidAt ?? at(0, 16),
    },
  });
  await prisma.receiptCounter.create({ data: { id: "receipt", lastNumber: 1 } });

  // B-03: give the demo client a confirmation per upcoming booking, plus the
  // reminders that are already due (sessions starting within 24 hours).
  const now = new Date();
  const upcoming = await prisma.booking.findMany({
    where: { status: "CONFIRMED", startAt: { gt: now } },
    include: { room: { select: { name: true } } },
  });
  for (const booking of upcoming) {
    await prisma.notification.upsert({
      where: { bookingId_type: { bookingId: booking.id, type: "CONFIRMATION" } },
      update: {},
      create: {
        userId: booking.userId,
        bookingId: booking.id,
        type: "CONFIRMATION",
        message: buildConfirmationMessage({
          roomName: booking.room.name,
          startAt: booking.startAt,
          endAt: booking.endAt,
        }),
      },
    });
    if (isReminderDue(booking, now)) {
      await prisma.notification.upsert({
        where: { bookingId_type: { bookingId: booking.id, type: "REMINDER" } },
        update: {},
        create: {
          userId: booking.userId,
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

  console.log(`Seed OK: ${USERS.length} utilisateurs, ${ROOMS.length} salles, ${BOOKINGS.length} réservations de démo, 1 reçu.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
