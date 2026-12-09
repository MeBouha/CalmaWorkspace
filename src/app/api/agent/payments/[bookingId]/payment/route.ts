import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { jsonError, readJson, validationError } from "@/lib/api";
import { recordPayment } from "@/lib/payments";
import { recordPaymentSchema } from "@/lib/validation";

// US-12: record the payment of a confirmed booking.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ bookingId: string }> }) {
  const guard = await requireRole(req, ["PAYMENT_AGENT"]);
  if (guard.response) return guard.response;

  const parsed = recordPaymentSchema.safeParse(await readJson(req));
  if (!parsed.success) return validationError(parsed.error);

  const { bookingId } = await params;
  const result = await recordPayment(bookingId, guard.user.id, parsed.data.method);
  if (!result.ok) {
    if (result.reason === "not_found") return jsonError(404, "Réservation introuvable.");
    if (result.reason === "cancelled") {
      return jsonError(409, "Une réservation annulée ne peut pas être encaissée.");
    }
    return jsonError(409, "Le paiement de cette réservation est déjà enregistré.");
  }

  return NextResponse.json({ payment: result.payment });
}
