import { AvailabilitySearch } from "@/components/AvailabilitySearch";
import { Alert, PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { getCenterSettings } from "@/lib/settings";
import { getActiveSubscription } from "@/lib/subscriptions";

export const metadata = { title: "Disponibilités — Calma WorkSpace" };

export default async function AvailabilityPage() {
  const user = await requirePageRole(["CLIENT"]);
  const [s, subscription] = await Promise.all([getCenterSettings(), getActiveSubscription(user.id)]);
  const hoursRemaining = subscription
    ? Math.max(0, subscription.hoursIncluded - subscription.hoursUsed)
    : 0;

  return (
    <>
      <PageHeader
        title="Réserver une salle"
        subtitle="Choisissez la nature, la date, l'heure, la durée et le nombre de participants. Le prix s'affiche avant confirmation."
      />
      {subscription && (
        <div className="mb-6">
          <Alert kind="info">
            Abonnement actif : -{subscription.discountPercent}% sur les réservations éligibles · {hoursRemaining} h
            restantes sur {subscription.hoursIncluded} h.
          </Alert>
        </div>
      )}
      <AvailabilitySearch
        rules={{
          openingTime: s.openingTime,
          closingTime: s.closingTime,
          maxDurationMinutes: s.maxDurationMinutes,
          bufferMinutes: s.bufferMinutes,
        }}
      />
    </>
  );
}
