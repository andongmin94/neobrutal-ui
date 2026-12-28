import { test, expect } from "@playwright/test";
import { entries, site } from "../release-catalog.mjs";

const route = (name) => entries.find((e) => e.name === name).route;

test("the ready marker waits for hydration and the first action works", async ({ page }) => {
  let resume;
  const scripts = new Promise((resolve) => {
    resume = resolve;
  });
  await page.route("**/assets/*.js", async (request) => {
    await scripts;
    await request.continue();
  });
  try {
    await page.goto(route("accordion"), { waitUntil: "commit" });
    await page.waitForFunction(() => document.readyState !== "loading");
    await expect(page.locator(site.ready)).toHaveCount(0);
  } finally {
    resume();
  }
  const stage = page.locator(site.demo).first();
  await stage.scrollIntoViewIfNeeded();
  await expect(page.locator(site.ready).first()).toBeAttached();
  const first = stage.getByRole("button").first();
  await expect(first).toHaveAttribute("aria-expanded", /^(true|false)$/);
  const opened = (await first.getAttribute("aria-expanded")) === "true";
  await first.click();
  await expect(first).toHaveAttribute("aria-expanded", String(!opened));
});

test("a button demo does not fetch other previews or chart and template bundles", async ({
  page,
}) => {
  const assets = new Set();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.resourceType() === "script" && path.startsWith("/assets/"))
      assets.add(path.split("/").pop());
  });
  await page.goto(route("button"));
  const stage = page.locator(site.demo).first();
  await stage.scrollIntoViewIfNeeded();
  await expect(page.locator(site.ready).first()).toBeAttached();
  await expect(stage.getByRole("button").first()).toBeVisible();
  const unrelated =
    /^(?:chart|charts|chart-preview|chart-workbench|component-detail-preview|workflow-component-preview|expanded-component-preview|navigation-preview|analytics-copy|analytics-dashboard|template-preview|template-dashboard|template-cms|operational-chart-gallery|recharts|carousel|accordion|calendar|data-table|input-otp)-[\w-]+\.js$/;
  expect(assets.size).toBeGreaterThan(0);
  // Include the lazy demo and its dependencies, in addition to the HTML preloads.
  expect(assets.size, [...assets].join(", ")).toBeLessThanOrEqual(32);
  expect([...assets].filter((file) => unrelated.test(file))).toEqual([]);
});

test("failed preview downloads show a working reload action", async ({ page }) => {
  const [name, chunk] = site.deferredPreview;
  const pattern = "**/assets/" + chunk + "-*.js";
  let blocked = 0;
  let navigations = 0;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navigations++;
  });
  await page.route(pattern, (route) => {
    blocked++;
    return route.abort("failed");
  });
  await page.goto(route(name));
  const stage = page.locator(site.demo).first();
  // Waku retries a failed import once per build. Only the second error is stable.
  await expect.poll(() => navigations).toBe(2);
  await expect.poll(() => blocked).toBeGreaterThanOrEqual(2);
  const alert = page
    .getByRole("alert")
    .filter({ hasText: /preview could not be loaded|demo unavailable/i })
    .first();
  await expect(alert).toBeVisible();
  await page.unroute(pattern);
  const refreshed = page.waitForEvent("framenavigated", (frame) => frame === page.mainFrame());
  await alert.getByRole("button", { name: "Reload page" }).click();
  await refreshed;
  await stage.scrollIntoViewIfNeeded();
  await expect(page.locator(site.ready).first()).toBeAttached();
  if (name === "chart") await expect(stage.locator("svg.recharts-surface").first()).toBeVisible();
  else await expect(stage.getByRole("button").first()).toBeEnabled();
  await expect(alert).toHaveCount(0);
});
