import { fireEvent, render, screen } from "@testing-library/react";

import { ConfidenceBadge } from "@/components/Badges";
import { MaccChart } from "@/components/results/MaccChart";
import { ResultKpis } from "@/components/results/ResultKpis";
import { ScenarioTable } from "@/components/results/ScenarioTable";
import { Waterfall } from "@/components/results/Waterfall";
import { CoverageNote } from "@/components/ResultsDashboard";
import { squarify } from "@/lib/treemap";
import type { Scenario, SwapEvaluation } from "@/lib/types";

import { result } from "./fixtures";

const scenario: Scenario = {
  baseline_kgco2e: 471_300,
  scenario_kgco2e: 346_100,
  saved_kgco2e: 125_200,
  saved_share: 0.2657,
  cost_delta_inr: -94_960,
  applied: ["BRICK_AAC", "M25_GGBS"],
  problems: [],
};

function swap(over: Partial<SwapEvaluation>): SwapEvaluation {
  return {
    code: "M25_GGBS",
    title: "M25 with 50% GGBS",
    caveat: "",
    from_code: "CONC_M25",
    to_code: "CONC_M25_GGBS50",
    from_material: "M25",
    to_material: "M25 GGBS",
    basis: "volume",
    item_ids: [1],
    applied_item_ids: [],
    baseline_kgco2e: 471_300,
    swapped_kgco2e: 400_000,
    saved_kgco2e: 71_300,
    saved_share: 0.15,
    cost_before_inr: 1,
    cost_after_inr: 0,
    cost_delta_inr: -50_000,
    inr_per_tco2e: -701,
    factor_status: "needs_verification",
    cost_status: "indicative",
    problems: [],
    ...over,
  };
}

describe("results components", () => {
  it("shows the total, the stage split and asks for an area when none is given", () => {
    const onSetArea = vi.fn();
    render(
      <ResultKpis
        result={result()}
        scenario={null}
        projectId="p1"
        filename="three_storey_building.xlsx"
        onSetArea={onSetArea}
      />,
    );
    // The final figure is in the screen-reader twin of the count-up.
    expect(screen.getByText("100.0")).toHaveClass("sr-only");
    expect(
      screen.getByText(
        "No swaps applied. This is the baseline; try the swaps below.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Use the sample’s stated area, 900 m²",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save area" }));
    expect(onSetArea).toHaveBeenCalledWith(900);
    expect(
      screen.getByRole("link", { name: "Show those lines" }),
    ).toHaveAttribute("href", "/app?project=p1&step=review&filter=verify");
  });

  it("shows intensity with the area it rests on, and the saving against the baseline", () => {
    const r = result({ intensity_kgco2e_m2: 523.7 });
    r.assumptions = { ...r.assumptions, built_up_area_m2: 900 };
    render(
      <ResultKpis
        result={r}
        scenario={scenario}
        projectId="p1"
        filename="three_storey_building.xlsx"
        onSetArea={() => {}}
      />,
    );
    expect(screen.getByText("524")).toHaveClass("sr-only");
    expect(
      screen.getByText(/the area assumed from the sample's description/),
    ).toBeInTheDocument();
    expect(screen.getByText("−125.2")).toHaveClass("text-saved");
  });

  it("draws waterfall steps that add up, with rupees per tonne", () => {
    render(
      <Waterfall
        breakdown={{
          scenario,
          steps: [
            {
              code: "BRICK_AAC",
              title: "AAC blocks",
              lines: 3,
              saved_kgco2e: 54_000,
              cost_delta_inr: -60_000,
            },
            {
              code: "M25_GGBS",
              title: "M25 with GGBS",
              lines: 6,
              saved_kgco2e: 71_200,
              cost_delta_inr: -34_960,
            },
          ],
        }}
      />,
    );
    const w = screen.getByTestId("waterfall");
    expect(w).toHaveTextContent("471.3 t");
    expect(w).toHaveTextContent("−54.0 t");
    expect(w).toHaveTextContent("346.1 t");
    expect(w).toHaveTextContent("−₹94,960");
    expect(w).toHaveTextContent("−₹758 per tCO₂e saved");
  });

  it("orders the cost curve cheapest first and lists swaps without a rate", () => {
    render(
      <MaccChart
        swaps={[
          swap({
            code: "REBAR_EAF",
            title: "EAF rebar",
            inr_per_tco2e: 1200,
            saved_kgco2e: 20_000,
          }),
          swap({}),
          swap({
            code: "BRICK_AAC",
            title: "AAC",
            inr_per_tco2e: null,
            cost_delta_inr: null,
          }),
        ]}
      />,
    );
    const label = screen.getByRole("img").getAttribute("aria-label")!;
    expect(label.indexOf("M25 with 50% GGBS")).toBeLessThan(
      label.indexOf("EAF rebar"),
    );
    expect(
      screen.getByText(/Not shown, no cost rate: AAC/),
    ).toBeInTheDocument();
  });

  it("colours only savings in the scenario table", () => {
    const g = (key: string, total: number) => ({
      key,
      label: key,
      a1a3: 0,
      a4: 0,
      a5: 0,
      total,
      share: 0,
    });
    render(
      <ScenarioTable
        baseline={[g("walls", 100_000), g("roof", 5_000)]}
        scenario={[g("walls", 60_000), g("roof", 5_000)]}
      />,
    );
    expect(screen.getByText("−40.0 (40%)")).toHaveClass("text-saved");
    expect(screen.getAllByText("no change")[0]).not.toHaveClass("text-saved");
  });

  it("lays out a treemap whose areas follow the values", () => {
    const tiles = squarify([6, 6, 4, 3, 2, 2, 1], (v) => v, {
      x: 0,
      y: 0,
      w: 600,
      h: 400,
    });
    expect(tiles).toHaveLength(7);
    const area = tiles.reduce((a, t) => a + t.w * t.h, 0);
    expect(area).toBeCloseTo(240_000, 3);
    for (const t of tiles)
      expect((t.w * t.h) / 240_000).toBeCloseTo(t.value / 24, 5);
    for (const t of tiles) {
      expect(t.x + t.w).toBeLessThanOrEqual(600.0001);
      expect(t.y + t.h).toBeLessThanOrEqual(400.0001);
    }
  });

  it("states coverage and the share resting on unverified factors", () => {
    render(<CoverageNote result={result()} />);
    expect(screen.getByText("42%")).toBeInTheDocument();
    expect(screen.getByText(/not matched and/)).toBeInTheDocument();
  });

  it("labels confidence in words, not colour alone", () => {
    const { rerender } = render(<ConfidenceBadge confidence={0.5} matched />);
    expect(screen.getByText("Low")).toBeInTheDocument();
    rerender(<ConfidenceBadge confidence={0} matched={false} />);
    expect(screen.getByText("No match")).toBeInTheDocument();
  });
});
