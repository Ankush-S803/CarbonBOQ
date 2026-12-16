import { fireEvent, render, screen } from "@testing-library/react";

import { ThemeToggle } from "@/components/site/ThemeToggle";
import { presets } from "@/lib/motion";

describe("ThemeToggle", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
    localStorage.clear();
  });

  it("sets and persists the chosen theme, and clears it for system", () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem("carbonboq-theme")).toBe("dark");
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(screen.getByRole("radio", { name: "System" }));
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(localStorage.getItem("carbonboq-theme")).toBeNull();
  });
});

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
