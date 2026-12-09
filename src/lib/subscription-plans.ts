// Pure subscription rules and plan catalog (no Prisma/Next imports).
// B-01: the client buys a monthly plan that discounts eligible bookings and
// consumes billable hours.

export const SUBSCRIPTION_PLAN_IDS = ["MONTHLY"] as const;
export type SubscriptionPlanId = (typeof SUBSCRIPTION_PLAN_IDS)[number];

export type SubscriptionPlan = {
  id: SubscriptionPlanId;
  name: string;
  /** Price of the plan itself, in millimes. */
  priceMillimes: number;
  hoursIncluded: number;
  discountPercent: number;
  durationMonths: number;
};

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, SubscriptionPlan> = {
  MONTHLY: {
    id: "MONTHLY",
    name: "Abonnement mensuel",
    priceMillimes: 20_000,
    hoursIncluded: 30,
    discountPercent: 20,
    durationMonths: 1,
  },
};

export function getPlan(id: string): SubscriptionPlan | null {
  return (SUBSCRIPTION_PLANS as Record<string, SubscriptionPlan>)[id] ?? null;
}

/** The fields the pricing rules need, independent of Prisma. */
export type SubscriptionState = {
  status: string;
  startAt: Date;
  endAt: Date;
  hoursIncluded: number;
  hoursUsed: number;
  discountPercent: number;
};

export type SubscriptionBenefit = {
  discountPercent: number;
  hoursRemaining: number;
};

export type SubscriptionPrice = {
  totalMillimes: number;
  discountMillimes: number;
  hoursCovered: number;
};

export function isSubscriptionActive(sub: SubscriptionState, now: Date = new Date()): boolean {
  return sub.status === "ACTIVE" && sub.startAt <= now && sub.endAt > now;
}

/** The usable benefit of a subscription, or null when inactive or exhausted. */
export function toBenefit(
  sub: SubscriptionState | null | undefined,
  now: Date = new Date(),
): SubscriptionBenefit | null {
  if (!sub || !isSubscriptionActive(sub, now)) return null;
  const hoursRemaining = Math.max(0, sub.hoursIncluded - sub.hoursUsed);
  if (hoursRemaining === 0) return null;
  return { discountPercent: sub.discountPercent, hoursRemaining };
}

/** One billable hour per started hour, matching how computePrice bills. */
export function billableHours(durationMinutes: number): number {
  return durationMinutes > 0 ? Math.ceil(durationMinutes / 60) : 0;
}

/**
 * Applies the subscription only when the whole booking fits in the remaining
 * balance. Otherwise the booking is billed at the normal rate and consumes
 * nothing, which avoids partial discounts that are hard to explain.
 */
export function priceWithSubscription(
  baseMillimes: number,
  durationMinutes: number,
  benefit: SubscriptionBenefit | null,
): SubscriptionPrice {
  const hours = billableHours(durationMinutes);
  if (!benefit || hours === 0 || benefit.hoursRemaining < hours) {
    return { totalMillimes: baseMillimes, discountMillimes: 0, hoursCovered: 0 };
  }
  const discountMillimes = Math.round((baseMillimes * benefit.discountPercent) / 100);
  return {
    totalMillimes: baseMillimes - discountMillimes,
    discountMillimes,
    hoursCovered: hours,
  };
}
