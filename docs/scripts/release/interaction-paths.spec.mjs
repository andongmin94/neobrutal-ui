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

const templateEntry = (slug) =>
  entries.find((entry) => entry.name === slug + "-template" || entry.name === "template-" + slug);

async function openTemplate(page, slug) {
  const item = templateEntry(slug);
  await page.goto(site.fullscreen ? site.fullscreen.replace("{name}", item.name) : item.route);
  if (site.frameReady) await expect(page.locator(site.frameReady).first()).toBeAttached();
  const demo = site.fullscreen ? page.locator("body") : page.locator(site.templateReady).first();
  await expect(demo).toBeVisible();
  return demo;
}

test("data table boundary buttons keep focus and empty results cannot be selected", async ({
  page,
}) => {
  const demo = await openComponent(page, "data-table");
  const next = demo.getByRole("button", { name: "Next", exact: true });
  const previous = demo.getByRole("button", { name: "Previous", exact: true });
  await next.press("Enter");
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(next).toBeDisabled();
  await previous.press("Enter");
  await expect(previous).toBeDisabled();
  await expect(previous).toBeFocused();

  const select = demo.locator("thead").getByRole("checkbox");
  const filter = demo.getByRole(site.fullscreen ? "searchbox" : "textbox").first();
  if (!site.fullscreen) {
    await select.check();
    await expect(demo.locator("tbody").getByRole("checkbox").first()).toBeChecked();
  }
  await filter.fill("missing-order-q268");
  await expect(demo.locator("tbody").getByRole("status")).toBeVisible();
  if (!site.fullscreen) {
    await expect(select).toBeDisabled();
    await expect(demo).toContainText(/5 more selected outside|Selected across all pages: 5/);
    await demo.getByRole("button", { name: "Clear selection", exact: true }).press("Enter");
    await expect(filter).toBeFocused();
    await filter.clear();
    await expect(select).toBeEnabled();
    await expect(demo.locator("tbody").getByRole("checkbox").first()).not.toBeChecked();
  }
});

const articleQuery = site.fullscreen
  ? "Keeping a useful project archive"
  : site.home === "/en"
    ? "Prepare a post for review"
    : "Organize your first team space";

