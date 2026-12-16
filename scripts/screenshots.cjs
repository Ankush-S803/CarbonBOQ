// Capture the README screenshots from a running app (backend :8000, frontend :3100).
//   cd frontend && npx next start -p 3100 & ; scripts/e2e_backend.sh &
//   node scripts/screenshots.cjs
const path = require("node:path");
const { chromium } = require(require.resolve("playwright", { paths: [path.join(__dirname, "../frontend")] }));

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const OUT = path.join(__dirname, "../docs/screenshots");
const SAMPLES = path.join(__dirname, "../samples");

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  await page.goto(`${BASE}/`);
  await page.getByRole("switch", { name: "Use GGBS concrete" }).click();
  await page.getByRole("switch", { name: "Use AAC blocks" }).click();
  await page.locator("[data-part=walls] .tint rect").first().click();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${OUT}/landing.png` });

  await page.goto(`${BASE}/app`);
  await page.getByTestId("file-input").setInputFiles(path.join(SAMPLES, "messy_boq.xlsx"));
  await page.getByTestId("review-table").waitFor();
  await page.screenshot({ path: `${OUT}/review.png` });

  await page.goto(`${BASE}/app`);
  await page.getByTestId("file-input").setInputFiles(path.join(SAMPLES, "three_storey_building.xlsx"));
  await page.getByTestId("review-table").waitFor();
  await page.getByRole("button", { name: "Calculate embodied carbon" }).click();
  await page.getByTestId("total-tonnes").waitFor();
  await page.screenshot({ path: `${OUT}/results.png` });

  await page.getByTestId("swap-M25_GGBS").click();
  await page.getByTestId("swap-M25_GGBS").waitFor();
  await page.getByTestId("scenario-summary").waitFor();
  await page.getByTestId("swap-BRICK_AAC").click();
  await page.waitForFunction(() =>
    document.querySelector("[data-testid=scenario-summary]")?.textContent?.includes("2 swaps"),
  );
  await page.evaluate(() => {
    document.getElementById("swaps-heading")?.scrollIntoView({ block: "start" });
    window.scrollBy(0, -16);
  });
  await page.screenshot({ path: `${OUT}/swaps.png` });

  await page.goto(`${BASE}/methodology`);
  await page.getByRole("button", { name: "How derived: Ready-mix concrete M25, 50% GGBS" }).click();
  await page.evaluate(() => {
    document.querySelector("[data-factor=CONC_M25_GGBS50]")?.scrollIntoView({ block: "center" });
  });
  await page.screenshot({ path: `${OUT}/methodology.png` });

  // Phone, dark theme: the results of the same project.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  await phone.addInitScript(() => localStorage.setItem("carbonboq-theme", "dark"));
  await phone.goto(`${BASE}/app`);
  await phone.getByRole("button", { name: "Open sample: Three-storey building" }).click();
  await phone.getByTestId("review-cards").waitFor();
  await phone.getByRole("button", { name: /Calculate/ }).click();
  await phone.getByTestId("total-tonnes").waitFor();
  await phone.waitForTimeout(1500);
  await phone.screenshot({ path: `${OUT}/phone-dark.png` });
  await browser.close();
  console.log("screenshots written to", OUT);
})();
