import { addDays, addHours, format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { GET, PATCH } from "@/app/api/notifications/route";
import { POST as createBooking } from "@/app/api/bookings/route";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

async function seedRoom(name = "Salle Duo") {
  return prisma.room.create({ data: { name, type: "MULTI_PERSON", capacity: 2 } });
}

async function seedBooking(userId: string, roomId: string, startAt: Date, status = "CONFIRMED") {
  return prisma.booking.create({
    data: {
      userId,
      roomId,
      startAt,
      endAt: addHours(startAt, 2),
      participants: 2,
      status,
      totalMillimes: 10000,
    },
  });
}

beforeEach(resetDb);
afterAll(disconnect);

describe("B-03 GET /api/notifications", () => {
  it("rejects anonymous calls with 401 and non-client roles with 403", async () => {
    const agent = await createUser("PAYMENT_AGENT");

    expect((await GET(await makeRequest("/api/notifications"))).status).toBe(401);
    expect((await GET(await makeRequest("/api/notifications", { user: agent }))).status).toBe(403);
  });

  it("creates a reminder once for a session starting within 24 hours", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const near = await seedBooking(client.id, room.id, addHours(new Date(), 2));
    const far = await seedBooking(client.id, room.id, addHours(new Date(), 48));

    const first = await GET(await makeRequest("/api/notifications", { user: client }));
    expect(first.status).toBe(200);
    const body = await first.json();

    expect(body.unreadCount).toBe(1);
    expect(body.notifications).toHaveLength(1);
    expect(body.notifications[0]).toMatchObject({
      type: "REMINDER",
      title: "Rappel avant la séance",
      bookingId: near.id,
      roomName: "Salle Duo",
      readAt: null,
    });
    expect(body.notifications[0].message).toContain("Salle Duo");
    expect(body.notifications.some((n: { bookingId: string }) => n.bookingId === far.id)).toBe(false);

    const second = await GET(await makeRequest("/api/notifications", { user: client }));
    expect((await second.json()).notifications).toHaveLength(1);
    expect(await prisma.notification.count({ where: { bookingId: near.id } })).toBe(1);
  });

  it("never reminds for cancelled or past bookings", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(client.id, room.id, addHours(new Date(), 2), "CANCELLED");
    await seedBooking(client.id, room.id, addHours(new Date(), -5));

    const res = await GET(await makeRequest("/api/notifications", { user: client }));

    expect((await res.json()).notifications).toHaveLength(0);
    expect(await prisma.notification.count()).toBe(0);
  });

  it("only returns the client's own notifications", async () => {
    const me = await createUser("CLIENT");
    const other = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(other.id, room.id, addHours(new Date(), 2));

    const mine = await GET(await makeRequest("/api/notifications", { user: me }));
    const theirs = await GET(await makeRequest("/api/notifications", { user: other }));

    expect((await mine.json()).notifications).toHaveLength(0);
    expect((await theirs.json()).notifications).toHaveLength(1);
  });
});

describe("B-03 confirmation on booking creation", () => {
  it("creates the confirmation in the same transaction as the booking", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom("Salle Réunion");
    const date = format(addDays(new Date(), 5), "yyyy-MM-dd");

    const created = await createBooking(
      await makeRequest("/api/bookings", {
        method: "POST",
        user: client,
        body: { roomId: room.id, date, startTime: "10:00", durationMinutes: 60, participants: 2 },
      }),
    );
    expect(created.status).toBe(201);
    const bookingId = (await created.json()).booking.id;

    const saved = await prisma.notification.findUnique({
      where: { bookingId_type: { bookingId, type: "CONFIRMATION" } },
    });
    expect(saved).not.toBeNull();
    expect(saved!.userId).toBe(client.id);
    expect(saved!.message).toContain("Salle Réunion");
    expect(saved!.message).toContain("confirmée");

    const list = await GET(await makeRequest("/api/notifications", { user: client }));
    const body = await list.json();
    expect(body.notifications).toHaveLength(1);
    expect(body.notifications[0]).toMatchObject({ type: "CONFIRMATION", bookingId, roomName: "Salle Réunion" });
  });
});

describe("B-03 PATCH /api/notifications", () => {
  it("marks one notification as read for its owner", async () => {
    const client = await createUser("CLIENT");
    const other = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(client.id, room.id, addHours(new Date(), 2));
    await seedBooking(other.id, room.id, addHours(new Date(), 3));
    const list = await GET(await makeRequest("/api/notifications", { user: client }));
    await GET(await makeRequest("/api/notifications", { user: other }));
    const notification = (await list.json()).notifications[0];

    const res = await PATCH(
      await makeRequest("/api/notifications", { method: "PATCH", user: client, body: { id: notification.id } }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ updated: 1, unreadCount: 0 });

    const saved = await prisma.notification.findUniqueOrThrow({ where: { id: notification.id } });
    expect(saved.readAt).not.toBeNull();
    expect(await prisma.notification.count({ where: { userId: other.id, readAt: null } })).toBe(1);
  });

  it("marks every notification as read when no id is given", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(client.id, room.id, addHours(new Date(), 2));
    await seedBooking(client.id, room.id, addHours(new Date(), 3));
    await GET(await makeRequest("/api/notifications", { user: client }));

    const res = await PATCH(await makeRequest("/api/notifications", { method: "PATCH", user: client }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ updated: 2, unreadCount: 0 });
    expect(await prisma.notification.count({ where: { userId: client.id, readAt: null } })).toBe(0);
  });

  it("rejects anonymous and non-client calls", async () => {
    const manager = await createUser("MANAGER");

    expect((await PATCH(await makeRequest("/api/notifications", { method: "PATCH" }))).status).toBe(401);
    expect(
      (await PATCH(await makeRequest("/api/notifications", { method: "PATCH", user: manager }))).status,
    ).toBe(403);
  });
});
