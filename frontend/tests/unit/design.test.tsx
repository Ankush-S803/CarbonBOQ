import { presets } from "@/lib/motion";

describe("motion presets", () => {
  it("collapse to instant transitions with the same end state under reduced motion", () => {
    const full = presets(false);
    const still = presets(true);
    expect(still.fadeUp.hidden).toEqual({ opacity: 1, y: 0 });
    expect(still.fadeUp.show).toMatchObject({
      opacity: 1,
      y: 0,
      transition: { duration: 0 },
    });
    expect(full.fadeUp.show).toMatchObject({ opacity: 1, y: 0 });
    expect(still.drawBar.hidden).toEqual({ scaleX: 1 });
    expect(still.layoutShift).toEqual({ duration: 0 });
  });

  it("uses durations inside 150-450 ms and a non-bouncy ease", () => {
    const t = presets(false).layoutShift as unknown as {
      duration: number;
      ease: number[];
    };
    expect(t.duration).toBeGreaterThanOrEqual(0.15);
    expect(t.duration).toBeLessThanOrEqual(0.45);
    expect(t.ease).toEqual([0.2, 0.8, 0.2, 1]);
  });
});
