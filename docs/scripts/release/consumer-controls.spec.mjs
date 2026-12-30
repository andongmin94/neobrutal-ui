import path from "node:path";
import { expect, test } from "@playwright/test";
import { build } from "vite";
import { root } from "../release-catalog.mjs";
import { glass, hasNumberField, nativeSelect, source } from "./consumer-fixtures.mjs";

let script;
test.beforeAll(async () => {
  const entry = path.resolve("consumer.tsx").replaceAll("\\", "/");
  const result = await build({
    configFile: false,
    logLevel: "silent",
    resolve: {
      dedupe: ["react", "react-dom", "recharts", "@base-ui/react", "lucide-react"],
      alias: { "@": path.join(root, "registry/src").replaceAll("\\", "/") },
    },
    plugins: [
      {
        name: "consumer",
        resolveId(id) {
          if (id === entry) return entry;
        },
        load(id) {
          if (id === entry) return source;
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      rolldownOptions: { input: entry, output: { format: "iife" } },
    },
  });
  script = result.output.find((file) => file.type === "chunk" && file.isEntry).code;
});

async function mount(page, example) {
  await page.setContent(`<body data-example="${example}"><div id="root"></div></body>`);
  await page.addScriptTag({ content: script });
  await expect(page.locator("#root > *").first()).toBeAttached();
}
const submitted = (page) =>
  page.locator("form").evaluate((form) => Object.fromEntries(new FormData(form)));

test("IME confirmation never submits early and canceling preserves the committed search", async ({
  page,
  browserName,
}) => {
  await mount(page, "Composition");
  const names = ["Title", "Search", "Grouped", ...(hasNumberField ? ["Field", "Fruit"] : [])];
  for (const name of names) {
    const field = page.getByLabel(name, { exact: true });
    const canceled = await field.evaluate((el) => {
      function keydown(key) {
        const event = new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
          isComposing: true,
        });
        el.dispatchEvent(event);
        return event.defaultPrevented;
      }
      return [keydown("Enter"), keydown("Escape")];
    });
    expect(canceled, name).toEqual([true, name !== "Title"]);
    if (name !== "Title") await expect(field).toHaveAttribute("data-last-key", "Escape");
  }
  // Use the browser IME to exercise native search clearing and form submission.
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    const compose = (text) =>
      session.send("Input.imeSetComposition", {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      });
    const search = page.getByLabel("Search", { exact: true });
    await search.fill("chart ");
    await compose("버튼");
    await page.keyboard.press("Escape");
    await compose("");
    await expect(search).toHaveValue("chart ");
    await compose("버튼");
    await page.keyboard.press("Enter");
    await expect(page.locator("output")).toHaveText("0");
    await session.send("Input.insertText", { text: "버튼" });
    await expect(search).toHaveValue("chart 버튼");
    await page.keyboard.press("Enter");
    await expect(page.locator("output")).toHaveText("1");
    await session.detach();
  }
});

test("external form owners can mount after their fields and reset only their own values", async ({
  page,
}) => {
  await mount(page, "Connected");
  const button = (name) => page.getByRole("button", { name });
  const values = () =>
    page.locator("#profile").evaluate((form) => Object.fromEntries(new FormData(form)));
  await button("Connect").press("Enter");
  const initial = { size: "33", code: "", agree: "on", digest: "on", plan: "free" };
  await expect.poll(values).toEqual(initial);
  await page.getByRole("slider", { name: "Size" }).press("ArrowRight");
  await page.getByRole("textbox", { name: "Code" }).pressSequentially("198");
  await page.getByRole("checkbox", { name: "Agree" }).press("Space");
  await page.getByRole("switch", { name: "Digest" }).press("Space");
  await page.getByRole("radio", { name: "pro" }).press("Space");
  await page.getByRole("radio", { name: "right" }).press("Space");
  const edited = { size: "34", code: "198", plan: "pro" };
  await expect.poll(values).toEqual(edited);
  const detached = page.getByRole("slider", { name: "Detached" });
  await detached.press("ArrowLeft");
  await button("Unrelated").press("Enter");
  await button("Redraw 0").press("Enter");
  await expect(button("Redraw 1")).toBeVisible();
  expect(await values()).toEqual(edited);
  await button("Reset profile").press("Enter");
  await expect.poll(values).toEqual(initial);
  await button("Redraw 1").press("Enter");
  await expect(button("Redraw 2")).toBeVisible();
  await expect(page.getByRole("radio", { name: "left" })).toBeChecked();
  await expect(page.getByRole("slider", { name: "Size" })).toHaveValue("33");
  await expect(detached).toHaveValue("59");
  expect(await values()).toEqual(initial);
});

test("command dividers stay decorative and keyboard navigation crosses groups", async ({
  page,
}) => {
  await mount(page, "ActionList");
  const list = page.getByRole("listbox");
  await expect(list.getByRole("option")).toHaveCount(2);
  await expect(list.locator('[data-slot="command-separator"]')).toHaveCount(1);
  await expect(list.getByRole("separator")).toHaveCount(0);
  const input = page.getByRole("combobox");
  await input.press("End");
  const last = list.getByRole("option", { name: "Save" });
  await expect(last).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute("aria-activedescendant", await last.getAttribute("id"));
});

