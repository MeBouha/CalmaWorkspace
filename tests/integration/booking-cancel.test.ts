import { addDays, addHours } from "date-fns";
import { prisma } from "@/lib/prisma";
import { PATCH } from "@/app/api/bookings/[id]/cancel/route";
import { createUser, disconnect, idParams, makeRequest, resetDb } from "../helpers";

beforeEach(resetDb);
afterAll(disconnect);

async function book(userId: string, roomId: string, startAt: Date, status = "CONFIRMED") {
  return prisma.booking.create({
    data: { userId, roomId, startAt, endAt: addHours(startAt, 2), participants: 1, status },
  });
}

async function room() {
  return prisma.room.create({ data: { name: "Solo", type: "INDIVIDUAL", capacity: 1 } });
}

describe("PATCH /api/bookings/:id/cancel", () => {
  it("rejects an anonymous request with 401", async () => {
    const r = await room();
    const client = await createUser("CLIENT");
    const b = await book(client.id, r.id, addDays(new Date(), 3));

    const res = await PATCH(await makeRequest(`/api/bookings/${b.id}/cancel`, { method: "PATCH" }), idParams(b.id));
    expect(res.status).toBe(401);
  });

  it("rejects a non-client role with 403", async () => {
    const r = await room();
    const manager = await createUser("MANAGER");
    const client = await createUser("CLIENT");
    const b = await book(client.id, r.id, addDays(new Date(), 3));

    const res = await PATCH(
      await makeRequest(`/api/bookings/${b.id}/cancel`, { method: "PATCH", user: manager }),
      idParams(b.id),
    );
    expect(res.status).toBe(403);
  });

  it("cancels the client's own booking and returns it", async () => {
    const r = await room();
    const client = await createUser("CLIENT");
    const b = await book(client.id, r.id, addDays(new Date(), 3));

    const res = await PATCH(
      await makeRequest(`/api/bookings/${b.id}/cancel`, { method: "PATCH", user: client }),
      idParams(b.id),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.booking.status).toBe("CANCELLED");
    expect(body.booking.id).toBe(b.id);
  });

  it("returns 404 for another client's booking", async () => {
    const r = await room();
    const me = await createUser("CLIENT");
    const other = await createUser("CLIENT");
    const theirs = await book(other.id, r.id, addDays(new Date(), 3));

    const res = await PATCH(
      await makeRequest(`/api/bookings/${theirs.id}/cancel`, { method: "PATCH", user: me }),
      idParams(theirs.id),
    );
    expect(res.status).toBe(404);
  });

  it("returns 409 when the booking is already cancelled", async () => {
    const r = await room();
    const client = await createUser("CLIENT");
    const b = await book(client.id, r.id, addDays(new Date(), 3), "CANCELLED");

    const res = await PATCH(
      await makeRequest(`/api/bookings/${b.id}/cancel`, { method: "PATCH", user: client }),
      idParams(b.id),
    );
    expect(res.status).toBe(409);
  });

  it("returns 400 when less than 2h before the start", async () => {
    const r = await room();
    const client = await createUser("CLIENT");
    const b = await book(client.id, r.id, addHours(new Date(), 1));

    const res = await PATCH(
      await makeRequest(`/api/bookings/${b.id}/cancel`, { method: "PATCH", user: client }),
      idParams(b.id),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("2 heures");
  });
});
