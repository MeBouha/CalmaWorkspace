import { addDays, format } from "date-fns";
import { POST as createBooking } from "@/app/api/bookings/route";
import { prisma } from "@/lib/prisma";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

const DAY = format(addDays(new Date(), 5), "yyyy-MM-dd");

async function seed() {
  const client = await createUser("CLIENT");
  const room = await prisma.room.create({
    data: { name: "Réunion", type: "MEETING", capacity: 8, equipment: JSON.stringify(["Wi-Fi"]) },
  });
  return { client, room };
}

beforeEach(resetDb);
afterAll(disconnect);

describe("US-07/US-11 create booking", () => {
  it("creates a booking and stores the computed price", async () => {
    const { client, room } = await seed();
    const res = await createBooking(
      await makeRequest("/api/bookings", {
        method: "POST",
        user: client,
        body: { roomId: room.id, date: DAY, startTime: "10:00", durationMinutes: 60, participants: 4 },
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.booking).toMatchObject({
      roomId: room.id,
      roomName: "Réunion",
      roomType: "MEETING",
      participants: 4,
      status: "CONFIRMED",
      totalMillimes: 8000,
    });
    const saved = await prisma.booking.findUnique({ where: { id: body.booking.id } });
    expect(saved?.totalMillimes).toBe(8000);
    expect(saved?.userId).toBe(client.id);
  });

  it("rejects a conflicting slot", async () => {
    const { client, room } = await seed();
    const body = { roomId: room.id, date: DAY, startTime: "10:00", durationMinutes: 60, participants: 2 };
    const first = await createBooking(await makeRequest("/api/bookings", { method: "POST", user: client, body }));
    expect(first.status).toBe(201);
    const second = await createBooking(await makeRequest("/api/bookings", { method: "POST", user: client, body }));
    expect(second.status).toBe(409);
  });

  it("rejects over-capacity participants", async () => {
    const { client, room } = await seed();
    const res = await createBooking(
      await makeRequest("/api/bookings", {
        method: "POST",
        user: client,
        body: { roomId: room.id, date: DAY, startTime: "10:00", durationMinutes: 60, participants: 99 },
      }),
    );
    expect(res.status).toBe(400);
  });

  it("rejects unauthenticated and non-client users", async () => {
    const { room } = await seed();
    const manager = await createUser("MANAGER");
    const body = { roomId: room.id, date: DAY, startTime: "10:00", durationMinutes: 60, participants: 2 };
    const anon = await createBooking(await makeRequest("/api/bookings", { method: "POST", body }));
    expect(anon.status).toBe(401);
    const mgr = await createBooking(await makeRequest("/api/bookings", { method: "POST", user: manager, body }));
    expect(mgr.status).toBe(403);
  });

  it("validates required fields", async () => {
    const { client } = await seed();
    const res = await createBooking(
      await makeRequest("/api/bookings", { method: "POST", user: client, body: { date: "bad" } }),
    );
    expect(res.status).toBe(400);
  });
});
