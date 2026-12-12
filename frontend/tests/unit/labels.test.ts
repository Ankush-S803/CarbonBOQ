import { confidenceLevel, unitLabel } from "@/lib/labels";

describe("confidenceLevel", () => {
  it("maps scores to the three review bands", () => {
    expect(confidenceLevel(0.95, true)).toBe("high");
    expect(confidenceLevel(0.8, true)).toBe("high");
    expect(confidenceLevel(0.65, true)).toBe("medium");
    expect(confidenceLevel(0.5, true)).toBe("low");
    expect(confidenceLevel(0.9, false)).toBe("none");
  });
  it("labels units for display", () => {
    expect(unitLabel("m3")).toBe("m³");
    expect(unitLabel("ls")).toBe("LS");
    expect(unitLabel("kg")).toBe("kg");
  });
});
