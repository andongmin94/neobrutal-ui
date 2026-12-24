import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { verifyRegressions } from "./verify-regressions.mjs";
import { product } from "./consumer-product.mjs";

export async function verifyInstalledBrowser({ target, directory, scenario, root }) {
  const requireDocs = createRequire(path.join(root, "../docs/package.json"));
  const { chromium, firefox, webkit, expect } = requireDocs("@playwright/test");
  const { default: AxeBuilder } = requireDocs("@axe-core/playwright");
  const reportDirectory = path.join(
    root,
    "../docs/test-results/installed-consumers",
    `${target}-${scenario}`,
  );
  fs.mkdirSync(reportDirectory, { recursive: true });
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  const requireConsumer = createRequire(path.join(directory, "package.json"));
  const packagePath = requireConsumer.resolve(`${target}/package.json`);
  const executable = path.resolve(
    path.dirname(packagePath),
    requireConsumer(packagePath).bin[target],
  );
  const args =
    target === "next"
      ? ["start", "--hostname", "127.0.0.1", "--port", String(port)]
      : ["preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"];
  const child = spawn(process.execPath, [executable, ...args], {
    cwd: directory,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: "pipe",
  });
  let log = "";
  let spawnError;
  child.on("error", (error) => {
    spawnError = error;
  });
  child.stdout.on("data", (chunk) => {
    log += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    log += chunk.toString();
  });
  const records = [];

  try {
    for (let attempt = 0; ; attempt++) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error(`Consumer server exited: ${log}`);
      try {
        const response = await fetch(origin, { signal: AbortSignal.timeout(2000) });
        if (response.ok) break;
      } catch {
        // The fixture server is still starting.
      }
      if (attempt >= 60) throw new Error(`Consumer server did not start: ${log}`);
      await delay(500);
    }
    for (const [engine, browserType] of [
      ["chromium", chromium],
      ["firefox", firefox],
      ["webkit", webkit],
    ]) {
      const browser = await browserType.launch();
      try {
        for (const { width, theme } of [
          { width: 1440, theme: "light" },
          { width: 390, theme: "dark" },
        ]) {
          const context = await browser.newContext({
            viewport: { width, height: 900 },
            colorScheme: theme,
            reducedMotion: "reduce",
          });
          await context.addInitScript((dark) => {
            document.addEventListener("DOMContentLoaded", () => {
              document.documentElement.classList.toggle("dark", dark);
            });
          }, theme === "dark");
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          try {
            await page.goto(origin);
            if (target === "next") {
              await expect(page.locator("html")).toHaveAttribute("data-consumer-hydrated", "true");
            }
            const button = page.getByRole("button", { name: "Click me", exact: true });
            await expect(button).toBeVisible();
            await expect(button).toBeEnabled();
            assert.notEqual(await button.evaluate((el) => getComputedStyle(el).boxShadow), "none");
            if (scenario === "existing") {
              await expect(page.locator(".consumer-sentinel")).toHaveCSS("border-top-width", "7px");
              const trigger = page.getByRole("button", { name: "Review settings", exact: true });
              await trigger.press("Enter");
              const dialog = page.getByRole("dialog", { name: "Settings", exact: true });
              await expect(dialog).toBeVisible();
              await page.keyboard.press("Tab");
              await expect
                .poll(() => dialog.evaluate((el) => el.contains(document.activeElement)))
                .toBe(true);
              await page.keyboard.press("Escape");
              await expect(dialog).toBeHidden();
              await expect(trigger).toBeFocused();
            }
            await product.verify({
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
            });
            if (scenario === "existing") await verifyRegressions(page, expect, width);
            await assertPage(page, expect, AxeBuilder, errors, width);
            await page.screenshot({
              path: path.join(reportDirectory, `${engine}-${width}-${theme}-charts.png`),
            });
            records.push({ engine, width, theme, route: "/", passed: true });

            if (scenario === "existing" && target === "next") {
              await product.verifyRoutes?.({
                page,
                expect,
                origin,
                reportDirectory,
                engine,
                theme,
                width,
                records,
                check: () => assertPage(page, expect, AxeBuilder, errors, width),
              });
            }
          } catch (error) {
            records.push({
              engine,
              width,
              theme,
              route: page.url(),
              passed: false,
              error: String(error),
            });
            await page
              .screenshot({
                path: path.join(reportDirectory, `${engine}-${width}-${theme}-failed.png`),
              })
              .catch(() => {});
            throw error;
          } finally {
            await context.close();
          }
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    child.kill("SIGTERM");
    fs.writeFileSync(
      path.join(reportDirectory, "report.json"),
      `${JSON.stringify(records, null, 2)}\n`,
    );
    fs.writeFileSync(path.join(reportDirectory, "server.log"), log);
  }
  console.log(`Installed ${target}/${scenario}: ${records.length} rendered checks passed.`);
}

async function assertPage(page, expect, AxeBuilder, errors, width) {
  expect(errors).toEqual([]);
  const scheme = await page.evaluate(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  await expect(page.locator(product.themeRoot).first()).toHaveCSS("color-scheme", scheme);
  for (const select of await page.locator("select").all()) {
    await expect(select).toHaveCSS("color-scheme", scheme);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width + 1,
  );
  expect(
    await page
      .locator('link[rel="stylesheet"]')
      .evaluateAll((links) => links.every((link) => new URL(link.href).origin === location.origin)),
  ).toBe(true);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
}

async function availablePort() {
  const server = http.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Could not allocate a consumer port");
  await new Promise((resolve) => server.close(resolve));
  return address.port;
}
