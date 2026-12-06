import Link from "next/link";
import { BookingList } from "@/components/BookingList";
import { PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { CANCELLATION_MIN_HOURS, canCancelBooking, getClientBookings } from "@/lib/bookings";

export const metadata = { title: "Mes réservations · Calma WorkSpace" };

// US-09 + B-03: a client sees their own bookings and can cancel those still eligible.
// Only their own (filtered by session user id).
export default async function MyBookingsPage() {
  const user = await requirePageRole(["CLIENT"]);
  const { upcoming, past, cancelled } = await getClientBookings(user.id);
  const cancellableIds = upcoming.filter((b) => canCancelBooking(b)).map((b) => b.id);

  return (
    <>
      <PageHeader
        title="Mes réservations"
        subtitle={`Suivez vos réservations à venir et retrouvez l'historique des précédentes. Annulation possible jusqu'à ${CANCELLATION_MIN_HOURS} h avant le début.`}
      />
      <BookingList
        title="À venir"
        bookings={upcoming}
        emptyText="Vous n'avez aucune réservation à venir."
        emptyAction={
          <Link href="/client/availability" className="text-sm font-medium text-brand-700 hover:underline">
            Chercher une salle disponible →
          </Link>
        }
        allowCancel
        cancellableIds={cancellableIds}
      />
      <BookingList title="Passées" bookings={past} emptyText="Aucune réservation passée pour le moment." />
      <BookingList
        title="Annulées"
        bookings={cancelled}
        emptyText="Aucune réservation annulée."
      />
    </>
  );
}
