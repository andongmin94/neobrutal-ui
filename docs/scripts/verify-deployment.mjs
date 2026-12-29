import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const { home: route } = JSON.parse(
  readFileSync(new URL("../../.github/verification.json", import.meta.url), "utf8"),
);
function pageAssets(html, origin) {
  const scripts = new Set();
  const styles = new Set();
  // Read emitted tags only; never execute scripts or follow links embedded in script bodies.
  const tags = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .matchAll(
      /<script\b((?:[^"'<>]|"[^"]*"|'[^']*')*)>[\s\S]*?<\/script\s*>|<link\b((?:[^"'<>]|"[^"]*"|'[^']*')*)>/gi,
    );
  for (const tag of tags) {
    const attributes = new Map();
    for (const attribute of (tag[1] ?? tag[2]).matchAll(
      /([^\s"'=<>`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
    )) {
      attributes.set(
        attribute[1].toLowerCase(),
        attribute[2] ?? attribute[3] ?? attribute[4] ?? "",
      );
    }
    const moduleScript =
      tag[1] !== undefined && attributes.get("type")?.trim().toLowerCase() === "module";
    const rel =
      tag[2] === undefined ? [] : (attributes.get("rel")?.toLowerCase().split(/\s+/) ?? []);
    const stylesheet = rel.includes("stylesheet");
    if (!moduleScript && !rel.includes("modulepreload") && !stylesheet) continue;
    const reference = attributes.get(moduleScript ? "src" : "href");
    if (!reference) continue;
    const url = new URL(reference, `${origin}${route}`);
    if (
      url.origin === origin &&
      url.pathname.startsWith("/assets/") &&
      url.pathname.endsWith(stylesheet ? ".css" : ".js")
    ) {
      url.hash = "";
      (stylesheet ? styles : scripts).add(url.href);
    }
  }
  assert.ok(
    scripts.size > 0,
    route + " has no same-origin /assets/ module scripts or modulepreloads",
  );
  assert.ok(styles.size > 0, route + " has no same-origin /assets/ stylesheets");
  return [...scripts, ...styles];
}

export async function probeDeployment(origin, expectedCommit, signal) {
  const request = (url, options = {}) =>
    fetch(url, {
      ...options,
      redirect: "error",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15_000)])
        : AbortSignal.timeout(15_000),
    });
  const marker = await request(`${origin}/build-info.json`, { cache: "no-store" });
  assert.equal(marker.status, 200, "deployment marker must return 200");
  assert.match(marker.headers.get("content-type") ?? "", /^application\/json(?:\s*;|$)/i);
  const deployed = await marker.json();
  assert.equal(
    deployed.commit,
    expectedCommit,
    `production reports ${deployed.commit ?? "no commit"}`,
  );

  const home = await request(`${origin}${route}`);
  assert.equal(home.status, 200, route + " must return 200");
  assert.match(home.headers.get("content-type") ?? "", /^text\/html(?:\s*;|$)/i);
  const assets = pageAssets(await home.text(), origin);
  for (let offset = 0; offset < assets.length; offset += 4) {
    // Settle the whole batch before retrying so outstanding requests never overlap polls.
    const results = await Promise.allSettled(
      assets.slice(offset, offset + 4).map(async (url) => {
        // Check the browser's GET path. A successful HEAD can still precede a 404 for the module.
        const response = await request(url);
        const body = await response.arrayBuffer();
        assert.equal(response.status, 200, `${url} must return 200`);
        const css = new URL(url).pathname.endsWith(".css");
        assert.match(
          response.headers.get("content-type") ?? "",
          css ? /^text\/css(?:\s*;|$)/i : /^(?:text|application)\/javascript(?:\s*;|$)/i,
          `${url} must return ${css ? "CSS" : "JavaScript"}`,
        );
        assert.ok(body.byteLength > 0, `${url} returned an empty asset`);
      }),
    );
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const expectedCommit = process.env.EXPECTED_COMMIT?.toLowerCase();
  const origin = new URL(process.env.DOCS_TEST_URL ?? "https://neobrutal-ui.andongmin.com").origin;
  assert.match(expectedCommit ?? "", /^[\da-f]{40}$/, "EXPECTED_COMMIT must be a full Git SHA");
  // Cloudflare queues the three sites when their main branches update together.
  const waitMs = 10 * 60_000;
  const deadline = Date.now() + waitMs;
  const signal = AbortSignal.timeout(waitMs);
  let lastFailure = "deployment marker not checked";
  while (Date.now() < deadline) {
    try {
      await probeDeployment(origin, expectedCommit, signal);
      console.log(
        `Production documentation matches commit ${expectedCommit} and its home modules are available.`,
      );
      process.exit(0);
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error);
    }
    console.log(`Waiting for deployment: ${lastFailure}`);
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await new Promise((resolve) => setTimeout(resolve, Math.min(5_000, remaining)));
  }
  throw new Error(`Timed out waiting for ${expectedCommit}: ${lastFailure}`);
}
