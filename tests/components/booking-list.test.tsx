/**
 * @jest-environment jsdom
 */
import { render, screen, within } from "@testing-library/react";
import { BookingList } from "@/components/BookingList";
import type { ClientBooking } from "@/lib/bookings";

const booking = (patch: Partial<ClientBooking> = {}): ClientBooking => ({
  id: "b1",
  roomName: "Salle Réunion A",
  roomType: "MEETING",
  startAt: new Date(2026, 11, 15, 10, 0),
  endAt: new Date(2026, 11, 15, 12, 0),
  participants: 6,
  status: "CONFIRMED",
  ...patch,
});

describe("BookingList", () => {
  it("shows room, French date, time range, participants, type and status", () => {
    render(<BookingList title="À venir" bookings={[booking()]} emptyText="Rien" />);
    const section = screen.getByRole("region", { name: /À venir/ });
    expect(within(section).getByRole("heading", { name: "Salle Réunion A" })).toBeInTheDocument();
    expect(within(section).getByText("mardi 15 décembre 2026")).toBeInTheDocument();
    expect(within(section).getByText("10:00 – 12:00 · 6 personnes")).toBeInTheDocument();
    expect(within(section).getByText("Réunion")).toBeInTheDocument();
    expect(within(section).getByText("Confirmée")).toBeInTheDocument();
  });

  it("labels cancelled bookings", () => {
    render(<BookingList title="Passées" bookings={[booking({ status: "CANCELLED" })]} emptyText="Rien" />);
    expect(screen.getByText("Annulée")).toBeInTheDocument();
  });

  it("shows the empty state and its action when there are no bookings", () => {
    render(<BookingList title="À venir" bookings={[]} emptyText="Aucune réservation." emptyAction={<a href="/x">Chercher</a>} />);
    expect(screen.getByText("Aucune réservation.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Chercher" })).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });
});
