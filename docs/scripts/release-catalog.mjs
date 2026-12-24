import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const root = fileURLToPath(new URL("../../", import.meta.url));
export const dist = path.join(root, "docs/dist/public");
export const read = (file) => fs.readFileSync(file, "utf8");
export const site = JSON.parse(read(path.join(root, ".github/verification.json")));
export const index = JSON.parse(read(path.join(root, "registry/public/r/registry.json")));
export function documentFor(item) {
  const kind = /^template-|-template$/.test(item.name)
    ? "template"
    : item.name.startsWith("chart-")
      ? "chart"
      : "component";
  const slug =
    site.aliases[item.name] ??
    (kind === "template" ? item.name.replace(/^template-|-template$/g, "") : item.name);
  const route = site[kind].replace("{slug}", slug).replace("{name}", item.name);
  return { kind, route, name: item.name, title: item.title };
}
export const entries = index.items
  .filter(
    (item) =>
      ["registry:ui", "registry:block"].includes(item.type) || item.name.startsWith("chart-"),
  )
  .map(documentFor);
export const html = (route) => read(path.join(dist, route, "index.html"));
export const localItem = (name) =>
  JSON.parse(read(path.join(root, "registry/public/r", name + ".json")));
const escape = RegExp.escape;
export const installPattern = (name) =>
  new RegExp(
    "(?:^|\\s)(?:@" +
      escape(index.name) +
      "/" +
      escape(name) +
      "|" +
      escape(index.homepage) +
      "/r/" +
      escape(name) +
      "\\.json)(?=\\s|$)",
  );
