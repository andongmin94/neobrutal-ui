import { expect, test } from "@playwright/test";
import { entries, site } from "../release-catalog.mjs";

async function demo(page, slug) {
  await page.goto(site.component.replace("{slug}", slug));
  const stage = page.locator(site.demo).first();
  await stage.scrollIntoViewIfNeeded();
  await expect(page.locator(site.ready).first()).toBeAttached();
  return stage;
}

test("Command links its input to the active option after filtering and clearing", async ({
  page,
}) => {
  let scope = await demo(page, "command");
  if (!(await scope.locator("[cmdk-input]").count())) {
    await scope.getByRole("button", { name: /open command/i }).click();
    scope = page.getByRole("dialog").first();
  }
  const input = scope.getByRole("combobox").first();
  const selected = scope.getByRole("option", { selected: true });
  const assertActive = async () => {
    await expect(selected).toHaveCount(1);
    const id = await selected.getAttribute("id");
    expect(id).toBeTruthy();
    await expect(input).toHaveAttribute("aria-activedescendant", id);
  };
  await input.focus();
  await assertActive();
  const first = await selected.getAttribute("id");
  await input.press("ArrowDown");
  await expect(selected).not.toHaveAttribute("id", first);
  await assertActive();
  const term = (await scope.getByRole("option").last().innerText()).split("\n")[0];
  await input.fill(term);
  await expect(selected).toContainText(term);
  await assertActive();
  await input.fill("no-command-028931");
  await expect(scope.getByRole("option")).toHaveCount(0);
  await expect(input).not.toHaveAttribute("aria-activedescendant");
  await input.clear();
  await assertActive();
});

test("Data Table pages through identifiable records in both directions", async ({ page }) => {
  const stage = await demo(page, "data-table");
  const next = stage.getByRole("button", { name: "Next", exact: true });
  const previous = stage.getByRole("button", { name: "Previous", exact: true });
  const first = stage.locator("tbody tr").first();
  await expect(previous).toBeDisabled();
  await expect(first).toBeVisible();
  const record = await first.innerText();
  await next.click();
  await expect(previous).toBeEnabled();
  await expect.poll(() => first.innerText()).not.toBe(record);
  await previous.click();
  await expect(previous).toBeDisabled();
  await expect.poll(() => first.innerText()).toBe(record);
  const columns = stage.getByRole("button", { name: "Columns", exact: true });
  if (await columns.count()) {
    await columns.click();
    const menu = page.getByRole("menu", { name: "Columns" });
    await expect(menu).toBeVisible();
    const fields = await menu.getByRole("menuitemcheckbox").allTextContents();
    expect(fields.length).toBeGreaterThan(0);
    for (const name of fields) {
      if (!(await menu.isVisible())) await columns.click();
      await menu.getByRole("menuitemcheckbox", { name, exact: true }).click();
      await expect(menu).toBeHidden();
    }
    await expect(first).toContainText("@");
  }
});

test("CMS preserves edits through theme and preview changes", async ({ page }) => {
  const cms = entries.find((entry) => entry.kind === "template" && entry.name.includes("cms"));
  await page.goto(cms.route);
  const preview = site.fullscreen ? page.frameLocator("iframe[title*='CMS']") : page;
  const title = preview.getByRole("textbox", { name: /^(Article )?title$/i }).first();
  const theme = page
    .getByRole("button", { name: /^(Use (light|dark) theme|Toggle color theme)$/i })
    .first();
  await expect(theme).toBeEnabled();
  await expect(title).toBeEditable();
  const scheme = () =>
    preview.locator("html").evaluate((root) => getComputedStyle(root).colorScheme);
  const before = await scheme();
  await title.fill("Unpublished draft");
  await theme.click();
  await expect.poll(scheme).not.toBe(before);
  await expect(title).toHaveValue("Unpublished draft");
  if (site.fullscreen) {
    for (const name of ["Source", "Usage code"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(page.locator("iframe")).toBeHidden();
      await page.getByRole("button", { name: "Preview", exact: true }).click();
      await expect(title).toBeVisible();
      await expect(title).toHaveValue("Unpublished draft");
    }
  }
});

function searchTarget(item) {
  return item.kind === "chart" && site.chart === item.route
    ? item.route + "#" + item.name
    : item.route;
}

for (const kind of ["component", "chart", "template"]) {
  test("search resolves every " + kind + " registry name and title", async ({ page }) => {
    await demo(page, "button");
    await page
      .getByRole("button", { name: /^Search (documentation|catalog)/i })
      .first()
      .click();
    const dialog = page.getByRole("dialog", { name: /^Search /i });
    const input = dialog.locator("input").first();
    const first = dialog.locator('[role="option"],a[href]').first();
    const attr = await first.evaluate((node) => (node.tagName === "A" ? "href" : "data-href"));
    for (const item of entries.filter((entry) => entry.kind === kind)) {
      const target = searchTarget(item);
      for (const term of new Set([item.name, item.title])) {
        await input.fill(term);
        await expect(first, term).toHaveAttribute(attr, target);
      }
    }
    const item = entries.find(
      (entry) => entry.kind === kind && (kind !== "component" || entry.name === "chart"),
    );
    await input.fill(item.name);
    const target = searchTarget(item);
    await expect(first).toHaveAttribute(attr, target);
    await input.press("Enter");
    await expect(page).toHaveURL(target);
    if (target.includes("#")) await expect(page.locator("#" + item.name)).toBeInViewport();
  });
}
