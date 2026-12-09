import { formatReceiptNumber, RECEIPT_NUMBER_PAD, RECEIPT_NUMBER_PREFIX } from "@/lib/receipts";

describe("US-13 receipt numbering", () => {
  it("pads the sequence to six digits", () => {
    expect(formatReceiptNumber(1)).toBe("REC-000001");
    expect(formatReceiptNumber(42)).toBe("REC-000042");
    expect(formatReceiptNumber(999999)).toBe("REC-999999");
  });

  it("keeps growing once the sequence passes six digits", () => {
    expect(formatReceiptNumber(1000000)).toBe("REC-1000000");
  });

  it("exposes the prefix and padding used by the label", () => {
    expect(RECEIPT_NUMBER_PREFIX).toBe("REC");
    expect(RECEIPT_NUMBER_PAD).toBe(6);
  });
});
