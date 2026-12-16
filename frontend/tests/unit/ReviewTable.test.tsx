import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { ReviewTable } from "@/components/ReviewTable";
import {
  countFilters,
  groupSections,
  searchMaterials,
  sectionTitle,
  similarLines,
} from "@/lib/review";

import { MATERIALS, lineItem, result } from "./fixtures";

const unmatched = lineItem({
  id: 2,
  row_ref: "8.1",
  section: "ELECTRICAL",
  description: "Internal electrical wiring complete",
  unit: "ls",
  material_code: null,
  material: null,
  factor_status: null,
  confidence: 0.24,
  low_confidence: true,
  match_method: "none",
  match_note: "No material matched with enough confidence.",
  candidates: [],
});
const items = [lineItem(), unmatched];

function renderTable(extra: Partial<Parameters<typeof ReviewTable>[0]> = {}) {
  const onPatch = vi.fn();
  render(
    <ReviewTable
      items={items}
      materials={MATERIALS}
      warnings={[]}
      onPatch={onPatch}
      savingId={null}
      {...extra}
    />,
  );
  return onPatch;
}

const lineRows = () => document.querySelectorAll("tr[data-line]");

describe("review helpers", () => {
  it("counts each filter", () => {
    const scope = lineItem({
      id: 3,
      material_code: "OUT_OF_SCOPE",
      factor_status: "n/a",
    });
    const low = lineItem({ id: 4, confidence: 0.5 });
    expect(countFilters([...items, scope, low])).toEqual({
      all: 4,
      check: 1,
      low: 1,
      scope: 1,
      verify: 2,
    });
  });

  it("groups by section in BOQ order and tidies upper-case titles", () => {
    expect(groupSections(items).map((s) => s.title)).toEqual([
      "Substructure",
      "Electrical",
    ]);
    expect(sectionTitle("Part A - Civil Works")).toBe("Part A - Civil Works");
  });

  it("finds lines that had the same match, but not ones the user set", () => {
    const twin = lineItem({ id: 5, row_ref: "1.4" });
    const mine = lineItem({ id: 6, match_method: "user" });
    const other = lineItem({ id: 7, material_code: "REBAR_BF" });
    expect(
      similarLines([items[0], twin, mine, other], items[0], "CONC_M30").map(
        (i) => i.id,
      ),
    ).toEqual([5]);
  });

  it("finds unmatched lines in the same unit with shared words", () => {
    const wiring = {
      ...unmatched,
      id: 8,
      description: "External electrical wiring to pump",
    };
    const paint = { ...unmatched, id: 9, description: "Painting of railings" };
    expect(
      similarLines([unmatched, wiring, paint], unmatched, "REBAR_BF").map(
        (i) => i.id,
      ),
    ).toEqual([8]);
  });

  it("searches by every word across name, code and category", () => {
    expect(
      searchMaterials(MATERIALS, "m30 concrete").map((m) => m.code),
    ).toEqual(["CONC_M30"]);
    expect(searchMaterials(MATERIALS, "steel").map((m) => m.code)).toEqual([
      "REBAR_BF",
    ]);
  });
});

describe("ReviewTable", () => {
  it("filters lines that need a check and groups them under section headings", () => {
    renderTable();
    expect(lineRows()).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: /Substructure/, expanded: true }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Needs check (1)" }));
    expect(lineRows()).toHaveLength(1);
    expect(
      screen.getByText("Internal electrical wiring complete"),
    ).toBeInTheDocument();
    expect(screen.getByText("No match")).toBeInTheDocument();
  });

  it("collapses a section", () => {
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: /Substructure/ }));
    expect(lineRows()).toHaveLength(1);
  });

  it("picks a material from the searchable list, suggestions first with factors", async () => {
    const onPatch = renderTable();
    fireEvent.click(
      screen.getByRole("button", { name: /Material for line 1.3/ }),
    );
    const list = screen.getByRole("listbox");
    const suggested = within(list).getByRole("group", {
      name: "Suggested for this line",
    });
    expect(suggested).toHaveTextContent("Ready-mix concrete M30, OPC");
    expect(suggested).toHaveTextContent("360.75 kgCO₂e/m³");
    const search = screen.getByRole("combobox", { name: "Search materials" });
    fireEvent.change(search, { target: { value: "steel" } });
    expect(within(list).getAllByRole("option")).toHaveLength(1);
    await act(async () => fireEvent.keyDown(search, { key: "Enter" }));
    expect(onPatch).toHaveBeenCalledWith(1, { material_code: "REBAR_BF" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("excludes a line through the 'not matched' option and closes on Escape", async () => {
    const onPatch = renderTable();
    fireEvent.click(
      screen.getByRole("button", { name: /Material for line 1.3/ }),
    );
    fireEvent.keyDown(
      screen.getByRole("combobox", { name: "Search materials" }),
      { key: "Escape" },
    );
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Material for line 1.3/ }),
    );
    await act(async () =>
      fireEvent.click(screen.getByRole("option", { name: /Not matched/ })),
    );
    expect(onPatch).toHaveBeenCalledWith(1, { clear_material: true });
  });

  it("offers to apply a new material to similar lines", async () => {
    const twin = lineItem({
      id: 5,
      row_ref: "1.4",
      description: "RCC M25 in plinth beams",
    });
    const onBulk = vi.fn().mockResolvedValue(undefined);
    renderTable({ items: [lineItem(), twin], onBulk });
    fireEvent.click(
      screen.getByRole("button", { name: /Material for line 1.3/ }),
    );
    await act(async () =>
      fireEvent.click(
        within(screen.getByRole("listbox")).getAllByRole("option", {
          name: /M30/,
        })[0],
      ),
    );
    const apply = screen.getByRole("button", {
      name: "Apply this material to all 1 similar line",
    });
    await act(async () => fireEvent.click(apply));
    expect(onBulk).toHaveBeenCalledWith([5], { material_code: "CONC_M30" });
  });

  it("shows the provisional total and section subtotals", () => {
    const r = result({
      total_kgco2e: 471_300,
      items: [{ ...result().items[0], id: 1, total: 28_300 } as never],
    });
    renderTable({ provisional: r, onCalculate: () => {} });
    expect(screen.getByTestId("review-summary")).toHaveTextContent("471.3");
    expect(screen.getByTestId("review-summary")).toHaveTextContent(
      "42% of the total",
    );
    expect(screen.getByText("28.3")).toBeInTheDocument();
  });

  it("moves between rows with the arrow keys and jumps to lines to check with N", () => {
    renderTable();
    const [first, second] = Array.from(lineRows()) as HTMLElement[];
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(second, { key: "ArrowUp" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Enter" });
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("shows parse warnings", () => {
    renderTable({ warnings: ["row 6: 1850 cft converted to 52.39 m3."] });
    expect(
      screen.getByText("1 note from reading the file"),
    ).toBeInTheDocument();
  });

  it("commits a quantity edit on blur", () => {
    const onPatch = renderTable();
    const qty = screen.getByLabelText("Quantity for line 1.3");
    fireEvent.change(qty, { target: { value: "90" } });
    fireEvent.blur(qty);
    expect(onPatch).toHaveBeenCalledWith(1, { quantity: 90 });
  });
});
