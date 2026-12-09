import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { readJson, validationError } from "@/lib/api";
import { getClientNotifications, markNotificationsRead } from "@/lib/notifications";
import { markNotificationsReadSchema } from "@/lib/validation";

// B-03: the client's confirmation and reminder messages.
export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["CLIENT"]);
  if (guard.response) return guard.response;

  const result = await getClientNotifications(guard.user.id);
  return NextResponse.json(result);
}

// B-03: mark one notification, or all of them, as read.
export async function PATCH(req: NextRequest) {
  const guard = await requireRole(req, ["CLIENT"]);
  if (guard.response) return guard.response;

  const parsed = markNotificationsReadSchema.safeParse((await readJson(req)) ?? {});
  if (!parsed.success) return validationError(parsed.error);

  const result = await markNotificationsRead(guard.user.id, parsed.data.id);
  return NextResponse.json(result);
}
