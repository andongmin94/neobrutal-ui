import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  budgetRoutes,
  checkAssets,
  enforceBudgets,
  initialAssets,
  measureBuild,
} from "./check-build-budget.mjs";

test("initial assets include entry scripts, modulepreloads and CSS once, excluding inline examples", () => {
  const assets = initialAssets(
    `
    <!-- <script type="module" src="/assets/old.js"></script> -->
    <script>const example = '<link rel="stylesheet" href="/assets/example.css">';</script>
    <SCRIPT TYPE="module" SRC="/assets/entry.js"></SCRIPT>
    <script src='/assets/classic.js'></script>
    <link rel=modulepreload href="/assets/shared.js?hash=1">
    <link rel="modulepreload" href='/assets/shared.js?hash=2'>
    <link rel="preload" as="style" href="/assets/app.css">
    <link rel="stylesheet" href="/assets/app.css">
    <link rel="alternate" href="https://example.com/not-an-asset.css">
    <link rel="preload" as="font" href="/assets/font.woff2">
  `,
    "/en",
  );
  assert.deepEqual(
    [...assets.javascript],
    ["/assets/entry.js", "/assets/classic.js", "/assets/shared.js"],
  );
  assert.deepEqual([...assets.stylesheet], ["/assets/app.css"]);
});

test("external, missing and escaping initial assets cannot silently bypass the budget", () => {
  const style = '<link rel="stylesheet" href="/assets/app.css">';
  for (const source of [
    "https://cdn.example.com/entry.js",
    "/outside.js",
    "/assets/%2e%2e/outside.js",
    "/assets/%2f..%2foutside.js",
  ]) {
    assert.throws(() =>
      initialAssets(`<script type="module" src="${source}"></script>${style}`, "/en"),
    );
  }
  assert.throws(() => initialAssets(style, "/en"), /no initial JavaScript/);
  assert.throws(
    () => initialAssets('<script type="module" src="/assets/main.js"></script>', "/en"),
    /no initial stylesheets/,
  );
});

test("the compressed per-page sum is measured from emitted bytes and enforced at its boundary", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-budget-"));
  t.after(() => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    assert.match(path.basename(root), /^registry-budget-/);
    fs.rmSync(root, { recursive: true, force: true });
  });
  fs.mkdirSync(path.join(root, "en"));
  fs.mkdirSync(path.join(root, "assets"));
  const entry = 'console.log("entry");';
  const shared = 'export const name = "shared";';
  const style = ":root { color: blue; }";
  fs.writeFileSync(
    path.join(root, "en/index.html"),
    '<script type="module" src="/assets/entry.js"></script><link rel="modulepreload" href="/assets/shared.js"><link rel="stylesheet" href="/assets/app.css">',
  );
  fs.writeFileSync(path.join(root, "assets/entry.js"), entry);
  fs.writeFileSync(path.join(root, "assets/shared.js"), shared);
  fs.writeFileSync(path.join(root, "assets/app.css"), style);
  // A large, unrelated lazy chunk must not inflate the initial page budget.
  fs.writeFileSync(path.join(root, "assets/lazy-language.js"), "ignored ".repeat(1000));
  const pages = measureBuild(root, ["/en"]);
  const javascript = gzipSync(entry).length + gzipSync(shared).length;
  const stylesheet = gzipSync(style).length;
  assert.equal(pages[0].javascript.gzipBytes, javascript);
  assert.equal(pages[0].stylesheet.gzipBytes, stylesheet);
  assert.equal(pages[0].javascript.files.length, 2);
  assert.doesNotThrow(() => enforceBudgets(pages, { javascript, stylesheet }));
  assert.throws(
    () => enforceBudgets(pages, { javascript: javascript - 1, stylesheet }),
    /Initial asset budget exceeded/,
  );
  assert.throws(
    () => enforceBudgets(pages, { javascript, stylesheet: stylesheet - 1 }),
    /Initial asset budget exceeded/,
  );
  assert.throws(
    () => enforceBudgets(pages, { javascript, stylesheet, scripts: 1 }),
    /JavaScript files: 2 > 1/,
  );
  fs.unlinkSync(path.join(root, "assets/shared.js"));
  assert.throws(() => measureBuild(root, ["/en"]), /ENOENT/);
});

test("the CLI rejects excessive aggregate transfer even when each asset fits", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-transfer-"));
  t.after(() => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    assert.match(path.basename(root), /^registry-transfer-/);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const directory = path.join(root, "dist/public");
  const assets = path.join(directory, "assets");
  fs.mkdirSync(assets, { recursive: true });
  for (const name of ["one", "two"]) {
    fs.writeFileSync(
      path.join(assets, name + ".js"),
      "/*" + randomBytes(160_000).toString("base64") + "*/",
    );
  }
  fs.writeFileSync(path.join(assets, "font.woff2"), "font");
  fs.writeFileSync(path.join(assets, "app.css"), "html{}");
  for (const route of [...budgetRoutes, "/ja/guide"]) {
    const target = path.join(directory, route);
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(
      path.join(target, "index.html"),
      '<link rel="modulepreload" href="/assets/one.js"><link rel="modulepreload" href="/assets/two.js"><link rel="stylesheet" href="/assets/app.css">',
    );
  }
  checkAssets(directory);
  assert.ok(measureBuild(directory).some((page) => page.route === "/ja/guide"));
  const script = fileURLToPath(new URL("./check-build-budget.mjs", import.meta.url));
  assert.throws(
    () => execFileSync(process.execPath, [script], { cwd: root, stdio: "pipe" }),
    /javascript: .*KiB gzip >/,
  );
  for (const [filename, size, error] of [
    ["legacy.woff", 10, /woff2/],
    ["chunk.mjs", 500001, /500 kB/],
    ["extra.woff2", 512 * 1024 + 1, /512 KiB/],
    ["chunk.css", 384 * 1024 + 1, /384 KiB/],
  ]) {
    const file = path.join(assets, filename);
    fs.writeFileSync(file, Buffer.alloc(size));
    assert.throws(() => checkAssets(directory), error);
    fs.unlinkSync(file);
  }
  for (const name of ["first.css", "second.css"])
    fs.writeFileSync(path.join(assets, name), Buffer.alloc(260 * 1024));
  assert.throws(() => checkAssets(directory), /total CSS/);
});
