import { defineConfig, devices } from "@playwright/test";
import { apiUrl, CLIENT_URL, PORTS } from "./support/env";
import type { Options } from "./support/fixtures";

const isCI = !!process.env.CI;

const apiServer = (port: number) => ({
  command: "node scripts/start-api.cjs",
  url: `http://localhost:${port}/`,
  env: { PORT: String(port), CLIENT_URL },
  // Never reuse: a reused server could be a dev instance wired to a real database.
  reuseExistingServer: false,
  timeout: 120_000, // first run downloads the MongoDB binary
  stdout: "ignore" as const,
  stderr: "pipe" as const,
});

export default defineConfig<Options>({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI
    ? [["github"], ["html", { open: "never" }], ["junit", { outputFile: "test-results/junit.xml" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  webServer: [
    apiServer(PORTS.api),
    apiServer(PORTS.ui),
    apiServer(PORTS.security),
    apiServer(PORTS.auth),
    {
      command: `npm run dev -- --port ${PORTS.client} --strictPort`,
      cwd: "../client",
      url: CLIENT_URL,
      env: { VITE_API_URL: apiUrl(PORTS.ui) },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
    },
  ],

  projects: [
    // ---- API contract tests ------------------------------------------------
    {
      name: "api-setup",
      testMatch: /api\.setup\.ts/,
      use: { apiBaseURL: apiUrl(PORTS.api), suite: "api" },
    },
    {
      name: "api",
      testDir: "./tests/api",
      dependencies: ["api-setup"],
      use: { apiBaseURL: apiUrl(PORTS.api), suite: "api" },
    },

    {
      name: "auth",
      testDir: "./tests/auth",
      retries: 0, // each retry spends login attempts from the rate-limit budget
      use: { apiBaseURL: apiUrl(PORTS.auth) },
    },

    // ---- Security tests (serial, own server: they exhaust rate limits) -----
    {
      name: "security",
      testDir: "./tests/security",
      fullyParallel: false,
      retries: 0,
      use: { apiBaseURL: apiUrl(PORTS.security) },
    },

    // ---- Browser tests -----------------------------------------------------
    {
      name: "ui-setup",
      testMatch: /ui\.setup\.ts/,
      use: { apiBaseURL: apiUrl(PORTS.ui), suite: "ui" },
    },
    {
      name: "chromium",
      testDir: "./tests/ui",
      dependencies: ["ui-setup"],
      use: { ...devices["Desktop Chrome"], baseURL: CLIENT_URL, apiBaseURL: apiUrl(PORTS.ui), suite: "ui" },
    },
    {
      name: "mobile",
      testDir: "./tests/ui",
      grep: /@mobile/,
      dependencies: ["ui-setup"],
      use: { ...devices["Pixel 7"], baseURL: CLIENT_URL, apiBaseURL: apiUrl(PORTS.ui), suite: "ui" },
    },
  ],
});
