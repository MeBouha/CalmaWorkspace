import { PaymentsManager } from "@/components/PaymentsManager";
import { PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { getPayableBookings } from "@/lib/receipts";

export const metadata = { title: "Paiements · Calma WorkSpace" };

// US-13: the payment agent issues a numbered receipt for a confirmed booking.
export default async function PaymentsPage() {
  await requirePageRole(["PAYMENT_AGENT"]);
  const bookings = await getPayableBookings();
  return (
    <>
      <PageHeader
        title="Paiements et reçus"
        subtitle="Émettez un reçu numéroté pour une réservation confirmée, puis imprimez-le pour le client."
      />
      <PaymentsManager initialBookings={bookings} />
    </>
  );
}
