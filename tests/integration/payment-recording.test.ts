import { addDays, addHours } from "date-fns";
import { prisma } from "@/lib/prisma";
import { PATCH as recordPayment } from "@/app/api/agent/payments/[bookingId]/payment/route";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

async function seedBooking(options: { status?: string; paymentStatus?: string } = {}) {
  const client = await createUser("CLIENT");
  const room = await prisma.room.create({
    data: { name: "Salle Réunion", type: "MEETING", capacity: 8 },
  });
  const startAt = addDays(new Date(), 1);
  const booking = await prisma.booking.create({
    data: {
      userId: client.id,
      roomId: room.id,
      startAt,
      endAt: addHours(startAt, 2),
      participants: 4,
      status: options.status ?? "CONFIRMED",
      paymentStatus: options.paymentStatus ?? "UNPAID",
      totalMillimes: 8000,
    },
  });
  return { client, room, booking };
}

function paymentRequest(user: { id: string; role: "PAYMENT_AGENT" | "CLIENT" | "MANAGER" | "FOLLOW_UP_AGENT"; fullName: string }, bookingId: string, body: unknown = { method: "CASH" }) {
  return makeRequest(`/api/agent/payments/${bookingId}/payment`, { method: "PATCH", body, user });
}

function params(bookingId: string) {
  return { params: Promise.resolve({ bookingId }) };
}

beforeEach(resetDb);
afterAll(disconnect);

describe("US-12 PATCH /api/agent/payments/:bookingId/payment", () => {
  it("rejects anonymous with 401 and other roles with 403", async () => {
    const { booking } = await seedBooking();
    const client = await createUser("CLIENT");

    const anon = await recordPayment(
      await makeRequest(`/api/agent/payments/${booking.id}/payment`, { method: "PATCH", body: { method: "CASH" } }),
      params(booking.id),
    );
    expect(anon.status).toBe(401);

    const forbidden = await recordPayment(await paymentRequest(client, booking.id), params(booking.id));
    expect(forbidden.status).toBe(403);
  });

  it("rejects an unknown payment method", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const { booking } = await seedBooking();

    const res = await recordPayment(await paymentRequest(agent, booking.id, { method: "BITCOIN" }), params(booking.id));

    expect(res.status).toBe(400);
    expect((await res.json()).fieldErrors.method).toBeDefined();
  });

  it("records a cash payment with the agent and the moment", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const { booking } = await seedBooking();

    const res = await recordPayment(await paymentRequest(agent, booking.id, { method: "CASH" }), params(booking.id));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.payment).toMatchObject({
      bookingId: booking.id,
      paymentStatus: "PAID",
      paymentMethod: "CASH",
      paidByName: agent.fullName,
    });

    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(saved.paymentStatus).toBe("PAID");
    expect(saved.paymentMethod).toBe("CASH");
    expect(saved.paidById).toBe(agent.id);
    expect(saved.paidAt).not.toBeNull();
    expect(Math.abs(saved.paidAt!.getTime() - Date.now())).toBeLessThan(10_000);
  });

  it("refuses a second payment for the same booking", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const { booking } = await seedBooking();

    const first = await recordPayment(await paymentRequest(agent, booking.id), params(booking.id));
    expect(first.status).toBe(200);

    const second = await recordPayment(
      await paymentRequest(agent, booking.id, { method: "CARD" }),
      params(booking.id),
    );

    expect(second.status).toBe(409);
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(saved.paymentMethod).toBe("CASH");
  });

  it("refuses a cancelled booking and an unknown booking", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const cancelled = await seedBooking({ status: "CANCELLED" });

    const cancelledRes = await recordPayment(await paymentRequest(agent, cancelled.booking.id), params(cancelled.booking.id));
    expect(cancelledRes.status).toBe(409);

    const missing = await recordPayment(await paymentRequest(agent, "does-not-exist"), params("does-not-exist"));
    expect(missing.status).toBe(404);
  });
});
