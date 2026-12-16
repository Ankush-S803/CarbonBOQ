import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import Home from "@/app/page";
import { BuildingSection } from "@/components/landing/BuildingSection";

describe("landing page", () => {
  it("offers both ways in and shows no carbon figures", () => {
    const { container } = render(<Home />);
    expect(screen.getByRole("link", { name: "Upload a BOQ" })).toHaveAttribute(
      "href",
      "/app",
    );
    expect(
      screen.getByRole("button", { name: "Try the 3-storey sample" }),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(
      /\d\s*(t|kg)\s*CO₂e|\btCO₂e|kgCO₂e/,
    );
    expect(container.textContent).not.toMatch(/₹\s?\d/);
  });

  it("opens each stage card", () => {
    render(<Home />);
    const truck = screen.getByRole("button", {
      name: /A4 Carrying them to site/,
    });
    fireEvent.click(truck);
    expect(truck).toHaveAttribute("aria-pressed", "true");
    expect(document.getElementById("stage-detail")).toHaveTextContent(
      /freight factor/,
    );
  });
});

describe("building drawing", () => {
  it("explains a part when it is selected, by click or keyboard", () => {
    render(<BuildingSection />);
    const info = screen.getByTestId("part-info");
    const slabs = screen.getByRole("button", { name: "Floor and roof slabs" });
    fireEvent.click(slabs);
    expect(slabs).toHaveAttribute("aria-pressed", "true");
    expect(info).toHaveTextContent(/largest volume of concrete/);
    const rebar = screen.getByRole("button", { name: "Reinforcement steel" });
    fireEvent.keyDown(rebar, { key: "Enter" });
    expect(rebar).toHaveAttribute("aria-pressed", "true");
    expect(slabs).toHaveAttribute("aria-pressed", "false");
    expect(info).toHaveTextContent(/scrap in electric furnaces/);
    expect(screen.getAllByRole("button")).toHaveLength(6);
  });

  it("redraws with GGBS and AAC and says what changed", () => {
    render(<BuildingSection />);
    const info = screen.getByTestId("part-info");
    const ggbs = screen.getByRole("switch", { name: "Use GGBS concrete" });
    const aac = screen.getByRole("switch", { name: "Use AAC blocks" });
    expect(ggbs).toHaveAttribute("aria-checked", "false");
    fireEvent.click(ggbs);
    fireEvent.click(aac);
    expect(ggbs).toHaveAttribute("aria-checked", "true");
    expect(aac).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "Brick walls" }));
    expect(within(info).getByText(/With AAC blocks/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Footings" }));
    expect(within(info).getByText(/With GGBS concrete/)).toBeInTheDocument();
  });
});
