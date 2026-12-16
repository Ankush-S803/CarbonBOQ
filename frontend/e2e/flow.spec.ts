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
  return (kg / 1000).toLocaleString("en-IN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

test("landing page explains the building and opens the calculator", async ({
  page,
}) => {
  const errors = watchConsole(page);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Upload a BOQ" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Try the 3-storey sample" }),
  ).toBeVisible();
  // No carbon figures on the landing page: the calculator does those.
  await expect(page.locator("main")).not.toContainText(/tCO₂e|kgCO₂e/);

  const info = page.getByTestId("part-info");
  const walls = page.getByRole("button", { name: "Brick walls" });
  await walls.focus();
  await page.keyboard.press("Enter");
  await expect(walls).toHaveAttribute("aria-pressed", "true");
  await expect(info).toContainText("fired clay brick");
  const aac = page.getByRole("switch", { name: "Use AAC blocks" });
  await aac.click();
  await expect(aac).toHaveAttribute("aria-checked", "true");
  await walls.focus();
  await expect(info).toContainText("With AAC blocks");

  await page.getByRole("button", { name: /A4 Carrying them to site/ }).click();
  await expect(page.locator("#stage-detail")).toContainText("freight factor");

  await page.getByRole("link", { name: "Upload a BOQ" }).click();
  await expect(page).toHaveURL(/\/app$/);
  expect(errors).toEqual([]);
});

test("upload 3-storey BOQ, check results, apply GGBS + AAC, export PDF", async ({
  page,
}) => {
  const errors = watchConsole(page);
  await page.goto("/app");
  await page
    .getByTestId("file-input")
    .setInputFiles(path.join(SAMPLES, "three_storey_building.xlsx"));

  // Parse preview
  const review = page.getByTestId("review-table");
  await expect(review).toBeVisible();
  await expect(review.locator("tr[data-line]")).toHaveCount(32);
  await expect(
    page.getByRole("button", { name: "Needs check (1)" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Material for line 1\.3:/ }),
  ).toHaveAttribute("data-code", "CONC_M25");

  // Results
  await page.getByRole("button", { name: "Calculate embodied carbon" }).click();
  const total = page.getByTestId("total-tonnes");
  await expect(total).toBeVisible();
  const projectId = new URL(page.url()).searchParams.get("project");
  expect(projectId).toBeTruthy();
  const results = await (
    await page.request.get(`/api/projects/${projectId}/results`)
  ).json();
  await expect(total).toHaveText(tonnesText(results.total_kgco2e));
  expect(results.total_kgco2e).toBeGreaterThan(100_000);
  await expect(
    page.getByTestId("line-results").locator("tbody tr"),
  ).toHaveCount(32);

  // Swaps: GGBS concrete + AAC blocks; numbers must match the API's calculation.
  await page.getByTestId("swap-M25_GGBS").click();
  await expect(page.getByTestId("swap-M25_GGBS")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByTestId("swap-BRICK_AAC").click();
  await expect(page.getByTestId("swap-BRICK_AAC")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const scenario = await (
    await page.request.get(`/api/projects/${projectId}/scenario`)
  ).json();
  expect(scenario.applied).toEqual(["BRICK_AAC", "M25_GGBS"]);
  expect(scenario.saved_kgco2e).toBeGreaterThan(0);
  expect(scenario.cost_delta_inr).not.toBeNull();
  await expect(page.getByTestId("scenario-saved")).toContainText(
    tonnesText(scenario.saved_kgco2e),
  );
  await expect(total).toHaveText(tonnesText(scenario.scenario_kgco2e));
  await expect(
    page.getByText("Baseline and with swaps, by element"),
  ).toBeVisible();

  // The waterfall steps add up to the demo figures.
  await expect(page.getByTestId("waterfall")).toContainText(
    tonnesText(scenario.baseline_kgco2e),
  );
  await expect(page.getByTestId("waterfall")).toContainText(
    tonnesText(scenario.scenario_kgco2e),
  );

  // Save the scenario, then export the line results as CSV.
  await page.getByLabel("Scenario name").fill("GGBS and AAC");
  await page.getByRole("button", { name: "Save these swaps" }).click();
  await expect(page.getByTestId("saved-scenarios")).toContainText(
    "GGBS and AAC",
  );
  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-csv").click(),
  ]);
  expect(csvDownload.suggestedFilename()).toBe(
    "carbonboq_three_storey_building.csv",
  );
  const csvText = readFileSync(await csvDownload.path()).toString("utf-8");
  expect(csvText).toContain('Swaps applied,"BRICK_AAC, M25_GGBS"');

  // The read-only share page shows the same total.
  const shared = await page.context().newPage();
  await shared.goto(`/p/${projectId}`);
  await expect(shared.getByTestId("shared-total")).toHaveText(
    tonnesText(scenario.scenario_kgco2e),
  );
  await shared.close();

  // Export
  await page.getByLabel("GRIHA").check();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-pdf").click(),
  ]);
  expect(download.suggestedFilename()).toBe(
    "carbonboq_three_storey_building_GRIHA.pdf",
  );
  const file = readFileSync(await download.path());
  expect(file.subarray(0, 4).toString()).toBe("%PDF");
  expect(file.length).toBeGreaterThan(10_000);

  expect(errors).toEqual([]);
});

