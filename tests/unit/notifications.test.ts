import { addHours } from "date-fns";
import {
  REMINDER_LEAD_HOURS,
  buildConfirmationMessage,
  buildReminderMessage,
  isReminderDue,
} from "@/lib/notifications";

const NOW = new Date(2026, 11, 10, 9, 0, 0);

function booking(startOffsetHours: number, status = "CONFIRMED") {
  const startAt = addHours(NOW, startOffsetHours);
  return { status, startAt, endAt: addHours(startAt, 2) };
}

describe("B-03 reminder window", () => {
  it("is due from now until 24 hours before the session", () => {
    expect(isReminderDue(booking(0.5), NOW)).toBe(true);
    expect(isReminderDue(booking(REMINDER_LEAD_HOURS), NOW)).toBe(true);
  });

  it("is not due further ahead, in the past, or for cancelled sessions", () => {
    expect(isReminderDue(booking(REMINDER_LEAD_HOURS + 0.1), NOW)).toBe(false);
    expect(isReminderDue(booking(-1), NOW)).toBe(false);
    expect(isReminderDue(booking(2, "CANCELLED"), NOW)).toBe(false);
  });
});

describe("B-03 messages", () => {
  const startAt = new Date(2026, 11, 10, 14, 0, 0);
  const endAt = new Date(2026, 11, 10, 16, 0, 0);

  it("describes the confirmed room, day and slot", () => {
    const message = buildConfirmationMessage({ roomName: "Salle Duo", startAt, endAt });
    expect(message).toContain("Salle Duo");
    expect(message).toContain("confirmée");
    expect(message).toContain("14:00");
    expect(message).toContain("16:00");
    expect(message).toContain("10 décembre 2026");
  });

  it("describes the room and start time in the reminder", () => {
    const message = buildReminderMessage({ roomName: "Salle Duo", startAt, endAt });
    expect(message).toContain("Rappel");
    expect(message).toContain("Salle Duo");
    expect(message).toContain("14:00");
  });
});
