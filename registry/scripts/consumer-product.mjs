import fs from "node:fs";
import path from "node:path";
import { verifyInstalledInteractions } from "./verify-installed-interactions.mjs";
import {
  verifyServerBadge,
  verifyServerCalendar,
  verifyServerInputGroup,
} from "./verify-server-components.mjs";

import { writeServerComponentPages } from "./verify-server-components.mjs";
export const product = {
  activity: (aliases) => 'import Activity from "' + aliases.ui + '/chart-release-activity";',
  records: (aliases) => aliases.ui + "/data-table",
  style: "new-york",
  ui: (aliases) => aliases.ui,
  theme: "theme-red",
  themeRoot: "html",
  baseToken: "--main",
  customCss: ":root, .dark { --radius: 13px; }",
  serverPages: writeServerComponentPages,
  fixture({ directory, aliases, existing, items, writeFile, root }) {
    if (!existing) return { imports: "" };
    const fixture = fs.readFileSync(
      path.join(root, "scripts/fixtures/interaction-preview.tsx"),
      "utf8",
    );
    writeFile(
      path.join(directory, "src/interaction-preview.tsx"),
      fixture.replaceAll("@/components/ui", aliases.ui),
    );
    const charts = items.filter((item) => item.name.startsWith("chart-"));
    return {
      imports: [
        'import DataTable from "' + aliases.ui + '/data-table";',
        'import InteractionPreview from "@/interaction-preview";',
        ...charts.map(
          (item, i) => "import Chart" + i + ' from "' + aliases.ui + "/" + item.name + '";',
        ),
      ].join("\n"),
      content: [
        "<InteractionPreview/>",
        ...charts.map(
          (item, i) => '<section aria-label="' + item.name + '"><Chart' + i + " /></section>",
        ),
        '<section aria-label="Records"><DataTable /></section>',
      ].join("\n"),
    };
  },
  async verify({
    button,
    scenario,
    page,
    expect,
    reportDirectory,
    root,
    theme,
    engine,
    width,
    records,
  }) {
    await expect(button).toHaveCSS("border-top-width", "2px");
    if (scenario === "existing") {
      await expect(button).toHaveCSS("border-radius", "13px");
      const palette = ["red", "yellow"].map((name) => {
        const item = JSON.parse(
          fs.readFileSync(path.join(root, `public/r/theme-${name}.json`), "utf8"),
        );
        return item.cssVars[theme].main;
      });
      await assertThemeColor(button, palette, expect);
      await verifyInstalledInteractions({ page, expect, reportDirectory, engine, theme });
      records.push({ engine, width, theme, route: "/#interactions", passed: true });
      const revenue = page.locator('[data-chart-recipe="revenue"]');
      await expect(revenue).toContainText("$74,300");
      await revenue.getByLabel("Revenue period").click();
      await page.getByRole("option", { name: "All 8 weeks", exact: true }).click();
      await expect(revenue).toContainText("$132,800");
      await revenue.getByText("View revenue data", { exact: true }).click();
      await expect(revenue.locator("tbody tr")).toHaveCount(8);
      const latency = page.locator('[data-chart-recipe="latency"]');
      await latency.getByRole("combobox", { name: "Service", exact: true }).click();
      await page.getByRole("option", { name: "Search", exact: true }).click();
      await expect(latency).toContainText("310 ms");
      const recordsPane = page.getByRole("region", { name: "Records", exact: true });
      await recordsPane.getByLabel("Filter email records").fill("ken99");
      await expect(recordsPane.locator("tbody tr")).toHaveCount(1);
      await recordsPane.getByLabel("Filter email records").fill("");
      await expect(recordsPane.locator("tbody tr")).toHaveCount(5);
      for (const chart of await page
        .locator('section[aria-label^="chart-"] [data-chart-recipe]')
        .all()) {
        await expect(chart.locator(".recharts-surface")).toBeVisible();
        if ((await chart.locator("details").getAttribute("open")) === null) {
          await chart.locator("summary").click();
        }
        await expect(chart.locator("tbody tr")).not.toHaveCount(0);
        if (engine === "chromium") {
          const kind = await chart.getAttribute("data-chart-recipe");
          await chart.screenshot({
            path: path.join(reportDirectory, `${engine}-${width}-${theme}-${kind}.png`),
          });
        }
      }
    }
  },
  async verifyRoutes({
    page,
    expect,
    origin,
    reportDirectory,
    engine,
    theme,
    width,
    records,
    check,
  }) {
    for (const [route, verify] of [
      ["/server-input-group", verifyServerInputGroup],
      ["/server-calendar", verifyServerCalendar],
      ["/server-badge", verifyServerBadge],
    ]) {
      await verify({ page, origin, expect });
      await check();
      await page.screenshot({
        path: path.join(reportDirectory, `${engine}-${width}-${theme}-${route.slice(1)}.png`),
      });
      records.push({ engine, width, theme, route, passed: true });
    }
    for (const route of ["/blog", "/portfolio", "/cms", "/links", "/dashboard", "/landing"]) {
      await page.goto(`${origin}${route}`);
      await expect(page.locator("html")).toHaveAttribute("data-consumer-hydrated", "true");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (route === "/blog") {
        const search = page.getByRole("searchbox", { name: "Search posts" });
        await search.fill("does-not-exist-한글-検索");
        await expect(page.getByText("No posts found.", { exact: true })).toBeVisible();
        await search.fill("");
      }
      if (route === "/cms") {
        await page.getByRole("button", { name: "New post", exact: true }).click();
        await page.getByLabel("Title", { exact: true }).fill("설치 검수 / 編集 / Working title");
        await page
          .getByLabel("Content", { exact: true })
          .fill("Plain text <script>not executable</script>\n\nSecond paragraph.");
        await page.getByText("Read preview", { exact: true }).click();
        await expect(page.getByRole("article", { name: "Post preview" })).toContainText(
          "<script>not executable</script>",
        );
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
        await page.getByLabel("Title", { exact: true }).fill("Temporary change");
        await page.getByRole("button", { name: "Discard", exact: true }).click();
        await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
          "설치 검수 / 編集 / Working title",
        );
      }
      if (route === "/portfolio") {
        const summary = page.locator("details summary").first();
        await summary.click();
        await expect(summary.locator("..")).toHaveAttribute("open", "");
      }
      await check();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: path.join(reportDirectory, `${engine}-${width}-${theme}-${route.slice(1)}.png`),
      });
      records.push({ engine, width, theme, route, passed: true });
    }
  },
};
async function assertThemeColor(button, palette, expect) {
  const pixels = await button.evaluate((node, references) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { colorSpace: "srgb" });
    if (!context) throw new Error("Cannot compare rendered theme colors");
    const token = getComputedStyle(document.documentElement).getPropertyValue("--main").trim();
    // CSS optimization may serialize OKLCH as Lab. Compare the rendered
    // token and button to the selected palette, not their notation strings.
    return [token, getComputedStyle(node).backgroundColor, ...references].map((color) => {
      if (!CSS.supports("color", color)) throw new Error(`Invalid theme color: ${color}`);
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data);
    });
  }, palette);
  for (const actual of pixels.slice(0, 2)) {
    expect(actual[3], "theme colors must preserve opacity").toBe(pixels[2][3]);
    for (let channel = 0; channel < 3; channel++) {
      // Color-space conversion can round a channel by one 8-bit step.
      expect(Math.abs(actual[channel] - pixels[2][channel])).toBeLessThanOrEqual(1);
    }
  }
  expect(pixels[0], "the base yellow must not replace the selected red").not.toEqual(pixels[3]);
}
