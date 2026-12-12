import { fireEvent, render, screen } from "@testing-library/react";

import { ReviewTable } from "@/components/ReviewTable";

import { MATERIALS, lineItem } from "./fixtures";

describe("ReviewTable", () => {
  const items = [
    lineItem(),
    lineItem({
      id: 2,
      row_ref: "8.1",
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
    }),
  ];

  it("counts and filters lines that need a check", () => {
    render(<ReviewTable items={items} materials={MATERIALS} warnings={[]} onPatch={() => {}} savingId={null} />);
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Needs check (1)" }));
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("Internal electrical wiring complete")).toBeInTheDocument();
    expect(screen.getByText("No match")).toBeInTheDocument();
  });

  it("sends a material change and an exclusion as patches", () => {
    const onPatch = vi.fn();
    render(<ReviewTable items={items} materials={MATERIALS} warnings={[]} onPatch={onPatch} savingId={null} />);
    const select = screen.getByLabelText("Material for line 1.3");
    fireEvent.change(select, { target: { value: "CONC_M30" } });
    expect(onPatch).toHaveBeenCalledWith(1, { material_code: "CONC_M30" });
    fireEvent.change(select, { target: { value: "__exclude__" } });
    expect(onPatch).toHaveBeenCalledWith(1, { clear_material: true });
  });

  it("offers suggested candidates first", () => {
    render(<ReviewTable items={items} materials={MATERIALS} warnings={[]} onPatch={() => {}} savingId={null} />);
    const group = screen.getAllByRole("group", { name: "Suggested" })[0];
    expect(group.textContent).toContain("Ready-mix concrete M30, OPC (60%)");
  });

  it("shows parse warnings", () => {
    render(
      <ReviewTable items={items} materials={MATERIALS} warnings={["row 6: 1850 cft converted to 52.39 m3."]}
                   onPatch={() => {}} savingId={null} />,
    );
    expect(screen.getByText("1 note from reading the file")).toBeInTheDocument();
  });

  it("commits a quantity edit on blur", () => {
    const onPatch = vi.fn();
    render(<ReviewTable items={items} materials={MATERIALS} warnings={[]} onPatch={onPatch} savingId={null} />);
    const qty = screen.getByLabelText("Quantity for line 1.3");
    fireEvent.change(qty, { target: { value: "90" } });
    fireEvent.blur(qty);
    expect(onPatch).toHaveBeenCalledWith(1, { quantity: 90 });
  });
});