test("a disabled press stays canceled if the menu unlocks before the next frame", async ({
  page,
}) => {
  await mount(page, "MenuActions");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const disabled = button(glass ? "Working" : "Options");
  await expect(disabled).toHaveAttribute("aria-disabled", "true");
  // Finish the pending operation after the trigger receives mousedown, before its deferred open.
  await button("Enable").evaluate((enable) => {
    document.addEventListener("mousedown", () => enable.click(), { once: true });
  });
  await disabled.click({ force: true });
  const active = button(glass ? "Actions" : "Options");
  await expect(active).toBeEnabled();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect(page.locator("output")).toHaveText("0");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await active.click();
  await expect(page.getByRole("menuitem", { name: "Export" })).toBeVisible();
  await expect(page.locator("output")).toHaveText("1");
});

test("disabled menu buttons block pointer and keyboard opening while remaining focusable", async ({
  page,
}) => {
  await mount(page, "MenuActions");
  const button = (name) => page.getByRole("button", { name, exact: true });
  for (const name of glass ? ["Options", "Working"] : ["Options"]) {
    const trigger = button(name);
    await expect(trigger).toHaveAttribute("aria-disabled", "true");
    // Send native mouse input even though the accessibility tree marks this button disabled.
    await trigger.click({ force: true });
    await trigger.press("ArrowDown");
    await trigger.press("Enter");
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("output")).toHaveText("0");
  }
  await button("Enable").press("Enter");
  await button("Options").press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Export" })).toBeVisible();
  await expect(page.locator("output")).toHaveText("1");
  await page.keyboard.press("Escape");
  await expect(button("Options")).toBeFocused();
});

if (hasNumberField)
  test("an invalid date is empty and can be replaced in the calendar", async ({ page }) => {
    await mount(page, "DueDate");
    const trigger = page.getByRole("button", { name: "Due: Select date" });
    await expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(await submitted(page)).toEqual({ due: "" });
    await trigger.press("Enter");
    const day = page.locator('[role="gridcell"] button:not(:disabled)').first();
    await day.press("Enter");
    await expect
      .poll(() => submitted(page))
      .toEqual({ due: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    await expect(page.getByRole("button", { name: /Due:/ })).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await page.getByRole("button", { name: "Clear date" }).press("Enter");
    expect(await submitted(page)).toEqual({ due: "" });
  });

test("CMS selection reaches the editor, rejects blank titles and retains the active draft", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 480 });
  await mount(page, "Editor");
  const entry = page.getByRole("button", { name: /^(Entry 1(?!\d)|Changed title)/ });
  const title = page.getByRole("textbox", { name: glass ? "Article title" : "Title", exact: true });
  await entry.press("Enter");
  await expect(title).toHaveValue("Entry 1");
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
  await title.fill("   ");
  const save = page.getByRole("button", { name: glass ? "Save article" : "Save", exact: true });
  await save.press("Enter");
  await expect(title).toBeFocused();
  expect(await title.evaluate((input) => input.validity.patternMismatch)).toBe(true);
  await title.fill("Changed title");
  if (glass) await page.getByRole("button", { name: "Preview", exact: true }).press("Enter");
  await entry.press("Enter");
  await expect(title).toBeFocused();
  await expect(title).toHaveValue("Changed title");
  await save.press("Enter");
  await expect(page.getByRole("button", { name: /^Changed title/ })).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: glass ? "Cancel changes" : "Discard", exact: true }),
  ).toBeDisabled();
  const search = page.getByRole("searchbox");
  await search.fill("Entry 2");
  await expect(title).toHaveValue("Entry 2");
  await expect(search).toBeFocused();
});

if (!hasNumberField) {
  test("payment actions identify their row and keep focus during a delayed copy", async ({
    page,
  }) => {
    await mount(page, "Payments");
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: (id) =>
            new Promise((resolve) => {
              window.copyId = id;
              window.finishCopy = resolve;
            }),
        },
      });
    });
    const row = page.getByRole("row").filter({ hasText: "ken99@yahoo.com" });
    const action = row.getByRole("button", { name: /m5gr84i9/ });
    await expect(row.getByRole("checkbox")).toHaveAccessibleName(/m5gr84i9/);
    await action.press("Enter");
    await page.getByRole("menuitem", { name: "Copy payment ID" }).press("Enter");
    await expect(action).toBeDisabled();
    await expect(action).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menu")).toHaveCount(0);
    expect(await page.evaluate(() => window.copyId)).toBe("m5gr84i9");
    await page.evaluate(() => window.finishCopy());
    await expect(action).toBeEnabled();
    await expect(action).toBeFocused();
    await expect(row.getByRole("status")).toHaveText("Copied payment ID.");
  });
}

