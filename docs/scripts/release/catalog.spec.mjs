import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { entries, site, index, installPattern, localItem } from "../release-catalog.mjs";

const components = new Map(entries.filter((e) => e.kind === "component").map((e) => [e.name, e]));
const core = new Set([
  "button",
  "dialog",
  "select",
  "checkbox",
  "chart",
  "tabs",
  "input",
  "popover",
]);
const pages = process.env.DOCS_REVIEW_PROJECT
  ? entries
  : [
      ...entries.filter((e) => core.has(e.name)),
      entries.find((e) => e.kind === "chart"),
      entries.find((e) => e.kind === "template"),
    ];

async function open(page, item) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(item.route);
  expect(response.status(), item.route).toBe(200);
  const main = page.locator("main").first();
  await expect(main).toBeVisible();
  const preview =
    item.kind === "component"
      ? page.locator(site.demo).first()
      : item.kind === "chart"
        ? page
            .locator(
              site.chartPreview.replace("{slug}", site.aliases[item.name] ?? item.name.slice(6)),
            )
            .first()
        : page.locator(site.templateReady).first();
  await preview.scrollIntoViewIfNeeded({ timeout: 10000 });
  if (item.kind === "component") {
    await expect(page.locator(site.ready).first()).toBeAttached();
    const mobile = site.mobileReady?.[item.name];
    if (mobile && page.viewportSize().width < 768)
      await expect(preview.locator(mobile).first()).toBeVisible();
    await expect(preview.locator(".demo-message,.react-host__error")).toHaveCount(0);
  }
  if (item.kind === "template" && site.templateReady.startsWith("iframe")) {
    await expect(preview.contentFrame().locator("h1").first()).toBeVisible();
  }
  await page.evaluate(() => document.fonts.ready);
  expect(errors, item.route).toEqual([]);
  return { preview, errors };
}

