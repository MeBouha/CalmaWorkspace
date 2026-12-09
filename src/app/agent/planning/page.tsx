import Link from "next/link";
import { addDays, format } from "date-fns";
import { fr } from "date-fns/locale";
import { Alert, Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { dayFromParam, toDateParam } from "@/lib/date-param";
import { PAYMENT_STATUS_LABELS, getDailyPlanning, type PlanningBooking } from "@/lib/planning";
import { formatTND } from "@/lib/rates";
import { ROOM_TYPE_LABELS } from "@/lib/roles";

export const metadata = { title: "Planning du jour · Calma WorkSpace" };

// US-14: the follow-up agent sees the day's bookings room by room, with the
// client, the slot, the number of participants and the payment state.
// Read-only and guarded server-side; no booking can be created or edited here.
export default async function PlanningPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requirePageRole(["FOLLOW_UP_AGENT"]);
  const { date: dateParam } = await searchParams;
  const date = dayFromParam(dateParam);
  const planning = await getDailyPlanning(date);
  const bookings = planning.rooms.flatMap((room) => room.bookings);
  const paidCount = bookings.filter((booking) => booking.paymentStatus === "PAID").length;
  const dateLabel = format(date, "EEEE d MMMM yyyy", { locale: fr });
  const isToday = toDateParam(date) === toDateParam(new Date());

  return (
    <>
      <PageHeader
        title="Planning du jour"
        subtitle="Les réservations de la journée, salle par salle : client, créneau, participants et état de paiement."
      />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <nav aria-label="Navigation par jour" className="flex flex-wrap items-center gap-3 text-sm font-medium text-brand-700">
          <Link className="hover:underline" href={`/agent/planning?date=${toDateParam(addDays(date, -1))}`}>
            ← Jour précédent
          </Link>
          <Link className="hover:underline" href={`/agent/planning?date=${toDateParam(addDays(date, 1))}`}>
            Jour suivant →
          </Link>
          {!isToday && (
            <Link className="text-gray-600 hover:underline" href="/agent/planning">
              Aujourd&apos;hui
            </Link>
          )}
        </nav>

        <form action="/agent/planning" method="get" className="flex items-end gap-2">
          <div className="w-44">
            <label htmlFor="date" className="sr-only">
              Choisir une date
            </label>
            <Input type="date" name="date" defaultValue={toDateParam(date)} />
          </div>
          <Button type="submit" variant="secondary">
            Afficher
          </Button>
        </form>
      </div>

      <Card className="mb-6">
        <p className="text-sm text-gray-700">
          <span className="font-semibold capitalize text-brand-900">{dateLabel}</span>
          {" · "}
          {bookings.length} réservation{bookings.length === 1 ? "" : "s"} · {paidCount} payée
          {paidCount === 1 ? "" : "s"} · {bookings.length - paidCount} non payée
          {bookings.length - paidCount === 1 ? "" : "s"}
        </p>
      </Card>

      {bookings.length === 0 ? (
        <Alert kind="info">Aucune réservation pour cette journée.</Alert>
      ) : (
        planning.rooms.map((room) => (
          <Card key={room.id} className="mb-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-brand-900">{room.name}</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="brand">{ROOM_TYPE_LABELS[room.type]}</Badge>
                <Badge>{room.capacity} pers. max</Badge>
                {!room.active && <Badge tone="gray">Salle inactive</Badge>}
              </div>
            </div>

            {room.bookings.length === 0 ? (
              <p className="text-sm text-gray-500">Aucune réservation ce jour.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <caption className="sr-only">Réservations de {room.name}</caption>
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Créneau
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Client
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Participants
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Paiement
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        Montant
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {room.bookings.map((booking) => (
                      <PlanningRow key={booking.id} booking={booking} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ))
      )}
    </>
  );
}

function PlanningRow({ booking }: { booking: PlanningBooking }) {
  const paid = booking.paymentStatus === "PAID";
  return (
    <tr className="border-b border-gray-100 last:border-0">
      <td className="whitespace-nowrap py-2 pr-3 text-gray-700">
        {format(booking.startAt, "HH:mm")} – {format(booking.endAt, "HH:mm")}
      </td>
      <td className="py-2 pr-3 text-gray-900">{booking.clientName}</td>
      <td className="py-2 pr-3 text-gray-700">
        {booking.participants} {booking.participants === 1 ? "personne" : "personnes"}
      </td>
      <td className="py-2 pr-3">
        <Badge tone={paid ? "green" : "neutral"}>
          {PAYMENT_STATUS_LABELS[booking.paymentStatus] ?? booking.paymentStatus}
        </Badge>
      </td>
      <td className="whitespace-nowrap py-2 text-gray-700">
        {booking.totalMillimes != null ? formatTND(booking.totalMillimes) : "—"}
      </td>
    </tr>
  );
}
