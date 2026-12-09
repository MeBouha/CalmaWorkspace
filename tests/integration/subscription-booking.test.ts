import { addDays, format } from "date-fns";
import { GET as availability } from "@/app/api/availability/route";
import { POST as createBooking } from "@/app/api/bookings/route";
import { PATCH as cancelBooking } from "@/app/api/bookings/[id]/cancel/route";
import { prisma } from "@/lib/prisma";
import { createUser, disconnect, idParams, makeRequest, resetDb } from "../helpers";

const DAY = format(addDays(new Date(), 5), "yyyy-MM-dd");

type TestUser = Awaited<ReturnType<typeof createUser>>;

async function setup(options: { active?: boolean; hoursUsed?: number } = {}) {
  const { active = true, hoursUsed = 0 } = options;
  const client = await createUser("CLIENT");
  const room = await prisma.room.create({
    data: { name: "Réunion", type: "MEETING", capacity: 8, equipment: "[]" },
  });
  const subscription = await prisma.subscription.create({
    data: {
      userId: client.id,
      plan: "MONTHLY",
      startAt: addDays(new Date(), active ? -1 : -40),
      endAt: addDays(new Date(), active ? 20 : -10),
      hoursIncluded: 30,
      hoursUsed,
      priceMillimes: 20_000,
      discountPercent: 20,
    },
  });
  return { client, room, subscription };
}

async function search(client: TestUser, durationMinutes = 60, startTime = "10:00") {
  const qs = new URLSearchParams({
    date: DAY,
    startTime,
    durationMinutes: String(durationMinutes),
    participants: "2",
  });
  return availability(await makeRequest(`/api/availability?${qs}`, { user: client }));
}

async function book(
  client: TestUser,
  roomId: string,
  body: { startTime: string; durationMinutes: number; participants?: number },
) {
  return createBooking(
    await makeRequest("/api/bookings", {
      method: "POST",
      user: client,
      body: { roomId, date: DAY, participants: 2, ...body },
    }),
  );
}

beforeEach(resetDb);
afterAll(disconnect);

describe("B-01 subscription pricing", () => {
  it("keeps availability closed to anonymous users", async () => {
    const qs = new URLSearchParams({ date: DAY, startTime: "10:00", durationMinutes: "60", participants: "1" });
    const res = await availability(await makeRequest(`/api/availability?${qs}`));

    expect(res.status).toBe(401);
  });

  it("shows the discounted price and the remaining hours in availability", async () => {
    const { client } = await setup();

    const res = await search(client);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.subscription).toEqual({ discountPercent: 20, hoursRemaining: 30 });
    expect(body.rooms[0]).toMatchObject({
      name: "Réunion",
      totalMillimes: 6_400,
      discountMillimes: 1_600,
      subscriptionApplied: true,
    });
  });

  it("ignores an expired subscription", async () => {
    const { client } = await setup({ active: false });

    const body = await (await search(client)).json();

    expect(body.subscription).toBeNull();
    expect(body.rooms[0]).toMatchObject({ totalMillimes: 8_000, discountMillimes: 0, subscriptionApplied: false });
  });

  it("deducts the hours and stores the discounted total on the booking", async () => {
    const { client, room, subscription } = await setup();

    const res = await book(client, room.id, { startTime: "10:00", durationMinutes: 60 });
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.booking).toMatchObject({
      totalMillimes: 6_400,
      discountMillimes: 1_600,
      subscriptionHoursUsed: 1,
    });
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: body.booking.id } });
    expect(saved.subscriptionId).toBe(subscription.id);
    expect(saved.subscriptionHoursUsed).toBe(1);
    const updated = await prisma.subscription.findUniqueOrThrow({ where: { id: subscription.id } });
    expect(updated.hoursUsed).toBe(1);
  });

  it("bills normally and consumes nothing when the balance is too small", async () => {
    const { client, room, subscription } = await setup({ hoursUsed: 29 });

    const res = await book(client, room.id, { startTime: "10:00", durationMinutes: 120 });
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.booking).toMatchObject({
      totalMillimes: 16_000,
      discountMillimes: 0,
      subscriptionHoursUsed: 0,
    });
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: body.booking.id } });
    expect(saved.subscriptionId).toBeNull();
    const unchanged = await prisma.subscription.findUniqueOrThrow({ where: { id: subscription.id } });
    expect(unchanged.hoursUsed).toBe(29);
  });

  it("refunds the hours when the booking is cancelled in time", async () => {
    const { client, room, subscription } = await setup();
    const created = await book(client, room.id, { startTime: "10:00", durationMinutes: 120 });
    const bookingId = (await created.json()).booking.id;
    expect((await prisma.subscription.findUniqueOrThrow({ where: { id: subscription.id } })).hoursUsed).toBe(2);

    const res = await cancelBooking(
      await makeRequest(`/api/bookings/${bookingId}/cancel`, { method: "PATCH", user: client }),
      idParams(bookingId),
    );

    expect(res.status).toBe(200);
    const refunded = await prisma.subscription.findUniqueOrThrow({ where: { id: subscription.id } });
    expect(refunded.hoursUsed).toBe(0);
  });
});
