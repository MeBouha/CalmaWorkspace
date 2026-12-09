import { SubscriptionPanel } from "@/components/SubscriptionPanel";
import { PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { SUBSCRIPTION_PLANS } from "@/lib/subscription-plans";
import { getActiveSubscription, getClientSubscriptions, toSubscriptionDTO } from "@/lib/subscriptions";

export const metadata = { title: "Abonnement · Calma WorkSpace" };

// B-01: a client subscribes to the monthly plan and follows the hour balance.
export default async function SubscriptionPage() {
  const user = await requirePageRole(["CLIENT"]);
  const [active, all] = await Promise.all([
    getActiveSubscription(user.id),
    getClientSubscriptions(user.id),
  ]);

  return (
    <>
      <PageHeader
        title="Mon abonnement"
        subtitle="Un forfait mensuel avec des heures incluses et une remise sur vos réservations."
      />
      <SubscriptionPanel
        plan={SUBSCRIPTION_PLANS.MONTHLY}
        active={active ? toSubscriptionDTO(active) : null}
        history={all.map((subscription) => toSubscriptionDTO(subscription))}
      />
    </>
  );
}
