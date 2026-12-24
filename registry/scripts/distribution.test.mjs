import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assertItemContent } from "./item-content.mjs";
import { registryItemSchema, registrySchema } from "shadcn/schema";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n");
const entry = JSON.parse(read("directory-entry.json"));
const directory = "public/r";
const index = JSON.parse(read(directory + "/registry.json"));
const byName = new Map(index.items.map((item) => [item.name, item]));
const documents = new Map(
  index.items.map(({ name }) => [name, JSON.parse(read(directory + "/" + name + ".json"))]),
);

test("the directory entry, source index and public inventory agree", () => {
  registrySchema.parse(index);
  assert.equal(entry.name, "@" + index.name);
  assert.equal(entry.homepage, index.homepage);
  assert.equal(entry.url, index.homepage + "/r/{name}.json");
  assert.equal(new URL(entry.homepage).protocol, "https:");
  assert.ok(byName.size > 0);
  assert.equal(byName.size, index.items.length, "duplicate item names");
  assert.deepEqual(index, JSON.parse(read("registry.json")));
  assert.deepEqual(
    readdirSync(join(root, directory)).sort(),
    ["registry", ...byName.keys()].map((name) => name + ".json").sort(),
  );
});

function dependencies(item) {
  return (item.registryDependencies ?? []).flatMap((reference) => {
    // Unqualified names refer to built-in shadcn dependencies.
    if (reference === "utils" && !byName.has(reference)) return [];
    if (reference.startsWith(entry.name + "/")) return [reference.slice(entry.name.length + 1)];
    if (byName.has(reference)) return [reference];
    const url = new URL(reference);
    assert.equal(url.origin, entry.homepage, reference);
    const match = /^\/r\/([\w-]+)\.json$/.exec(url.pathname);
    assert.ok(match && !url.search && !url.hash, reference);
    return [match[1]];
  });
}

function checkGraph(graph) {
  const complete = new Set();
  const active = new Set();
  function visit(name) {
    if (complete.has(name)) return;
    assert.ok(graph.has(name), "Missing registry dependency: " + name);
    assert.ok(!active.has(name), "Dependency cycle: " + [...active, name].join(" -> "));
    active.add(name);
    for (const dependency of graph.get(name)) visit(dependency);
    active.delete(name);
    complete.add(name);
  }
  for (const name of graph.keys()) visit(name);
}
test("dependency closures resolve without cycles", () => {
  checkGraph(new Map([...documents].map(([name, item]) => [name, dependencies(item)])));
});
test("missing and circular dependencies fail validation", () => {
  assert.throws(() => checkGraph(new Map([["a", ["b"]]])), /Missing registry/);
  assert.throws(
    () =>
      checkGraph(
        new Map([
          ["a", ["b"]],
          ["b", ["a"]],
        ]),
      ),
    /cycle/,
  );
});

const owned = new Set();
for (const [name, item] of documents) {
  const meta = byName.get(name);
  for (const file of item.files ?? []) owned.add(file.path);
  test(name + ": installable schema, dependency and source fidelity", () => {
    registryItemSchema.parse(item);
    assertItemContent(item, meta, read);
    assert.ok(meta.title?.trim() && meta.description?.trim(), name);
    if (["registry:style", "registry:base"].includes(item.type)) {
      assert.ok(Object.keys(item.cssVars ?? {}).length, name);
    } else {
      assert.ok(item.files?.length, "Empty installable item: " + name);
    }
    const targets = new Set();
    for (const file of item.files ?? []) {
      const target = file.target ?? file.path;
      assert.ok(!targets.has(target), "duplicate target: " + target);
      targets.add(target);
      assert.ok(resolve(root, file.path).startsWith(resolve(root) + sep));
      assert.ok(file.content?.trim(), file.path);
      assert.ok(!meta.files.find((f) => f.path === file.path).content, "source leaked into index");
    }
  });
}
test("every maintained component or block has an owning item", () => {
  for (const relative of readdirSync(join(root, "src/components"), { recursive: true })) {
    if (/\.(?:tsx?|css)$/.test(relative)) {
      const source = "src/components/" + relative.replaceAll("\\", "/");
      assert.ok(owned.has(source), "Not installed by any registry item: " + source);
    }
  }
});

test("reject unexpected installation effects and changed targets", () => {
  const meta = byName.get("button");
  const item = documents.get("button");
  for (const patch of [
    { css: { ".example": { color: "red" } } },
    { cssVars: { light: { accent: "red" } } },
    { envVars: { EXAMPLE: "true" } },
    { files: item.files.map((file) => ({ ...file, target: "@ui/unexpected.tsx" })) },
  ])
    assert.throws(() => assertItemContent({ ...item, ...patch }, meta, read));
});