if (hasNumberField) {
  for (const example of ["PendingEditor", "PendingSettings", "PendingRecords"]) {
    test(
      example + " keeps focus during a save, a rejection and a retry via Enter",
      async ({ page }) => {
        await mount(page, example);
        const record = example === "PendingRecords";
        if (record) await page.getByRole("button", { name: "Edit Alpha" }).press("Enter");
        const form = page
          .locator("form")
          .filter({ has: page.locator('button[type="submit"]') })
          .first();
        const field = form.getByRole("textbox").first();
        const save = form.locator('button[type="submit"]').first();
        await field.fill("Changed");
        await save.press("Enter");
        await expect(save).toBeDisabled();
        await expect(save).toBeFocused();
        await page.keyboard.press("Enter");
        expect(await page.evaluate(() => window.attempts)).toBe(1);
        await page.evaluate(() => window.failSave());
        await expect(save).toBeEnabled();
        await expect(save).toBeFocused();
        await expect(field).toHaveValue("Changed");
        await field.press("Enter");
        await expect.poll(() => page.evaluate(() => window.attempts)).toBe(2);
        await expect(glass ? field : save).toBeFocused();
        await page.evaluate(() => window.completeSave());
        if (record) {
          await expect(page.getByRole("button", { name: "Edit Changed" })).toBeFocused();
        } else {
          await expect(save).toBeDisabled();
          await expect(field).toBeEditable();
          await expect(field).toBeFocused();
        }
      },
    );
  }
}

test("a removed blog topic stays cleared after the posts are refreshed again", async ({ page }) => {
  await mount(page, "Topics");
  const topic = page.getByRole("button", { name: "Design", exact: true });
  const refresh = page.getByRole("button", { name: "Refresh topics" });
  await topic.press("Enter");
  await expect(topic).toHaveAttribute("aria-pressed", "true");
  await refresh.press("Enter");
  await expect(topic).toHaveCount(0);
  await refresh.press("Enter");
  await expect(topic).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("Post 0", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Post 1", { exact: true }).first()).toBeVisible();
});

if (!nativeSelect) {
  test("allocation keeps duplicate labels selectable and rejects invalid hours without rounding noise", async ({
    page,
  }) => {
    await mount(page, "Allocation");
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(3);
    await expect(rows.last()).toContainText("Team 4");
    await expect(page.locator("#root")).not.toContainText(/0000000|NaN|Infinity|-\d+%/);
    await expect(rows.nth(1).locator("td").last()).toHaveText(/^66\.(67|7)%$/);
    if (glass) {
      const choices = page.getByRole("list", { name: "Inspect a workstream" }).getByRole("button");
      await choices.nth(1).press("Enter");
      await expect(choices.nth(1)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#root")).toContainText("0.2 hr of 0.3 hr");
    } else {
      await page.getByRole("combobox", { name: /Inspect workstream/ }).press("Enter");
      const ops = page.getByRole("option", { name: /Ops/ });
      await expect(ops).toHaveCount(2);
      await ops.nth(1).press("Enter");
      await expect(page.locator("output")).toContainText("0.2 of 0.3 planned hours");
      await expect(rows.first()).not.toContainText("selected");
      await expect(rows.nth(1)).toContainText("selected");
    }
  });
  test("invalid stages do not create false signup rates and zero completions are valid", async ({
    page,
  }) => {
    await mount(page, "Funnel");
    await expect(page.getByRole("status")).toContainText("non-negative whole number");
    await expect(page.locator("#root")).not.toContainText(/-\d+%/);
    await page.getByRole("button", { name: "Increasing stages" }).press("Enter");
    await expect(page.getByRole("status")).toContainText("cannot increase");
    await expect(page.locator("tbody tr")).toHaveCount(0);
    await page.getByRole("button", { name: "Zero completed" }).press("Enter");
    await expect(page.locator("tbody tr")).toHaveCount(3);
    await expect(page.locator("#root")).toContainText(/Overall conversion\s*0(?:\.0)?%/);
  });
}

test("late radio items reset across rerenders and unnamed groups stay out of form data", async ({
  page,
}) => {
  await mount(page, "Plans");
  const radio = (name) => page.getByRole("radio", { name });
  await page.getByRole("button", { name: "Load plans" }).press("Enter");
  await expect(radio("Free")).toBeChecked();
  await radio("Left").press("ArrowRight");
  await expect(radio("Right")).toBeChecked();
  await radio("Pro").press("Space");
  await expect.poll(() => submitted(page)).toEqual({ plan: "pro" });
  await page.getByRole("button", { name: "Reset" }).press("Enter");
  await expect(radio("Free")).toBeChecked();
  await page.getByRole("button", { name: /Redraw/ }).press("Enter");
  await expect(page.getByRole("button", { name: "Redraw 1" })).toBeVisible();
  await expect(radio("Free")).toBeChecked();
  await expect(radio("Left")).toBeChecked();
  expect(await submitted(page)).toEqual({ plan: "free" });
});

test("sidebar handles only a single unmodified Ctrl or Meta B shortcut", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await mount(page, "Shortcuts");
  const button = page.getByRole("button", { name: "Project" });
  const press = (modifiers) =>
    button.evaluate(
      (el, modifiers) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", { key: "b", bubbles: true, cancelable: true, ...modifiers }),
        ),
      modifiers,
    );
  for (const extra of [{ shiftKey: true }, { altKey: true }, { repeat: true }, { metaKey: true }]) {
    expect(await press({ ctrlKey: true, ...extra })).toBe(true);
  }
  await expect(page.locator("output")).toHaveText("0");
  for (const [index, key] of ["ctrlKey", "metaKey"].entries()) {
    expect(await press({ [key]: true })).toBe(false);
    await expect(page.locator("output")).toHaveText(String(index + 1));
  }
});

