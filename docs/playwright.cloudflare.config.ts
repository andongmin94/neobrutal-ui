import { readFileSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const { home } = JSON.parse(
  readFileSync(new URL("../.github/verification.json", import.meta.url), "utf8"),
);
const production = process.env.DOCS_TEST_URL;
const port = Number(process.env.CLOUDFLARE_TEST_PORT ?? 4179);
const baseURL = production ?? "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: ".",
  testMatch: production
    ? ["**/scripts/cloudflare/published.spec.mjs"]
    : [
        "**/scripts/cloudflare/*.spec.mjs",
        "**/tests/smoke/deployment.spec.ts",
        "**/tests/cloudflare/*.spec.ts",
        "**/tests/browser/web-analytics.spec.ts",
      ],
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    baseURL,
    browserName: "chromium",
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: production
    ? undefined
    : {
        command: "npm run preview:cloudflare -- --port " + port,
        url: baseURL + home,
        reuseExistingServer: false,
        timeout: 60_000,
      },
  outputDir: "test-results/cloudflare",
  reporter: [["list"], ["json", { outputFile: "test-results/cloudflare-report.json" }]],
});
