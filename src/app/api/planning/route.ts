import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { validationError } from "@/lib/api";
import { dayFromParam, toDateParam } from "@/lib/date-param";
import { getDailyPlanning } from "@/lib/planning";
import { planningQuerySchema } from "@/lib/validation";

// US-14: read-only daily planning for the follow-up agent, grouped by room.
export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["FOLLOW_UP_AGENT"]);
  if (guard.response) return guard.response;

  const parsed = planningQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return validationError(parsed.error);

  const day = dayFromParam(parsed.data.date);
  const planning = await getDailyPlanning(day);

  return NextResponse.json({
    date: toDateParam(planning.date),
    totalBookings: planning.totalBookings,
    rooms: planning.rooms.map((room) => ({
      ...room,
      bookings: room.bookings.map((booking) => ({
        ...booking,
        startAt: booking.startAt.toISOString(),
        endAt: booking.endAt.toISOString(),
      })),
    })),
  });
}
