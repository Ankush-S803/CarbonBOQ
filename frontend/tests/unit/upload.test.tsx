import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UploadPanel } from "@/components/UploadPanel";
import {
  forgetProject,
  recentProjects,
  rememberProject,
  updateRecent,
} from "@/lib/recent";
import { titleFromFilename, validateFile } from "@/lib/title";

describe("titleFromFilename", () => {
  it("matches the backend's titles", () => {
    expect(titleFromFilename("three_storey_building.xlsx")).toBe(
      "Three-storey building",
    );
    expect(titleFromFilename("messy_boq.xlsx")).toBe("Messy boq");
    expect(titleFromFilename("2 bed flat.csv")).toBe("2-bed flat");
    expect(titleFromFilename("___.csv")).toBe("Untitled BOQ");
  });
});

describe("validateFile", () => {
  it("accepts BOQ formats and rejects others, empty and oversized files", () => {
    expect(validateFile({ name: "a.XLSX", size: 10 })).toBeNull();
    expect(validateFile({ name: "a.pdf", size: 10 })).toBeNull();
    expect(validateFile({ name: "notes.txt", size: 10 })).toMatch(
      /not a BOQ file/,
    );
    expect(validateFile({ name: "a.csv", size: 0 })).toMatch(/empty/);
    expect(validateFile({ name: "a.csv", size: 11 * 1024 * 1024 })).toMatch(
      /limit is 10 MB/,
    );
  });
});

describe("recent projects", () => {
  beforeEach(() => {
    for (const p of recentProjects()) forgetProject(p.id);
  });

  it("keeps the newest first, updates in place and forgets", () => {
    const base = {
      filename: "a.csv",
      created_at: "2026-01-01T00:00:00Z",
      lines: 3,
    };
    rememberProject({ ...base, id: "a", name: "A" });
    rememberProject({ ...base, id: "b", name: "B" });
    rememberProject({ ...base, id: "a", name: "A" });
    expect(recentProjects().map((p) => p.id)).toEqual(["a", "b"]);
    updateRecent("b", { total_kgco2e: 1200 });
    expect(recentProjects()[1].total_kgco2e).toBe(1200);
    expect(JSON.parse(localStorage.getItem("carbonboq-recent")!)).toHaveLength(
      2,
    );
    forgetProject("a");
    expect(recentProjects().map((p) => p.id)).toEqual(["b"]);
  });
});

describe("UploadPanel", () => {
  it("says 'Release to read' while a file is dragged over, and passes a dropped BOQ on", () => {
    const onFile = vi.fn();
    render(<UploadPanel busy={false} onFile={onFile} onSample={vi.fn()} />);
    const zone = screen.getByText(/Drop a BOQ here/).closest("label")!;
    fireEvent.dragEnter(zone);
    expect(screen.getByText("Release to read")).toBeInTheDocument();
    const file = new File(["x"], "boq.csv", { type: "text/csv" });
    fireEvent.drop(zone, { dataTransfer: { files: [file] } });
    expect(onFile).toHaveBeenCalledWith(file);
    expect(screen.queryByText("Release to read")).not.toBeInTheDocument();
  });

  it("refuses a file it cannot read without calling the server", () => {
    const onFile = vi.fn();
    render(<UploadPanel busy={false} onFile={onFile} onSample={vi.fn()} />);
    fireEvent.change(screen.getByTestId("file-input"), {
      target: { files: [new File(["x"], "notes.txt")] },
    });
    expect(onFile).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "notes.txt is not a BOQ file",
    );
  });

  it("opens a sample by its file name", () => {
    const onSample = vi.fn();
    render(<UploadPanel busy={false} onFile={vi.fn()} onSample={onSample} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open sample: Messy estimate" }),
    );
    expect(onSample).toHaveBeenCalledWith("messy_boq.xlsx");
  });
});
