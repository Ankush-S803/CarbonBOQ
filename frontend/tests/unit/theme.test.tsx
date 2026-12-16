import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { ThemeToggle } from "@/components/site/ThemeToggle";

describe("ThemeToggle", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("is one button that switches between light and dark and remembers it", () => {
    render(<ThemeToggle />);
    expect(screen.queryByRole("radio")).toBeNull();
    const toLight = screen.queryByRole("button", {
      name: "Switch to light theme",
    });
    const toDark = screen.queryByRole("button", {
      name: "Switch to dark theme",
    });
    // jsdom's matchMedia mock reports light, so the first visit is light.
    expect(toLight).toBeNull();
    fireEvent.click(toDark!);
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(localStorage.getItem("carbonboq-theme")).toBe("dark");
    fireEvent.click(
      screen.getByRole("button", { name: "Switch to light theme" }),
    );
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(localStorage.getItem("carbonboq-theme")).toBe("light");
  });
});
