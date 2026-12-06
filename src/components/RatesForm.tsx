"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input, Select } from "./ui";
import { fetchJson } from "@/lib/fetch-json";
import { ROOM_TYPE_LABELS } from "@/lib/roles";
import { MILLIMES_PER_TND, formatTND, type RoomRateDTO } from "@/lib/rates";

type Props = { initial: RoomRateDTO[] };

/** Millimes -> the "12.500" string shown in the input (TND, 3 decimals). */
function toTNDInput(millimes: number): string {
  return (millimes / MILLIMES_PER_TND).toFixed(3);
}

/** "12.5" or "12,5" -> 12500 millimes. Returns NaN when not a number. */
function toMillimes(value: string): number {
  const normalized = value.replace(",", ".").trim();
  if (normalized === "") return NaN;
  return Math.round(Number(normalized) * MILLIMES_PER_TND);
}

export function RatesForm({ initial }: Props) {
  const [rows, setRows] = useState(
    initial.map((r) => ({
      type: r.type,
      hourly: toTNDInput(r.hourlyMillimes),
      daily: toTNDInput(r.dailyMillimes),
    })),
  );
  const [selected, setSelected] = useState(initial[0]?.type ?? "INDIVIDUAL");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const index = rows.findIndex((r) => r.type === selected);
  const current = rows[index];

  function update(key: "hourly" | "daily", value: string) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
    setSuccess(false);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(false);
    setFieldErrors({});

    const payload = {
      rates: rows.map((r) => ({
        type: r.type,
        hourlyMillimes: toMillimes(r.hourly),
        dailyMillimes: toMillimes(r.daily),
      })),
    };

    const res = await fetchJson<{ rates: RoomRateDTO[] }>("/api/manager/rates", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      setFieldErrors(res.fieldErrors);
      return;
    }
    setRows(
      res.data.rates.map((r) => ({
        type: r.type,
        hourly: toTNDInput(r.hourlyMillimes),
        daily: toTNDInput(r.dailyMillimes),
      })),
    );
    setSuccess(true);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <Card>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {error && <Alert>{error}</Alert>}
          {success && <Alert kind="success">Grille tarifaire enregistrée.</Alert>}

          <Field label="Type de salle" name="type" hint="Chaque type a un tarif horaire et un tarif journalier uniques.">
            <Select
              name="type"
              value={selected}
              onChange={(e) => {
                setSelected(e.target.value as typeof selected);
                setSuccess(false);
              }}
            >
              {rows.map((r) => (
                <option key={r.type} value={r.type}>
                  {ROOM_TYPE_LABELS[r.type]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Tarif horaire (TND)" name="hourly" error={fieldErrors[`rates.${index}.hourlyMillimes`]}>
            <Input
              name="hourly"
              type="number"
              min={0}
              step="0.001"
              value={current?.hourly ?? ""}
              onChange={(e) => update("hourly", e.target.value)}
              error={fieldErrors[`rates.${index}.hourlyMillimes`]}
              required
            />
          </Field>

          <Field label="Tarif journalier (TND)" name="daily" error={fieldErrors[`rates.${index}.dailyMillimes`]}>
            <Input
              name="daily"
              type="number"
              min={0}
              step="0.001"
              value={current?.daily ?? ""}
              onChange={(e) => update("daily", e.target.value)}
              error={fieldErrors[`rates.${index}.dailyMillimes`]}
              required
            />
          </Field>

          <p className="text-xs text-gray-500">
            Aperçu : {formatTND(toMillimes(current?.hourly ?? "0") || 0)} / h ·{" "}
            {formatTND(toMillimes(current?.daily ?? "0") || 0)} / jour pour{" "}
            {ROOM_TYPE_LABELS[selected].toLowerCase()}.
          </p>

          <Button type="submit" disabled={pending}>
            {pending ? "Enregistrement…" : "Enregistrer la grille"}
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="mb-1 text-sm font-semibold text-brand-900">Grille complète</h2>
        <p className="mb-4 text-xs text-gray-500">
          Une réservation d&apos;au moins la durée maximale est facturée au tarif journalier ; en dessous, le tarif
          horaire s&apos;applique par heure commencée.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-600">
                <th scope="col" className="py-2 pr-4 font-medium">Type de salle</th>
                <th scope="col" className="py-2 pr-4 font-medium">Horaire</th>
                <th scope="col" className="py-2 font-medium">Journalier</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.type}
                  className={
                    r.type === selected
                      ? "border-b border-gray-100 bg-brand-50 last:border-0"
                      : "border-b border-gray-100 last:border-0"
                  }
                >
                  <th scope="row" className="py-2.5 pr-4 text-left font-medium text-brand-900">
                    {ROOM_TYPE_LABELS[r.type]}
                  </th>
                  <td className="py-2.5 pr-4 text-gray-700">
                    {formatTND(toMillimes(r.hourly) || 0)}
                  </td>
                  <td className="py-2.5 text-gray-700">{formatTND(toMillimes(r.daily) || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
