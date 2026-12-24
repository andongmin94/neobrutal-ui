import { expect, test } from "@playwright/test";
import { entries, index, site, dist, read } from "../release-catalog.mjs";
import { join } from "node:path";

const route = entries.find((item) => item.name === "dialog").route;
test("Cloudflare sends security headers and excludes only workers.dev from indexing", async ({
  request,
}) => {
  const name = new URL(index.homepage).hostname.split(".")[0];
  for (const host of [
    new URL(index.homepage).hostname,
    name + ".andongmin94.workers.dev",
    "preview-" + name + ".andongmin94.workers.dev",
  ]) {
    const res = await request.get(route, { headers: { Host: host } });
    expect(res.status()).toBe(200);
    expect(res.headers()).toMatchObject({
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-frame-options": "SAMEORIGIN",
      "content-security-policy": "base-uri 'self'; object-src 'none'; frame-ancestors 'self'",
    });
    expect(res.headers()["x-robots-tag"]).toBe(
      host.endsWith(".workers.dev") ? "noindex" : undefined,
    );
    expect(await res.text()).toContain(
      '<link rel="canonical" href="' + index.homepage + route + '"',
    );
  }
});
test("Cloudflare serves the build marker, real 404s, redirects and immutable assets", async ({
  request,
}) => {
  const marker = await request.get("/build-info.json");
  expect(marker.status()).toBe(200);
  expect(await marker.json()).toEqual(JSON.parse(read(join(dist, "build-info.json"))));
  for (const path of ["/missing-cloudflare-route", "/r/missing.json"]) {
    const missing = await request.get(path);
    expect(missing.status()).toBe(404);
    expect(missing.headers()["content-type"]).toContain("text/html");
  }
  const redirect = await request.get(route + "/", { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(new URL(redirect.headers().location, index.homepage).pathname).toBe(route);
  const html = await (await request.get(site.home)).text();
  for (const ext of ["js", "css"]) {
    const asset = [...html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].find((m) =>
      m[1].endsWith("." + ext),
    )?.[1];
    expect(asset, ext).toBeTruthy();
    const res = await request.get(asset);
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
  }
});
