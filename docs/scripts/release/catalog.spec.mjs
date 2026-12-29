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
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto(item.route);
  expect(response.status(), item.route).toBe(200);
  const main = page.locator("main").first();
  await expect(main).toBeVisible();
  const documents = [page.locator("html")];
  let preview =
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
  if (item.kind === "template" && site.frameRoot) {
    const frame = preview.contentFrame();
    await expect(frame.locator(site.frameReady)).toBeAttached();
    documents.push(frame.locator("html"));
    preview = frame.locator(site.frameRoot);
    await expect(preview.locator("h1").first()).toBeVisible();
  }
  if (item.kind === "template") {
    await expect(preview.locator("button,a[href],input,textarea,select").first()).toBeAttached();
  }
  for (const doc of documents) await doc.evaluate((el) => el.ownerDocument.fonts.ready);
  expect(errors, item.route).toEqual([]);
  return { preview, errors, documents };
}

async function fits(documents) {
  for (const doc of documents)
    await expect
      .poll(() => doc.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBeLessThanOrEqual(1);
}
async function expectWholeWords(elements) {
  await expect(elements.first()).toBeVisible();
  const split = await elements.evaluateAll((cells) => {
    const range = document.createRange();
    const broken = [];
    // Labels may wrap between words. Values such as $16,400 must remain intact.
    for (const cell of cells) {
      const words = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      while (words.nextNode()) {
        const node = words.currentNode;
        if (node.parentElement.closest("svg, .sr-only")) continue;
        for (const word of node.data.matchAll(/\S+/g)) {
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          const lines = [...range.getClientRects()]
            .filter((r) => r.width > 0)
            .map((r) => Math.round(r.top));
          if (new Set(lines).size > 1) broken.push(word[0]);
        }
      }
    }
    return broken;
  });
  expect(split).toEqual([]);
}

async function checkNarrowData(page, preview) {
  await page.setViewportSize({ width: 320, height: 520 });
  const summary = preview.locator("details > summary").first();
  await summary.press("Enter");
  const table = preview.getByRole("table");
  await expect(table).toBeVisible();
  await expectWholeWords(table.locator("th, td"));
  const region = table.locator("..");
  if (await region.evaluate((el) => el.scrollWidth > el.clientWidth + 1)) {
    await expect(region).toHaveAccessibleName(/\S/);
    await summary.press("Tab");
    await expect(region).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  }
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
      const { preview, errors, documents } = await open(page, item);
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
      await fits(documents);
      for (const doc of documents) {
        const broken = await doc.evaluate(async (el) => {
          const images = [...el.ownerDocument.images].filter(
            (img) => img.src && new URL(img.src).origin === location.origin,
          );
          await Promise.all(images.map((img) => img.decode().catch(() => {})));
          return images.filter((img) => !img.naturalWidth).map((img) => img.src);
        });
        expect(broken, item.route).toEqual([]);
      }
      // Scan the whole document from its normal entry position. Centering a lazy
      // preview can leave an unrelated toolbar halfway under the sticky header.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await expect(preview).toBeVisible();
      await audit(page);
      expect(errors).toEqual([]);
    });
    test("text spacing and reduced motion keep content reachable", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const { preview, errors, documents } = await open(page, item);
      for (const doc of documents)
        await doc.evaluate((el) => {
          const style = el.ownerDocument.createElement("style");
          style.textContent =
            "* {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important} p{margin-bottom:2em !important}";
          el.ownerDocument.head.append(style);
        });
      await preview.scrollIntoViewIfNeeded();
      await expect(preview).toBeInViewport();
      await fits(documents);
      if (item.kind === "chart") {
        await checkNarrowData(page, preview);
        await fits(documents);
      } else if (item.kind === "template" && /cms|data-manager/.test(item.name)) {
        await page.setViewportSize({ width: 320, height: 520 });
        await expectWholeWords(
          preview.locator('table button, [role="group"] button[aria-pressed]'),
        );
        await fits(documents);
      }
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
      // Use Playwright's accessible names in one query for tables with many repeated actions.
      // Controls without a standard role (e.g. password inputs) still get individual checks.
      const visible = await controls.all();
      const roles = [
        "button",
        "textbox",
        "searchbox",
        "checkbox",
        "combobox",
        "link",
        "radio",
        "slider",
        "switch",
        "tab",
        "spinbutton",
        "menuitem",
      ];
      const named = roles
        .map((role) => preview.getByRole(role, { name: /\S/ }))
        .reduce((a, b) => a.or(b));
      if (item.kind !== "template" || (await controls.and(named).count()) !== visible.length)
        await Promise.all(visible.map((control) => expect(control).toHaveAccessibleName(/\S/)));
      const required =
        item.kind === "template" ||
        ["input", "dialog", "button", "select", "checkbox", "carousel", "sidebar"].includes(
          item.name,
        );
      const tabbable = await controls.evaluateAll((nodes) =>
        nodes.some((el) => el.tabIndex >= 0 && !el.matches(":disabled,[aria-disabled=true]")),
      );
      if (required || tabbable) {
        // Start outside the preview. Only a real Tab move may focus a control.
        const marker = await preview.evaluateHandle((el) => {
          const anchor = el.ownerDocument.createElement("span");
          anchor.tabIndex = -1;
          el.before(anchor);
          anchor.focus();
          return anchor;
        });
        await page.keyboard.press("Tab");
        await marker.evaluate((el) => el.remove());
        await expect
          .poll(() => preview.evaluate((el) => el.contains(el.ownerDocument.activeElement)), {
            message: item.route + " keyboard entry",
          })
          .toBe(true);
      }
      expect(errors).toEqual([]);
    });
  });
}