if (hasNumberField) {
  test("marquee renders focusable items once and only scrolls the text list", async ({ page }) => {
    await mount(page, "Ticker");
    await expect(page.locator("#news")).toHaveCount(1);
    const region = page.getByRole("textbox", { name: "Region" });
    await page.getByRole("link", { name: "News" }).press("Tab");
    await expect(region).toBeFocused();
    await region.fill("south");
    expect(
      await page.locator("form").evaluate((form) => new FormData(form).getAll("region")),
    ).toEqual(["south"]);
    const lists = page.locator('[data-slot="marquee"]');
    await expect(lists.first().locator('[data-slot="marquee-track"]')).toHaveCount(0);
    await expect(lists.last().locator('[data-slot="marquee-copy"]')).toHaveCount(1);
  });

  test("a saved record adopting an existing ID replaces both rows with one selectable result", async ({
    page,
  }) => {
    await mount(page, "Records");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.getByRole("checkbox", { name: "Select Beta" }).press("Space");
    await expect(page.getByRole("checkbox", { name: "Select Beta" })).toBeChecked();
    const unrelated = page.getByRole("checkbox", { name: "Select Gamma" });
    await unrelated.press("Space");
    await expect(unrelated).toBeFocused();
    const edit = button("Edit Alpha");
    await edit.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(edit).toBeFocused();
    await edit.press("Enter");
    await page
      .getByRole("textbox", { name: glass ? "Record name" : "Title", exact: true })
      .fill("Revised");
    await button("Save record").press("Enter");
    await expect(button("Edit Revised")).toBeVisible();
    await expect(button("Edit Alpha")).toHaveCount(0);
    await expect(button("Edit Beta")).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: "Select Revised" })).not.toBeChecked();
    await expect(unrelated).toBeChecked();
    await unrelated.press("Space");
    if (glass) await expect(button("Delete selected")).toBeDisabled();
    await page.getByRole("checkbox", { name: "Select Revised" }).press("Space");
    await expect(page.getByRole("checkbox", { name: "Select Revised" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Select Gamma" })).not.toBeChecked();
  });
}

if (glass)
  test("portfolio restores whitespace validation when reopening an inquiry", async ({ page }) => {
    await mount(page, "Inquiry");
    const start = page.getByRole("button", { name: "Start a project" });
    await start.press("Enter");
    const fields = page.getByRole("dialog").getByRole("textbox");
    await fields.nth(0).fill("Mina");
    await fields.nth(1).fill("mina@example.com");
    const brief = fields.nth(2);
    await brief.fill("   ");
    await brief.press("Escape");
    await expect(page.locator("textarea")).toHaveCount(0);
    await start.press("Enter");
    await expect(brief).toHaveValue("   ");
    const send = page.getByRole("button", { name: "Send inquiry" });
    await send.press("Enter");
    expect(await brief.evaluate((el) => el.validity.customError)).toBe(true);
    await expect(page.locator("#sent")).toHaveText("0");
    await brief.fill("A design review");
    await send.press("Enter");
    await expect(page.locator("#sent")).toHaveText("1");
  });

test("native reset restores submitted and displayed defaults and respects cancellation", async ({
  page,
}) => {
  await mount(page, "Controls");
  const checkbox = page.getByRole("checkbox");
  const toggle = page.getByRole("switch");
  const slider = page.getByRole("slider");
  const choice = page.getByRole("combobox").first();
  const visibleChoice = choice.locator(
    '[data-slot="select-value"]:not([inert] *, [aria-hidden=true] *)',
  );
  const code = page.locator('input[name="code"]');
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  const initial = {
    check: "on",
    switch: "on",
    radio: "A",
    choice: "A",
    range: "10",
    code: "",
    ...(hasNumberField ? { amount: "1", fruit: "Apple" } : {}),
  };
  const edited = {
    radio: "B",
    choice: "B",
    range: "11",
    code: "4259",
    ...(hasNumberField ? { amount: "2", fruit: "Blueberry" } : {}),
  };
  await expect.poll(() => submitted(page)).toEqual(initial);
  await checkbox.press("Space");
  await toggle.press("Space");
  await page.getByRole("radio", { name: "Option B" }).press("Space");
  await slider.press("ArrowRight");
  if (nativeSelect) await choice.selectOption("B");
  else {
    const first = page.getByRole("option", { name: "First" });
    const second = page.getByRole("option", { name: "Second" });
    await choice.press("Enter");
    await expect(first).toBeFocused();
    await page.keyboard.press("End");
    await expect(second).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(choice).toBeFocused();
    await expect(visibleChoice).toHaveText("B");
  }
  if (hasNumberField) {
    await page.getByRole("button", { name: "Increase" }).press("Enter");
    const fruit = page.getByRole("combobox", { name: "Fruit" });
    await fruit.fill("Blue");
    await expect(page.getByRole("option", { name: "Blueberry" })).toBeVisible();
    await fruit.press("ArrowDown");
    await fruit.press("Enter");
  }
  await code.pressSequentially("4259");
  await expect.poll(() => submitted(page)).toEqual(edited);
  await page.locator("form").evaluate(async (form) => {
    form.dataset.cancel = "true";
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    delete form.dataset.cancel;
  });
  expect(await submitted(page)).toEqual(edited);
  await reset.press("Enter");
  await expect.poll(() => submitted(page)).toEqual(initial);
  await expect(checkbox).toBeChecked();
  await expect(toggle).toBeChecked();
  await expect(page.getByRole("radio", { name: "Option A" })).toBeChecked();
  await expect(slider).toHaveValue("10");
  await expect(code).toHaveValue("");
  if (nativeSelect) await expect(choice).toHaveValue("A");
  else await expect(visibleChoice).toHaveText("A");
  if (hasNumberField)
    await expect(page.getByRole("combobox", { name: "Fruit" })).toHaveValue("Apple");
});