test("CMS saves the filtered article and never edits a hidden result", async ({ page }) => {
  const demo = await openTemplate(page, "cms");
  const search = demo.getByRole("searchbox");
  const title = demo.getByRole("textbox", { name: /^(Article )?title$/i });
  const summary = demo.getByRole("textbox", { name: /^(Summary|Description)$/ });
  const save = demo.getByRole("button", { name: /^Save( article)?$/i });
  const original = await title.inputValue();
  const text = await summary.inputValue();
  await search.fill(articleQuery);
  await expect(demo.getByRole("listitem")).toHaveCount(1);
  await expect(title).toHaveValue(articleQuery);
  await expect(demo.getByRole("listitem").getByRole("button")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await summary.fill("Revised summary for this article");
  await save.press("Enter");
  await expect(
    demo
      .getByRole("status")
      .filter({ hasText: /^(Article saved|Saved)/ })
      .first(),
  ).toBeVisible();
  if (!site.fullscreen) await expect(title).toBeFocused();
  await search.fill("missing-article-p473");
  await expect(title).toHaveCount(0);
  await expect(save).toHaveCount(0);
  await search.fill(original);
  await expect(title).toHaveValue(original);
  await expect(summary).toHaveValue(text);
  await search.fill(articleQuery);
  await expect(summary).toHaveValue("Revised summary for this article");
});

test("CMS new article starts in the title and filtering preserves a draft", async ({ page }) => {
  const demo = await openTemplate(page, "cms");
  const title = demo.getByRole("textbox", { name: /^(Article )?title$/i });
  const create = demo.getByRole("button", { name: /^New (post|article)$/ }).first();
  await expect(create).toBeEnabled();
  await create.press("Enter");
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
  await title.fill("New local draft");
  const search = demo.getByRole("searchbox");
  await search.fill(articleQuery);
  if (site.fullscreen) {
    await expect(title).toHaveCount(0);
    await demo.getByRole("button", { name: "Clear filters" }).click();
  } else {
    await expect(title).toHaveValue(articleQuery);
    await search.fill("New local draft");
  }
  await expect(title).toHaveValue("New local draft");
});

if (manager)
  test("delete confirmation identifies records from both selected pages", async ({ page }) => {
    const demo = await openTemplate(page, "data-manager");
    const choose = async () => {
      const checkbox = demo.locator("tbody").getByRole("checkbox").first();
      const label = await checkbox.getAttribute("aria-label");
      await checkbox.check();
      return label.replace(/^Select /, "");
    };
    const first = await choose();
    await demo.getByRole("button", { name: /^Next( page)?$/ }).press("Enter");
    const second = await choose();
    expect(second).not.toBe(first);
    if (site.fullscreen) await demo.getByRole("button", { name: "Delete selected" }).click();
    else {
      await demo.getByRole("menuitem", { name: "Records" }).first().click();
      await page.getByRole("menuitem", { name: /^Delete selected/ }).click();
    }
    const dialog = page.getByRole(site.fullscreen ? "dialog" : "alertdialog");
    const rows = dialog.getByRole("listitem");
    await expect(rows).toHaveCount(2);
    for (const name of [first, second]) {
      const row = rows.filter({ hasText: name });
      await expect(row).toHaveText(/\(.+\)$/);
    }
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(demo.locator("tbody").getByRole("checkbox").first()).toBeChecked();
  });

if (templateEntry("settings"))
  test("settings return focus after discard and successful save", async ({ page }) => {
    const demo = await openTemplate(page, "settings");
    const field = demo.getByRole("textbox").first();
    const initial = await field.inputValue();
    await field.fill("Discard example");
    await demo.getByRole("button", { name: "Discard changes" }).press("Enter");
    await expect(field).toHaveValue(initial);
    await expect(field).toBeFocused();
    await field.fill("Save example");
    const save = demo.getByRole("button", { name: /^Save changes/ });
    await save.press("Enter");
    await expect(
      demo
        .getByRole("status")
        .filter({ hasText: /Profile saved|All changes saved/ })
        .first(),
    ).toBeVisible();
    await expect(field).toHaveValue("Save example");
    if (site.fullscreen) {
      const saved = demo.getByRole("button", { name: "Changes saved", exact: true });
      await expect(saved).toBeDisabled();
      await expect(saved).toBeFocused();
    } else {
      await expect(field).toBeFocused();
    }
  });

test("blog search remains visible and returning from an article restores the archive", async ({
  page,
}) => {
  const demo = await openTemplate(page, "blog");
  const search = demo.getByRole("searchbox");
  const sort = demo.getByRole("combobox");
  const topic = site.fullscreen ? "Practice" : site.home === "/en" ? "Engineering" : "Design";
  const query = site.fullscreen ? "review" : site.home === "/en" ? "keyboard" : "forms";
  const topicButton = demo.getByRole("button", { name: topic, exact: true });
  if (site.home === "/" && !site.fullscreen) {
    await demo.getByRole("link", { name: "Search", exact: true }).click();
    await expect(search).toBeFocused();
    await expect
      .poll(() =>
        search.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return (
            document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) === el
          );
        }),
      )
      .toBe(true);
  }
  await topicButton.click();
  await sort.selectOption({ label: "Oldest first" });
  await search.fill(query);
  const articles = demo.getByRole("article");
  await expect(articles).toHaveCount(1);
  const selected = articles
    .first()
    .getByRole(site.fullscreen ? "button" : "link")
    .first();
  const heading = await selected.innerText();
  const url = page.url();
  await selected.press("Enter");
  if (site.fullscreen) await demo.getByRole("button", { name: "Back to articles" }).click();
  else {
    await expect(page.getByRole("link", { name: "All posts", exact: true }).first()).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(url);
  }
  await expect(search).toHaveValue(query);
  await expect(sort).toHaveValue("oldest");
  await expect(topicButton).toHaveAttribute("aria-pressed", "true");
  await expect(articles).toHaveCount(1);
  await expect(selected).toHaveText(heading);
});

