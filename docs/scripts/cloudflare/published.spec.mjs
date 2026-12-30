import { expect, test } from "@playwright/test";
import { entries, index, localItem, site } from "../release-catalog.mjs";

test("each published registry file matches the checked-out build", async ({ request }) => {
  const names = ["registry", ...index.items.map((item) => item.name)];
  for (let i = 0; i < names.length; i += 4)
    await Promise.all(
      names.slice(i, i + 4).map(async (name) => {
        const res = await request.get("/r/" + name + ".json", { maxRedirects: 0 });
        expect(res.status(), name).toBe(200);
        expect(res.headers()["content-type"], name).toContain("application/json");
        expect(await res.json(), name).toEqual(name === "registry" ? index : localItem(name));
        await res.dispose();
      }),
    );
});

test("a missing deployment chunk cannot inherit an immutable cache policy", async ({ request }) => {
  const response = await request.get("/assets/missing-chunk-01234567.js");
  expect(response.status()).toBe(404);
  expect(response.headers()["cache-control"]).toMatch(/\b(?:no-store|no-cache|max-age=0)\b/);
  expect(response.headers()["cache-control"]).not.toContain("immutable");
});

test("published pages hydrate and deliver a dialog, chart and CMS editor", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const dialog = entries.find((e) => e.name === "dialog");
  const chart = entries.find((e) => e.kind === "chart");
  const cms = entries.find((e) => e.kind === "template" && e.name.includes("cms"));
  for (const e of [dialog, chart, cms]) {
    const res = await page.goto(e.route);
    expect(res.status()).toBe(200);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      index.homepage + e.route,
    );
    if (e === dialog) {
      const trigger = page
        .locator(site.demo)
        .first()
        .getByRole("button", { name: site.dialog, exact: true })
        .first();
      await trigger.scrollIntoViewIfNeeded();
      await trigger.press("Enter");
      await expect(page.getByRole("dialog").first()).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    } else if (e === chart) {
      const preview = page
        .locator(site.chartPreview.replace("{slug}", site.aliases[e.name] ?? e.name.slice(6)))
        .first();
      await preview.scrollIntoViewIfNeeded();
      await expect(preview.locator("svg.recharts-surface").first()).toBeVisible();
    } else {
      const preview = page.locator(site.templateReady).first();
      await preview.scrollIntoViewIfNeeded();
      const root = site.frameRoot ? preview.contentFrame().locator(site.frameRoot) : preview;
      await expect(
        root.locator("input:not([type=hidden]), textarea, [contenteditable=true]").first(),
      ).toBeVisible();
    }
    expect(errors).toEqual([]);
  }
});
