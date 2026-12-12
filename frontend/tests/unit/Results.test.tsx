import { render, screen } from "@testing-library/react";

import { ConfidenceBadge } from "@/components/Badges";
import { CoverageNote, Headline } from "@/components/ResultsDashboard";

import { result } from "./fixtures";

describe("results components", () => {
  it("shows the total in tonnes and the stage split", () => {
    render(<Headline result={result({ intensity_kgco2e_m2: 523.7 })} />);
    expect(screen.getByTestId("total-tonnes")).toHaveTextContent("100.0");
    expect(screen.getByText("90.0")).toBeInTheDocument(); // A1-A3 in t
    expect(screen.getByText("7.0")).toBeInTheDocument(); // A5 = waste 5 + site 2
    expect(screen.getByText("524")).toBeInTheDocument();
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
