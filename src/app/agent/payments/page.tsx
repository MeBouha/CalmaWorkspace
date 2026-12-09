import { PaymentsManager } from "@/components/PaymentsManager";
import { PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { getPayableBookings } from "@/lib/receipts";

export const metadata = { title: "Paiements · Calma WorkSpace" };

// US-12 + US-13: the payment agent records payments and issues numbered receipts.
export default async function PaymentsPage() {
  await requirePageRole(["PAYMENT_AGENT"]);
  const bookings = await getPayableBookings();
  return (
    <>
      <PageHeader
        title="Paiements et reçus"
        subtitle="Enregistrez l'encaissement d'une réservation confirmée, puis émettez et imprimez son reçu numéroté."
      />
      <PaymentsManager initialBookings={bookings} />
    </>
  );
}
