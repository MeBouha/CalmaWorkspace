import { buildSlot, type CenterRules } from "@/lib/availability";
import { checkBooking, type BookingRoom } from "@/lib/booking-rules";

const RULES: CenterRules = {
  openingTime: "08:00",
  closingTime: "20:00",
  maxDurationMinutes: 240,
  bufferMinutes: 15,
};
const DATE = "2027-01-15";
const NOW = new Date("2027-01-10T12:00:00");

const at = (time: string) => new Date(`${DATE}T${time}:00`);

function room(overrides: Partial<BookingRoom> = {}): BookingRoom {
  return { active: true, capacity: 8, bookings: [], ...overrides };
}

function query(
  overrides: Partial<{ date: string; startTime: string; durationMinutes: number; participants: number }> = {},
) {
  return { date: DATE, startTime: "10:00", durationMinutes: 60, participants: 2, ...overrides };
}

function check(
  q: ReturnType<typeof query>,
  bookedRoom: BookingRoom | null = room(),
  rules: CenterRules = RULES,
) {
  return checkBooking({
    query: q,
    slot: buildSlot(q.date, q.startTime, q.durationMinutes),
    rules,
    room: bookedRoom,
    now: NOW,
  });
}

function rejectionOf(result: ReturnType<typeof check>) {
  if (result.ok) throw new Error("Expected the booking to be refused, but it was accepted.");
  return result.rejection;
}

const existing = { startAt: at("10:00"), endAt: at("11:00") };

describe("US-08 slot rules", () => {
  it("accepts a slot inside opening hours", () => {
    expect(check(query()).ok).toBe(true);
  });

  it("accepts a slot that starts exactly at opening time", () => {
    expect(check(query({ startTime: "08:00" })).ok).toBe(true);
  });

  it("accepts a slot that ends exactly at closing time", () => {
    expect(check(query({ startTime: "19:00" })).ok).toBe(true);
  });

  it("refuses a slot that starts before opening", () => {
    const rejection = rejectionOf(check(query({ startTime: "07:30" })));
    expect(rejection).toMatchObject({ code: "SLOT_INVALID", status: 400 });
    expect(rejection.message).toMatch(/08:00 et 20:00/);
  });

  it("refuses a slot that ends after closing", () => {
    expect(rejectionOf(check(query({ startTime: "19:30" }))).code).toBe("SLOT_INVALID");
  });

  it("accepts the maximum duration but refuses one minute more", () => {
    expect(check(query({ startTime: "10:00", durationMinutes: 240 })).ok).toBe(true); // ends 14:00
    const rejection = rejectionOf(check(query({ startTime: "10:00", durationMinutes: 241 })));
    expect(rejection).toMatchObject({ code: "SLOT_INVALID", status: 400 });
    expect(rejection.message).toMatch(/240 minutes/);
  });

  it("refuses a non-positive duration or participant count", () => {
    expect(rejectionOf(check(query({ durationMinutes: 0 }))).code).toBe("SLOT_INVALID");
    expect(rejectionOf(check(query({ participants: 0 }))).code).toBe("SLOT_INVALID");
    expect(rejectionOf(check(query({ participants: -2 }))).code).toBe("SLOT_INVALID");
  });

  it("refuses a date in the past", () => {
    expect(rejectionOf(check(query({ date: "2026-01-01" }))).code).toBe("SLOT_INVALID");
  });

  it("checks the slot before the room", () => {
    expect(rejectionOf(check(query({ startTime: "07:00" }), null)).code).toBe("SLOT_INVALID");
  });
});

describe("US-08 room rules", () => {
  it("refuses an unknown room", () => {
    const rejection = rejectionOf(check(query(), null));
    expect(rejection).toMatchObject({ code: "ROOM_NOT_FOUND", status: 404 });
    expect(rejection.message).toBe("Cette salle n'existe pas.");
  });

  it("refuses an inactive room", () => {
    const rejection = rejectionOf(check(query(), room({ active: false })));
    expect(rejection).toMatchObject({ code: "ROOM_INACTIVE", status: 404 });
    expect(rejection.message).toBe("Cette salle n'est pas disponible.");
  });

  it("accepts participants exactly at capacity", () => {
    expect(check(query({ participants: 2 }), room({ capacity: 2 })).ok).toBe(true);
  });

  it("refuses one participant above capacity and names the limit", () => {
    const rejection = rejectionOf(check(query({ participants: 3 }), room({ capacity: 2 })));
    expect(rejection).toMatchObject({ code: "CAPACITY_EXCEEDED", status: 400 });
    expect(rejection.message).toBe("Cette salle accueille au maximum 2 personnes.");
  });

  it("uses the singular for a one-person room", () => {
    const rejection = rejectionOf(check(query({ participants: 2 }), room({ capacity: 1 })));
    expect(rejection.message).toBe("Cette salle accueille au maximum 1 personne.");
  });
});

describe("US-08 overlap rules", () => {
  it("refuses a slot that overlaps an existing booking", () => {
    const rejection = rejectionOf(check(query({ startTime: "10:30" }), room({ bookings: [existing] })));
    expect(rejection).toMatchObject({ code: "SLOT_CONFLICT", status: 409 });
  });

  it("refuses a slot inside the buffer before an existing booking", () => {
    expect(rejectionOf(check(query({ startTime: "09:46" }), room({ bookings: [existing] }))).code).toBe(
      "SLOT_CONFLICT",
    );
  });

  it("refuses a slot inside the buffer after an existing booking", () => {
    expect(rejectionOf(check(query({ startTime: "11:14" }), room({ bookings: [existing] }))).code).toBe(
      "SLOT_CONFLICT",
    );
  });

  it("accepts a slot that ends exactly where the buffer starts", () => {
    // Existing 10:00–11:00, buffer 15 → a slot finishing at 09:45 is allowed.
    expect(check(query({ startTime: "08:45" }), room({ bookings: [existing] })).ok).toBe(true);
  });

  it("accepts a slot that starts exactly where the buffer ends", () => {
    expect(check(query({ startTime: "11:15" }), room({ bookings: [existing] })).ok).toBe(true);
  });

  it("treats back-to-back slots as free when the buffer is zero", () => {
    const rules = { ...RULES, bufferMinutes: 0 };
    const before = { startAt: at("09:00"), endAt: at("10:00") };
    expect(check(query({ startTime: "10:00" }), room({ bookings: [before] }), rules).ok).toBe(true);
  });
});
