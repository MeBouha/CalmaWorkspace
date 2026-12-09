import {
  billableHours,
  getPlan,
  isSubscriptionActive,
  priceWithSubscription,
  toBenefit,
} from "@/lib/subscription-plans";

const NOW = new Date("2026-12-09T12:00:00");
const ACTIVE = {
  status: "ACTIVE",
  startAt: new Date("2026-12-01T00:00:00"),
  endAt: new Date("2027-01-01T00:00:00"),
  hoursIncluded: 30,
  hoursUsed: 10,
  discountPercent: 20,
};

describe("subscription plan catalog", () => {
  it("exposes the monthly plan", () => {
    expect(getPlan("MONTHLY")).toMatchObject({
      priceMillimes: 20_000,
      hoursIncluded: 30,
      discountPercent: 20,
      durationMonths: 1,
    });
  });

  it("returns null for an unknown plan", () => {
    expect(getPlan("YEARLY")).toBeNull();
  });
});

describe("isSubscriptionActive", () => {
  it("is active inside its period", () => {
    expect(isSubscriptionActive(ACTIVE, NOW)).toBe(true);
  });

  it("is inactive outside its period, cancelled or exhausted is not its concern", () => {
    expect(isSubscriptionActive({ ...ACTIVE, endAt: NOW }, NOW)).toBe(false);
    expect(isSubscriptionActive({ ...ACTIVE, startAt: new Date("2027-01-01") }, NOW)).toBe(false);
    expect(isSubscriptionActive({ ...ACTIVE, status: "CANCELLED" }, NOW)).toBe(false);
  });
});

describe("toBenefit", () => {
  it("returns the discount and the remaining hours", () => {
    expect(toBenefit(ACTIVE, NOW)).toEqual({ discountPercent: 20, hoursRemaining: 20 });
  });

  it("returns null when expired or fully used", () => {
    expect(toBenefit({ ...ACTIVE, endAt: new Date("2026-12-01") }, NOW)).toBeNull();
    expect(toBenefit({ ...ACTIVE, hoursUsed: 30 }, NOW)).toBeNull();
    expect(toBenefit(null, NOW)).toBeNull();
  });
});

describe("billableHours", () => {
  it.each([
    [0, 0],
    [30, 1],
    [60, 1],
    [61, 2],
    [120, 2],
    [240, 4],
  ])("%i minutes → %i hours", (minutes, hours) => {
    expect(billableHours(minutes)).toBe(hours);
  });
});

describe("priceWithSubscription", () => {
  it("applies the discount and consumes the billable hours when they fit", () => {
    expect(priceWithSubscription(10_000, 60, { discountPercent: 20, hoursRemaining: 20 })).toEqual({
      totalMillimes: 8_000,
      discountMillimes: 2_000,
      hoursCovered: 1,
    });
  });

  it("rounds the discount to whole millimes", () => {
    expect(priceWithSubscription(3_333, 60, { discountPercent: 20, hoursRemaining: 1 })).toEqual({
      totalMillimes: 2_666,
      discountMillimes: 667,
      hoursCovered: 1,
    });
  });

  it("charges the normal price when the balance is too small", () => {
    expect(priceWithSubscription(16_000, 120, { discountPercent: 20, hoursRemaining: 1 })).toEqual({
      totalMillimes: 16_000,
      discountMillimes: 0,
      hoursCovered: 0,
    });
  });

  it("charges the normal price without a benefit", () => {
    expect(priceWithSubscription(8_000, 60, null)).toEqual({
      totalMillimes: 8_000,
      discountMillimes: 0,
      hoursCovered: 0,
    });
  });
});
