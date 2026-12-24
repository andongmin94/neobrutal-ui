import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { test } from "node:test";
import { join } from "node:path";
import { dist } from "./release-catalog.mjs";

test("production fonts are WOFF2 files up to 512 KiB each", () => {
  const root = join(dist, "assets");
  const fonts = readdirSync(root, { recursive: true }).filter((f) =>
    /\.(woff2?|otf|ttf|eot)$/i.test(f),
  );
  assert.ok(fonts.length > 0, "missing production fonts");
  for (const font of fonts) {
    assert.match(font, /\.woff2$/i);
    const size = statSync(join(root, font)).size;
    assert.ok(size > 0 && size <= 512 * 1024, font + " is " + size + " bytes");
  }
});