test("home passes WCAG A and AA rules", async ({ page }) => {
  await page.goto(site.home);
  await expect(page.locator("main").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await audit(page);
});

async function audit(page) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    result.violations.map(({ id, nodes }) => [
      id,
      nodes.slice(0, 4).map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
}
test("keyboard focus reveals the entire sort button in a scrolling table", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 520 });
  const { preview, errors } = await open(page, components.get("data-table"));
  const container = preview.locator('[data-slot="table-container"]').first();
  const table = container.getByRole("table");
  await expectWholeWords(table.locator("thead button"));
  // A wider data set also exercises compact tables that otherwise fit the demo.
  await table.evaluate((el) => {
    el.style.minWidth = "280px";
  });
  const head = table.locator("thead");
  const controls = head.getByRole("checkbox").or(head.getByRole("button"));
  const sort = head.getByRole("button").last();
  for (const dir of ["ltr", "rtl"]) {
    await container.evaluate((el, dir) => {
      el.dir = dir;
      el.scrollLeft = 0;
    }, dir);
    await expect.poll(() => container.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await controls.nth(-2).press("Tab");
    await expect(sort).toBeFocused();
    await expect
      .poll(() =>
        sort.evaluate((el) => {
          const bounds = el.closest('[data-slot="table-container"]').getBoundingClientRect();
          const { left, right } = el.getBoundingClientRect();
          return left >= bounds.left - 1 && right <= bounds.right + 1;
        }),
      )
      .toBe(true);
    await page.keyboard.press("Shift+Tab");
    await expect(controls.nth(-2)).toBeFocused();
  }
  expect(errors).toEqual([]);
});

