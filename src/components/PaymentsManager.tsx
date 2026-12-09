"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Alert, Badge, Button, Card } from "./ui";
import { formatTND } from "@/lib/rates";
import { ROOM_TYPE_LABELS } from "@/lib/roles";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/payment-methods";
import { fetchJson } from "@/lib/fetch-json";
import type { PayableBooking, ReceiptDTO } from "@/lib/receipts";
import type { RecordedPaymentDTO } from "@/lib/payments";

export function PaymentsManager({ initialBookings }: { initialBookings: PayableBooking[] }) {
  const [bookings, setBookings] = useState(initialBookings);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function pay(booking: PayableBooking, method: PaymentMethod) {
    setBusyId(booking.id);
    setError(null);
    setSuccess(null);
    const res = await fetchJson<{ payment: RecordedPaymentDTO }>(
      `/api/agent/payments/${booking.id}/payment`,
      { method: "PATCH", body: JSON.stringify({ method }) },
    );
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const payment = res.data.payment;
    setBookings((list) =>
      list.map((b) =>
        b.id === booking.id
          ? {
              ...b,
              paymentStatus: payment.paymentStatus,
              paidAt: payment.paidAt,
              paymentMethod: payment.paymentMethod,
              paidByName: payment.paidByName,
            }
          : b,
      ),
    );
    setSuccess(
      `Paiement de ${booking.clientName} enregistré (${PAYMENT_METHOD_LABELS[method]}).`,
    );
  }

  async function issue(booking: PayableBooking) {
    setBusyId(booking.id);
    setError(null);
    setSuccess(null);
    const res = await fetchJson<{ receipt: ReceiptDTO }>(`/api/agent/payments/${booking.id}/receipt`, {
      method: "POST",
    });
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const receipt = res.data.receipt;
    setBookings((list) =>
      list.map((b) =>
        b.id === booking.id
          ? {
              ...b,
              receipt: {
                id: receipt.id,
                number: receipt.number,
                numberLabel: receipt.numberLabel,
                issuedAt: receipt.issuedAt,
              },
            }
          : b,
      ),
    );
    setSuccess(`Reçu ${receipt.numberLabel} émis pour ${receipt.booking.clientName}.`);
  }

  return (
    <div className="space-y-4">
      {error && <Alert>{error}</Alert>}
      {success && <Alert kind="success">{success}</Alert>}

      {bookings.length === 0 ? (
        <Alert kind="info">Aucune réservation confirmée à encaisser pour le moment.</Alert>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Réservations confirmées, paiements et reçus</caption>
            <thead className="border-b border-gray-200 bg-sand-50 text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Client</th>
                <th scope="col" className="px-4 py-3 font-medium">Salle</th>
                <th scope="col" className="px-4 py-3 font-medium">Créneau</th>
                <th scope="col" className="px-4 py-3 font-medium">Montant</th>
                <th scope="col" className="px-4 py-3 font-medium">Paiement</th>
                <th scope="col" className="px-4 py-3 font-medium">Reçu</th>
                <th scope="col" className="px-4 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => {
                const paid = b.paymentStatus === "PAID";
                return (
                  <tr key={b.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-3 font-medium text-gray-900">{b.clientName}</td>
                    <td className="px-4 py-3">
                      <div>{b.roomName}</div>
                      <Badge tone="brand">{ROOM_TYPE_LABELS[b.roomType]}</Badge>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      <div className="capitalize">{format(new Date(b.startAt), "d MMMM yyyy", { locale: fr })}</div>
                      <div className="text-xs text-gray-500">
                        {format(new Date(b.startAt), "HH:mm")} – {format(new Date(b.endAt), "HH:mm")}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-brand-900">
                      {b.totalMillimes != null ? formatTND(b.totalMillimes) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {paid ? (
                        <div className="space-y-1">
                          <Badge tone="green">Payé</Badge>
                          <div className="text-xs text-gray-500">
                            {b.paymentMethod
                              ? PAYMENT_METHOD_LABELS[b.paymentMethod as PaymentMethod] ?? b.paymentMethod
                              : "Mode inconnu"}
                            {b.paidAt && ` · ${format(new Date(b.paidAt), "d MMM HH:mm", { locale: fr })}`}
                          </div>
                          {b.paidByName && <div className="text-xs text-gray-500">par {b.paidByName}</div>}
                        </div>
                      ) : (
                        <Badge tone="neutral">Non payé</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {b.receipt ? (
                        <Badge tone="green">{b.receipt.numberLabel}</Badge>
                      ) : (
                        <Badge tone="gray">Non émis</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-end gap-2">
                        {!paid && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              disabled={busyId === b.id}
                              onClick={() => pay(b, "CASH")}
                              aria-label={`Encaisser en espèces pour ${b.clientName}`}
                            >
                              Espèces
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={busyId === b.id}
                              onClick={() => pay(b, "CARD")}
                              aria-label={`Encaisser par carte pour ${b.clientName}`}
                            >
                              Carte
                            </Button>
                          </div>
                        )}
                        {b.receipt ? (
                          <Link
                            href={`/agent/payments/${b.id}/receipt`}
                            className="text-sm font-medium text-brand-700 hover:underline"
                          >
                            Imprimer
                          </Link>
                        ) : paid ? (
                          <Button
                            variant="secondary"
                            disabled={busyId === b.id}
                            onClick={() => issue(b)}
                            aria-label={`Émettre le reçu pour ${b.clientName}`}
                          >
                            {busyId === b.id ? "Traitement…" : "Émettre le reçu"}
                          </Button>
                        ) : (
                          <span className="text-xs text-gray-500">Après encaissement</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
