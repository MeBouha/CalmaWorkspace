import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Badge, Card } from "./ui";
import { ROOM_TYPE_LABELS } from "@/lib/roles";
import { BOOKING_STATUS_LABELS, type ClientBooking } from "@/lib/bookings";

type Props = { title: string; bookings: ClientBooking[]; emptyText: string; emptyAction?: React.ReactNode };

export function BookingList({ title, bookings, emptyText, emptyAction }: Props) {
  const headingId = `bookings-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={headingId} className="mb-8">
      <h2 id={headingId} className="mb-3 text-lg font-semibold text-brand-900">
        {title} <span className="text-sm font-normal text-gray-500">({bookings.length})</span>
      </h2>
      {bookings.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">{emptyText}</p>
          {emptyAction && <div className="mt-3">{emptyAction}</div>}
        </Card>
      ) : (
        <ul className="grid gap-3">
          {bookings.map((b) => (
            <li key={b.id}>
              <BookingItem booking={b} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BookingItem({ booking: b }: { booking: ClientBooking }) {
  const cancelled = b.status === "CANCELLED";
  return (
    <Card className={cancelled ? "opacity-70" : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-brand-900">{b.roomName}</h3>
          <p className="mt-1 text-sm capitalize text-gray-700">{format(b.startAt, "EEEE d MMMM yyyy", { locale: fr })}</p>
          <p className="text-sm text-gray-600">
            {format(b.startAt, "HH:mm")} – {format(b.endAt, "HH:mm")} · {b.participants}{" "}
            {b.participants > 1 ? "personnes" : "personne"}
          </p>
        </div>
        <div className="flex gap-1.5">
          <Badge tone="brand">{ROOM_TYPE_LABELS[b.roomType]}</Badge>
          <Badge tone={cancelled ? "gray" : "green"}>{BOOKING_STATUS_LABELS[b.status] ?? b.status}</Badge>
        </div>
      </div>
    </Card>
  );
}
