"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Alert, Badge, Button, Card } from "./ui";
import { formatTND } from "@/lib/rates";
import { ROOM_TYPE_LABELS } from "@/lib/roles";
import { fetchJson } from "@/lib/fetch-json";
import type { PayableBooking, ReceiptDTO } from "@/lib/receipts";

export function PaymentsManager({ initialBookings }: { initialBookings: PayableBooking[] }) {
  const [bookings, setBookings] = useState(initialBookings);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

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
            <caption className="sr-only">Réservations confirmées et reçus</caption>
            <thead className="border-b border-gray-200 bg-sand-50 text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Client</th>
                <th scope="col" className="px-4 py-3 font-medium">Salle</th>
                <th scope="col" className="px-4 py-3 font-medium">Créneau</th>
                <th scope="col" className="px-4 py-3 font-medium">Montant</th>
                <th scope="col" className="px-4 py-3 font-medium">Reçu</th>
                <th scope="col" className="px-4 py-3 font-medium">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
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
                    {b.receipt ? (
                      <Badge tone="green">{b.receipt.numberLabel}</Badge>
                    ) : (
                      <Badge tone="gray">Non émis</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {b.receipt ? (
                      <Link
                        href={`/agent/payments/${b.id}/receipt`}
                        className="text-sm font-medium text-brand-700 hover:underline"
                      >
                        Imprimer
                      </Link>
                    ) : (
                      <Button
                        variant="secondary"
                        disabled={busyId === b.id}
                        onClick={() => issue(b)}
                        aria-label={`Émettre le reçu pour ${b.clientName}`}
                      >
                        {busyId === b.id ? "Émission…" : "Émettre le reçu"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
