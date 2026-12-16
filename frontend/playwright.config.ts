import { defineConfig, devices } from "@playwright/test";

const WEB_PORT = 3100;
const API_PORT = 8000; // the production build rewrites /api to 127.0.0.1:8000
// BASE_URL=https://… runs the suite against a deployed site instead of local servers.
const REMOTE = process.env.BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  // A sleeping free-tier server can take a minute to answer the first request.
  timeout: REMOTE ? 180_000 : 60_000,
  expect: { timeout: REMOTE ? 30_000 : 5_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: REMOTE ?? `http://127.0.0.1:${WEB_PORT}`,
    trace: "off",
    acceptDownloads: true,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    // The demo path again on a phone (Chromium with Pixel 7 metrics).
    {
      name: "mobile",
      testMatch: /demo\.spec\.ts/,
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: REMOTE
    ? undefined
    : [
        {
          command: "../scripts/e2e_backend.sh",
          url: `http://127.0.0.1:${API_PORT}/api/health`,
          env: { E2E_API_PORT: String(API_PORT) },
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
        },
        {
          command: `npx next start -p ${WEB_PORT}`,
          url: `http://127.0.0.1:${WEB_PORT}/app`,
          reuseExistingServer: false,
          timeout: 60_000,
        },
      ],
});
