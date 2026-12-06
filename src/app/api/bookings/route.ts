import { NextResponse, type NextRequest } from "next/server";
import { addMinutes } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { jsonError, readJson, validationError } from "@/lib/api";
import { createBookingSchema } from "@/lib/validation";
import { getCenterSettings } from "@/lib/settings";
import { buildSlot, overlapsWithBuffer, validateSlot } from "@/lib/availability";
import { computePrice, getRateMap } from "@/lib/rates";

// US-07/US-11: create a reservation after server-side availability and price checks.
export async function POST(req: NextRequest) {
  const guard = await requireRole(req, ["CLIENT"]);
  if (guard.response) return guard.response;

  const parsed = createBookingSchema.safeParse(await readJson(req));
  if (!parsed.success) return validationError(parsed.error);
  const input = parsed.data;

  const [rules, rateMap] = await Promise.all([getCenterSettings(), getRateMap()]);
  const ruleError = validateSlot(input, rules);
  if (ruleError) return jsonError(400, ruleError);

  const slot = buildSlot(input.date, input.startTime, input.durationMinutes);
  const windowStart = addMinutes(slot.startAt, -rules.bufferMinutes);
  const windowEnd = addMinutes(slot.endAt, rules.bufferMinutes);

  try {
    const booking = await prisma.$transaction(async (tx) => {
      const room = await tx.room.findUnique({
        where: { id: input.roomId },
        include: {
          bookings: {
            where: { status: { not: "CANCELLED" }, startAt: { lt: windowEnd }, endAt: { gt: windowStart } },
            select: { startAt: true, endAt: true },
          },
        },
      });

      if (!room || !room.active) throw new Error("ROOM_UNAVAILABLE");
      if (room.capacity < input.participants) throw new Error("ROOM_CAPACITY");
      if (room.bookings.some((b) => overlapsWithBuffer(slot, b, rules.bufferMinutes))) {
        throw new Error("ROOM_CONFLICT");
      }

      const totalMillimes = computePrice(rateMap[room.type], input.durationMinutes, rules.maxDurationMinutes);
      return tx.booking.create({
        data: {
          roomId: room.id,
          userId: guard.user.id,
          startAt: slot.startAt,
          endAt: slot.endAt,
          participants: input.participants,
          status: "CONFIRMED",
          totalMillimes,
        },
        include: { room: { select: { name: true, type: true } } },
      });
    });

    return NextResponse.json(
      {
        booking: {
          id: booking.id,
          roomId: booking.roomId,
          roomName: booking.room.name,
          roomType: booking.room.type,
          startAt: booking.startAt.toISOString(),
          endAt: booking.endAt.toISOString(),
          participants: booking.participants,
          status: booking.status,
          totalMillimes: booking.totalMillimes,
        },
      },
      { status: 201 },
    );
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    if (code === "ROOM_UNAVAILABLE") return jsonError(404, "Cette salle n'est pas disponible.");
    if (code === "ROOM_CAPACITY") return jsonError(400, "Cette salle ne peut pas accueillir ce nombre de personnes.");
    if (code === "ROOM_CONFLICT") return jsonError(409, "Ce créneau n'est plus disponible. Veuillez en choisir un autre.");
    throw e;
  }
}
