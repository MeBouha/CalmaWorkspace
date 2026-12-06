import { addDays, addHours } from "date-fns";
import { prisma } from "@/lib/prisma";
import { getClientBookings } from "@/lib/bookings";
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

  it("keeps cancelled bookings visible with their status", async () => {
    const client = await createUser("CLIENT");
    const room = await prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
    await book(client.id, room.id, addDays(NOW, 2), 2, "CANCELLED");

    const { upcoming } = await getClientBookings(client.id, NOW);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0].status).toBe("CANCELLED");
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