test("messy BOQ: low-confidence lines are flagged and can be fixed", async ({
  page,
}) => {
  const errors = watchConsole(page);
  await page.goto("/app");
  await page
    .getByTestId("file-input")
    .setInputFiles(path.join(SAMPLES, "messy_boq.xlsx"));
  await expect(page.getByTestId("review-table")).toBeVisible();
  await expect(page.getByText("4 notes from reading the file")).toBeVisible();
  await page.getByRole("button", { name: "Needs check (2)" }).click();
  const rows = page.getByTestId("review-table").locator("tr[data-line]");
  await expect(rows).toHaveCount(2);
  await expect(
    page.getByText("No concrete grade in the description; assumed M20."),
  ).toBeVisible();

  // The user confirms the lintel concrete is M25, using the searchable material list.
  await page.getByRole("button", { name: /^Material for line 7a:/ }).click();
  await page
    .getByRole("combobox", { name: "Search materials" })
    .fill("m25 opc");
  await page
    .getByRole("option", { name: /Ready-mix concrete M25, OPC/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Needs check (1)" }),
  ).toBeVisible();
  await expect(rows).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("review: search the material list, apply to similar lines, provisional total follows", async ({
  page,
}) => {
  const errors = watchConsole(page);
  await page.goto("/app");
  await page
    .getByRole("button", { name: "Open sample: Three-storey building" })
    .click();
  await expect(page.getByTestId("review-table")).toBeVisible();
  const provisional = page.getByTestId("provisional-tonnes");
  await expect(provisional).toHaveText("471.3");

  // Keyboard: focus a row, Enter opens its material list; search and pick with Enter.
  await page
    .locator("tr[data-line]")
    .filter({ hasText: "RCC M25 design mix in footings" })
    .focus();
  await page.keyboard.press("Enter");
  const search = page.getByRole("combobox", { name: "Search materials" });
  await expect(search).toBeFocused();
  await search.fill("M30 OPC");
  await page.keyboard.press("Enter");

  const prompt = page.getByTestId("bulk-prompt");
  await expect(prompt).toContainText("5 similar lines");
  await prompt
    .getByRole("button", { name: "Apply this material to all 5 similar lines" })
    .click();
  await expect(prompt).toHaveCount(0);

  const projectId = new URL(page.url()).searchParams.get("project");
  const project = await (
    await page.request.get(`/api/projects/${projectId}`)
  ).json();
  const m30 = project.items.filter(
    (i: { material_code: string }) => i.material_code === "CONC_M30",
  );
  expect(m30).toHaveLength(6);
  const results = await (
    await page.request.get(`/api/projects/${projectId}/results`)
  ).json();
  expect(results.total_kgco2e).toBeGreaterThan(471_300);
  await expect(provisional).toHaveText(tonnesText(results.total_kgco2e));

  // Filters: out-of-scope lines and the factor-verification view.
  await page.getByRole("button", { name: /^Out of scope \(\d+\)$/ }).click();
  await expect(page.locator("tr[data-line]")).toHaveCount(3);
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
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "That file could not be read" });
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
  await expect(
    page
      .getByText("Derived: assumed mix design x ICE v3.0 constituents")
      .first(),
  ).toBeVisible();
});
