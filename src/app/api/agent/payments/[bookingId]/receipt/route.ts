import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { issueReceipt } from "@/lib/receipts";

// US-13: issue the unique numbered receipt for a confirmed booking.
export async function POST(req: NextRequest, { params }: { params: Promise<{ bookingId: string }> }) {
  const guard = await requireRole(req, ["PAYMENT_AGENT"]);
  if (guard.response) return guard.response;
  const { bookingId } = await params;

  const result = await issueReceipt(bookingId, guard.user.id);
  if (!result.ok) {
    if (result.reason === "booking_not_found") return jsonError(404, "Réservation introuvable.");
    if (result.reason === "not_confirmed") {
      return jsonError(409, "Seule une réservation confirmée peut faire l'objet d'un reçu.");
    }
    if (result.reason === "not_paid") {
      return jsonError(409, "Le paiement doit être encaissé avant d'émettre un reçu.");
    }
    if (result.reason === "missing_amount") {
      return jsonError(409, "Le montant de cette réservation est inconnu.");
    }
    return jsonError(409, "Un reçu a déjà été émis pour cette réservation.");
  }
  return NextResponse.json({ receipt: result.receipt }, { status: 201 });
}
