import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  dist,
  entries,
  html,
  index,
  installPattern,
  localItem,
  read,
  root,
  site,
} from "./release-catalog.mjs";

const pages = new Map(
  [site.home, ...entries.map((e) => e.route)].map((route) => [route, html(route)]),
);
const links = (source) =>
  Array.from(
    source.matchAll(/<(?:link|script)\b[^>]*?(?:href|src)="(\/[^"]+\.(?:js|css))"/g),
    (m) => m[1],
  );
const commands = (source) =>
  Array.from(source.matchAll(/<code\b[^>]*>([\s\S]*?)<\/code>/g), (m) =>
    m[1].replace(/<[^>]+>/g, ""),
  ).filter((c) => /shadcn(?:@latest)? add /.test(c) || c.startsWith("@" + index.name + "/"));
test("the deployed build identifies the exact checkout", () => {
  const commit =
    process.env.GITHUB_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  assert.match(commit, /^[a-f0-9]{40}$/);
  assert.equal(JSON.parse(read(join(dist, "build-info.json"))).commit, commit);
});
test("the public index and each served document match the registry output", () => {
  for (const item of [{ name: "registry" }, ...index.items]) {
    assert.deepEqual(
      JSON.parse(read(join(dist, "r", item.name + ".json"))),
      item.name === "registry" ? index : localItem(item.name),
      item.name,
    );
  }
});
test("every UI item and block has a documentation route", () => {
  assert.equal(new Set(entries.map((e) => e.name)).size, entries.length);
  for (const item of index.items.filter(
    (e) => e.type === "registry:ui" || e.type === "registry:block",
  )) {
    assert.ok(
      entries.some((e) => e.name === item.name && pages.get(e.route)),
      item.name,
    );
  }
  for (const kind of ["component", "chart", "template"])
    assert.ok(
      entries.some((e) => e.kind === kind),
      kind,
    );
});
test("install target matching rejects partial names", () => {
  assert.ok(installPattern("button").test("@" + index.name + "/button"));
  assert.ok(installPattern("button").test(index.homepage + "/r/button.json"));
  for (const ref of [
    "button-group.json",
    "button.json.bak",
    "button.js",
    "button",
    "button.json?stale=1",
  ]) {
    assert.ok(
      !installPattern("button").test("npx shadcn@latest add " + index.homepage + "/r/" + ref),
      ref,
    );
  }
  assert.ok(!installPattern("button").test("https://wrong.invalid/r/button.json"));
  assert.ok(!installPattern("button").test("@" + index.name + "/button.extra"));
  assert.ok(!installPattern("chart").test("@" + index.name + "/chart-revenue"));
});
test("production commands reference the documented item and public registry", () => {
  for (const { name, kind, route } of entries) {
    const code = commands(pages.get(route));
    // Client-rendered template commands are checked after hydration by Playwright.
    if (!code.length && kind === "template" && site.clientTemplates) continue;
    assert.ok(
      code.some((command) => installPattern(name).test(command)),
      route + " missing " + name,
    );
    for (const command of code) {
      assert.doesNotMatch(command, /localhost|127\.0\.0\.1|0\.0\.0\.0/);
      for (const url of command.match(/https?:\/\/[^\s"']+/g) ?? [])
        assert.equal(new URL(url).origin, index.homepage);
    }
  }
});
test("metadata describes each English route with one canonical URL", () => {
  for (const [route, source] of pages) {
    assert.match(source, /<html [^>]*lang="en"/, route);
    assert.match(source, /<title>[^<]+<\/title>/, route);
    assert.match(source, /<meta name="description" content="[^"]+"/, route);
    assert.deepEqual(
      [...source.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]),
      [index.homepage + route],
      route,
    );
  }
});
test("the rendered pages reference nonempty production scripts and styles", () => {
  const seen = new Set();
  for (const [route, source] of pages) {
    const assets = links(source);
    for (const type of [".js", ".css"])
      assert.ok(
        assets.some((asset) => asset.endsWith(type)),
        route + " " + type,
      );
    for (const asset of assets)
      if (!seen.has(asset)) {
        const file = statSync(join(dist, asset));
        assert.ok(file.isFile() && file.size > 0, asset);
        seen.add(asset);
      }
  }
});
test("local documentation links have a built destination", () => {
  const routes = new Set();
  for (const source of pages.values())
    for (const [, href] of source.matchAll(/<a\b[^>]*?\bhref="(\/[^"]*)"/g)) {
      const url = new URL(href, index.homepage);
      if (url.origin === index.homepage) routes.add(decodeURIComponent(url.pathname));
    }
  assert.ok(routes.size > 0);
  for (const route of routes) {
    const file = join(dist, route);
    const stat = statSync(file);
    assert.ok(
      stat.isDirectory() ? statSync(join(file, "index.html")).isFile() : stat.isFile(),
      route,
    );
  }
});
