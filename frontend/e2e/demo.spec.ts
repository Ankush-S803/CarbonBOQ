/**
 * The demo path end to end, run on a desktop and a phone viewport:
 * sample → review (material list + apply to similar) → results → both swaps
 * → 346.1 tCO₂e → CSV export → theme toggle.
 */
import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

async function pickMaterial(
  page: Page,
  line: string,
  query: string,
  option: RegExp,
) {
  await page
    .getByRole("button", { name: new RegExp(`^Material for line ${line}:`) })
    .click();
  await page.getByRole("combobox", { name: "Search materials" }).fill(query);
  await page.getByRole("option", { name: option }).first().click();
}

test("demo path: sample to 346.1 tCO₂e, CSV, theme", async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("/app");
  await page
    .getByRole("button", { name: "Open sample: Three-storey building" })
    .click();
  if (isMobile) await expect(page.getByTestId("review-cards")).toBeVisible();
  else await expect(page.getByTestId("review-table")).toBeVisible();
  const provisional = page.getByTestId("provisional-tonnes");
  await expect(provisional).toHaveText("471.3");

  // Change a line through the material list and apply to the similar lines,
  // then put the lines back: the baseline must return to 471.3.
  const prompt = page.getByTestId("bulk-prompt");
  await pickMaterial(page, "1\\.3", "M30 OPC", /Ready-mix concrete M30, OPC/);
  await prompt
    .getByRole("button", {
      name: /^Apply this material to all \d+ similar lines$/,
    })
    .click();
  await expect(provisional).not.toHaveText("471.3");
  // Lines the user set are never overwritten by "apply to similar", so put
  // each one back by hand.
  const projectId = new URL(page.url()).searchParams.get("project");
  const m30Lines = async (): Promise<string[]> => {
    const project = await (
      await page.request.get(`/api/projects/${projectId}`)
    ).json();
    return project.items
      .filter((i: { material_code: string }) => i.material_code === "CONC_M30")
      .map((i: { row_ref: string }) => i.row_ref);
  };
  await expect.poll(m30Lines).toHaveLength(6);
  const changed = await m30Lines();
  for (const ref of changed) {
    await pickMaterial(
      page,
      ref.replace(/\./g, "\\."),
      "M25 OPC",
      /Ready-mix concrete M25, OPC/,
    );
    await expect(
      page.getByRole("button", {
        name: new RegExp(`^Material for line ${ref.replace(/\./g, "\\.")}:`),
      }),
    ).toHaveAttribute("data-code", "CONC_M25");
    if (await prompt.isVisible())
      await prompt.getByRole("button", { name: "Leave them" }).click();
  }
  await expect(provisional).toHaveText("471.3");

  // Results and both swaps.
  await page.getByRole("button", { name: "Calculate embodied carbon" }).click();
  const total = page.getByTestId("total-tonnes");
  await expect(total).toHaveText("471.3");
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
  await expect(total).toHaveText("346.1");
  await expect(page.getByTestId("scenario-saved")).toContainText("125.2");
  await expect(page.getByTestId("waterfall")).toContainText("346.1");

  // CSV export carries the same scenario.
  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-csv").click(),
  ]);
  const text = readFileSync(await csv.path()).toString("utf-8");
  expect(text).toContain('Swaps applied,"BRICK_AAC, M25_GGBS"');

  // Theme: dark is applied, survives a reload, and the numbers stay the same.
  if (isMobile) await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const bg = await page.evaluate(
    () => getComputedStyle(document.documentElement).backgroundColor,
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
  ).toBe(bg);
  // The figure counts up once it is on screen; the reload may restore a lower scroll.
  await page.getByTestId("total-tonnes").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("total-tonnes")).toHaveText("346.1");
  if (isMobile) await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
  ).not.toBe(bg);

  // Nothing scrolls sideways on the page itself.
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
