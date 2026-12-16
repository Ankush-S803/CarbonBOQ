import {
  formatCarbon,
  formatPct,
  formatQty,
  formatRupees,
  tonnes,
} from "@/lib/format";

describe("format helpers", () => {
  it("shows kg below 10 t and tonnes above", () => {
    expect(formatCarbon(9_500)).toBe("9,500 kgCO₂e");
    expect(formatCarbon(39_120)).toBe("39.1 tCO₂e");
  });
  it("uses Indian lakh/crore for rupees", () => {
    expect(formatRupees(2_500)).toBe("₹2,500");
    expect(formatRupees(1_25_000)).toBe("₹1.25 L");
    expect(formatRupees(-3_40_00_000)).toBe("−₹3.40 Cr");
  });
  it("formats tonnes, quantities and percentages", () => {
    expect(tonnes(12_345)).toBe("12.3");
    expect(formatQty(1234.567)).toBe("1,234.57");
    expect(formatPct(0.256)).toBe("25.6%");
  });
  it("returns a dash for non-finite numbers", () => {
    expect(formatCarbon(Number.NaN)).toBe("—");
    expect(formatRupees(Infinity)).toBe("—");
  });
});
