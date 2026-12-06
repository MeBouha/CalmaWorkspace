import { prisma } from "@/lib/prisma";
import { computePrice, formatTND, getRoomRates, saveRoomRates, DEFAULT_RATES } from "@/lib/rates";
import { disconnect, resetDb } from "../helpers";

beforeEach(resetDb);
afterAll(disconnect);

describe("US-10 price grid", () => {
  it("returns the four room types with defaults when nothing is stored", async () => {
    const rates = await getRoomRates();
    expect(rates).toHaveLength(4);
    expect(rates.map((r) => r.type).sort()).toEqual(["INDIVIDUAL", "MEETING", "MULTI_PERSON", "TRAINING"]);
    const individual = rates.find((r) => r.type === "INDIVIDUAL");
    expect(individual).toMatchObject(DEFAULT_RATES.INDIVIDUAL);
  });

  it("saves the grid and reads it back", async () => {
    const rates = await getRoomRates();
    const updated = rates.map((r) =>
      r.type === "MEETING" ? { ...r, hourlyMillimes: 9500, dailyMillimes: 47000 } : r,
    );
    await saveRoomRates(updated);

    const after = await getRoomRates();
    expect(after.find((r) => r.type === "MEETING")).toMatchObject({ hourlyMillimes: 9500, dailyMillimes: 47000 });
    // Untouched types keep their values.
    expect(after.find((r) => r.type === "INDIVIDUAL")).toMatchObject(DEFAULT_RATES.INDIVIDUAL);
  });

  it("is idempotent: saving twice does not duplicate rows", async () => {
    const rates = await getRoomRates();
    await saveRoomRates(rates);
    await saveRoomRates(rates);
    expect(await prisma.roomRate.count()).toBe(4);
  });
});

describe("US-10 price computation", () => {
  const rate = { hourlyMillimes: 8000, dailyMillimes: 40000 };

  it("bills the daily rate at or above the max duration", () => {
    expect(computePrice(rate, 240, 240)).toBe(40000);
    expect(computePrice(rate, 300, 240)).toBe(40000);
  });

  it("bills per started hour below the max duration", () => {
    expect(computePrice(rate, 60, 240)).toBe(8000);
    expect(computePrice(rate, 61, 240)).toBe(16000);
    expect(computePrice(rate, 120, 240)).toBe(16000);
    expect(computePrice(rate, 30, 240)).toBe(8000);
  });

  it("returns 0 for a non-positive duration", () => {
    expect(computePrice(rate, 0, 240)).toBe(0);
    expect(computePrice(rate, -30, 240)).toBe(0);
  });

  it("formats millimes as TND with a comma", () => {
    expect(formatTND(12500)).toBe("12,500 TND");
    expect(formatTND(0)).toBe("0,000 TND");
  });
});
