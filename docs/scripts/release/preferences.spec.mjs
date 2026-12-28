import { expect, test } from "@playwright/test";
import { entries, site } from "../release-catalog.mjs";
const route = (name) => entries.find((e) => e.name === name).route;

async function open(page, name) {
  await page.goto(route(name));
  const preview = page.locator(site.demo).first();
  await preview.scrollIntoViewIfNeeded();
  await expect(page.locator(site.ready).first()).toBeAttached();
  return preview;
}

test("search respects IME Enter and arrows, then navigates on ordinary Enter", async ({ page }) => {
  await open(page, "popover");
  const trigger = page.getByRole("button", { name: /^Search (documentation|catalog)/i }).first();
  for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
    await page
      .locator("body")
      .dispatchEvent("keydown", { key: "k", code: "KeyK", ctrlKey: true, ...composing });
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await trigger.click();
  const dialog = page.getByRole("dialog").first();
  const box = dialog.locator("input").first();
  await box.fill("button");
  await expect(dialog.locator("[role=option],a[href]").first()).toBeVisible();
  for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
    const selected = await box.getAttribute("aria-activedescendant");
    for (const key of ["ArrowDown", "ArrowUp", "Enter"]) {
      await box.evaluate(
        (el, event) =>
          el.dispatchEvent(
            new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...event }),
          ),
        { key, code: key, ...composing },
      );
      await expect(box).toBeFocused();
      expect(await box.getAttribute("aria-activedescendant")).toBe(selected);
      await expect(page).toHaveURL(route("popover"));
    }
  }
  await box.press("Enter");
  await expect(page).toHaveURL(route("button"));
});

test("search can reopen after a failed download without losing local results", async ({ page }) => {
  await open(page, "button");
  const trigger = page.getByRole("button", { name: /^Search (documentation|catalog)/i }).first();
  const dialog = page.getByRole("dialog", { name: /^Search /i });
  const input = dialog.locator("input").first();
  const first = dialog.locator("[role=option],a[href]").first();
  const retry = dialog.getByRole("button", { name: /retry/i });
  // The in-memory catalog works offline too. Other catalogs fetch one search index.
  let requests = 0;
  await page.route("**/*.json*", (request) => {
    if (!site.searchIndex) return request.abort("failed");
    if (new URL(request.request().url()).pathname !== site.searchIndex) return request.continue();
    requests++;
    return requests === 1 ? request.abort("failed") : request.continue();
  });
  await trigger.click();
  await input.fill("button");
  await expect(first).toContainText(/Button/i);
  if (site.searchIndex) {
    await retry.click();
    await expect.poll(() => requests).toBe(2);
    await input.fill(site.searchTerm);
    await expect(dialog.getByRole("option").first()).toContainText(site.searchTerm);
  }
  await input.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await input.fill(site.searchTerm ?? "accordion");
  await expect(first).toContainText(site.searchTerm ?? "Accordion");
  await expect(retry).toHaveCount(0);
  expect(requests).toBe(site.searchIndex ? 2 : 0);
});

for (const method of ["getItem", "setItem"])
  test("theme changes with storage blocked: " + method, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((method) => {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (key, ...args) {
        if (this === localStorage && /-(theme|mode)$/.test(key)) {
          document.documentElement.dataset.storageDenied = method;
          throw new DOMException("Blocked storage", "SecurityError");
        }
        return Reflect.apply(original, this, [key, ...args]);
      };
    }, method);
    await open(page, "button");
    const toggle = page
      .getByRole("button", { name: /^(Use (light|dark) theme|Toggle color theme)$/i })
      .first();
    const mode = () =>
      page.evaluate(
        () =>
          document.querySelector("[data-site-mode]")?.dataset.siteMode ??
          document.documentElement.dataset.theme,
      );
    const before = await mode();
    expect(before).toMatch(/^(light|dark)$/);
    await toggle.click();
    await expect.poll(mode).toBe(before === "light" ? "dark" : "light");
    await toggle.click();
    await expect.poll(mode).toBe(before);
    await expect(page.locator("html")).toHaveAttribute("data-storage-denied", method);
    expect(errors).toEqual([]);
  });

for (const [name, value] of [
  ["forced-colors", "active"],
  ["prefers-reduced-transparency", "reduce"],
]) {
  test(name + " preserves a readable, operable overlay", async ({ page, browserName }) => {
    test.skip(
      browserName !== "chromium",
      "These media overrides use Chromium's emulation protocol.",
    );
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setEmulatedMedia", { features: [{ name, value }] });
    const preview = await open(page, "popover");
    expect(
      await page.evaluate((query) => matchMedia(query).matches, "(" + name + ": " + value + ")"),
    ).toBe(true);
    const trigger = preview.getByRole("button").first();
    await trigger.press("Enter");
    const panel = page.getByRole("dialog").first();
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAccessibleName(/\S/);
    await expect(panel).toHaveCSS("backdrop-filter", "none");
    const colors = await panel.evaluate((el) => {
      const css = getComputedStyle(el);
      return [css.color, css.backgroundColor];
    });
    expect(colors[0]).not.toBe(colors[1]);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
  });
}
