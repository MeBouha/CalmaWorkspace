// Pure helpers for the `YYYY-MM-DD` dates used in URLs and forms.
// Kept free of Prisma/Next imports so both the API and the pages can use them.
import { startOfDay } from "date-fns";

const DATE_PARAM_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a `YYYY-MM-DD` string into a local-midnight Date.
 * Returns null for a malformed string or an impossible day such as 2026-02-31.
 */
export function parseDateParam(value: string): Date | null {
  if (!DATE_PARAM_RE.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const isRealDay =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isRealDay ? date : null;
}

/** Formats a Date as a local `YYYY-MM-DD` string, for links and date inputs. */
export function toDateParam(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** The day requested by `?date=`, falling back to today when absent or invalid. */
export function dayFromParam(value: string | undefined, now: Date = new Date()): Date {
  const parsed = value ? parseDateParam(value) : null;
  return parsed ?? startOfDay(now);
}
