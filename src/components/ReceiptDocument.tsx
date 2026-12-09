import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ROOM_TYPE_LABELS } from "@/lib/roles";
import { formatTND } from "@/lib/rates";
import type { ReceiptDTO } from "@/lib/receipts";

function line(label: string, value: string) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900">{value}</dd>
    </div>
  );
}

export function ReceiptDocument({ receipt }: { receipt: ReceiptDTO }) {
  const start = new Date(receipt.booking.startAt);
  const end = new Date(receipt.booking.endAt);
  const issuedAt = new Date(receipt.issuedAt);

  return (
    <article
      aria-label={`Reçu ${receipt.numberLabel}`}
      className="mx-auto max-w-2xl rounded-xl border border-gray-300 bg-white p-8 text-gray-900 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <p className="text-xl font-semibold text-brand-900">Calma WorkSpace</p>
          <p className="text-sm text-gray-600">Reçu de paiement</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">N° de reçu</p>
          <p className="font-mono text-lg font-semibold text-brand-900">{receipt.numberLabel}</p>
        </div>
      </header>

      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        {line("Client", receipt.booking.clientName)}
        {line("Salle", `${receipt.booking.roomName} · ${ROOM_TYPE_LABELS[receipt.booking.roomType]}`)}
        {line("Date", format(start, "EEEE d MMMM yyyy", { locale: fr }))}
        {line("Créneau", `${format(start, "HH:mm")} – ${format(end, "HH:mm")}`)}
        {line("Participants", String(receipt.booking.participants))}
        {line("Émis le", format(issuedAt, "d MMMM yyyy à HH:mm", { locale: fr }))}
        {line("Émis par", receipt.issuedByName)}
      </dl>

      <div className="mt-6 flex items-center justify-between border-t border-gray-200 pt-4">
        <span className="font-medium text-gray-700">Montant total</span>
        <span className="text-2xl font-semibold text-brand-900">{formatTND(receipt.amountMillimes)}</span>
      </div>

      <p className="mt-8 text-center text-xs text-gray-500">
        Merci de votre confiance — Calma WorkSpace
      </p>
    </article>
  );
}
