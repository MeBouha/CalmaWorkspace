import Link from "next/link";
import { BookingList } from "@/components/BookingList";
import { PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { getClientBookings } from "@/lib/bookings";

export const metadata = { title: "Mes réservations · Calma WorkSpace" };

// US-09: a client sees their upcoming and past bookings. Only their own (filtered by session user id).
export default async function MyBookingsPage() {
  const user = await requirePageRole(["CLIENT"]);
  const { upcoming, past } = await getClientBookings(user.id);
  return (
    <>
      <PageHeader title="Mes réservations" subtitle="Suivez vos réservations à venir et retrouvez l'historique des précédentes." />
      <BookingList
        title="À venir"
        bookings={upcoming}
        emptyText="Vous n'avez aucune réservation à venir."
        emptyAction={
          <Link href="/client/availability" className="text-sm font-medium text-brand-700 hover:underline">
            Chercher une salle disponible →
          </Link>
        }
      />
      <BookingList title="Passées" bookings={past} emptyText="Aucune réservation passée pour le moment." />
    </>
  );
}
