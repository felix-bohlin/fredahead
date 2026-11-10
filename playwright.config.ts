import { defineConfig, devices } from "@playwright/test"

/**
 * End-to-end tests against the real Worker (`wrangler dev`, env dev) with a
 * fresh local D1. Build first: `pnpm test:e2e` does both.
 */
export const PORT = 8787
export const PERSIST = ".wrangler/e2e"

export default defineConfig({
  testDir: "tests/e2e",
  // One server, one database: run tests in order.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "sv-SE",
    trace: "off",
  },
  webServer: {
    command: [
      `rm -rf ${PERSIST}`,
      `pnpm exec wrangler d1 migrations apply DB --local --env dev --persist-to ${PERSIST}`,
      `pnpm exec wrangler dev --env dev --port ${PORT} --persist-to ${PERSIST}`,
    ].join(" && "),
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], locale: "sv-SE" },
      testIgnore: /mobile\.spec\.ts/,
    },
    // Phones run mobile.spec.ts only (the flows people use on the go).
    {
      name: "phone",
      use: { ...devices["Pixel 7"], locale: "sv-SE" },
      testMatch: /mobile\.spec\.ts/,
    },
    // WebKit isn't installed in every sandbox; CI installs it.
    ...(process.env.CI || process.env.FH_WEBKIT
      ? [
          {
            name: "iphone",
            use: { ...devices["iPhone 15"], locale: "sv-SE" },
            testMatch: /mobile\.spec\.ts/,
          },
        ]
      : []),
  ],
})
