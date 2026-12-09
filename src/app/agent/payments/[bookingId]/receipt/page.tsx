import Link from "next/link";
import { Alert } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { ReceiptDocument } from "@/components/ReceiptDocument";
import { requirePageRole } from "@/lib/auth-page";
import { getReceiptByBookingId } from "@/lib/receipts";

export const metadata = { title: "Reçu · Calma WorkSpace" };

// US-13: printable view of an issued receipt.
export default async function ReceiptPage({ params }: { params: Promise<{ bookingId: string }> }) {
  await requirePageRole(["PAYMENT_AGENT"]);
  const { bookingId } = await params;
  const receipt = await getReceiptByBookingId(bookingId);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/agent/payments" className="text-sm font-medium text-brand-700 hover:underline">
          ← Retour aux paiements
        </Link>
        {receipt && <PrintButton />}
      </div>

      {receipt ? (
        <ReceiptDocument receipt={receipt} />
      ) : (
        <Alert kind="info">
          Aucun reçu n&apos;a encore été émis pour cette réservation.{" "}
          <Link href="/agent/payments" className="font-medium underline">
            Retour aux paiements
          </Link>
        </Alert>
      )}
    </>
  );
}