test("read-only, canceled controls and disabled page links reject activation", async ({ page }) => {
  await mount(page, "Guards");
  for (const control of await page.getByRole("checkbox").or(page.getByRole("switch")).all()) {
    await control.press("Space");
    await expect(control).not.toBeChecked();
  }
  if (hasNumberField) {
    await page.getByRole("radio", { name: "Option B" }).press("Space");
    await expect(page.getByRole("radio", { name: "Option A" })).toBeChecked();
  }
  expect(await submitted(page)).toEqual(hasNumberField ? { radio: "A" } : {});
  const links = page.getByRole("link");
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) {
    await expect(link).toBeDisabled();
    await expect(link).not.toHaveAttribute("href");
    await expect(link).toHaveAttribute("tabindex", "-1");
    await link.press("Enter");
    await link.evaluate((node) => node.click());
  }
  await expect(page.locator("output")).toHaveText("0");
  expect(new URL(page.url()).hash).toBe("");
});

test("controlled checks keep the app selection on reset unless the app clears it", async ({
  page,
}) => {
  await mount(page, "Controlled");
  const check = page.getByRole("checkbox");
  const toggle = page.getByRole("switch");
  const two = page.getByRole("radio", { name: "Two" });
  const reset = page.getByRole("button", { name: "Reset" });
  await check.press("Space");
  await toggle.press("Space");
  await two.press("Space");
  const selected = { check: "on", switch: "on", radio: "B" };
  await expect.poll(() => submitted(page)).toEqual(selected);
  await reset.press("Enter");
  await expect(page.locator("output")).toHaveText("true,true,B");
  expect(await submitted(page)).toEqual(selected);
  for (const control of [check, toggle, two]) await expect(control).toBeChecked();
  await page.locator("form").evaluate((form) => (form.dataset.clear = "yes"));
  await reset.press("Enter");
  await expect(page.locator("output")).toHaveText("false,false,A");
  expect(await submitted(page)).toEqual({ radio: "A" });
  for (const control of [check, toggle, two]) await expect(control).not.toBeChecked();
});

if (hasNumberField)
  for (const [example, title] of [
    ["SearchSelection", "combobox resets selection separately from the controlled query"],
    ["ClosingSelection", "combobox keeps the reset query when the previous popup finishes closing"],
  ]) {
    test(title, async ({ page }) => {
      await mount(page, example);
      const fruit = page.getByRole("combobox", { name: "Fruit" });
      await fruit.fill("Blue");
      await expect(page.getByRole("option", { name: "Blueberry" })).toBeVisible();
      await fruit.press("ArrowDown");
      await fruit.press("Enter");
      await expect.poll(() => submitted(page)).toEqual({ fruit: "Blueberry" });
      await page.getByRole("button", { name: "Reset" }).press("Enter");
      await expect.poll(() => submitted(page)).toEqual({ fruit: "Apple" });
      await expect(fruit).toHaveValue("Apple");
    });
  }

test("aria-disabled submit actions retain focus without clicking or submitting", async ({
  page,
}) => {
  await mount(page, "Actions");
  for (const name of ["Blocked", "Locked"]) {
    const button = page.getByRole("button", { name, exact: true });
    await button.focus();
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await button.evaluate((el) => el.click());
    await expect(page.locator("output")).toHaveText("0");
  }
  await page.getByRole("button", { name: "Send", exact: true }).press("Enter");
  await expect(page.locator("output")).toHaveText("2");
});

test("slider accessible names identify the operable thumbs", async ({ page }) => {
  await mount(page, "Actions");
  for (const name of ["Volume", "Seats", "Min", "Max"])
    await expect(page.getByRole("slider", { name, exact: true })).toHaveCount(1);
  const volume = page.getByRole("slider", { name: "Volume" });
  await volume.press("ArrowRight");
  await expect(volume).toHaveValue("11");
});

test("transformed OTP paste respects cancellation and read-only inputs", async ({ page }) => {
  await mount(page, "Codes");
  for (const name of ["c0", "c1", "c2", "c3"]) {
    const code = page.locator('input[name="' + name + '"]');
    await code.focus();
    // Exercise the real transform without reading or changing the OS clipboard.
    await code.evaluate((input) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: { getData: () => "12-34" } });
      input.dispatchEvent(event);
    });
    await expect(code).toHaveValue(name === "c3" ? "1234" : "");
  }
  expect(await submitted(page)).toEqual({ c0: "", c1: "", c2: "", c3: "1234" });
  await expect(page.locator("output")).toHaveText("1");
});

