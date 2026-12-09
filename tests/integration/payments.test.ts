import { addDays, addHours } from "date-fns";
import { prisma } from "@/lib/prisma";
import { GET } from "@/app/api/agent/payments/route";
import { POST as issueReceipt } from "@/app/api/agent/payments/[bookingId]/receipt/route";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

async function seedBooking(options: { status?: string; totalMillimes?: number | null; paid?: boolean } = {}) {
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
      totalMillimes: options.totalMillimes === undefined ? 8000 : options.totalMillimes,
      ...(options.paid ? { paymentStatus: "PAID", paidAt: new Date(), paymentMethod: "CASH" } : {}),
    },
  });
  return { client, room, booking };
}

function issueRequest(user: { id: string; role: "PAYMENT_AGENT" | "CLIENT" | "MANAGER" | "FOLLOW_UP_AGENT"; fullName: string }, bookingId: string) {
  return makeRequest(`/api/agent/payments/${bookingId}/receipt`, { method: "POST", user });
}

beforeEach(resetDb);
afterAll(disconnect);

describe("US-13 GET /api/agent/payments", () => {
  it("rejects anonymous with 401", async () => {
    const res = await GET(await makeRequest("/api/agent/payments"));
    expect(res.status).toBe(401);
  });

  it("rejects non-payment roles with 403", async () => {
    const client = await createUser("CLIENT");
    const manager = await createUser("MANAGER");
    expect((await GET(await makeRequest("/api/agent/payments", { user: client }))).status).toBe(403);
    expect((await GET(await makeRequest("/api/agent/payments", { user: manager }))).status).toBe(403);
  });

  it("lists only confirmed bookings with their receipt status", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const { booking } = await seedBooking();
    await seedBooking({ status: "CANCELLED" });

    const res = await GET(await makeRequest("/api/agent/payments", { user: agent }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.bookings).toHaveLength(1);
    expect(body.bookings[0]).toMatchObject({
      id: booking.id,
      roomName: "Salle Réunion",
      roomType: "MEETING",
      totalMillimes: 8000,
      paymentStatus: "UNPAID",
      paidAt: null,
      paymentMethod: null,
      receipt: null,
    });
  });
});

describe("US-13 POST /api/agent/payments/:bookingId/receipt", () => {
  it("rejects anonymous with 401 and other roles with 403", async () => {
    const { booking } = await seedBooking();
    const client = await createUser("CLIENT");

    const anon = await issueReceipt(await makeRequest(`/api/agent/payments/${booking.id}/receipt`, { method: "POST" }), {
      params: Promise.resolve({ bookingId: booking.id }),
    });
    expect(anon.status).toBe(401);

    const forbidden = await issueReceipt(await issueRequest(client, booking.id), {
      params: Promise.resolve({ bookingId: booking.id }),
    });
    expect(forbidden.status).toBe(403);
  });

  it("issues a numbered receipt with the booking, client and agent details", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const { booking, client } = await seedBooking({ paid: true });

    const res = await issueReceipt(await issueRequest(agent, booking.id), {
      params: Promise.resolve({ bookingId: booking.id }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.receipt).toMatchObject({
      number: 1,
      numberLabel: "REC-000001",
      bookingId: booking.id,
      amountMillimes: 8000,
      issuedById: agent.id,
      issuedByName: agent.fullName,
      booking: { clientName: client.fullName, roomName: "Salle Réunion", roomType: "MEETING", participants: 4 },
    });

    const saved = await prisma.receipt.findUnique({ where: { bookingId: booking.id } });
    expect(saved?.number).toBe(1);
    expect(saved?.amountMillimes).toBe(8000);
  });

  it("gives consecutive numbers to different bookings", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const first = await seedBooking({ paid: true });
    const second = await seedBooking({ paid: true, totalMillimes: 4000 });

    const res1 = await issueReceipt(await issueRequest(agent, first.booking.id), {
      params: Promise.resolve({ bookingId: first.booking.id }),
    });
    const res2 = await issueReceipt(await issueRequest(agent, second.booking.id), {
      params: Promise.resolve({ bookingId: second.booking.id }),
    });

    expect((await res1.json()).receipt.number).toBe(1);
    expect((await res2.json()).receipt.number).toBe(2);
    expect(await prisma.receipt.count()).toBe(2);
  });

  it("refuses a second receipt for the same booking", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const { booking } = await seedBooking({ paid: true });

    const first = await issueReceipt(await issueRequest(agent, booking.id), {
      params: Promise.resolve({ bookingId: booking.id }),
    });
    expect(first.status).toBe(201);

    const duplicate = await issueReceipt(await issueRequest(agent, booking.id), {
      params: Promise.resolve({ bookingId: booking.id }),
    });
    expect(duplicate.status).toBe(409);
    expect(await prisma.receipt.count()).toBe(1);
  });

  it("refuses a receipt before the payment is recorded", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const { booking } = await seedBooking();

    const res = await issueReceipt(await issueRequest(agent, booking.id), {
      params: Promise.resolve({ bookingId: booking.id }),
    });

    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("paiement");
    expect(await prisma.receipt.count()).toBe(0);
  });

  it("refuses a receipt when the booking has no price snapshot", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const { booking } = await seedBooking({ paid: true, totalMillimes: null });

    const res = await issueReceipt(await issueRequest(agent, booking.id), {
      params: Promise.resolve({ bookingId: booking.id }),
    });

    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("montant");
    expect(await prisma.receipt.count()).toBe(0);
  });

  it("refuses a cancelled booking and an unknown booking", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const cancelled = await seedBooking({ status: "CANCELLED" });

    const cancelledRes = await issueReceipt(await issueRequest(agent, cancelled.booking.id), {
      params: Promise.resolve({ bookingId: cancelled.booking.id }),
    });
    expect(cancelledRes.status).toBe(409);

    const missing = await issueReceipt(await issueRequest(agent, "does-not-exist"), {
      params: Promise.resolve({ bookingId: "does-not-exist" }),
    });
    expect(missing.status).toBe(404);
  });
});
