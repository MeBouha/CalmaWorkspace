import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { jsonError, readJson, validationError } from "@/lib/api";
import { subscribeSchema } from "@/lib/validation";
import { getActiveSubscription, subscribe, toSubscriptionDTO } from "@/lib/subscriptions";

// B-01: a client reads their active monthly plan and subscribes to one.
export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["CLIENT"]);
  if (guard.response) return guard.response;

  const subscription = await getActiveSubscription(guard.user.id);
  return NextResponse.json({ subscription: subscription ? toSubscriptionDTO(subscription) : null });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(req, ["CLIENT"]);
  if (guard.response) return guard.response;

  const parsed = subscribeSchema.safeParse(await readJson(req));
  if (!parsed.success) return validationError(parsed.error);

  const result = await subscribe(guard.user.id, parsed.data.plan);
  if (!result.ok) {
    if (result.reason === "invalid_plan") return jsonError(400, "Formule d'abonnement invalide.");
    return jsonError(409, "Vous avez déjà un abonnement actif.");
  }

  return NextResponse.json({ subscription: toSubscriptionDTO(result.subscription) }, { status: 201 });
}
