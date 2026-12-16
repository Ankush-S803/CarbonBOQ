import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MatchAssist } from "@/components/ai/MatchAssist";
import { ResultsSummary } from "@/components/ai/ResultsSummary";
import { resetAiStatus } from "@/components/ai/useAiStatus";
import { api, ApiError } from "@/lib/api";

const on = { enabled: true, provider: "gemini", model: "gemini-2.5-flash" };

const items = [
  {
    id: 7,
    row_ref: "Sheet1!12",
    description: "RCC slab design mix",
    material: null,
  },
] as never[];

beforeEach(() => {
  vi.restoreAllMocks();
  resetAiStatus();
});

describe("MatchAssist", () => {
  it("says plainly when AI assist is off", async () => {
    vi.spyOn(api, "aiStatus").mockResolvedValue({ ...on, enabled: false });
    render(<MatchAssist projectId="p1" items={items} onAccept={vi.fn()} />);
    expect(
      await screen.findByText(/AI assist is off on this server/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Check my matches" }),
    ).toBeNull();
  });

  it("lists suggestions and applies one only when accepted", async () => {
    vi.spyOn(api, "aiStatus").mockResolvedValue(on);
    vi.spyOn(api, "aiSuggest").mockResolvedValue([
      {
        item_id: 7,
        row_ref: "Sheet1!12",
        material_code: "CONC_M25",
        material: "Ready-mix concrete M25, OPC",
        reason: "Grade stated as M25.",
      },
    ]);
    const onAccept = vi.fn().mockResolvedValue(undefined);
    render(<MatchAssist projectId="p1" items={items} onAccept={onAccept} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Check my matches" }),
    );
    expect(await screen.findByText("Grade stated as M25.")).toBeInTheDocument();
    expect(onAccept).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Accept Ready-mix concrete M25, OPC for Sheet1!12",
      }),
    );
    expect(onAccept).toHaveBeenCalledWith(7, "CONC_M25");
    expect(await screen.findByText("Accepted")).toBeInTheDocument();
  });

  it("says when nothing needs a check", async () => {
    vi.spyOn(api, "aiStatus").mockResolvedValue(on);
    vi.spyOn(api, "aiSuggest").mockResolvedValue([]);
    render(<MatchAssist projectId="p1" items={items} onAccept={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Check my matches" }),
    );
    expect(
      await screen.findByText(/Nothing needs a check/),
    ).toBeInTheDocument();
  });

  it("shows the server's message when Gemini fails", async () => {
    vi.spyOn(api, "aiStatus").mockResolvedValue(on);
    vi.spyOn(api, "aiSuggest").mockRejectedValue(
      new ApiError("Gemini did not answer in time. Try again.", 502),
    );
    render(<MatchAssist projectId="p1" items={items} onAccept={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Check my matches" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Gemini did not answer in time. Try again.",
    );
  });
});

it("says when Gemini agrees with the current match and offers to confirm it", async () => {
  vi.spyOn(api, "aiStatus").mockResolvedValue(on);
  vi.spyOn(api, "aiSuggest").mockResolvedValue([
    {
      item_id: 8,
      row_ref: "7a",
      material_code: "CONC_M20",
      material: "Ready-mix concrete M20, OPC",
      reason: "Lintels are usually M20.",
    },
  ]);
  const onAccept = vi.fn().mockResolvedValue(undefined);
  const current = [
    {
      id: 8,
      row_ref: "7a",
      description: "R.C.C. in lintels",
      material: "Ready-mix concrete M20, OPC",
      material_code: "CONC_M20",
    },
  ] as never[];
  render(<MatchAssist projectId="p1" items={current} onAccept={onAccept} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Check my matches" }),
  );
  expect(
    await screen.findByText(/Gemini agrees with this match/),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", {
      name: "Confirm Ready-mix concrete M20, OPC for 7a",
    }),
  );
  expect(onAccept).toHaveBeenCalledWith(8, "CONC_M20");
  expect(await screen.findByText("Confirmed")).toBeInTheDocument();
});

describe("ResultsSummary", () => {
  it("shows the summary with its label", async () => {
    vi.spyOn(api, "aiStatus").mockResolvedValue(on);
    vi.spyOn(api, "aiSummary").mockResolvedValue({
      text: "Most carbon sits in the frame.\n\nCheck the flagged factors.",
      model: "gemini-2.5-flash",
      facts_checked: 20,
    });
    render(<ResultsSummary projectId="p1" version="v1" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Explain my results" }),
    );
    expect(
      await screen.findByText("Most carbon sits in the frame."),
    ).toBeInTheDocument();
    expect(screen.getByText("Check the flagged factors.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Written by Gemini from these results. Check before use.",
      ),
    ).toBeInTheDocument();
  });

  it("drops a summary once the results change", async () => {
    vi.spyOn(api, "aiStatus").mockResolvedValue(on);
    vi.spyOn(api, "aiSummary").mockResolvedValue({
      text: "Old words.",
      model: "m",
      facts_checked: 1,
    });
    const { rerender } = render(<ResultsSummary projectId="p1" version="v1" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Explain my results" }),
    );
    expect(await screen.findByText("Old words.")).toBeInTheDocument();
    rerender(<ResultsSummary projectId="p1" version="v2" />);
    expect(screen.queryByText("Old words.")).toBeNull();
  });
});
