import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FactorExplorer } from "@/components/methodology/FactorExplorer";
import {
  citation,
  filterFactors,
  parseDerivation,
  type Factor,
} from "@/components/methodology/factors";

const base: Omit<
  Factor,
  "code" | "material" | "category" | "kgco2e_per_unit" | "status"
> = {
  declared_unit: "m3",
  source: "ICE v3.0",
  source_detail: "Derived",
  year: 2019,
  region: "UK",
  notes: "",
  derivation: "",
};
const F: Factor[] = [
  {
    ...base,
    code: "CONC_M25",
    material: "Ready-mix concrete M25",
    category: "concrete",
    kgco2e_per_unit: 333.39,
    status: "needs_verification",
    derivation: "350 kg CEM_I x 0.912 + 1900 kg AGG x 0.00747",
  },
  {
    ...base,
    code: "STEEL_TMT",
    material: "TMT reinforcement",
    category: "steel",
    declared_unit: "kg",
    kgco2e_per_unit: 2.6,
    status: "cited",
    source: "worldsteel",
  },
  {
    ...base,
    code: "BRICK_AAC",
    material: "AAC block",
    category: "masonry",
    kgco2e_per_unit: 280,
    status: "needs_verification",
  },
];

describe("factor explorer helpers", () => {
  it("parses a mix derivation whose terms add up to the factor", () => {
    const t = parseDerivation(F[0].derivation);
    expect(t.map((x) => x.code)).toEqual(["CEM_I", "AGG"]);
    expect(t.reduce((s, x) => s + x.product, 0)).toBeCloseTo(333.39, 2);
    expect(parseDerivation("")).toEqual([]);
  });

  it("filters by words, category and status and sorts", () => {
    const q = {
      q: "",
      category: "all",
      status: "all",
      sort: "factor",
      desc: true,
    } as const;
    expect(filterFactors(F, q).map((f) => f.code)).toEqual([
      "CONC_M25",
      "BRICK_AAC",
      "STEEL_TMT",
    ]);
    expect(
      filterFactors(F, { ...q, q: "ice concrete" }).map((f) => f.code),
    ).toEqual(["CONC_M25"]);
    expect(filterFactors(F, { ...q, status: "cited" })).toHaveLength(1);
    expect(filterFactors(F, { ...q, category: "masonry" })[0].code).toBe(
      "BRICK_AAC",
    );
  });

  it("writes a citation with source, year and status", () => {
    expect(citation(F[1])).toBe(
      "TMT reinforcement: 2.6 kgCO2e per kg (A1-A3). Source: worldsteel, Derived (2019, UK). Status in CarbonBOQ: cited.",
    );
  });
});

describe("FactorExplorer", () => {
  it("searches, sorts and expands how a factor was derived", () => {
    render(<FactorExplorer factors={F} />);
    const table = screen.getByTestId("factor-table");
    expect(within(table).getAllByRole("row")).toHaveLength(4);

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "tmt" },
    });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText(/Showing/)).toHaveTextContent(
      "Showing 1 of 3 materials",
    );
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "zzz" },
    });
    expect(screen.getByText(/No material matches/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });

    const sortBy = screen.getByRole("button", { name: /kgCO₂e/ });
    fireEvent.click(sortBy);
    expect(sortBy.closest("th")).toHaveAttribute("aria-sort", "ascending");
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent(
      "TMT reinforcement",
    );

    const how = screen.getByRole("button", {
      name: "How derived: Ready-mix concrete M25",
    });
    fireEvent.click(how);
    expect(how).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/333\.39 per m3/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy citation" }),
    ).toBeInTheDocument();
  });
});
