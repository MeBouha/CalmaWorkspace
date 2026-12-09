import { addDays, addHours } from "date-fns";
import { prisma } from "@/lib/prisma";
import { PATCH as cancelBookingRoute } from "@/app/api/bookings/[id]/cancel/route";
import { PATCH as processRefundRoute } from "@/app/api/agent/payments/[bookingId]/refund/route";
import { getRefundableBookings } from "@/lib/refunds";
import { createUser, disconnect, idParams, makeRequest, resetDb } from "../helpers";

beforeEach(resetDb);
afterAll(disconnect);

async function seedBooking(
  userId: string,
  roomId: string,
  startAt: Date,
  options: { paymentStatus?: "PAID" | "UNPAID"; totalMillimes?: number; status?: "CONFIRMED" | "CANCELLED" } = {},
) {
  return prisma.booking.create({
    data: {
      userId,
      roomId,
      startAt,
      endAt: addHours(startAt, 2),
      participants: 2,
      status: options.status ?? "CONFIRMED",
      totalMillimes: options.totalMillimes ?? 16000,
      paymentStatus: options.paymentStatus ?? "UNPAID",
      ...(options.paymentStatus === "PAID" ? { paidAt: new Date(), paymentMethod: "CASH" } : {}),
    },
  });
}

async function seedRoom() {
  return prisma.room.create({ data: { name: "Salle Réunion A", type: "MEETING", capacity: 8 } });
}

function bookingParams(bookingId: string) {
  return { params: Promise.resolve({ bookingId }) };
}

describe("B-02b cancellation refund rules", () => {
  it("computes a 100% pending refund when a paid booking is cancelled >= 24h before start", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const booking = await seedBooking(client.id, room.id, addDays(new Date(), 3), {
      paymentStatus: "PAID",
      totalMillimes: 16000,
    });

    const res = await cancelBookingRoute(
      await makeRequest(`/api/bookings/${booking.id}/cancel`, { method: "PATCH", user: client }),
      idParams(booking.id),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.booking.refundStatus).toBe("PENDING");
    expect(body.booking.refundMillimes).toBe(16000);
  });

  it("computes a 50% pending refund when a paid booking is cancelled between 2h and 24h before start", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const booking = await seedBooking(client.id, room.id, addHours(new Date(), 6), {
      paymentStatus: "PAID",
      totalMillimes: 16000,
    });

    const res = await cancelBookingRoute(
      await makeRequest(`/api/bookings/${booking.id}/cancel`, { method: "PATCH", user: client }),
      idParams(booking.id),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.booking.refundStatus).toBe("PENDING");
    expect(body.booking.refundMillimes).toBe(8000);
  });

  it("sets no refund when cancelling an unpaid booking", async () => {
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const booking = await seedBooking(client.id, room.id, addDays(new Date(), 3), {
      paymentStatus: "UNPAID",
      totalMillimes: 16000,
    });

    const res = await cancelBookingRoute(
      await makeRequest(`/api/bookings/${booking.id}/cancel`, { method: "PATCH", user: client }),
      idParams(booking.id),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.booking.refundStatus).toBe("NONE");
    expect(body.booking.refundMillimes).toBe(0);
  });
});

describe("PATCH /api/agent/payments/:bookingId/refund", () => {
  it("rejects anonymous (401) and non-payment-agent roles (403)", async () => {
    const client = await createUser("CLIENT");
    const manager = await createUser("MANAGER");
    const room = await seedRoom();
    const booking = await seedBooking(client.id, room.id, addDays(new Date(), 3), { paymentStatus: "PAID" });

    const anon = await processRefundRoute(
      await makeRequest(`/api/agent/payments/${booking.id}/refund`, { method: "PATCH" }),
      bookingParams(booking.id),
    );
    expect(anon.status).toBe(401);

    const forbidden = await processRefundRoute(
      await makeRequest(`/api/agent/payments/${booking.id}/refund`, { method: "PATCH", user: manager }),
      bookingParams(booking.id),
    );
    expect(forbidden.status).toBe(403);
  });

  it("returns 404 for unknown booking and 409 for confirmed or non-refundable bookings", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const confirmed = await seedBooking(client.id, room.id, addDays(new Date(), 3), { paymentStatus: "PAID" });
    const cancelledUnpaid = await seedBooking(client.id, room.id, addDays(new Date(), 3), {
      paymentStatus: "UNPAID",
      status: "CANCELLED",
    });

    const missing = await processRefundRoute(
      await makeRequest(`/api/agent/payments/missing-id/refund`, { method: "PATCH", user: agent }),
      bookingParams("missing-id"),
    );
    expect(missing.status).toBe(404);

    const notCancelled = await processRefundRoute(
      await makeRequest(`/api/agent/payments/${confirmed.id}/refund`, { method: "PATCH", user: agent }),
      bookingParams(confirmed.id),
    );
    expect(notCancelled.status).toBe(409);

    const noRefund = await processRefundRoute(
      await makeRequest(`/api/agent/payments/${cancelledUnpaid.id}/refund`, { method: "PATCH", user: agent }),
      bookingParams(cancelledUnpaid.id),
    );
    expect(noRefund.status).toBe(409);
  });

  it("processes a pending refund once and rejects duplicate attempts", async () => {
    const agent = await createUser("PAYMENT_AGENT");
    const client = await createUser("CLIENT");
    const room = await seedRoom();
    const booking = await seedBooking(client.id, room.id, addDays(new Date(), 3), {
      paymentStatus: "PAID",
      totalMillimes: 16000,
    });

    await cancelBookingRoute(
      await makeRequest(`/api/bookings/${booking.id}/cancel`, { method: "PATCH", user: client }),
      idParams(booking.id),
    );

    const listBefore = await getRefundableBookings();
    expect(listBefore).toHaveLength(1);
    expect(listBefore[0].refundStatus).toBe("PENDING");

    const res = await processRefundRoute(
      await makeRequest(`/api/agent/payments/${booking.id}/refund`, { method: "PATCH", user: agent }),
      bookingParams(booking.id),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.refund.refundStatus).toBe("REFUNDED");
    expect(body.refund.refundMillimes).toBe(16000);
    expect(body.refund.refundedByName).toBe(agent.fullName);

    const dup = await processRefundRoute(
      await makeRequest(`/api/agent/payments/${booking.id}/refund`, { method: "PATCH", user: agent }),
      bookingParams(booking.id),
    );
    expect(dup.status).toBe(409);
  });
});
