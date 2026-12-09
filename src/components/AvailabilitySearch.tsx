"use client";

import { useMemo, useState, type FormEvent } from "react";
import { format } from "date-fns";
import { Alert, Badge, Button, Card, Field, Input, Select } from "./ui";
import { RoomCard, type RoomSearchResult } from "./RoomCard";
import { fetchJson } from "@/lib/fetch-json";
import { ROOM_TYPES, ROOM_TYPE_LABELS } from "@/lib/roles";
import { formatTND } from "@/lib/rates";

type Rules = { openingTime: string; closingTime: string; maxDurationMinutes: number; bufferMinutes: number };
type SearchParams = { date: string; startTime: string; durationMinutes: number; participants: number; roomType?: string };
type BookingResponse = { booking: { id: string } };

const DURATIONS = [30, 60, 90, 120, 180, 240, 300, 360, 480];

function formatDuration(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  if (r === 0) return `${h} h`;
  return `${h} h ${r}`;
}

export function AvailabilitySearch({ rules }: { rules: Rules }) {
  const today = format(new Date(), "yyyy-MM-dd");
  const durations = useMemo(() => DURATIONS.filter((d) => d <= rules.maxDurationMinutes), [rules.maxDurationMinutes]);

  const [rooms, setRooms] = useState<RoomSearchResult[] | null>(null);
  const [criteria, setCriteria] = useState<SearchParams | null>(null);
  const [selected, setSelected] = useState<RoomSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const next: SearchParams = {
      date: String(form.get("date") ?? ""),
      startTime: String(form.get("startTime") ?? ""),
      durationMinutes: Number(form.get("durationMinutes")),
      participants: Number(form.get("participants")),
      roomType: String(form.get("roomType") ?? ""),
    };
    const params = new URLSearchParams({
      date: next.date,
      startTime: next.startTime,
      durationMinutes: String(next.durationMinutes),
      participants: String(next.participants),
    });
    if (next.roomType) params.set("roomType", next.roomType);

    setPending(true);
    setError(null);
    setConfirmError(null);
    setSuccess(null);
    setFieldErrors({});
    setSelected(null);
    const res = await fetchJson<{ rooms: RoomSearchResult[] }>(`/api/availability?${params}`);
    setPending(false);
    if (!res.ok) {
      setRooms(null);
      setError(res.error);
      setFieldErrors(res.fieldErrors);
      return;
    }
    setCriteria(next);
    setRooms(res.data.rooms);
  }

  async function confirmBooking() {
    if (!selected || !criteria) return;
    setConfirming(true);
    setConfirmError(null);
    const res = await fetchJson<BookingResponse>("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        roomId: selected.id,
        date: criteria.date,
        startTime: criteria.startTime,
        durationMinutes: criteria.durationMinutes,
        participants: criteria.participants,
      }),
    });
    setConfirming(false);
    if (!res.ok) {
      setConfirmError(res.error);
      if (res.status === 409) setRooms((prev) => (prev ? prev.filter((r) => r.id !== selected.id) : prev));
      return;
    }
    setSuccess(`Réservation confirmée pour ${selected.name}.`);
    setRooms(null);
    setSelected(null);
  }

  return (
    <div className="space-y-8">
      <form onSubmit={onSubmit} noValidate className="grid gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:grid-cols-2 xl:grid-cols-6 xl:items-end">
        <Field label="Nature de la salle" name="roomType" error={fieldErrors.roomType}>
          <Select name="roomType" defaultValue="" error={fieldErrors.roomType}>
            <option value="">Tous les types</option>
            {ROOM_TYPES.map((t) => (
              <option key={t} value={t}>{ROOM_TYPE_LABELS[t]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Date" name="date" error={fieldErrors.date}>
          <Input name="date" type="date" min={today} defaultValue={today} required error={fieldErrors.date} />
        </Field>
        <Field label="Heure de début" name="startTime" error={fieldErrors.startTime}>
          <Input name="startTime" type="time" step={900} min={rules.openingTime} max={rules.closingTime} defaultValue="10:00" required error={fieldErrors.startTime} />
        </Field>
        <Field label="Durée" name="durationMinutes" error={fieldErrors.durationMinutes}>
          <Select name="durationMinutes" defaultValue="60" error={fieldErrors.durationMinutes}>
            {durations.map((d) => (
              <option key={d} value={d}>{formatDuration(d)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Participants" name="participants" hint="1 = travail seul" error={fieldErrors.participants}>
          <Input name="participants" type="number" min={1} defaultValue={1} required error={fieldErrors.participants} />
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Recherche..." : "Rechercher"}
        </Button>
      </form>

      <p className="text-sm text-gray-600">
        Horaires d&apos;ouverture : {rules.openingTime} – {rules.closingTime} · durée maximale {formatDuration(rules.maxDurationMinutes)}.
      </p>

      {success && <Alert kind="success">{success}</Alert>}

      {selected && criteria && (
        <Card className="border-brand-200 bg-brand-50">
          <h2 className="text-lg font-semibold text-brand-900">Confirmer la réservation</h2>
          <div className="mt-3 grid gap-2 text-sm text-gray-700 sm:grid-cols-2">
            <p><span className="font-medium text-gray-900">Salle :</span> {selected.name}</p>
            <p><span className="font-medium text-gray-900">Nature :</span> {ROOM_TYPE_LABELS[selected.type]}</p>
            <p><span className="font-medium text-gray-900">Date :</span> {criteria.date}</p>
            <p><span className="font-medium text-gray-900">Heure :</span> {criteria.startTime}</p>
            <p><span className="font-medium text-gray-900">Durée :</span> {formatDuration(criteria.durationMinutes)}</p>
            <p><span className="font-medium text-gray-900">Participants :</span> {criteria.participants}</p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Badge tone="brand">Prix total : {formatTND(selected.totalMillimes)}</Badge>
            {(selected.discountMillimes ?? 0) > 0 && (
              <Badge tone="green">Remise abonnement : -{formatTND(selected.discountMillimes ?? 0)}</Badge>
            )}
            <span className="text-xs text-gray-600">Le prix est calculé avant confirmation.</span>
          </div>
          {confirmError && <div className="mt-3"><Alert>{confirmError}</Alert></div>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={confirmBooking} disabled={confirming}>
              {confirming ? "Confirmation..." : "Confirmer la réservation"}
            </Button>
            <Button variant="secondary" onClick={() => { setSelected(null); setConfirmError(null); }} disabled={confirming}>
              Annuler
            </Button>
          </div>
        </Card>
      )}

      <section aria-live="polite" aria-label="Résultats">
        {error && <Alert>{error}</Alert>}
        {rooms && rooms.length === 0 && (
          <Alert kind="info">Aucune salle disponible pour ce créneau. Essayez un autre horaire ou une autre date.</Alert>
        )}
        {rooms && rooms.length > 0 && (
          <>
            <h2 className="mb-3 text-lg font-semibold text-brand-900">
              {rooms.length} salle{rooms.length > 1 ? "s" : ""} disponible{rooms.length > 1 ? "s" : ""}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((r) => (
                <li key={r.id}>
                  <RoomCard
                    room={r}
                    actionLabel={selected?.id === r.id ? "Sélectionnée" : "Réserver"}
                    onAction={() => { setSelected(r); setConfirmError(null); setSuccess(null); }}
                    disabled={selected?.id === r.id}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
