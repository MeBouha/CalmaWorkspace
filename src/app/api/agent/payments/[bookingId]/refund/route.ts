import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { processRefund } from "@/lib/refunds";

// B-02b: payment agent marks a pending cancellation refund as paid back to the client.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ bookingId: string }> }) {
  const guard = await requireRole(req, ["PAYMENT_AGENT"]);
  if (guard.response) return guard.response;

  const { bookingId } = await params;
  const result = await processRefund(bookingId, guard.user.id);
  if (!result.ok) {
    if (result.reason === "not_found") return jsonError(404, "Réservation introuvable.");
    if (result.reason === "not_cancelled") {
      return jsonError(409, "Seule une réservation annulée peut être remboursée.");
    }
    if (result.reason === "already_refunded") {
      return jsonError(409, "Le remboursement de cette réservation est déjà effectué.");
    }
    return jsonError(409, "Aucun remboursement n'est dû pour cette réservation.");
  }

  return NextResponse.json({ refund: result.refund });
}
