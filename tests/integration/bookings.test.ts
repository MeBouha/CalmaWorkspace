import { addDays, addHours } from "date-fns";
import { prisma } from "@/lib/prisma";
import { getClientBookings, cancelBooking } from "@/lib/bookings";
import { createUser, disconnect, resetDb } from "../helpers";

const NOW = new Date("2026-12-10T12:00:00");

async function book(userId: string, roomId: string, startAt: Date, hours = 2, status = "CONFIRMED") {
  return prisma.booking.create({ data: { userId, roomId, startAt, endAt: addHours(startAt, hours), participants: 1, status } });
}

beforeEach(resetDb);
afterAll(disconnect);

describe("US-09 client sees upcoming and past bookings", () => {
  it("splits bookings into upcoming (soonest first) and past (latest first)", async () => {
    const client = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    const next = await book(client.id, room.id, addDays(NOW, 1));
    const later = await book(client.id, room.id, addDays(NOW, 7));
    const yesterday = await book(client.id, room.id, addDays(NOW, -1));
    const lastMonth = await book(client.id, room.id, addDays(NOW, -30));

    const { upcoming, past } = await getClientBookings(client.id, NOW);
    expect(upcoming.map((b) => b.id)).toEqual([next.id, later.id]);
    expect(past.map((b) => b.id)).toEqual([yesterday.id, lastMonth.id]);
    expect(upcoming[0]).toMatchObject({ roomName: "Solo", roomType: "INDIVIDUAL", participants: 1, status: "CONFIRMED" });
  });

  it("counts a booking in progress as upcoming and one that just ended as past", async () => {
    const client = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Duo", type: "MULTI_PERSON", capacity: 2 } });
    const ongoing = await book(client.id, room.id, addHours(NOW, -1));
    const justEnded = await book(client.id, room.id, addHours(NOW, -2));

    const { upcoming, past } = await getClientBookings(client.id, NOW);
    expect(upcoming.map((b) => b.id)).toEqual([ongoing.id]);
    expect(past.map((b) => b.id)).toEqual([justEnded.id]);
  });

  it("splits cancelled bookings into their own section, never upcoming", async () => {
    const client = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    const cancelled = await book(client.id, room.id, addDays(NOW, 2), 2, "CANCELLED");
    const upcoming = await book(client.id, room.id, addDays(NOW, 3));

    const result = await getClientBookings(client.id, NOW);
    expect(result.upcoming.map((b) => b.id)).toEqual([upcoming.id]);
    expect(result.cancelled.map((b) => b.id)).toEqual([cancelled.id]);
    expect(result.cancelled[0].status).toBe("CANCELLED");
  });

  it("only returns the client's own bookings", async () => {
    const me = await createUser("CLIENT");
    const other = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    const mine = await book(me.id, room.id, addDays(NOW, 1));
    await book(other.id, room.id, addDays(NOW, 2));
    await book(other.id, room.id, addDays(NOW, -2));

    const { upcoming, past } = await getClientBookings(me.id, NOW);
    expect(upcoming.map((b) => b.id)).toEqual([mine.id]);
    expect(past).toEqual([]);
  });
});

describe("US-09 client cancels a booking", () => {
  it("cancels a confirmed booking more than 2h away and frees the slot", async () => {
    const client = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    const b = await book(client.id, room.id, addDays(NOW, 1));

    const result = await cancelBooking(client.id, b.id, NOW);
    expect(result.ok).toBe(true);

    const after = await prisma.booking.findUnique({ where: { id: b.id } });
    expect(after?.status).toBe("CANCELLED");
    // Soft cancel: the row is kept for history.
    expect(after).not.toBeNull();
  });

  it("refuses to cancel less than 2h before the start", async () => {
    const client = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    const b = await book(client.id, room.id, addHours(NOW, 1));

    const result = await cancelBooking(client.id, b.id, NOW);
    expect(result).toEqual({ ok: false, reason: "too_late" });
    const after = await prisma.booking.findUnique({ where: { id: b.id } });
    expect(after?.status).toBe("CONFIRMED");
  });

  it("allows cancelling exactly at the 2h boundary", async () => {
    const client = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    const b = await book(client.id, room.id, addHours(NOW, 2));

    const result = await cancelBooking(client.id, b.id, NOW);
    expect(result.ok).toBe(true);
  });

  it("refuses to cancel an already cancelled booking", async () => {
    const client = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    const b = await book(client.id, room.id, addDays(NOW, 1), 2, "CANCELLED");

    const result = await cancelBooking(client.id, b.id, NOW);
    expect(result).toEqual({ ok: false, reason: "already_cancelled" });
  });

  it("refuses to cancel another client's booking", async () => {
    const me = await createUser("CLIENT");
    const other = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    const theirs = await book(other.id, room.id, addDays(NOW, 1));

    const result = await cancelBooking(me.id, theirs.id, NOW);
    expect(result).toEqual({ ok: false, reason: "not_found" });
    const after = await prisma.booking.findUnique({ where: { id: theirs.id } });
    expect(after?.status).toBe("CONFIRMED");
  });

  it("returns not_found for an unknown id", async () => {
    const client = await createUser("CLIENT");
    const result = await cancelBooking(client.id, "does-not-exist", NOW);
    expect(result).toEqual({ ok: false, reason: "not_found" });
  });
});