test("reverse tabbing reveals the focused demo button below the sticky header", async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const { preview, errors } = await open(page, components.get("button"));
  const button = preview.getByRole("button").first();
  // Start immediately after a control that has scrolled behind the navigation.
  const marker = await button.evaluateHandle((el) => {
    const next = document.createElement("span");
    next.tabIndex = -1;
    el.after(next);
    next.focus({ preventScroll: true });
    window.scrollBy({ top: el.getBoundingClientRect().top, behavior: "instant" });
    return next;
  });
  await page.keyboard.press("Shift+Tab");
  await marker.evaluate((el) => el.remove());
  await expect(button).toBeFocused();
  await expect
    .poll(() =>
      button.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }),
    )
    .toBe(true);
  expect(errors).toEqual([]);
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
test("dismissing search restores the edited field, draft and dialog trigger in order", async ({
  page,
}) => {
  const { preview } = await open(page, components.get("dialog"));
  const trigger = preview.getByRole("button", { name: site.dialog, exact: true }).first();
  await trigger.press("Enter");
  const editor = page
    .getByRole("dialog")
    .filter({ has: page.locator("input") })
    .first();
  const field = editor.locator("input").first();
  await field.fill("Revised workspace");
  await field.press("Control+k");
  const search = page.getByRole("dialog", { name: /^Search /i });
  const query = search.locator("input").first();
  await expect(query).toBeFocused();
  await query.press("Escape");
  await expect(search).toBeHidden();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Revised workspace");
  await field.press("Escape");
  await expect(editor).toBeHidden();
  await expect(trigger).toBeFocused();
});
test("combobox supports opening, selection, dismissal and keyboard exit", async ({ page }) => {
  // The standalone component and the composed recipe share this keyboard path.
  const { preview, errors } = await open(page, {
    name: "combobox",
    kind: "component",
    route: site.component.replace("{slug}", "combobox"),
  });
  const field = preview.getByRole("combobox").first();
  const editable = await field.evaluate((el) => el instanceof HTMLInputElement);
  const value = () => (editable ? field.inputValue() : field.innerText());
  const initial = await value();
  const outside = page.locator("header a[href]").first();
  const tabIndex = await outside.getAttribute("tabindex");
  await field.press("ArrowDown");
  await expect(field).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("option").first()).toBeVisible();
  // Simulate a header action becoming available during an asynchronous update.
  const added = await page
    .locator("header")
    .first()
    .evaluateHandle((header) => {
      const button = document.createElement("button");
      button.textContent = "Sync complete";
      button.disabled = true;
      header.append(button);
      return button;
    });
  await added.evaluate((button) => {
    button.disabled = false;
  });
  await expect
    .poll(() =>
      added.evaluate((button) => !button.closest('[aria-hidden="true"]') || button.tabIndex < 0),
    )
    .toBe(true);
  const result = await new AxeBuilder({ page }).withRules(["aria-hidden-focus"]).analyze();
  expect(result.violations.map((v) => v.nodes.map((node) => node.target))).toEqual([]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await expect.poll(value).not.toBe(initial);
  await expect(field).toBeFocused();
  await field.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await expect(field).toBeFocused();
  await expect.poll(() => outside.getAttribute("tabindex")).toBe(tabIndex);
  await expect.poll(() => added.evaluate((button) => button.getAttribute("tabindex"))).toBeNull();
  if (editable) {
    for (const key of ["Tab", "Shift+Tab"]) {
      await field.press("ArrowDown");
      await expect(page.getByRole("option").first()).toBeVisible();
      await page.keyboard.press(key);
      await expect(field).toHaveAttribute("aria-expanded", "false");
      await expect(field).not.toBeFocused();
      expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test("data table sort controls fit at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const { preview } = await open(page, components.get("data-table"));
  const controls = preview.locator("th button").filter({ hasText: /\S/ });
  await expect(controls.first()).toBeVisible();
  await expect
    .poll(() =>
      controls.evaluateAll((buttons) =>
        buttons.every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
    )
    .toBe(true);
});

test("button keeps long labels inside a narrow action column", async ({ page }) => {
  const { preview, errors } = await open(page, components.get("button"));
  const button = preview.getByRole("button").first();
  const overflow = await button.evaluate((el) => {
    const column = el.parentElement;
    column.style.width = "144px";
    const label = el.querySelector(".lq-button-state[data-current]") ?? el;
    const range = document.createRange();
    return [
      "Save changes to this workspace",
      "워크스페이스 변경사항 저장",
      "ServiceConfigurationAndNotifications",
    ].map((text) => {
      label.textContent = text;
      range.selectNodeContents(label);
      const rect = el.getBoundingClientRect();
      const content = range.getBoundingClientRect();
      return Math.max(
        0,
        rect.width - column.clientWidth,
        rect.left - content.left,
        content.right - rect.right,
        rect.top - content.top,
        content.bottom - rect.bottom,
      );
    });
  });
  for (const pixels of overflow) expect(pixels).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test("select commits a new value and closes its popup", async ({ page }) => {
  const { preview, errors } = await open(page, components.get("select"));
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
    await trigger.selectOption(current);
    await expect(trigger).toHaveValue(current);
  } else {
    // Read the live label only. The trigger may contain a decorative caret
    // and an inert copy of its contents while the glass effect is active.
    const value = trigger.locator(
      '[data-slot="select-value"]:not([inert] *, [aria-hidden=true] *)',
    );
    await expect(value).toBeVisible();
    const before = (await value.innerText()).trim();
    const popup = page.getByRole("listbox").first();
    for (const key of ["Escape", "Enter"]) {
      await trigger.press("ArrowDown");
      await expect(popup).toBeVisible();
      await expect
        .poll(() => popup.evaluate((el) => el.contains(document.activeElement)))
        .toBe(true);
      if (key === "Escape") {
        await withLongLabel(popup.getByRole("option").first());
        await expectPopupFits(popup);
      }
      const last = popup.getByRole("option").last();
      const wanted = (await last.innerText()).trim();
      expect(wanted).not.toBe(before);
      await page.keyboard.press("End");
      await expect(last).toBeFocused();
      await page.keyboard.press(key);
      await expect(popup).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(value).toHaveText(key === "Escape" ? before : wanted, { useInnerText: true });
    }
    // Pressing Enter can move an animated trigger while a short popup is being measured.
    await page.setViewportSize({ width: 320, height: 480 });
    await trigger.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await trigger.press("Enter");
    await expectPopupFits(popup);
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  expect(errors).toEqual([]);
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
async function expectPopupFits(popup) {
  await expect(popup).toBeVisible();
  await expect
    .poll(() =>
      popup.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= -1 &&
          r.right <= innerWidth + 1 &&
          r.top >= -1 &&
          r.bottom <= innerHeight + 1 &&
          el.scrollWidth <= el.clientWidth + 1 &&
          (el.scrollHeight <= el.clientHeight + 1 ||
            ["auto", "scroll"].includes(getComputedStyle(el).overflowY))
        );
      }),
    )
    .toBe(true);
}

for (const name of ["popover", "hover-card", "date-picker"]) {
  if (!components.has(name)) continue;
  test(name + " keeps all its content reachable on a short screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 480 });
    const { preview, errors } = await open(page, components.get(name));
    const hover = name === "hover-card";
    const trigger = preview.getByRole(hover ? "link" : "button").first();
    await trigger.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    if (hover) await trigger.hover();
    else await trigger.press("Enter");
    const popup = page
      .locator(hover ? '[data-slot="hover-card-content"]' : '[data-slot="popover-content"]')
      .first();
    await expectPopupFits(popup);
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();
    if (!hover) await expect(trigger).toBeFocused();
    expect(errors).toEqual([]);
  });
}

test("Command keeps both the input and the last result visible in landscape", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const { preview, errors } = await open(page, components.get("command"));
  const trigger = preview.getByRole("button").first();
  const dialog = await trigger.count();
  if (dialog) await trigger.press("Enter");
  const command = dialog ? page.getByRole("dialog") : preview;
  const input = command.getByRole("combobox");
  await input.press("End");
  const last = command.getByRole("option").last();
  await expect(last).toHaveAttribute("aria-selected", "true");
  await expect(last).toBeInViewport({ ratio: 0.98 });
  await expect(input).toBeInViewport({ ratio: 0.98 });
  expect(errors).toEqual([]);
});

// Exercise the live component styles with a consumer label while keeping icons and shortcuts.
async function withLongLabel(item) {
  await item.evaluate((el) => {
    const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (text.nextNode()) {
      if (!text.currentNode.data.trim()) continue;
      text.currentNode.data = "northstar_preview_branch_merged_revision_26836568021";
      return;
    }
    throw new Error("Expected a text label");
  });
  await expect
    .poll(() => item.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(1);
}

for (const name of ["dropdown-menu", "context-menu", "tooltip"]) {
  test(name + " wraps long labels inside a narrow viewport", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const { preview, errors } = await open(page, components.get(name));
    const trigger =
      name === "context-menu"
        ? preview.locator('[data-slot="context-menu-trigger"]').first()
        : preview.getByRole("button").first();
    await trigger.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    if (name === "tooltip") await trigger.hover();
    else await trigger.press(name === "context-menu" ? "Shift+F10" : "Enter");
    const popup = page.locator('[data-slot="' + name + '-content"]').first();
    await expect(popup).toBeVisible();
    await withLongLabel(name === "tooltip" ? popup : popup.getByRole("menuitem").first());
    await expectPopupFits(popup);
    expect(errors).toEqual([]);
  });
}

for (const [name, role] of [
  ["popover", "dialog"],
  ["dropdown-menu", "menu"],
]) {
  test(name + " opens within the viewport and restores keyboard focus", async ({ page }) => {
    const { preview, errors } = await open(page, components.get(name));
    const trigger = preview.getByRole("button").first();
    await trigger.press("Enter");
    const popup = page.getByRole(role).first();
    await expectPopupFits(popup);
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

for (const name of ["accordion", "collapsible"]) {
  test(name + " expands and collapses via Enter and Space", async ({ page }) => {
    const { preview } = await open(page, components.get(name));
    const trigger = preview.getByRole("button").first();
    await expect(trigger).toHaveAttribute("aria-expanded", /^(true|false)$/);
    const start = (await trigger.getAttribute("aria-expanded")) === "true";
    for (const [key, expanded] of [
      ["Enter", !start],
      ["Space", start],
    ]) {
      await trigger.press(key);
      await expect(trigger).toHaveAttribute("aria-expanded", String(expanded));
      if (expanded) {
        const id = await trigger.getAttribute("aria-controls");
        expect(id).toBeTruthy();
        await expect(page.locator('[id="' + id + '"]')).toBeVisible();
      }
    }
  });
}

test("radio group moves a single selection in both directions", async ({ page }) => {
  const { preview } = await open(page, components.get("radio-group"));
  const group = preview.getByRole("radiogroup").first();
  const selected = group.getByRole("radio", { checked: true });
  await expect(selected).toHaveCount(1);
  const original = await selected.elementHandle();
  for (const [key, state] of [
    ["ArrowRight", "false"],
    ["ArrowLeft", "true"],
  ]) {
    await selected.press(key);
    await expect
      .poll(() => original.evaluate((el) => el.getAttribute("aria-checked") ?? String(el.checked)))
      .toBe(state);
    await expect(selected).toHaveCount(1);
  }
});

test("slider increments and restores its value by keyboard", async ({ page }) => {
  const { preview } = await open(page, components.get("slider"));
  const thumb = preview.getByRole("slider").first();
  const value = () => thumb.evaluate((el) => Number(el.getAttribute("aria-valuenow") ?? el.value));
  const start = await value();
  await thumb.press("ArrowRight");
  await expect.poll(value).toBeGreaterThan(start);
  await thumb.press("ArrowLeft");
  await expect.poll(value).toBe(start);
});

test("dropdown action commits a visible result", async ({ page }) => {
  const copy = site.menuAction === "Copy install command";
  if (copy)
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          async writeText(value) {
            window.commandCopied = value;
          },
        },
      }),
    );
  const { preview } = await open(page, components.get("dropdown-menu"));
  const trigger = preview.getByRole("button").first();
  const status = preview.getByRole("status").first();
  const before = await status.innerText();
  await trigger.press("Enter");
  const menu = page.getByRole("menu").first();
  const action = menu.getByRole("menuitem", { name: site.menuAction, exact: true });
  await action.press("Enter");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(status).not.toHaveText(before, { useInnerText: true });
  if (copy) {
    expect(await page.evaluate(() => window.commandCopied)).toBe(
      "npx shadcn@latest add " + index.homepage + "/r/dropdown-menu.json",
    );
    await expect(status).toContainText(/copied/i);
  } else {
    await expect(status).toContainText(/duplicate|copy/i);
  }
});

for (const [name, count, values] of [
  ["chart-service-latency", 7, [80, 210]],
  ["chart-release-activity", 6, [148, 62]],
  ["chart-delivery-capacity", 4, [32, 28, -4]],
  ["chart-build-duration", 6, [210, 108, 102]],
  ["chart-install-diagnostics", 4, [120]],
]) {
  test(name + " exposes exact data beside a rendered chart", async ({ page }) => {
    const { preview } = await open(
      page,
      entries.find((e) => e.name === name),
    );
    await expect(preview.locator("svg.recharts-surface").first()).toBeVisible();
    const table = preview.getByRole("table").first();
    if (!(await table.isVisible())) await preview.locator("details > summary").first().click();
    await expect(table).toBeVisible();
    const rows = table.locator("tbody tr");
    await expect(rows).toHaveCount(count);
    const cells = await rows.first().locator("th,td").allInnerTexts();
    const numbers = cells.map((value) => Number.parseFloat(value.trim()));
    for (const value of values) expect(numbers).toContain(value);
    if (name === "chart-install-diagnostics") {
      const unit = preview.getByRole("combobox", { name: /unit/i });
      const column = table.getByRole("columnheader", { name: /^Duration/ });
      const duration = rows
        .nth(1)
        .locator("th,td")
        .nth(await column.evaluate((th) => th.cellIndex));
      const share = rows.nth(1).locator("td").last();
      const initialShare = await share.innerText();
      const inHeading = (await column.innerText()).includes("(ms)");
      await expect(duration).toHaveText(inHeading ? "840" : "840 ms");
      if (await unit.evaluate((el) => el.tagName === "SELECT")) {
        await unit.selectOption({ label: "Seconds" });
      } else {
        await unit.click();
        await page.getByRole("option", { name: "Seconds", exact: true }).click();
      }
      await expect(column).toHaveText(inHeading ? "Duration (s)" : "Duration");
      await expect(duration).toHaveText(inHeading ? "0.84" : "0.84 s");
      await expect(share).toHaveText(initialShare);
    }
  });
}
