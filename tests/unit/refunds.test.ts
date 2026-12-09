import { addHours, addMinutes } from "date-fns";
import { computeRefund } from "@/lib/refunds";

describe("B-02b computeRefund", () => {
  const now = new Date("2026-12-10T10:00:00");

  it("returns no refund for unpaid or zero-amount bookings", () => {
    expect(
      computeRefund({ paymentStatus: "UNPAID", totalMillimes: 16000, startAt: addHours(now, 48) }, now),
    ).toEqual({ refundPercent: 0, refundMillimes: 0, refundStatus: "NONE" });

    expect(
      computeRefund({ paymentStatus: "PAID", totalMillimes: 0, startAt: addHours(now, 48) }, now),
    ).toEqual({ refundPercent: 0, refundMillimes: 0, refundStatus: "NONE" });

    expect(
      computeRefund({ paymentStatus: "PAID", totalMillimes: null, startAt: addHours(now, 48) }, now),
    ).toEqual({ refundPercent: 0, refundMillimes: 0, refundStatus: "NONE" });
  });

  it("returns 100% refund when cancelled at least 24 hours before start", () => {
    expect(
      computeRefund({ paymentStatus: "PAID", totalMillimes: 16000, startAt: addHours(now, 24) }, now),
    ).toEqual({ refundPercent: 100, refundMillimes: 16000, refundStatus: "PENDING" });
  });

  it("returns 50% refund when cancelled between 2h and 24h before start", () => {
    expect(
      computeRefund({ paymentStatus: "PAID", totalMillimes: 16000, startAt: addHours(now, 10) }, now),
    ).toEqual({ refundPercent: 50, refundMillimes: 8000, refundStatus: "PENDING" });

    expect(
      computeRefund({ paymentStatus: "PAID", totalMillimes: 16000, startAt: addHours(now, 2) }, now),
    ).toEqual({ refundPercent: 50, refundMillimes: 8000, refundStatus: "PENDING" });

    expect(
      computeRefund({ paymentStatus: "PAID", totalMillimes: 1001, startAt: addHours(now, 5) }, now),
    ).toEqual({ refundPercent: 50, refundMillimes: 501, refundStatus: "PENDING" });
  });

  it("returns 0% refund when less than 2 hours remain", () => {
    expect(
      computeRefund({ paymentStatus: "PAID", totalMillimes: 16000, startAt: addMinutes(now, 119) }, now),
    ).toEqual({ refundPercent: 0, refundMillimes: 0, refundStatus: "NONE" });
  });
});
