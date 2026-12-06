import { addDays, format } from "date-fns";
import { POST as createBooking } from "@/app/api/bookings/route";
import { prisma } from "@/lib/prisma";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

const DAY = format(addDays(new Date(), 5), "yyyy-MM-dd");

const at = (hour: number, minute = 0) =>
  new Date(`${DAY}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`);

type Client = Awaited<ReturnType<typeof createUser>>;
type BookingBody = {
  roomId: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  participants: number;
};

function body(roomId: string, overrides: Partial<BookingBody> = {}): BookingBody {
  return { roomId, date: DAY, startTime: "10:00", durationMinutes: 60, participants: 2, ...overrides };
}

async function post(client: Client | null, payload: unknown) {
  return createBooking(
    await makeRequest("/api/bookings", {
      method: "POST",
      ...(client ? { user: client } : {}),
      body: payload,
    }),
  );
}

function seedRoom(
  overrides: Partial<{ name: string; capacity: number; active: boolean }> = {},
) {
  return prisma.room.create({
    data: { name: "Salle Réunion", type: "MEETING", capacity: 8, active: true, ...overrides },
  });
}

function seedBooking(
  roomId: string,
  userId: string,
  startAt: Date,
  endAt: Date,
  status = "CONFIRMED",
) {
  return prisma.booking.create({
    data: { roomId, userId, startAt, endAt, participants: 1, status },
  });
}

beforeEach(resetDb);
afterAll(disconnect);

describe("US-08 booking authorisation", () => {
  it("refuses an unauthenticated request", async () => {
    const room = await seedRoom();
    expect((await post(null, body(room.id))).status).toBe(401);
  });

  it.each(["MANAGER", "FOLLOW_UP_AGENT", "PAYMENT_AGENT"] as const)("refuses a %s", async (role) => {
    const room = await seedRoom();
    const user = await createUser(role);
    expect((await post(user, body(room.id))).status).toBe(403);
  });
});

describe("US-08 slot and input refusals", () => {
  it("refuses malformed input and returns field errors", async () => {
    const client = await createUser("CLIENT");
    const res = await post(client, {
      roomId: "",
      date: "2026-02-30",
      startTime: "10:00",
      durationMinutes: 0,
      participants: 0,
    });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.fieldErrors).toMatchObject({
      roomId: expect.any(String),
      date: expect.any(String),
      durationMinutes: "La durée doit être supérieure à 0.",
      participants: "Le nombre de personnes doit être supérieur à 0.",
    });
  });

  it("refuses a slot that starts before opening", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const res = await post(client, body(room.id, { startTime: "07:30" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/08:00 et 20:00/);
  });

  it("refuses a slot that ends after closing", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    expect((await post(client, body(room.id, { startTime: "19:30" }))).status).toBe(400);
  });

  it("refuses a duration above the maximum", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const res = await post(client, body(room.id, { durationMinutes: 300 }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/240 minutes/);
  });

  it("refuses a date in the past", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const yesterday = format(addDays(new Date(), -1), "yyyy-MM-dd");
    const res = await post(client, body(room.id, { date: yesterday }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/passée/);
  });
});

describe("US-08 room and capacity refusals", () => {
  it("refuses an unknown room", async () => {
    const client = await createUser("CLIENT");
    const res = await post(client, body("does-not-exist"));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Cette salle n'existe pas.");
  });

  it("refuses an inactive room", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom({ active: false });
    const res = await post(client, body(room.id));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Cette salle n'est pas disponible.");
  });

  it("refuses more participants than the room can hold", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom({ capacity: 2 });
    const res = await post(client, body(room.id, { participants: 3 }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Cette salle accueille au maximum 2 personnes.");
  });

  it("accepts participants exactly at capacity", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom({ capacity: 2 });
    expect((await post(client, body(room.id, { participants: 2 }))).status).toBe(201);
  });
});

describe("US-08 overlap refusals", () => {
  it("refuses a slot that overlaps an existing confirmed booking", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(room.id, client.id, at(10), at(11));

    const res = await post(client, body(room.id, { startTime: "10:30" }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/plus disponible/);
  });

  it("refuses a slot inside the buffer after an existing booking", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(room.id, client.id, at(10), at(11));
    expect((await post(client, body(room.id, { startTime: "11:10" }))).status).toBe(409);
  });

  it("accepts a slot that starts exactly when the buffer ends", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(room.id, client.id, at(10), at(11));
    expect((await post(client, body(room.id, { startTime: "11:15" }))).status).toBe(201);
  });

  it("never blocks a room with a cancelled booking", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(room.id, client.id, at(10), at(11), "CANCELLED");
    expect((await post(client, body(room.id))).status).toBe(201);
  });

  it("refuses another client's slot too", async () => {
    const first = await createUser("CLIENT");
    const second = await createUser("CLIENT");
    const room = await seedRoom();
    expect((await post(first, body(room.id))).status).toBe(201);
    expect((await post(second, body(room.id))).status).toBe(409);
  });

  it("accepts a slot that ends exactly at closing time", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    expect((await post(client, body(room.id, { startTime: "19:00" }))).status).toBe(201);
  });

  it("writes no booking when a request is refused", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    await seedBooking(room.id, client.id, at(10), at(11));
    const before = await prisma.booking.count();

    expect((await post(client, body(room.id, { startTime: "10:30" }))).status).toBe(409);
    expect((await post(client, body(room.id, { participants: 99 }))).status).toBe(400);
    expect((await post(client, body(room.id, { startTime: "07:00" }))).status).toBe(400);
    expect((await post(client, body("does-not-exist"))).status).toBe(404);

    expect(await prisma.booking.count()).toBe(before);
  });
});
