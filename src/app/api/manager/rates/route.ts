import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { readJson, validationError } from "@/lib/api";
import { roomRatesSchema } from "@/lib/validation";
import { getRoomRates, saveRoomRates } from "@/lib/rates";

export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["MANAGER"]);
  if (guard.response) return guard.response;
  return NextResponse.json({ rates: await getRoomRates() });
}

// US-10: the manager defines the hourly and daily rate for each room type.
export async function PUT(req: NextRequest) {
  const guard = await requireRole(req, ["MANAGER"]);
  if (guard.response) return guard.response;

  const parsed = roomRatesSchema.safeParse(await readJson(req));
  if (!parsed.success) return validationError(parsed.error);

  const rates = await saveRoomRates(parsed.data.rates);
  return NextResponse.json({ rates });
}
