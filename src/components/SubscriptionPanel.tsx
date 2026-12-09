"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Alert, Badge, Button, Card } from "./ui";
import { fetchJson } from "@/lib/fetch-json";
import { formatTND } from "@/lib/rates";
import type { SubscriptionPlan } from "@/lib/subscription-plans";
import type { SubscriptionDTO } from "@/lib/subscriptions";

type Props = {
  plan: SubscriptionPlan;
  active: SubscriptionDTO | null;
  history: SubscriptionDTO[];
};

export function SubscriptionPanel({ plan, active, history }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubscribe() {
    setPending(true);
    setError(null);
    const res = await fetchJson<{ subscription: SubscriptionDTO }>("/api/subscriptions", {
      method: "POST",
      body: JSON.stringify({ plan: plan.id }),
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {error && <Alert>{error}</Alert>}

      {active ? (
        <Card className="border-green-200 bg-green-50">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-brand-900">{active.planName}</h2>
              <p className="mt-1 text-sm text-gray-700">
                Du {formatDate(active.startAt)} au {formatDate(active.endAt)}
              </p>
            </div>
            <Badge tone="green">Actif</Badge>
          </div>

          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-gray-600">Heures restantes</dt>
              <dd className="text-base font-semibold text-brand-900">
                {active.hoursRemaining} h / {active.hoursIncluded} h
              </dd>
            </div>
            <div>
              <dt className="text-gray-600">Remise</dt>
              <dd className="text-base font-semibold text-brand-900">-{active.discountPercent}%</dd>
            </div>
            <div>
              <dt className="text-gray-600">Prix payé</dt>
              <dd className="text-base font-semibold text-brand-900">{formatTND(active.priceMillimes)}</dd>
            </div>
          </dl>

          <div
            className="mt-4 h-2 overflow-hidden rounded-full bg-green-200"
            role="progressbar"
            aria-label="Heures consommées"
            aria-valuemin={0}
            aria-valuemax={active.hoursIncluded}
            aria-valuenow={active.hoursUsed}
          >
            <div
              className="h-full rounded-full bg-brand-600"
              style={{ width: `${Math.min(100, (active.hoursUsed / active.hoursIncluded) * 100)}%` }}
            />
          </div>

          <p className="mt-4 text-sm text-gray-700">
            La remise s&apos;applique automatiquement à une réservation lorsque toutes ses heures tiennent dans le
            solde restant. Les heures utilisées sont rendues en cas d&apos;annulation à plus de 2 h du début.
          </p>
        </Card>
      ) : (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-brand-900">{plan.name}</h2>
              <p className="mt-1 text-sm text-gray-600">
                {plan.hoursIncluded} heures par mois, remise de {plan.discountPercent}% sur les réservations éligibles.
              </p>
            </div>
            <Badge tone="brand">{formatTND(plan.priceMillimes)} / mois</Badge>
          </div>

          <ul className="mt-4 space-y-1 text-sm text-gray-700">
            <li>• {plan.hoursIncluded} heures décomptées par heure commencée.</li>
            <li>• -{plan.discountPercent}% tant que le solde d&apos;heures le permet.</li>
            <li>• Une seule formule active à la fois, valable un mois.</li>
          </ul>

          <div className="mt-5">
            <Button onClick={onSubscribe} disabled={pending}>
              {pending ? "Souscription..." : `Souscrire pour ${formatTND(plan.priceMillimes)}`}
            </Button>
          </div>
          <p className="mt-3 text-xs text-gray-500">
            Le paiement de l&apos;abonnement sera enregistré par l&apos;agent de paiement (US-12/US-13).
          </p>
        </Card>
      )}

      {history.length > 0 && (
        <section aria-labelledby="subscription-history">
          <h2 id="subscription-history" className="mb-3 text-lg font-semibold text-brand-900">
            Historique
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th scope="col" className="py-2 pr-3 font-medium">Formule</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Période</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Heures</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Prix</th>
                  <th scope="col" className="py-2 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody>
                {history.map((sub) => (
                  <tr key={sub.id} className="border-b border-gray-100 last:border-0">
                    <td className="py-2 pr-3 text-gray-900">{sub.planName}</td>
                    <td className="whitespace-nowrap py-2 pr-3 text-gray-700">
                      {formatDate(sub.startAt)} → {formatDate(sub.endAt)}
                    </td>
                    <td className="py-2 pr-3 text-gray-700">
                      {sub.hoursUsed} / {sub.hoursIncluded} h
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 text-gray-700">{formatTND(sub.priceMillimes)}</td>
                    <td className="py-2">
                      <Badge tone={sub.active ? "green" : "gray"}>{sub.active ? "Actif" : "Terminé"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function formatDate(iso: string) {
  return format(new Date(iso), "d MMM yyyy", { locale: fr });
}
