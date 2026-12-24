import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";
import { site, index } from "./release-catalog.mjs";

const {
  DOCS_REVIEW_PROJECT: project,
  DOCS_REVIEW_WIDTH: width,
  DOCS_REVIEW_HEIGHT: height,
  DOCS_REVIEW_MODE: mode,
  PLAYWRIGHT_BROWSER: browser,
} = process.env;
const port = Number(process.env.REVIEW_PORT ?? 4188);
const baseURL = "http://127.0.0.1:" + port;
const profiles = project
  ? [[project, browser, Number(width), Number(height), mode]]
  : [
      ["desktop-light", "chromium", 1440, 900, "light"],
      ["mobile-dark", "chromium", 390, 844, "dark"],
    ];
export default defineConfig({
  testDir: "./release",
  timeout: 45_000,
  expect: { timeout: 10000 },
  workers: 2,
  retries: 0,
  fullyParallel: true,
  outputDir: "../test-results/review/contracts",
  reporter: [["list"], ["json", { outputFile: "../test-results/review/contracts.json" }]],
  use: {
    // Keep catalog checks independent of GitHub's unauthenticated rate limit.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: baseURL,
          localStorage: [
            {
              name: new URL(index.homepage).hostname.split(".")[0] + "-github-stars",
              value: JSON.stringify({ count: 10000, fetchedAt: Date.now() }),
            },
          ],
        },
      ],
    },
    baseURL,
    locale: "en-US",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: profiles.map(([name, browserName, w, h, colorScheme]) => ({
    name,
    use: {
      browserName,
      viewport: { width: w, height: h },
      colorScheme,
      isMobile: w === 390,
      hasTouch: w < 600,
      reducedMotion: w === 320 ? "reduce" : "no-preference",
    },
  })),
  webServer: {
    command: "npm run start -- --host 127.0.0.1 --port " + port,
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    url: baseURL + site.home,
    timeout: 90000,
    reuseExistingServer: false,
  },
});
