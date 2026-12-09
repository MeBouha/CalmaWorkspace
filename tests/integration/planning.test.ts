import { addDays, format, startOfDay } from "date-fns";
import { GET as planningRoute } from "@/app/api/planning/route";
import { prisma } from "@/lib/prisma";
import { buildSlot } from "@/lib/availability";
import { parseDateParam } from "@/lib/date-param";
import { getDailyPlanning } from "@/lib/planning";
import type { RoleName } from "@/lib/roles";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

const DAY = format(addDays(new Date(), 2), "yyyy-MM-dd");
const NEXT_DAY = format(addDays(new Date(), 3), "yyyy-MM-dd");

async function seed() {
  const alice = await createUser("CLIENT");
  const bob = await createUser("CLIENT");
  const makeRoom = (name: string, type: "INDIVIDUAL" | "MEETING" | "TRAINING", capacity: number, active = true) =>
    prisma.room.create({ data: { name, type, capacity, active, equipment: "[]" } });

  const roomA = await makeRoom("Salle A", "INDIVIDUAL", 1);
  const roomB = await makeRoom("Salle B", "MEETING", 8);
  const closedWithBookings = await makeRoom("Salle Fermée", "TRAINING", 20, false);
  await makeRoom("Salle Vide Fermée", "TRAINING", 20, false);

  // Salle A: two bookings plus a cancelled one that must stay hidden.
  await prisma.booking.create({
    data: {
      userId: alice.id,
      roomId: roomA.id,
      participants: 1,
      totalMillimes: 6000,
      ...buildSlot(DAY, "10:00", 60),
    },
  });
  await prisma.booking.create({
    data: {
      userId: bob.id,
      roomId: roomA.id,
      participants: 3,
      totalMillimes: 8000,
      paymentStatus: "PAID",
      paidAt: new Date(),
      ...buildSlot(DAY, "14:00", 60),
    },
  });
  await prisma.booking.create({
    data: {
      userId: alice.id,
      roomId: roomA.id,
      participants: 2,
      status: "CANCELLED",
      ...buildSlot(DAY, "11:00", 30),
    },
  });

  // Salle B: one booking today, one the next day (must be excluded).
  await prisma.booking.create({
    data: { userId: bob.id, roomId: roomB.id, participants: 5, paymentStatus: "PAID", ...buildSlot(DAY, "09:00", 120) },
  });
  await prisma.booking.create({
    data: { userId: alice.id, roomId: roomB.id, participants: 2, ...buildSlot(NEXT_DAY, "09:00", 60) },
  });

  // An inactive room still shows its bookings for the day.
  await prisma.booking.create({
    data: { userId: alice.id, roomId: closedWithBookings.id, participants: 10, ...buildSlot(DAY, "15:00", 60) },
  });

  return { alice, bob };
}

beforeEach(async () => {
  await resetDb();
});
afterAll(disconnect);

describe("US-14 getDailyPlanning", () => {
  it("groups the day's bookings by room, ordered by room name then start time", async () => {
    const { alice, bob } = await seed();

    const result = await getDailyPlanning(parseDateParam(DAY)!);

    expect(result.date).toEqual(startOfDay(parseDateParam(DAY)!));
    expect(result.rooms.map((room) => room.name)).toEqual(["Salle A", "Salle B", "Salle Fermée"]);
    expect(result.totalBookings).toBe(4);

    const [roomA, roomB, closed] = result.rooms;
    expect(roomA.bookings.map((booking) => format(booking.startAt, "HH:mm"))).toEqual(["10:00", "14:00"]);
    expect(roomA.bookings[0]).toMatchObject({
      clientName: alice.fullName,
      participants: 1,
      paymentStatus: "UNPAID",
      totalMillimes: 6000,
    });
    expect(roomA.bookings[1]).toMatchObject({
      clientName: bob.fullName,
      paymentStatus: "PAID",
      totalMillimes: 8000,
    });
    expect(roomB.bookings).toHaveLength(1);
    expect(closed).toMatchObject({ active: false });
    expect(closed.bookings).toHaveLength(1);
  });

  it("hides cancelled bookings and bookings from another day", async () => {
    await seed();

    const result = await getDailyPlanning(parseDateParam(DAY)!);
    const allBookings = result.rooms.flatMap((room) => room.bookings);

    expect(allBookings).toHaveLength(4);
    expect(allBookings.every((booking) => booking.startAt >= startOfDay(parseDateParam(DAY)!))).toBe(true);
    expect(allBookings.every((booking) => format(booking.startAt, "yyyy-MM-dd") === DAY)).toBe(true);
  });

  it("hides inactive rooms without bookings", async () => {
    await seed();

    const result = await getDailyPlanning(parseDateParam(DAY)!);

    expect(result.rooms.map((room) => room.name)).not.toContain("Salle Vide Fermée");
  });

  it("returns an empty planning for a day without bookings", async () => {
    await seed();

    const result = await getDailyPlanning(parseDateParam(format(addDays(new Date(), 30), "yyyy-MM-dd"))!);

    expect(result.totalBookings).toBe(0);
    expect(result.rooms.map((room) => room.name)).toEqual(["Salle A", "Salle B"]);
    expect(result.rooms.every((room) => room.bookings.length === 0)).toBe(true);
  });
});

async function callRoute(query = "", role?: RoleName) {
  const user = role ? await createUser(role) : undefined;
  return planningRoute(await makeRequest(`/api/planning${query}`, user ? { user } : {}));
}

describe("GET /api/planning", () => {
  it("rejects anonymous calls with 401", async () => {
    const res = await callRoute(`?date=${DAY}`);

    expect(res.status).toBe(401);
  });

  it.each(["CLIENT", "MANAGER", "PAYMENT_AGENT"] as const)("forbids %s with 403", async (role) => {
    const res = await callRoute(`?date=${DAY}`, role);

    expect(res.status).toBe(403);
  });

  it("rejects an invalid date with 400", async () => {
    const res = await callRoute("?date=2026-02-31", "FOLLOW_UP_AGENT");

    expect(res.status).toBe(400);
    expect((await res.json()).fieldErrors.date).toBeDefined();
  });

  it("returns the requested day's planning", async () => {
    const { alice } = await seed();

    const res = await callRoute(`?date=${DAY}`, "FOLLOW_UP_AGENT");
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.date).toBe(DAY);
    expect(body.totalBookings).toBe(4);
    expect(body.rooms.map((room: { name: string }) => room.name)).toEqual(["Salle A", "Salle B", "Salle Fermée"]);
    expect(body.rooms[0].bookings[0]).toMatchObject({
      clientName: alice.fullName,
      participants: 1,
      paymentStatus: "UNPAID",
      totalMillimes: 6000,
    });
    expect(body.rooms[0].bookings[0].startAt).toBe(buildSlot(DAY, "10:00", 60).startAt.toISOString());
  });

  it("defaults to today when the date is omitted", async () => {
    const user = await createUser("FOLLOW_UP_AGENT");
    await seed();
    await prisma.booking.create({
      data: {
        userId: user.id,
        roomId: (await prisma.room.findFirstOrThrow({ where: { name: "Salle A" } })).id,
        participants: 1,
        ...buildSlot(format(new Date(), "yyyy-MM-dd"), "17:00", 30),
      },
    });

    const res = await planningRoute(await makeRequest("/api/planning", { user }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.date).toBe(format(new Date(), "yyyy-MM-dd"));
    expect(body.totalBookings).toBe(1);
  });
});
