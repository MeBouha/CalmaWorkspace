import { addHours, format } from "date-fns";
import {
  buildPeriod,
  computeDashboard,
  overlapMinutes,
  type AnalyticsBooking,
  type AnalyticsRoom,
} from "@/lib/dashboard";

const NOW = new Date("2026-12-09T12:00:00");

function makeBooking(
  overrides: Partial<AnalyticsBooking> & Pick<AnalyticsBooking, "id" | "roomId">,
): AnalyticsBooking {
  return {
    roomName: "Salle Réunion",
    roomType: "MEETING",
    startAt: NOW,
    endAt: addHours(NOW, 2),
    status: "CONFIRMED",
    totalMillimes: 8000,
    ...overrides,
  };
}

const ROOMS: AnalyticsRoom[] = [
  { id: "room-a", active: true },
  { id: "room-b", active: true },
];

describe("B-04 overlapMinutes", () => {
  it("returns the shared minutes of two overlapping intervals", () => {
    const aStart = new Date("2026-12-09T10:00:00");
    const aEnd = new Date("2026-12-09T12:00:00");
    const bStart = new Date("2026-12-09T11:00:00");
    const bEnd = new Date("2026-12-09T13:00:00");
    expect(overlapMinutes(aStart, aEnd, bStart, bEnd)).toBe(60);
  });

  it("returns 0 when the intervals only touch or are apart", () => {
    const aStart = new Date("2026-12-09T10:00:00");
    const aEnd = new Date("2026-12-09T11:00:00");
    expect(overlapMinutes(aStart, aEnd, new Date("2026-12-09T11:00:00"), new Date("2026-12-09T12:00:00"))).toBe(0);
    expect(overlapMinutes(aStart, aEnd, new Date("2026-12-09T09:00:00"), new Date("2026-12-09T09:30:00"))).toBe(0);
  });
});

describe("B-04 buildPeriod", () => {
  it("covers N full days ending tonight at midnight", () => {
    const period = buildPeriod(7, NOW);
    expect(period.days).toBe(7);
    expect(format(period.from, "yyyy-MM-dd")).toBe("2026-12-03");
    expect(format(period.to, "yyyy-MM-dd")).toBe("2026-12-10");
  });
});

describe("B-04 computeDashboard", () => {
  const period = buildPeriod(1, NOW);
  const openMinutesPerDay = 720; // 08:00 – 20:00

  it("computes occupancy, revenue and room demand", () => {
    const stats = computeDashboard({
      bookings: [
        makeBooking({ id: "b1", roomId: "room-a", totalMillimes: 8000 }),
        makeBooking({
          id: "b2",
          roomId: "room-b",
          startAt: addHours(NOW, 3),
          endAt: addHours(NOW, 4),
          totalMillimes: 3000,
        }),
      ],
      rooms: ROOMS,
      period,
      openMinutesPerDay,
    });

    expect(stats.availableMinutes).toBe(ROOMS.length * openMinutesPerDay);
    expect(stats.bookedMinutes).toBe(180);
    expect(stats.revenueMillimes).toBe(11000);
    expect(stats.bookingCount).toBe(2);
    expect(stats.occupancyRate).toBe(12.5); // 180 / 1440
    expect(stats.mostRequestedRooms[0]).toMatchObject({
      roomId: "room-a",
      bookingCount: 1,
      bookedMinutes: 120,
      revenueMillimes: 8000,
    });
  });

  it("ignores cancelled bookings", () => {
    const stats = computeDashboard({
      bookings: [makeBooking({ id: "b1", roomId: "room-a", status: "CANCELLED" })],
      rooms: ROOMS,
      period,
      openMinutesPerDay,
    });
    expect(stats.bookedMinutes).toBe(0);
    expect(stats.revenueMillimes).toBe(0);
    expect(stats.bookingCount).toBe(0);
    expect(stats.mostRequestedRooms).toEqual([]);
  });

  it("clamps a booking that starts before the period to the period start", () => {
    const stats = computeDashboard({
      bookings: [
        makeBooking({
          id: "b1",
          roomId: "room-a",
          startAt: addHours(period.from, -2),
          endAt: addHours(period.from, 1),
        }),
      ],
      rooms: ROOMS,
      period,
      openMinutesPerDay,
    });
    expect(stats.bookedMinutes).toBe(60);
  });

  it("only counts occupancy for active rooms", () => {
    const stats = computeDashboard({
      bookings: [makeBooking({ id: "b1", roomId: "room-a" })],
      rooms: [{ id: "room-a", active: false }, ...ROOMS.slice(1)],
      period,
      openMinutesPerDay,
    });
    expect(stats.bookedMinutes).toBe(0);
    // Revenue is historical and still counted even if the room is now inactive.
    expect(stats.revenueMillimes).toBe(8000);
  });

  it("ranks the most requested rooms by booking count then revenue", () => {
    const stats = computeDashboard({
      bookings: [
        makeBooking({ id: "a1", roomId: "room-a", totalMillimes: 8000 }),
        makeBooking({ id: "a2", roomId: "room-a", totalMillimes: 8000, startAt: addHours(NOW, 3), endAt: addHours(NOW, 4) }),
        makeBooking({ id: "b1", roomId: "room-b", totalMillimes: 9000 }),
      ],
      rooms: ROOMS,
      period,
      openMinutesPerDay,
      limit: 5,
    });
    expect(stats.mostRequestedRooms.map((r) => r.roomId)).toEqual(["room-a", "room-b"]);
    expect(stats.mostRequestedRooms[0].bookingCount).toBe(2);
  });

  it("returns a zero rate when no room is available", () => {
    const stats = computeDashboard({
      bookings: [],
      rooms: [],
      period,
      openMinutesPerDay,
    });
    expect(stats.occupancyRate).toBe(0);
    expect(stats.availableMinutes).toBe(0);
  });
});