test("RTL carousel keeps slides in view and leaves modified arrows alone", async ({ page }) => {
  await mount(page, "Slides");
  const next = page.getByRole("button", { name: "Next slide", exact: true });
  const slides = page.locator('[data-slot="carousel-item"]');
  const position = async (index) =>
    slides
      .nth(index)
      .evaluate((el) =>
        Math.round(
          el.getBoundingClientRect().left -
            el.closest('[data-slot="carousel-content"]').getBoundingClientRect().left,
        ),
      );
  await expect(next).toBeEnabled();
  await next.focus();
  for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) {
    const allowed = await next.evaluate(
      (el, mod) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "ArrowLeft",
            bubbles: true,
            cancelable: true,
            [mod]: true,
          }),
        ),
      modifier,
    );
    expect(allowed).toBe(true);
  }
  expect(await position(0)).toBe(0);
  await next.press("ArrowLeft");
  await expect.poll(() => position(1)).toBe(0);
  await next.press("ArrowRight");
  await expect.poll(() => position(0)).toBe(0);
});

test("invalid archive dates follow valid dates in either sort order", async ({ page }) => {
  await mount(page, "Archive");
  const times = page.locator("time");
  const order = () => times.evaluateAll((nodes) => nodes.map((node) => node.dateTime));
  const dates = ["2025-02-04", "2025-12-31", "2026-01-01"];
  const unavailable = page.getByText("Date unavailable", { exact: true });
  const titles = page.getByText(/^Entry \d$/);
  for (const sort of ["newest", "oldest"]) {
    if (sort === "oldest")
      await page.locator('select:has(option[value="oldest"])').selectOption(sort);
    await expect.poll(order).toEqual(sort === "oldest" ? dates : [...dates].reverse());
    const expected =
      sort === "oldest" ? ["Entry 0", "Entry 3", "Entry 2"] : ["Entry 2", "Entry 3", "Entry 0"];
    // The glass archive shows four posts per page.
    await expect(titles).toHaveText([...expected, "Entry 1", ...(glass ? [] : ["Entry 4"])]);
    await expect(unavailable).toHaveCount(glass ? 1 : 2);
    if (glass) {
      await page.getByRole("button", { name: "Next page" }).press("Enter");
      await expect(titles).toHaveText(["Entry 4"]);
      await expect(unavailable).toHaveCount(1);
      await page.getByRole("button", { name: "Previous page" }).press("Enter");
    }
  }
});

test("release activity counts every valid release after a data refresh", async ({ page }) => {
  await mount(page, "Activity");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Load history" }).press("Enter");
  await expect(rows).toHaveCount(9);
  await expect(rows.first()).toContainText("v1");
  await expect(rows.last()).toContainText("v9");
  await expect(page.locator("#root")).toContainText(/Total (activity|events)\s*45/);
  if (!hasNumberField) {
    const period = page.getByRole("combobox", { name: /Release period/ });
    await expect(period).toContainText("All 9 releases");
    await period.press("Enter");
    await page.getByRole("option", { name: "Latest 3 releases" }).press("Enter");
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText("v7");
    await expect(page.locator("#root")).toContainText(/Total activity\s*24/);
  }
  await page.getByRole("button", { name: "Clear history" }).press("Enter");
  await expect(rows).toHaveCount(0);
  await expect(page.locator("#root")).not.toContainText(/NaN|Infinity|-\d+%/);
});

test("latency rejects impossible percentiles without hiding zero or claiming an empty success", async ({
  page,
}) => {
  await mount(page, "Latency");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Day0");
  await expect(rows.last()).toContainText("Day1");
  await expect(page.locator("#root")).toContainText(/45 ms/);
  await expect(page.locator("#root")).toContainText(/1\s*\/\s*2/);
  await page.getByRole("button", { name: "Clear samples" }).press("Enter");
  await expect(rows).toHaveCount(0);
  await expect(page.locator("#root")).not.toContainText(/within budget|NaN|Infinity/i);
});

test("capacity and revenue variances avoid floating point residue and signed zero", async ({
  page,
}) => {
  await mount(page, "Totals");
  const work = page.locator("#work");
  await expect(work.locator("tbody tr td:last-child")).toHaveText(["+0.1", "-0.1"]);
  await expect(work).toContainText(/Net variance\s*0/);
  await expect(work).toContainText(/Delivered( items)?\s*1\.7/);
  await expect(work).not.toContainText(/0000000|9999999|e-\d+|NaN|∞/);
  if (glass) await expect(work.locator('[aria-label="Summary"] [data-tone]')).toHaveCount(0);
  if (!nativeSelect) {
    const sales = page.locator("#sales");
    await expect(sales).toContainText(/Variance\s*\$0/);
    await expect(sales.locator("tbody tr td:last-child")).toHaveText([
      /^\+?\$0\.20?$/,
      /^-\$0\.20?$/,
    ]);
  }
});

if (glass)
  test("missing observations stay gaps and invalid visit counts cannot inflate rates", async ({
    page,
  }) => {
    await mount(page, "Traffic");
    await expect(page.locator("#channels tbody tr")).toHaveCount(2);
    await expect(page.locator("#channels tbody tr").first()).toContainText("Channel0");
    const conversion = page.locator("#conversion");
    await expect(conversion).toContainText(/Conversion rate\s*50%/);
    await expect(conversion.locator("tbody tr td:last-child")).toHaveText([
      "50%",
      "—",
      "—",
      "—",
      "—",
      "—",
      "—",
    ]);
    const sales = page.locator("#sales");
    await expect(sales).toContainText("0 of 1 comparable period");
    await expect(sales).toContainText("Variance-$1.00");
    await expect(sales.locator("tbody tr").nth(1).locator("td").last()).toHaveText("—");
    await expect(sales.locator("tbody tr").nth(2)).toContainText("$1.00");
    await expect(page.locator("#root")).not.toContainText(/140%|-\d+%|NaN|∞/);
  });

