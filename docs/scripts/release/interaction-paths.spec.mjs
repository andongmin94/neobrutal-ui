import { expect, test } from "@playwright/test";
import { entries, site } from "../release-catalog.mjs";

async function openComponent(page, name) {
  await page.goto(site.component.replace("{slug}", name));
  const demo = page.locator(site.demo).first();
  await demo.scrollIntoViewIfNeeded();
  await expect(page.locator(site.ready).first()).toBeAttached();
  return demo;
}

test("carousel end buttons keep focus and allow keyboard reversal", async ({ page }) => {
  const demo = await openComponent(page, "carousel");
  const next = demo.locator('[data-slot="carousel-next"]').first();
  const previous = demo.locator('[data-slot="carousel-previous"]').first();
  await expect(next).toBeEnabled();
  await expect(previous).toBeDisabled();
  await next.press("Enter");
  await expect(previous).toBeEnabled();
  await page.keyboard.press("Enter");
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(next).toBeEnabled();
  await previous.press("Enter");
  await expect(previous).toBeDisabled();
  await expect(previous).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(previous).toBeEnabled();
});

test("data table retains both filter and page across code views", async ({ page }) => {
  const demo = await openComponent(page, "data-table");
  const field = demo.locator('input[type="search"],input[type="text"],input:not([type])').first();
  const first = demo.locator("tbody tr").first();
  const next = demo.getByRole("button", { name: "Next", exact: true });
  const tab = (name) =>
    page.getByRole(site.fullscreen ? "button" : "tab", { name, exact: true }).first();
  async function roundTrip() {
    const text = await first.innerText();
    const value = await field.inputValue();
    for (const name of site.fullscreen ? ["Source", "Usage code"] : ["Code"]) {
      await tab(name).click();
      await expect(demo).toBeHidden();
      await tab("Preview").click();
      await expect(demo).toBeVisible();
      await expect(field).toHaveValue(value);
      await expect.poll(() => first.innerText()).toBe(text);
    }
  }
  await field.fill("no-such-record-a9348");
  await expect(next).toBeDisabled();
  await roundTrip();
  await field.clear();
  await next.click();
  await expect(demo.getByRole("button", { name: "Previous", exact: true })).toBeEnabled();
  await roundTrip();
});

test("search arrows keep typing active and a long unmatched query fits", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openComponent(page, "button");
  await page
    .getByRole("button", { name: /^Search (documentation|catalog)/i })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: /^Search /i });
  const input = dialog.getByRole("combobox").first();
  await input.fill("chart");
  const options = dialog.getByRole("option");
  await expect(options.nth(1)).toBeAttached();
  const active = () =>
    input.evaluate(
      (el) => el.ownerDocument.getElementById(el.getAttribute("aria-activedescendant"))?.id,
    );
  await expect.poll(active).toBeTruthy();
  const initial = await active();
  await input.press("ArrowDown");
  await expect(input).toBeFocused();
  await expect.poll(active).toBe(await options.nth(1).getAttribute("id"));
  await page.keyboard.press("ArrowUp");
  await expect.poll(active).toBe(initial);
  await page.keyboard.press("Backspace");
  await expect(input).toHaveValue("char");
  await page.keyboard.insertText("t");
  await expect(input).toHaveValue("chart");
  await input.fill("withoutmatches".repeat(8));
  await expect(options).toHaveCount(0);
  await expect(dialog.getByText(/no (matches|matching components|results)/i).first()).toBeVisible();
  await expect
    .poll(() =>
      dialog.evaluate((node) =>
        [node, ...node.querySelectorAll("*")]
          .filter(
            (el) =>
              el.clientWidth > 8 && el.tagName !== "INPUT" && el.scrollWidth > el.clientWidth + 1,
          )
          .map((el) => el.tagName),
      ),
    )
    .toEqual([]);
});

const hasSonner = entries.some((entry) => entry.name === "sonner");
test("a toast action visibly undoes the demo operation", async ({ page }) => {
  const demo = await openComponent(page, hasSonner ? "sonner" : "toast");
  const status = demo.getByRole("status").first();
  const initial = await status.innerText();
  await demo
    .getByRole("button", { name: /^(Show Toast|Archive draft|Import three records)$/i })
    .click();
  await expect(status).not.toHaveText(initial);
  await page.getByRole("button", { name: "Undo", exact: true }).first().click();
  await expect(status).toHaveText(hasSonner ? initial : "Archive undone");
});

const rowCharts = [
  ["chart-signup-conversion", "Visited", /Started|Signed up/],
  ["chart-install-diagnostics", "Resolve", /Download/],
];
for (const [name, first, second] of rowCharts) {
  const item = entries.find((entry) => entry.name === name);
  // The single stacked trace has one row and presents all stages in one tooltip.
  if (!item || (name === "chart-install-diagnostics" && site.chart === "/docs/{slug}")) continue;
  test(name + " follows the visible row order with arrow keys", async ({ page }) => {
    await page.goto(item.route);
    const demo = page.locator(site.chartPreview.replace("{slug}", name.slice(6))).first();
    await demo.scrollIntoViewIfNeeded();
    const plot = demo.locator("svg.recharts-surface[tabindex]").first();
    await expect(plot).toBeVisible();
    await plot.scrollIntoViewIfNeeded();
    await plot.focus();
    const tip = demo.locator(".recharts-tooltip-wrapper").first();
    await expect(tip).toBeVisible();
    await expect(tip).toContainText(first);
    for (const [key, label] of [
      ["ArrowDown", second],
      ["ArrowUp", first],
      ["ArrowRight", second],
      ["ArrowLeft", first],
    ]) {
      await page.keyboard.press(key);
      await expect(tip).toContainText(label);
      await expect(plot).toBeFocused();
    }
  });
}

const manager = entries.find((entry) => entry.name === "template-data-manager");
if (manager)
  test("record filters clear selection, edits survive Escape and a removed trigger returns focus to search", async ({
    page,
  }) => {
    await page.goto(
      site.fullscreen ? site.fullscreen.replace("{name}", manager.name) : manager.route,
    );
    if (site.frameReady) await expect(page.locator(site.frameReady).first()).toBeAttached();
    const demo = site.fullscreen ? page : page.locator(site.templateReady).first();
    const search = demo.getByRole("searchbox");
    const original = site.fullscreen ? "Aurora research panel" : "Profile settings";
    const checkbox = demo.getByRole("checkbox", { name: "Select " + original, exact: true });
    await search.fill(original);
    await checkbox.check();
    await search.fill("no-such-row");
    await expect(checkbox).toHaveCount(0);
    await search.fill(original);
    await expect(checkbox).not.toBeChecked();
    await demo.getByRole("button", { name: "Edit " + original, exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Edit record" });
    const field = editor.getByRole("textbox", { name: /^(Record name|Title)$/ }).first();
    await field.fill("Revised project");
    await field.press("Escape");
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Keep editing" }).click();
    await expect(confirm).toBeHidden();
    await expect(field).toHaveValue("Revised project");
    await editor.getByRole("button", { name: "Save record" }).press("Enter");
    await expect(editor).toBeHidden();
    await expect(checkbox).toHaveCount(0);
    await expect(search).toBeFocused();
    await search.fill("Revised project");
    await expect(demo.getByRole("button", { name: "Edit Revised project" })).toBeVisible();
  });
