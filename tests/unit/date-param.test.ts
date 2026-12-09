import { startOfDay } from "date-fns";
import { dayFromParam, parseDateParam, toDateParam } from "@/lib/date-param";

describe("parseDateParam", () => {
  it("parses a real date at local midnight", () => {
    const date = parseDateParam("2026-12-09");
    expect(date).not.toBeNull();
    expect(date!.getFullYear()).toBe(2026);
    expect(date!.getMonth()).toBe(11);
    expect(date!.getDate()).toBe(9);
    expect(date!.getHours()).toBe(0);
  });

  it.each(["2026-02-31", "2026-13-01", "09/12/2026", "", "2026-1-9", "demain"])(
    "rejects malformed or impossible date %p",
    (value) => {
      expect(parseDateParam(value)).toBeNull();
    },
  );
});

describe("toDateParam", () => {
  it("pads the month and the day", () => {
    expect(toDateParam(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("round-trips a parsed date", () => {
    const parsed = parseDateParam("2026-12-09");
    expect(toDateParam(parsed!)).toBe("2026-12-09");
  });
});

describe("dayFromParam", () => {
  const now = new Date(2026, 11, 9, 15, 30);

  it("uses the requested day", () => {
    expect(toDateParam(dayFromParam("2026-12-01", now))).toBe("2026-12-01");
  });

  it("falls back to today when the parameter is missing", () => {
    expect(dayFromParam(undefined, now)).toEqual(startOfDay(now));
  });

  it("falls back to today when the parameter is invalid", () => {
    expect(dayFromParam("2026-02-31", now)).toEqual(startOfDay(now));
  });
});
