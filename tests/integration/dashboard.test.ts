import { addDays, addHours, setHours, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { GET } from "@/app/api/manager/dashboard/route";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

const NOW = new Date();

function at(daysAgo: number, hour: number, durationHours = 2) {
  const startAt = setHours(addDays(startOfDay(NOW), -daysAgo), hour);
  return { startAt, endAt: addHours(startAt, durationHours) };
}

async function seedRoom(name: string, active = true) {
  return prisma.room.create({ data: { name, type: "MEETING", capacity: 8, active } });
}

async function seedBooking(roomId: string, userId: string, daysAgo: number, hour: number, totalMillimes = 8000, status = "CONFIRMED") {
  return prisma.booking.create({
    data: { roomId, userId, ...at(daysAgo, hour), participants: 3, status, totalMillimes },
  });
}

beforeEach(resetDb);
afterAll(disconnect);

describe("B-04 GET /api/manager/dashboard", () => {
  it("rejects anonymous with 401 and non-managers with 403", async () => {
    const client = await createUser("CLIENT");
    const agent = await createUser("PAYMENT_AGENT");

    expect((await GET(await makeRequest("/api/manager/dashboard"))).status).toBe(401);
    expect((await GET(await makeRequest("/api/manager/dashboard", { user: client }))).status).toBe(403);
    expect((await GET(await makeRequest("/api/manager/dashboard", { user: agent }))).status).toBe(403);
  });

  it("returns occupancy, revenue and the most requested rooms", async () => {
    const manager = await createUser("MANAGER");
    const client = await createUser("CLIENT");
    const roomA = await seedRoom("Salle A");
    const roomB = await seedRoom("Salle B");
    await seedRoom("Salle fermée", false);

    await seedBooking(roomA.id, client.id, 1, 10, 8000);
    await seedBooking(roomA.id, client.id, 2, 10, 8000);
    await seedBooking(roomB.id, client.id, 3, 10, 5000);
    await seedBooking(roomB.id, client.id, 4, 10, 5000, "CANCELLED");

    const res = await GET(await makeRequest("/api/manager/dashboard", { user: manager }));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.period.days).toBe(30);
    expect(body.bookingCount).toBe(3);
    expect(body.revenueMillimes).toBe(21000);
    expect(body.bookedMinutes).toBe(360);
    // 2 active rooms * 720 open minutes * 30 days.
    expect(body.availableMinutes).toBe(43200);
    expect(body.occupancyRate).toBe(0.8);
    expect(body.mostRequestedRooms[0]).toMatchObject({ name: "Salle A", bookingCount: 2 });
    expect(body.mostRequestedRooms[1]).toMatchObject({ name: "Salle B", bookingCount: 1 });
  });

  it("honours the days query parameter", async () => {
    const manager = await createUser("MANAGER");

    const res = await GET(await makeRequest("/api/manager/dashboard?days=7", { user: manager }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.period.days).toBe(7);
    expect(body.availableMinutes).toBe(0);
  });

  it("rejects an invalid period with 400", async () => {
    const manager = await createUser("MANAGER");
    for (const days of ["0", "abc", "400"]) {
      const res = await GET(await makeRequest(`/api/manager/dashboard?days=${days}`, { user: manager }));
      expect(res.status).toBe(400);
    }
  });
});
