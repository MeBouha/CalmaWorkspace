import type { AvailabilityQuery } from "./validation";
import { overlapsWithBuffer, validateSlot, type CenterRules, type Interval } from "./availability";

/** The room data the refusal rules need. Generic callers keep their extra fields (e.g. `type` for pricing). */
export type BookingRoom = {
  active: boolean;
  capacity: number;
  bookings: Interval[];
};

export type BookingQuery = Pick<AvailabilityQuery, "date" | "startTime" | "durationMinutes" | "participants">;

export type BookingRejectionCode =
  | "SLOT_INVALID"
  | "ROOM_NOT_FOUND"
  | "ROOM_INACTIVE"
  | "CAPACITY_EXCEEDED"
  | "SLOT_CONFLICT";

export type BookingRejection = {
  code: BookingRejectionCode;
  /** HTTP status the API should answer with. */
  status: 400 | 404 | 409;
  /** User-facing French message. */
  message: string;
};

export type BookingCheck<R extends BookingRoom> =
  | { ok: true; room: R }
  | { ok: false; rejection: BookingRejection };

export type BookingCheckInput<R extends BookingRoom> = {
  query: BookingQuery;
  slot: Interval;
  rules: CenterRules;
  /** null when no room matches the requested id. */
  room: R | null;
  now?: Date;
};

const reject = (
  code: BookingRejectionCode,
  status: BookingRejection["status"],
  message: string,
): { ok: false; rejection: BookingRejection } => ({ ok: false, rejection: { code, status, message } });

/**
 * US-08: every server-side reason to refuse a booking, in one pure function
 * (no database access, so each rule can be unit-tested).
 *
 * Order matters: slot rules (hours, max duration) first, then the room, then
 * capacity, then overlap. `room.bookings` must only contain non-cancelled
 * intervals near the requested slot; cancelled bookings never block a room.
 *
 * Returns `{ ok: true, room }` — including the narrowed room, so callers do not
 * have to re-check for null after a successful validation.
 */
export function checkBooking<R extends BookingRoom>(input: BookingCheckInput<R>): BookingCheck<R> {
  const slotError = validateSlot(input.query, input.rules, input.now);
  if (slotError) return reject("SLOT_INVALID", 400, slotError);

  if (!input.room) return reject("ROOM_NOT_FOUND", 404, "Cette salle n'existe pas.");
  if (!input.room.active) return reject("ROOM_INACTIVE", 404, "Cette salle n'est pas disponible.");

  const capacity = input.room.capacity;
  if (capacity < input.query.participants) {
    return reject(
      "CAPACITY_EXCEEDED",
      400,
      `Cette salle accueille au maximum ${capacity} personne${capacity > 1 ? "s" : ""}.`,
    );
  }

  const conflict = input.room.bookings.some((booking) =>
    overlapsWithBuffer(input.slot, booking, input.rules.bufferMinutes),
  );
  if (conflict) {
    return reject("SLOT_CONFLICT", 409, "Ce créneau n'est plus disponible. Veuillez en choisir un autre.");
  }

  return { ok: true, room: input.room };
}
