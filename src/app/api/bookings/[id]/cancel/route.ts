import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { cancelBooking } from "@/lib/bookings";

// US-09: a client cancels their own booking. Soft cancel (status CANCELLED), never a delete.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole(req, ["CLIENT"]);
  if (guard.response) return guard.response;
  const { id } = await params;

  const result = await cancelBooking(guard.user.id, id);
  if (!result.ok) {
    if (result.reason === "not_found") return jsonError(404, "Réservation introuvable.");
    if (result.reason === "already_cancelled") return jsonError(409, "Cette réservation est déjà annulée.");
    return jsonError(
      400,
      "Une réservation ne peut plus être annulée moins de 2 heures avant son début.",
    );
  }
  return NextResponse.json({ booking: result.booking });
}