test("mobile sidebar stays closed after switching layouts", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const demo = await openComponent(page, "sidebar");
  const toggle = demo.getByRole("button", { name: /toggle sidebar/i }).first();
  const sheet = page.getByRole("dialog");
  await toggle.click();
  await expect(sheet).toBeVisible();
  await page.setViewportSize({ width: 1240, height: 844 });
  await expect(sheet).toHaveCount(0);
  await expect(demo.locator('[data-slot="sidebar"]').first()).toBeVisible();
  await toggle.focus();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(demo.locator('[data-slot="sidebar"]')).toHaveCount(0);
  await expect(sheet).toHaveCount(0);
  await expect(toggle).toBeVisible();
  await toggle.press("Enter");
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});

if (templateEntry("analytics"))
  test("resetting the report returns keyboard focus to the period", async ({ page }) => {
    const demo = await openTemplate(page, "analytics");
    const period = demo.getByRole("combobox", { name: "Reporting period" });
    await period.selectOption("7");
    const reset = demo.getByRole("button", { name: "Reset filters" });
    await reset.press("Enter");
    await expect(period).toHaveValue("14");
    await expect(reset).toBeDisabled();
    await expect(period).toBeFocused();
  });

if (manager)
  test("clearing a records view returns focus to search", async ({ page }) => {
    const demo = await openTemplate(page, "data-manager");
    const search = demo.getByRole("searchbox");
    if (site.fullscreen) {
      const check = demo.getByRole("checkbox", { name: "Select page records" });
      await check.press("Space");
      await expect(check).toBeChecked();
      await demo.getByRole("button", { name: "Clear selection" }).press("Enter");
      await expect(check).not.toBeChecked();
    } else {
      await search.fill("campaign");
      await demo.getByRole("button", { name: "Reset filters", exact: true }).press("Enter");
      await expect(search).toHaveValue("");
    }
    await expect(search).toBeFocused();
  });

if (site.fullscreen) {
  test("clearing a workstream returns focus to task search", async ({ page }) => {
    const demo = await openTemplate(page, "dashboard");
    await demo.getByRole("button", { name: /^Research / }).press("Enter");
    await demo.getByRole("button", { name: "Clear workstream" }).press("Enter");
    await expect(demo.getByRole("searchbox")).toBeFocused();
  });

  test("portfolio inquiry survives dismissal until canceled or sent", async ({ page }) => {
    const demo = await openTemplate(page, "portfolio");
    const show = demo.getByRole("button", { name: "Start a project" });
    const dialog = page.getByRole("dialog");
    const name = dialog.getByRole("textbox", { name: "Name", exact: true });
    const email = dialog.getByRole("textbox", { name: "Email" });
    const brief = dialog.getByRole("textbox", { name: "Project brief" });
    const fill = async () => {
      await name.fill("Mina");
      await email.fill("mina@example.com");
      await brief.fill("A new workspace");
    };
    await show.click();
    await fill();
    await page.keyboard.press("Escape");
    await expect(show).toBeFocused();
    await show.click();
    await expect(name).toHaveValue("Mina");
    await expect(email).toHaveValue("mina@example.com");
    await expect(brief).toHaveValue("A new workspace");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    await show.click();
    await expect(brief).toHaveValue("");
    await fill();
    await dialog.getByRole("button", { name: "Send inquiry" }).click();
    await expect(dialog.getByRole("status")).toContainText("Inquiry received");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await show.click();
    await expect(name).toHaveValue("");
    await expect(email).toHaveValue("");
    await expect(brief).toHaveValue("");
  });
}
