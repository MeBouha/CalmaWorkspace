import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { getPayableBookings } from "@/lib/receipts";

// US-13: the payment agent sees confirmed bookings and whether a receipt exists.
export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["PAYMENT_AGENT"]);
  if (guard.response) return guard.response;
  const bookings = await getPayableBookings();
  return NextResponse.json({ bookings });
}