test("timing charts omit invalid durations and preserve zero and fractional milliseconds", async ({
  page,
}) => {
  await mount(page, "Timings");
  const builds = page.locator("#build tbody tr");
  const stages = page.locator("#trace tbody tr");
  await expect(builds).toHaveCount(2);
  await expect(builds.first()).toContainText("CI0");
  await expect(builds.last()).toContainText("CI5");
  await expect(builds.first().locator("td").last()).toHaveText(/^-1(?: sec)?$/);
  await expect(stages).toHaveCount(3);
  await expect(stages.first()).toContainText("Step0");
  await expect(stages.nth(1)).toContainText("Step4");
  await expect(stages.last()).toContainText("Step5");
  await expect(page.locator("#trace")).toContainText("0.3 ms");
  await expect(page.locator("body")).not.toContainText(/NaN|Infinity|0000000/);
});

test("duration tables retain milliseconds without floating-point residue", async ({ page }) => {
  await mount(page, "Report");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.first().locator("td").last()).toHaveText(/^0\.1(?: sec)?$/);
  await expect(rows.last().locator("td").last()).toHaveText(/^0\.002(?: sec)?$/);
  await expect(rows.last()).toContainText("0.301");
  await expect(rows.last()).toContainText("0.299");
  await expect(page.locator("body")).toContainText("0.3005 s");
  await expect(page.locator("body")).toContainText("0.2495 s");
});

if (glass)
  test("invalid dates leave valid records and blog posts usable", async ({ page }) => {
    await mount(page, "Dates");
    await expect(page.getByText("Date unavailable", { exact: true })).toHaveCount(4);
    await expect(page.locator("time")).toHaveCount(2);
    await expect(page.locator("tbody tr").first()).toContainText("File 2");
    await expect(page.locator("body")).not.toContainText("March 2, 2026");
    await page
      .getByRole("button", { name: /^Read / })
      .last()
      .click();
    await expect(page.getByRole("button", { name: "Back to articles" })).toBeVisible();
    await expect(page.locator("header .lq-journal-byline")).toContainText("Date unavailable");
  });

