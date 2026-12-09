/**
 * @jest-environment jsdom
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookingList } from "@/components/BookingList";
import type { ClientBooking } from "@/lib/bookings";

const refresh = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: jest.fn(), replace: jest.fn() }),
}));

const booking = (patch: Partial<ClientBooking> = {}): ClientBooking => ({
  id: "b1",
  roomName: "Salle Réunion A",
  roomType: "MEETING",
  startAt: new Date(2026, 11, 15, 10, 0),
  endAt: new Date(2026, 11, 15, 12, 0),
  participants: 6,
  status: "CONFIRMED",
  totalMillimes: 16000,
  refundStatus: "NONE",
  refundMillimes: 0,
  ...patch,
});

describe("BookingList", () => {
  it("shows room, French date, time range, participants, type, status and price", () => {
    render(<BookingList title="À venir" bookings={[booking()]} emptyText="Rien" />);
    const section = screen.getByRole("region", { name: /À venir/ });
    expect(within(section).getByRole("heading", { name: "Salle Réunion A" })).toBeInTheDocument();
    expect(within(section).getByText("mardi 15 décembre 2026")).toBeInTheDocument();
    expect(within(section).getByText("10:00 – 12:00 · 6 personnes")).toBeInTheDocument();
    expect(within(section).getByText("Réunion")).toBeInTheDocument();
    expect(within(section).getByText("Confirmée")).toBeInTheDocument();
    expect(within(section).getByText("Prix : 16,000 TND")).toBeInTheDocument();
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

  it("shows a cancel button only for bookings the server marked cancellable", () => {
    render(
      <BookingList
        title="À venir"
        bookings={[booking({ id: "b1" }), booking({ id: "b2" })]}
        emptyText="Rien"
        allowCancel
        cancellableIds={["b1"]}
      />,
    );
    expect(screen.getAllByRole("button", { name: "Annuler la réservation" })).toHaveLength(1);
  });

  it("hides the cancel button when allowCancel is off", () => {
    render(<BookingList title="Passées" bookings={[booking()]} emptyText="Rien" />);
    expect(screen.queryByRole("button", { name: "Annuler la réservation" })).not.toBeInTheDocument();
  });

  it("asks for confirmation before cancelling", async () => {
    const user = userEvent.setup();
    render(
      <BookingList title="À venir" bookings={[booking()]} emptyText="Rien" allowCancel cancellableIds={["b1"]} />,
    );
    await user.click(screen.getByRole("button", { name: "Annuler la réservation" }));
    expect(screen.getByText(/Cette action est définitive/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Oui, annuler" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Non, garder" })).toBeInTheDocument();
  });

  it("dismisses the confirmation without calling the API", async () => {
    const user = userEvent.setup();
    const originalFetch = global.fetch;
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    render(
      <BookingList title="À venir" bookings={[booking()]} emptyText="Rien" allowCancel cancellableIds={["b1"]} />,
    );
    await user.click(screen.getByRole("button", { name: "Annuler la réservation" }));
    await user.click(screen.getByRole("button", { name: "Non, garder" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Annuler la réservation" })).toBeInTheDocument();
    global.fetch = originalFetch;
  });
});
