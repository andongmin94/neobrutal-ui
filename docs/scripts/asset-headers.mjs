import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dist, html, read, root, site } from "./release-catalog.mjs";

// A wildcard also makes a missing chunk's 404 immutable during a deployment.
// Cloudflare accepts 100 header rules. Keep the entry assets first, then the
// largest downloads. Other assets keep the platform's normal ETag revalidation.
const base = read(join(root, "docs/public/_headers")).trimEnd();
const available = 100 - base.split("\n").filter((line) => /^[^\s#]/.test(line)).length;
const home = html(site.home);
const assets = readdirSync(join(dist, "assets"))
  .filter((file) => /^[\w.-]+-[\w-]{8}\.(?:js|css|woff2)$/.test(file))
  .map((file) => ({
    file,
    initial: home.includes("/assets/" + file),
    size: statSync(join(dist, "assets", file)).size,
  }))
  .sort((a, b) => Number(b.initial) - Number(a.initial) || b.size - a.size);
if (assets.filter((asset) => asset.initial).length > available)
  throw new Error("Entry assets exceed the Cloudflare header rule limit");

const rules = assets
  .slice(0, available)
  .map(({ file }) => `/assets/${file}\n  Cache-Control: public, max-age=31536000, immutable`);
writeFileSync(join(dist, "_headers"), [base, ...rules].join("\n\n") + "\n");
