import assert from "node:assert/strict";

export async function verifyRegressions(page, expect, width) {
  page.setDefaultTimeout(10000);
  const sample = page.locator("[data-regressions]");
  await sample.locator(":scope > summary").click();
  const cases = sample.locator("[data-overlay-cases]");
  const outside = cases.locator("[data-background]");
  let clicks = 0;
  for (const kind of ["dialog", "drawer"]) {
    for (const modal of [true, false]) {
      const name = (modal ? "Modal " : "Nonmodal ") + kind;
      const trigger = cases.getByRole("button", { name, exact: true });
      const dialog = page.getByRole("dialog", { name, exact: true });
      await cases.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
      await trigger.press("Enter");
      await expect(dialog).toBeVisible();
      const backdrop = page.locator('[data-slot="' + kind + '-overlay"]');
      if (modal) await expect(backdrop).toBeVisible();
      else await expect(backdrop).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();

      await trigger.press("Enter");
      await expect(dialog).toBeVisible();
      const box = await outside.boundingBox();
      assert.ok(box);
      // A real hit test verifies which element receives the pointer, even when
      // the background is inert and Playwright cannot click it by role.
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      if (!modal) clicks++;
      await expect(outside).toHaveText("Background " + clicks);
      await expect(dialog).toBeHidden();
      await expect(outside).toHaveText("Background " + clicks);
    }
  }

  for (const [name, value, counts] of [
    ["locked", "1234", "1/0"],
    ["editable", "9876", "1/1"],
  ]) {
    const row = sample.locator('[data-paste="' + name + '"]');
    const input = row.locator("input");
    await input.focus();
    await input.evaluate((el) => {
      el.select();
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "98-76");
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: clipboardData });
      el.dispatchEvent(event);
    });
    await expect(input).toHaveValue(value);
    await expect(row.locator("output")).toHaveText(counts);
  }

  if (width >= 1000)
    for (const dir of ["ltr", "rtl"]) {
      const scope = sample.locator('[data-menus="' + dir + '"]');
      const rtl = dir === "rtl";
      for (const name of ["Dropdown", "Context", "File"]) {
        await page.mouse.move(0, 0);
        const trigger = scope.getByText(name, { exact: true });
        await trigger.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
        if (name === "Context") await trigger.click({ button: "right" });
        else await trigger.click();
        const parent = page.getByRole("menuitem", { name: "Export", exact: true });
        await expect(parent).toBeVisible();
        await parent.focus();
        const anchor = await parent.boundingBox();
        await parent.press(rtl ? "ArrowLeft" : "ArrowRight");
        const item = page.getByRole("menuitem", { name: "JSON", exact: true });
        const submenu = page.getByRole("menu").filter({ has: item }).last();
        await expect(item).toBeFocused();
        await expect(submenu).toHaveCSS("direction", dir);
        await expect
          .poll(
            async () => {
              const a = anchor,
                b = await submenu.boundingBox();
              return !!a && !!b && (rtl ? b.x + b.width <= a.x + 10 : b.x >= a.x + a.width - 10);
            },
            { message: name + " placement " + dir },
          )
          .toBe(true);
        await item.press(rtl ? "ArrowRight" : "ArrowLeft");
        await expect(item).toBeHidden();
        await expect(parent, name + " return after closing " + dir + " submenu").toBeFocused();
        await parent.press(rtl ? "ArrowLeft" : "ArrowRight");
        await expect(item).toBeFocused();
        await item.press("Enter");
        await expect(parent).toBeHidden();
        await expect(scope.locator("output")).toHaveText(name);
      }
    }

  const records = sample.locator("[data-records]");
  const filter = records.getByRole("textbox", { name: "Filter email records" });
  const rows = records.locator("tbody tr");
  const first = rows.filter({ hasText: "user00@" }).getByRole("checkbox");
  const next = records.getByRole("button", { name: "Next", exact: true });
  await expect(rows).toHaveCount(10);
  await first.click();
  await expect(first).toBeChecked();
  await next.click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("user10@");
  await records.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(first).toBeChecked();
  const sort = records.getByRole("button", { name: "Email", exact: true });
  for (const [order, user] of [
    ["ascending", "user00@"],
    ["descending", "user10@"],
  ]) {
    await sort.click();
    await expect(records.locator('th[aria-sort="' + order + '"]')).toContainText("Email");
    await expect(rows.first()).toContainText(user);
  }
  await filter.fill("user00");
  await expect(rows).toHaveCount(1);
  await expect(first).toBeChecked();
  await filter.fill("missing-user");
  await expect(records.getByText("No results.", { exact: true })).toBeVisible();
  await expect(next).toBeDisabled();
  await filter.fill("");
  await expect(rows).toHaveCount(10);
  await filter.fill("user00");
  await expect(first).toBeChecked();

  const chart = sample.locator("[data-activity]");
  const label = "MobileAcquisitionReleaseWithLongUnbrokenLabel";
  await chart.locator("summary").click();
  const cells = chart.locator("tbody tr").first().locator("th,td");
  await expect(cells).toHaveText([label, "30", "10", /^25(\.0+)?%$/]);
  await expect(chart.getByText(/^(Total (events|activity) )?50( ·|$)/).first()).toBeVisible();
  await chart.getByRole("button", { name: "Refresh series" }).click();
  await expect(cells).toHaveText([label, "60", "20", /^25(\.0+)?%$/]);
  await expect(chart.getByText(/^(Total (events|activity) )?90( ·|$)/).first()).toBeVisible();
  const original = page.viewportSize();
  if (width < 500) await page.setViewportSize({ width: 320, height: 844 });
  const svg = chart.locator("svg.recharts-surface[tabindex]").first();
  await svg.scrollIntoViewIfNeeded();
  await svg.focus();
  const tip = chart
    .locator(".recharts-tooltip-wrapper,[role=status]")
    .filter({ hasText: label })
    .first();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("60");
  await expect(tip).toContainText("20");
  await expect
    .poll(() =>
      tip.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return (
          box.width > 0 &&
          box.left >= -1 &&
          box.right <= innerWidth + 1 &&
          el.scrollWidth <= el.clientWidth + 1
        );
      }),
    )
    .toBe(true);
  await svg.press("ArrowRight");
  await expect(
    chart.locator(".recharts-tooltip-wrapper,[role=status]").filter({ hasText: "Next" }).first(),
  ).toBeVisible();
  if (width < 500) await page.setViewportSize(original);
  await sample.locator(":scope > summary").click();
  assert.equal(await sample.getAttribute("open"), null);
}
