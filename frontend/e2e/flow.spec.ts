import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

const SAMPLES = path.resolve(__dirname, "../../samples");

/** Fail the test on any uncaught page error or console error. */
function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

function tonnesText(kg: number): string {
  return (kg / 1000).toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

test("landing page shows a live sample calculation", async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto("/");
  const total = page.getByTestId("total-tonnes");
  await expect(total).toBeVisible();
  const api = await (await page.request.get("/api/sample-result")).json();
  await expect(total).toHaveText(tonnesText(api.total_kgco2e));
  // Before/after strip: the demo pair, straight from the API.
  const sc = await (await page.request.get("/api/sample-scenario")).json();
  expect(tonnesText(sc.baseline.total_kgco2e)).toBe("471.3");
  expect(tonnesText(sc.scenario.scenario_kgco2e)).toBe("346.1");
  await page.getByTestId("before-after").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("sample-saved")).toHaveText(`−${tonnesText(sc.scenario.saved_kgco2e)}t`);
  await expect(page.getByTestId("sample-cost")).toContainText("−₹94,960");
  expect(errors).toEqual([]);
});

test("upload 3-storey BOQ, check results, apply GGBS + AAC, export PDF", async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto("/app");
  await page.getByTestId("file-input").setInputFiles(path.join(SAMPLES, "three_storey_building.xlsx"));

  // Parse preview
  const review = page.getByTestId("review-table");
  await expect(review).toBeVisible();
  await expect(review.locator("tbody tr")).toHaveCount(32);
  await expect(page.getByRole("button", { name: "Needs check (1)" })).toBeVisible();
  await expect(page.getByLabel("Material for line 1.3")).toHaveValue("CONC_M25");

  // Results
  await page.getByRole("button", { name: "Calculate embodied carbon" }).click();
  const total = page.getByTestId("total-tonnes");
  await expect(total).toBeVisible();
  const projectId = new URL(page.url()).searchParams.get("project");
  expect(projectId).toBeTruthy();
  const results = await (await page.request.get(`/api/projects/${projectId}/results`)).json();
  await expect(total).toHaveText(tonnesText(results.total_kgco2e));
  expect(results.total_kgco2e).toBeGreaterThan(100_000);
  await expect(page.getByTestId("line-results").locator("tbody tr")).toHaveCount(32);

  // Swaps: GGBS concrete + AAC blocks; numbers must match the API's calculation.
  await page.getByTestId("swap-M25_GGBS").click();
  await expect(page.getByTestId("swap-M25_GGBS")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("swap-BRICK_AAC").click();
  await expect(page.getByTestId("swap-BRICK_AAC")).toHaveAttribute("aria-pressed", "true");
  const scenario = await (await page.request.get(`/api/projects/${projectId}/scenario`)).json();
  expect(scenario.applied).toEqual(["BRICK_AAC", "M25_GGBS"]);
  expect(scenario.saved_kgco2e).toBeGreaterThan(0);
  expect(scenario.cost_delta_inr).not.toBeNull();
  await expect(page.getByTestId("scenario-saved")).toContainText(tonnesText(scenario.saved_kgco2e));
  await expect(total).toHaveText(tonnesText(scenario.scenario_kgco2e));
  await expect(page.getByText("Baseline and with swaps, by element")).toBeVisible();

  // Export
  await page.getByLabel("GRIHA").check();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-pdf").click(),
  ]);
  expect(download.suggestedFilename()).toBe("carbonboq_three_storey_building_GRIHA.pdf");
  const file = readFileSync(await download.path());
  expect(file.subarray(0, 4).toString()).toBe("%PDF");
  expect(file.length).toBeGreaterThan(10_000);

  expect(errors).toEqual([]);
});

test("messy BOQ: low-confidence lines are flagged and can be fixed", async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto("/app");
  await page.getByTestId("file-input").setInputFiles(path.join(SAMPLES, "messy_boq.xlsx"));
  await expect(page.getByTestId("review-table")).toBeVisible();
  await expect(page.getByText("4 notes from reading the file")).toBeVisible();
  await page.getByRole("button", { name: "Needs check (2)" }).click();
  const rows = page.getByTestId("review-table").locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(page.getByText("No concrete grade in the description; assumed M20.")).toBeVisible();

  // The user confirms the lintel concrete is M25.
  await page.getByLabel("Material for line 7a").selectOption("CONC_M25");
  await expect(page.getByRole("button", { name: "Needs check (1)" })).toBeVisible();
  await expect(rows).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("unreadable file shows an error, not a crash", async ({ page }) => {
  await page.goto("/app");
  await page.getByTestId("file-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a boq"),
  });
  // Caught in the browser before any upload.
  const alert = page.getByRole("alert").filter({ hasText: "That file could not be read" });
  await expect(alert).toContainText("is not a BOQ file this tool reads");

  // A supported type with no BOQ inside is refused by the server, and the page says why.
  await page.getByTestId("file-input").setInputFiles({
    name: "empty.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("a,b\nc,d\n"),
  });
  await expect(
    page.getByRole("alert").filter({ hasText: "That file could not be read" }),
  ).toContainText("Could not find description and quantity columns");
  await expect(page.getByTestId("file-input")).toBeAttached();
});

test("methodology lists every factor with its source", async ({ page }) => {
  await page.goto("/methodology");
  const rows = page.getByTestId("factor-table").locator("tbody tr");
  expect(await rows.count()).toBeGreaterThanOrEqual(35);
  await expect(page.getByText("Derived: assumed mix design x ICE v3.0 constituents").first()).toBeVisible();
});
