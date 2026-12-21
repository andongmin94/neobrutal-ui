import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const { generated: generatedPaths } = JSON.parse(
  fs.readFileSync(path.join(root, ".github/verification.json"), "utf8"),
);
const mirror = "docs/dist/public/r";
for (const relative of generatedPaths) {
  const absolute = path.resolve(root, relative);
  assert.ok(
    absolute.startsWith(path.resolve(root) + path.sep) && /^(docs|registry)\//.test(relative),
  );
  execFileSync("git", ["check-ignore", "-q", "--", relative], { cwd: root });
}

// Only disposable build outputs are removed. Refuse to touch tracked source files.
const tracked = execFileSync("git", ["ls-files", "--", ...generatedPaths], {
  cwd: root,
  encoding: "utf8",
});
assert.equal(tracked.trim(), "", "Generated outputs must not contain tracked source files.");

function snapshot() {
  const hashes = {};

  function visit(relativePath) {
    const absolutePath = path.join(root, relativePath);
    const entry = fs.lstatSync(absolutePath);
    if (entry.isDirectory()) {
      for (const name of fs.readdirSync(absolutePath).sort()) {
        visit(`${relativePath}/${name}`);
      }
    } else {
      assert.ok(entry.isFile(), `${relativePath}: expected a regular generated file`);
      hashes[relativePath] = createHash("sha256")
        .update(fs.readFileSync(absolutePath))
        .digest("hex");
    }
  }

  for (const relativePath of [...generatedPaths, mirror]) visit(relativePath);
  assert.ok(Object.keys(hashes).length > 0, "Generated output is empty.");
  const registry = Object.entries(hashes)
    .filter(([name]) => name.startsWith("registry/public/r/"))
    .map(([name, hash]) => [name.slice("registry/public/r/".length), hash]);
  assert.ok(registry.length > 0, "Empty registry");
  for (const prefix of [mirror, ...generatedPaths.filter((name) => name === "docs/public/r")]) {
    const docs = Object.entries(hashes)
      .filter(([name]) => name.startsWith(prefix + "/"))
      .map(([name, hash]) => [name.slice(prefix.length + 1), hash]);
    assert.deepEqual(docs, registry, prefix + " must publish byte-identical registry files.");
  }
  return hashes;
}

const before = snapshot();
for (const relativePath of generatedPaths) {
  fs.rmSync(path.join(root, relativePath), { recursive: true, force: true });
}
console.log("Rebuilding all registry outputs and docs mirrors from clean directories...");
execSync("npm run build && npm run sync:docs --if-present", {
  cwd: path.join(root, "registry"),
  stdio: "inherit",
});
assert.deepEqual(snapshot(), before, "A clean rebuild changed the generated file set or bytes.");
console.log(`Verified reproducible output for ${Object.keys(before).length} generated files.`);
