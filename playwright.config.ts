import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end journeys against the production build (`npm run build`, then
 * `npm run e2e`). The server is scripts/serve-pages.mjs, started per worker
 * by e2e/fixtures.ts; e2e/deploys.ts makes the deployments a test switches
 * between. CI runs desktop Chromium; locally, E2E_ALL=1 adds Firefox and
 * Safari on a phone.
 */
const all = process.env.E2E_ALL === "1";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  globalSetup: "./e2e/deploys.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // one retry on CI, reported as flaky, so a hiccup on the runner doesn't hold a deploy
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(all
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "iphone", use: { ...devices["iPhone 15"] } },
          { name: "android", use: { ...devices["Pixel 7"] } },
        ]
      : []),
  ],
});
