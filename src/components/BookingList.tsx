"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Alert, Badge, Button, Card } from "./ui";
import { ROOM_TYPE_LABELS } from "@/lib/roles";
import { BOOKING_STATUS_LABELS, type ClientBooking } from "@/lib/bookings";
import { REFUND_STATUS_LABELS } from "@/lib/refunds";
import { formatTND } from "@/lib/rates";
import { fetchJson } from "@/lib/fetch-json";

type Props = {
  title: string;
  bookings: ClientBooking[];
  emptyText: string;
  emptyAction?: React.ReactNode;
  /** When true, confirmed bookings far enough in the future get a cancel button. */
  allowCancel?: boolean;
  /** Ids the server says are still cancellable (2h rule applied server-side). */
  cancellableIds?: string[];
};

export function BookingList({ title, bookings, emptyText, emptyAction, allowCancel, cancellableIds = [] }: Props) {
  const headingId = `bookings-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={headingId} className="mb-8">
      <h2 id={headingId} className="mb-3 text-lg font-semibold text-brand-900">
        {title} <span className="text-sm font-normal text-gray-500">({bookings.length})</span>
      </h2>
      {bookings.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">{emptyText}</p>
          {emptyAction && <div className="mt-3">{emptyAction}</div>}
        </Card>
      ) : (
        <ul className="grid gap-3">
          {bookings.map((b) => (
            <li key={b.id}>
              <BookingItem booking={b} allowCancel={!!allowCancel && cancellableIds.includes(b.id)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BookingItem({ booking: b, allowCancel }: { booking: ClientBooking; allowCancel: boolean }) {
  const router = useRouter();
  const cancelled = b.status === "CANCELLED";
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onCancel() {
    setPending(true);
    setError(null);
    const res = await fetchJson(`/api/bookings/${b.id}/cancel`, { method: "PATCH" });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      setConfirming(false);
      return;
    }
    setConfirming(false);
    router.refresh();
  }

  return (
    <Card className={cancelled ? "opacity-70" : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-brand-900">{b.roomName}</h3>
          <p className="mt-1 text-sm capitalize text-gray-700">{format(b.startAt, "EEEE d MMMM yyyy", { locale: fr })}</p>
          <p className="text-sm text-gray-600">
            {format(b.startAt, "HH:mm")} – {format(b.endAt, "HH:mm")} · {b.participants}{" "}
            {b.participants > 1 ? "personnes" : "personne"}
          </p>
          {b.totalMillimes != null && (
            <p className="mt-1 text-sm font-medium text-brand-900">Prix : {formatTND(b.totalMillimes)}</p>
          )}
          {cancelled && b.refundMillimes > 0 && (
            <p className="mt-1 text-sm text-gray-700">
              {REFUND_STATUS_LABELS[b.refundStatus] ?? b.refundStatus} :{" "}
              <span className="font-medium text-brand-900">{formatTND(b.refundMillimes)}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="brand">{ROOM_TYPE_LABELS[b.roomType]}</Badge>
          <Badge tone={cancelled ? "gray" : "green"}>{BOOKING_STATUS_LABELS[b.status] ?? b.status}</Badge>
          {cancelled && b.refundMillimes > 0 && (
            <Badge tone={b.refundStatus === "REFUNDED" ? "green" : "brand"}>
              {b.refundStatus === "REFUNDED" ? "Remboursé" : "Remboursement dû"}
            </Badge>
          )}
        </div>
      </div>

      {allowCancel && (
        <div className="mt-4 border-t border-gray-100 pt-3">
          {confirming ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-gray-700">
                Annuler cette réservation ? Cette action est définitive. (Si elle est payée : 100 % remboursé à plus de 24 h, 50 % entre 2 h et 24 h.)
              </p>
              <div className="flex gap-2">
                <Button variant="danger" onClick={onCancel} disabled={pending}>
                  {pending ? "Annulation..." : "Oui, annuler"}
                </Button>
                <Button variant="secondary" onClick={() => setConfirming(false)} disabled={pending}>
                  Non, garder
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setConfirming(true)}>
              Annuler la réservation
            </Button>
          )}
          {error && (
            <div className="mt-3">
              <Alert>{error}</Alert>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