test("command composition cannot submit the enclosing form and a disabled selection moves", async ({
  page,
  browserName,
}) => {
  await mount(page, "CommandForm");
  const input = page.getByRole("combobox");
  const result = page.locator("output");
  await input.fill("chart ");
  const canceled = await input.evaluate((el) => {
    const key = new KeyboardEvent("keydown", {
      key: "Enter",
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    el.dispatchEvent(key);
    return key.defaultPrevented;
  });
  expect(canceled).toBe(true);
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    await session.send("Input.imeSetComposition", {
      text: "버튼",
      selectionStart: 2,
      selectionEnd: 2,
    });
    await page.keyboard.press("Enter");
    await expect(result).toHaveText("idle");
    await session.send("Input.insertText", { text: "버튼" });
    await session.detach();
  }
  await input.press("Enter");
  await expect(result).toHaveText("chart");
  await input.fill("");
  const report = page.getByRole("option", { name: "Report" });
  await expect(report).toBeVisible();
  await input.press("Home");
  const chart = page.getByRole("option", { name: "Chart 버튼" });
  await expect(chart).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Lock chart" }).press("Enter");
  await expect(chart).toHaveAttribute("aria-selected", "false");
  await expect(report).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute("aria-activedescendant", await report.getAttribute("id"));
  await input.press("Enter");
  await expect(result).toHaveText("report");
});

test("disabled fieldsets lock the slider track and local RTL aligns the thumb with input", async ({
  page,
}) => {
  await mount(page, "Track");
  // The isolated consumer has no Tailwind stylesheet. Give the track measurable geometry.
  await page.addStyleTag({
    content: `
    [data-slot=slider] {width:200px}
    [data-slot=slider] > div {width:200px;position:relative;height:24px}
    [data-slot=slider-track] {width:100%;height:24px}
    [data-slot=slider-thumb] {width:16px;height:16px}
  `,
  });
  const slider = page.getByRole("slider");
  const track = page.locator("[data-slot=slider-track]");
  await expect(slider).toBeDisabled();
  await track.click({ position: { x: 120, y: 12 } });
  await expect(slider).toHaveValue("20");
  await expect(page.locator("output")).toHaveText("0");
  await page.getByRole("button", { name: "Unlock" }).press("Enter");
  expect(await submitted(page)).toEqual({ level: "20" });
  await track.click({ position: { x: 120, y: 12 } });
  const value = Number(await slider.inputValue());
  expect(Math.abs(value - 40)).toBeLessThanOrEqual(2);
  await expect
    .poll(async () => {
      const thumb = await page.locator("[data-slot=slider-thumb]").boundingBox();
      const bar = await track.boundingBox();
      return Math.abs(thumb.x + thumb.width / 2 - bar.x - 120);
    })
    .toBeLessThan(3);
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue(String(value - 1));
});

test("reset and immediate submission agree and remount preserves the requested focus", async ({
  page,
}) => {
  await mount(page, "Controls");
  const form = page.locator("form");
  const code = page.locator('input[name="code"]');
  const slider = page.getByRole("slider");
  const defaults = await submitted(page);
  const targets = [slider, code];
  if (!nativeSelect) targets.push(page.getByRole("combobox", { name: "Choice" }));
  if (hasNumberField)
    targets.push(
      page.locator('[data-slot="number-field-input"]'),
      page.getByRole("combobox", { name: "Fruit" }),
    );
  else
    targets.push(
      page.getByRole("checkbox"),
      page.getByRole("switch"),
      page.getByRole("radio", { name: "Option A" }),
    );
  for (const field of targets) {
    await slider.press("ArrowRight");
    await code.pressSequentially("4259");
    await expect(slider).toHaveValue("11");
    await expect(code).toHaveValue("4259");
    const previous = await field.elementHandle();
    const data = await form.evaluate((node, focusTarget) => {
      let values;
      node.addEventListener(
        "submit",
        (event) => {
          event.preventDefault();
          values = Object.fromEntries(new FormData(node));
        },
        { once: true },
      );
      node.reset();
      focusTarget.focus();
      node.requestSubmit();
      return values;
    }, previous);
    expect(data).toEqual(defaults);
    await expect.poll(() => previous.evaluate((node) => node.isConnected)).toBe(false);
    await expect(field).toBeFocused();
    expect(await submitted(page)).toEqual(defaults);
    await previous.dispose();
  }
});

if (hasNumberField) {
  test("canceling radio activation at document level keeps the app and the native group in sync", async ({
    page,
  }) => {
    await mount(page, "Controlled");
    const option = page.getByRole("radio", { name: "Two" });
    await page.evaluate(() =>
      document.addEventListener("click", (event) => event.preventDefault(), { once: true }),
    );
    await option.press("Space");
    await expect(page.locator("output")).toHaveText("false,false,A");
    expect(await submitted(page)).toEqual({ radio: "A" });
    await option.press("Space");
    await expect(page.locator("output")).toHaveText("false,false,B");
    expect(await submitted(page)).toEqual({ radio: "B" });
  });

  test("closing an empty combobox cannot clear a query supplied by reset", async ({ page }) => {
    await mount(page, "EmptySelection");
    const fruit = page.getByRole("combobox", { name: "Fruit" });
    await fruit.fill("Bl");
    await expect(page.getByRole("option", { name: "Blueberry" })).toBeVisible();
    await fruit.press("Escape");
    const previous = await fruit.elementHandle();
    await page.getByRole("button", { name: "Reset" }).press("Enter");
    await expect.poll(() => previous.evaluate((node) => node.isConnected)).toBe(false);
    await expect(fruit).toHaveValue("Apple");
    expect(await submitted(page)).toEqual({ fruit: "" });
    await previous.dispose();
  });
}

test("repeated chart labels leave only the replacement rows after a refresh", async ({ page }) => {
  await mount(page, "RepeatedLabels");
  const tables = page.locator("table");
  await expect(tables).toHaveCount(5);
  for (const table of await tables.all()) await expect(table.locator("tbody tr")).toHaveCount(3);
  await page.getByRole("button", { name: "Replace history" }).press("Enter");
  for (const table of await tables.all()) {
    const rows = table.locator("tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("Fri");
    await expect(rows).toContainText("23");
  }
});

test("latency summaries and exact rows distinguish a fractional budget breach", async ({
  page,
}) => {
  await mount(page, "FineLatency");
  await expect(page.locator("#root")).toContainText(/300\.0004 ms/);
  await expect(page.locator("#root")).toContainText(/1\s*\/\s*1/);
  const row = page.locator("tbody tr");
  await expect(row).toContainText("300.0004");
  if (glass) await expect(row).toContainText("+0.0004 ms");
});

test("a removed link group stays cleared when it returns", async ({ page }) => {
  await mount(page, "Groups");
  const work = page.getByRole("button", { name: "Work", exact: true });
  const refresh = page.getByRole("button", { name: "Refresh links" });
  const links = page.locator("li a");
  await work.press("Enter");
  await expect(links).toHaveCount(1);
  await refresh.press("Enter");
  await expect(links).toHaveCount(2);
  await refresh.press("Enter");
  await expect(work).toHaveAttribute("aria-pressed", "false");
  await expect(links).toHaveCount(3);
});

if (nativeSelect)
  test("an invalid due date stays empty in the record list, editor and save callback", async ({
    page,
  }) => {
    await mount(page, "InvalidRecord");
    await expect(page.locator("tbody")).not.toContainText("2026-02-30");
    await page.getByRole("button", { name: "Edit Alpha" }).press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator('input[name="dueDate"]')).toHaveValue("");
    await dialog.getByRole("textbox", { name: "Title" }).fill("Revised");
    await dialog.getByRole("button", { name: "Save record" }).press("Enter");
    await expect(page.getByRole("button", { name: "Edit Revised" })).toBeVisible();
    expect(await page.evaluate(() => window.savedRecord.dueDate)).toBe("");
  });
