import type { Prisma, Subscription } from "@prisma/client";
import { addMonths } from "date-fns";
import { prisma } from "./prisma";
import {
  getPlan,
  isSubscriptionActive,
  type SubscriptionPlanId,
} from "./subscription-plans";

export type SubscriptionDTO = {
  id: string;
  plan: string;
  planName: string;
  startAt: string;
  endAt: string;
  hoursIncluded: number;
  hoursUsed: number;
  hoursRemaining: number;
  priceMillimes: number;
  discountPercent: number;
  status: string;
  active: boolean;
};

export function toSubscriptionDTO(sub: Subscription, now: Date = new Date()): SubscriptionDTO {
  return {
    id: sub.id,
    plan: sub.plan,
    planName: getPlan(sub.plan)?.name ?? sub.plan,
    startAt: sub.startAt.toISOString(),
    endAt: sub.endAt.toISOString(),
    hoursIncluded: sub.hoursIncluded,
    hoursUsed: sub.hoursUsed,
    hoursRemaining: Math.max(0, sub.hoursIncluded - sub.hoursUsed),
    priceMillimes: sub.priceMillimes,
    discountPercent: sub.discountPercent,
    status: sub.status,
    active: isSubscriptionActive(sub, now),
  };
}

/** The client's active subscription, if the period has not ended. */
export async function getActiveSubscription(userId: string, now: Date = new Date()) {
  return prisma.subscription.findFirst({
    where: { userId, status: "ACTIVE", startAt: { lte: now }, endAt: { gt: now } },
    orderBy: { endAt: "desc" },
  });
}

/** Every subscription of a client, newest first (for the history list). */
export async function getClientSubscriptions(userId: string) {
  return prisma.subscription.findMany({
    where: { userId },
    orderBy: { startAt: "desc" },
  });
}

export type SubscribeResult =
  | { ok: true; subscription: Subscription }
  | { ok: false; reason: "invalid_plan" | "already_active" };

/** B-01: one active subscription per client. Starts now and lasts one month. */
export async function subscribe(
  userId: string,
  planId: SubscriptionPlanId,
  now: Date = new Date(),
): Promise<SubscribeResult> {
  const plan = getPlan(planId);
  if (!plan) return { ok: false, reason: "invalid_plan" };

  return prisma.$transaction(async (tx) => {
    const existing = await tx.subscription.findFirst({
      where: { userId, status: "ACTIVE", startAt: { lte: now }, endAt: { gt: now } },
      select: { id: true },
    });
    if (existing) return { ok: false as const, reason: "already_active" as const };

    const subscription = await tx.subscription.create({
      data: {
        userId,
        plan: plan.id,
        startAt: now,
        endAt: addMonths(now, plan.durationMonths),
        hoursIncluded: plan.hoursIncluded,
        priceMillimes: plan.priceMillimes,
        discountPercent: plan.discountPercent,
      },
    });
    return { ok: true as const, subscription };
  });
}

/**
 * Atomically deducts hours, refusing to overspend when two bookings race.
 * Returns false when another request already consumed the balance.
 */
export async function consumeSubscriptionHours(
  tx: Prisma.TransactionClient,
  subscription: Subscription,
  hours: number,
): Promise<boolean> {
  if (hours <= 0) return true;
  const updated = await tx.subscription.updateMany({
    where: { id: subscription.id, hoursUsed: { lte: subscription.hoursIncluded - hours } },
    data: { hoursUsed: { increment: hours } },
  });
  return updated.count === 1;
}

/** Gives back the hours of a cancelled booking (never below zero). */
export async function refundSubscriptionHours(
  tx: Prisma.TransactionClient,
  subscriptionId: string,
  hours: number,
): Promise<void> {
  if (hours <= 0) return;
  await tx.subscription.updateMany({
    where: { id: subscriptionId, hoursUsed: { gte: hours } },
    data: { hoursUsed: { decrement: hours } },
  });
}