async function fits(page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(1);
}
for (const item of pages) {
  test.describe(item.name, () => {
    test("served item matches the build and all direct dependencies resolve", async ({
      request,
    }) => {
      const res = await request.get("/r/" + item.name + ".json");
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toMatch(/application\/json/i);
      const value = await res.json();
      expect(value).toEqual(localItem(item.name));
      for (const ref of value.registryDependencies ?? []) {
        const id = ref
          .split("/")
          .at(-1)
          .replace(/\.json$/, "");
        if (ref === "utils" && !index.items.some((entry) => entry.name === "utils")) continue;
        const dependency = await request.get("/r/" + id + ".json");
        expect(dependency.status(), ref).toBe(200);
        expect((await dependency.json()).name).toBe(id);
      }
    });
    test("server response carries the canonical URL, metadata and a working client bundle", async ({
      request,
    }) => {
      const response = await request.get(item.route);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("text/html");
      const source = await response.text();
      expect(source).toContain('href="' + index.homepage + item.route + '"');
      expect(source).toMatch(/<title>[^<]+<\/title>/);
      const script =
        source.match(/<script[^>]+src="(\/[^"]+\.js)"/)?.[1] ??
        source.match(/<link[^>]+href="(\/[^"]+\.js)"/)?.[1];
      expect(script).toBeTruthy();
      const module = await request.head(script);
      expect(module.status()).toBe(200);
      expect(module.headers()["content-type"]).toMatch(/javascript/);
    });
    test("renders a live preview with the documented install target", async ({ page }) => {
      const { preview, errors } = await open(page, item);
      await expect(preview).toBeVisible();
      await expect(
        page
          .locator("code")
          .filter({ hasText: installPattern(item.name) })
          .first(),
      ).toBeVisible();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        index.homepage + item.route,
      );
      await fits(page);
      expect(errors).toEqual([]);
    });
    test("text spacing and reduced motion keep content reachable", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const { preview, errors } = await open(page, item);
      await page.addStyleTag({
        content:
          "* {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important} p{margin-bottom:2em !important}",
      });
      await preview.scrollIntoViewIfNeeded();
      await expect(preview).toBeInViewport();
      await fits(page);
      expect(errors).toEqual([]);
    });
    test("interactive controls have names and keyboard focus can enter the preview", async ({
      page,
    }) => {
      const { preview, errors } = await open(page, item);
      // Material effects may insert an inert visual copy on focus. Exclude those
      // copies in the live locator so they cannot shift a control's index.
      const controls = preview
        .locator(
          ":is(button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=checkbox],[role=switch],[role=combobox],[role=slider],[role=tab]):not(:is([aria-hidden=true],[inert]),:is([aria-hidden=true],[inert]) *)",
        )
        .filter({ visible: true });
      let focused = false;
      for (const control of await controls.all()) {
        await expect(control).toHaveAccessibleName(/\S/);
        if (
          !focused &&
          (await control.isEnabled()) &&
          (await control.evaluate((el) => el.tabIndex >= 0))
        ) {
          await control.focus();
          await expect(control).toBeFocused();
          focused = true;
        }
      }
      if (
        ["input", "dialog", "button", "select", "checkbox", "carousel", "sidebar"].includes(
          item.name,
        )
      )
        expect(focused).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}

test("home passes WCAG A and AA rules", async ({ page }) => {
  await page.goto(site.home);
  await expect(page.locator("main").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    result.violations.map(({ id, nodes }) => [
      id,
      nodes.slice(0, 4).map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
});
test("dialog contains focus and returns it after Escape", async ({ page }) => {
  const { preview } = await open(page, components.get("dialog"));
  const trigger = preview.getByRole("button", { name: site.dialog, exact: true }).first();
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog").first();
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName(/\S/);
  for (const key of ["Tab", "Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect
      .poll(() => dialog.evaluate((node) => node.contains(document.activeElement)))
      .toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
test("select commits a new value and closes its popup", async ({ page }) => {
  const { preview } = await open(page, components.get("select"));
  const trigger = preview.getByRole("combobox").first();
  if (await trigger.evaluate((el) => el instanceof HTMLSelectElement)) {
    const current = await trigger.inputValue();
    const next = await trigger.evaluate(
      (el) => [...el.options].find((o) => !o.disabled && o.value && o.value !== el.value)?.value,
    );
    expect(next).toBeTruthy();
    await trigger.selectOption(next);
    await expect(trigger).toHaveValue(next);
    expect(next).not.toBe(current);
  } else {
    const before = await trigger.innerText();
    await trigger.press("ArrowDown");
    const popup = page.getByRole("listbox").first();
    await expect(popup).toBeVisible();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(popup).toBeHidden();
    await expect(trigger).not.toHaveText(before);
    await expect(trigger).toBeFocused();
  }
});
test("checkbox toggles twice via the keyboard", async ({ page }) => {
  const { preview } = await open(page, components.get("checkbox"));
  const control = preview.getByRole("checkbox").first();
  const before = await control.isChecked();
  await control.press("Space");
  await expect(control).toBeChecked({ checked: !before });
  await control.press("Space");
  await expect(control).toBeChecked({ checked: before });
});
for (const name of ["input", "textarea"]) {
  test(name + " accepts typing and keyboard replacement", async ({ page }) => {
    const { preview, errors } = await open(page, components.get(name));
    const input = preview
      .locator(
        name === "textarea"
          ? "textarea:enabled:not([readonly])"
          : "input:enabled:not([readonly]):not([type=hidden])",
      )
      .first();
    await input.fill("release@example.com");
    await expect(input).toHaveValue("release@example.com");
    await input.selectText();
    await input.press("Backspace");
    await expect(input).toHaveValue("");
    expect(errors).toEqual([]);
  });
}
test("tabs expose selected state and a reachable panel after keyboard navigation", async ({
  page,
}) => {
  const { preview, errors } = await open(page, components.get("tabs"));
  const list = preview.getByRole("tablist").first();
  const first = list.getByRole("tab", { selected: true });
  const id = await first.getAttribute("id");
  expect(id).toBeTruthy();
  await first.press(
    (await list.getAttribute("aria-orientation")) === "vertical" ? "ArrowDown" : "ArrowRight",
  );
  await page.keyboard.press("Enter");
  await expect(list.getByRole("tab", { selected: true })).not.toHaveAttribute("id", id);
  await expect(preview.getByRole("tabpanel").first()).toBeVisible();
  expect(errors).toEqual([]);
});
for (const [name, role] of [
  ["popover", "dialog"],
  ["dropdown-menu", "menu"],
]) {
  test(name + " opens within the viewport and restores keyboard focus", async ({ page }) => {
    const { preview, errors } = await open(page, components.get(name));
    const trigger = preview.getByRole("button").first();
    await trigger.press("Enter");
    const popup = page.getByRole(role).first();
    await expect(popup).toBeVisible();
    await expect
      .poll(() =>
        popup.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.left >= -1 &&
            r.right <= window.innerWidth + 1 &&
            r.top >= -1 &&
            r.bottom <= window.innerHeight + 1
          );
        }),
      )
      .toBe(true);
    if (role === "menu") {
      await page.keyboard.press("ArrowDown");
      await expect
        .poll(() =>
          popup.evaluate(
            (el) => el.contains(document.activeElement) && document.activeElement !== el,
          ),
        )
        .toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(errors).toEqual([]);
  });
}
test("switch toggles via keyboard and pointer", async ({ page }) => {
  const { preview, errors } = await open(page, components.get("switch"));
  const control = preview.getByRole("switch").first();
  const before = await control.isChecked();
  await control.press("Space");
  await expect(control).toBeChecked({ checked: !before });
  await control.click();
  await expect(control).toBeChecked({ checked: before });
  expect(errors).toEqual([]);
});
