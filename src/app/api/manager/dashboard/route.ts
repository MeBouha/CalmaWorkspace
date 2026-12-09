import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { validationError } from "@/lib/api";
import { dashboardQuerySchema } from "@/lib/validation";
import { getDashboardStats } from "@/lib/dashboard";

// B-04: occupancy rate, revenue and most requested rooms for the manager.
export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["MANAGER"]);
  if (guard.response) return guard.response;

  const raw = req.nextUrl.searchParams.get("days");
  const parsed = dashboardQuerySchema.safeParse({ days: raw ?? 30 });
  if (!parsed.success) return validationError(parsed.error);

  const stats = await getDashboardStats(parsed.data.days);
  return NextResponse.json(stats);
}
