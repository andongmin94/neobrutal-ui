import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function openChart(page: Page, name: string, kind: string) {
  await page.goto(`/docs/${name}`);
  const chart = page.locator(`.component-preview [data-chart-recipe="${kind}"]`);
  await expect(chart.locator(".recharts-surface")).toBeVisible();
  return chart;
}

async function chooseFilter(chart: Locator, label: string, name: string) {
  const trigger = chart.getByLabel(label);
  await trigger.click();
  // Retrying a click during the entrance animation can scroll the option and flip the popup.
  const popup = chart.page().locator('[data-slot="select-content"][data-open]');
  await popup.evaluate(async (node) => {
    await Promise.all(node.getAnimations().map((animation) => animation.finished));
  });
  await popup.getByRole("option", { name, exact: true }).click();
  await expect(trigger).toContainText(name);
}

test("activity counts and normalized shares use the same filtered releases", async ({ page }) => {
  const chart = await openChart(page, "chart-release-activity", "activity");
  await expect(chart.locator("dl")).toContainText("2,350");
  await expect(chart.locator("dl")).toContainText("32.8%");
  await chooseFilter(chart, "Release period", "Latest 3 releases");
  await expect(chart.locator("dl")).toContainText("1,520");
  await expect(chart.locator("dl")).toContainText("34.0%");
  await chooseFilter(chart, "Activity measure", "Share of each release");
  await expect(chart.locator("figure")).toContainText("100%");
  await expect(chart.locator("output")).toContainText("does not necessarily mean more events");
  await chart.getByText("View activity data", { exact: true }).click();
  await expect(chart.locator("tbody tr")).toHaveCount(3);
  await expect(chart.locator("tbody tr").first()).toContainText("R4");
  await expect(chart.locator("tbody tr").last()).toContainText("35.6%");
});

test("delivery variance keeps negative and positive values around zero", async ({ page }) => {
  const chart = await openChart(page, "chart-delivery-capacity", "capacity");
  await expect(chart.locator("dl")).toContainText("140");
  await chooseFilter(chart, "Delivery view", "Signed variance");
  await chart.getByText("View delivery data", { exact: true }).click();
  await expect(chart.locator("tbody tr").first()).toContainText("-4");
  await expect(chart.locator("tbody tr").last()).toContainText("+4");
  await chooseFilter(chart, "Delivery team", "Platform");
  await expect(chart.locator("dl")).toContainText("108");
  await expect(chart.locator("output")).toContainText("3 of 4");
  await expect(chart.locator("tbody tr").nth(1)).toContainText("-5");
  await expect(chart.locator("figure")).toContainText("-8");
  await expect(chart.locator("figure")).toContainText("8");
});

test("build-series visibility does not silently change the comparison population", async ({
  page,
}) => {
  const chart = await openChart(page, "chart-build-duration", "builds");
  await expect(chart.locator("dl")).toContainText("106.5 s");
  await expect(chart.locator(".recharts-line-curve")).toHaveCount(2);
  await chooseFilter(chart, "Visible build series", "Cached only");
  await expect(chart.locator(".recharts-line-curve")).toHaveCount(1);
  await expect(chart.locator("dl")).toContainText("106.5 s");
  await chooseFilter(chart, "Build period", "Latest 3 builds");
  await expect(chart.locator("dl")).toContainText("206.0 s");
  await expect(chart.locator("dl")).toContainText("106.7 s");
  await expect(chart.locator("output")).toContainText("1 of 3");
  await chart.getByText("View build data", { exact: true }).click();
  await expect(chart.locator("tbody tr")).toHaveCount(3);
  await expect(chart.locator("tbody tr").last()).toContainText("95");
});

test("allocation inspection preserves all categories and updates its denominator", async ({
  page,
}) => {
  const chart = await openChart(page, "chart-work-allocation", "allocation");
  await expect(chart.locator("dl")).toContainText("180 h");
  await chooseFilter(chart, "Inspect workstream", "Test");
  await expect(chart.locator("dl")).toContainText("20.0%");
  await chooseFilter(chart, "Allocation period", "Next");
  await expect(chart.locator("dl")).toContainText("210 h");
  await expect(chart.locator("dl")).toContainText("54 h");
  await expect(chart.locator("dl")).toContainText("25.7%");
  await chart.getByText("View allocation data", { exact: true }).click();
  await expect(chart.locator("tbody tr")).toHaveCount(4);
  await expect(chart.locator("tbody tr").nth(2)).toContainText("selected");
  await expect(chart.locator(".recharts-pie-sector")).toHaveCount(4);
});

test("installation trace changes duration units consistently without changing shares", async ({
  page,
}) => {
  const chart = await openChart(page, "chart-install-diagnostics", "diagnostics");
  await expect(chart.locator("dl")).toContainText("1260 ms");
  await chooseFilter(chart, "Install environment", "CI");
  await expect(chart.locator("dl")).toContainText("2010 ms");
  await expect(chart.locator("dl")).toContainText("73.6%");
  await chooseFilter(chart, "Duration unit", "Seconds");
  await expect(chart.locator("dl")).toContainText("2.01 s");
  await expect(chart.locator("dl")).toContainText("73.6%");
  await chart.getByText("View installation data", { exact: true }).click();
  await expect(chart.locator("tbody tr")).toHaveCount(4);
  await expect(chart.locator("tbody tr").first()).toContainText("0.181 s");
  await expect(chart.locator("tbody tr").nth(1)).toContainText("1.48 s");
  await expect(chart.locator("tbody tr").last()).toContainText("0.109 s");
  await expect(chart.locator("output")).toContainText("not the underlying measurements");
});

for (const name of [
  "chart-release-activity",
  "chart-delivery-capacity",
  "chart-build-duration",
  "chart-work-allocation",
  "chart-install-diagnostics",
]) {
  test(`analytical recipe remains readable and keyboard-operable: ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/docs/${name}`);
    const preview = page.locator(".component-preview").first();
    await expect(preview.locator(".recharts-surface")).toBeVisible();
    const select = preview.getByRole("combobox").first();
    await select.focus();
    await expect(select).toBeFocused();
    const summary = preview.locator("summary");
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(preview.locator("details")).toHaveAttribute("open", "");
    const results = await new AxeBuilder({ page })
      .include(".component-preview")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()!.width + 1,
    );
    expect(errors).toEqual([]);
  });
}
