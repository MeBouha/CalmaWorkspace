import { PaymentsManager } from "@/components/PaymentsManager";
import { PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { getPayableBookings } from "@/lib/receipts";
import { getRefundableBookings } from "@/lib/refunds";

export const metadata = { title: "Paiements · Calma WorkSpace" };

// US-12 + US-13 + B-02b: the payment agent records payments, issues numbered receipts and processes refunds.
export default async function PaymentsPage() {
  await requirePageRole(["PAYMENT_AGENT"]);
  const [bookings, refunds] = await Promise.all([getPayableBookings(), getRefundableBookings()]);
  return (
    <>
      <PageHeader
        title="Paiements et reçus"
        subtitle="Enregistrez l'encaissement d'une réservation confirmée, émettez son reçu numéroté et suivez les remboursements."
      />
      <PaymentsManager initialBookings={bookings} initialRefunds={refunds} />
    </>
  );
}
