import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { run } from "./consumer-command.mjs";
import { product } from "./consumer-product.mjs";
import { consumerVersions } from "./consumer-versions.mjs";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const outputDirectory = path.join(root, "public", "r");
const catalog = readJson(path.join(outputDirectory, "registry.json"));
const { values: options, positionals: requestedTargets } = parseArgs({
  allowPositionals: true,
  options: {
    item: { type: "string" },
    "registry-url": { type: "string" },
    integration: { type: "boolean", default: false },
  },
});
if (
  options.item &&
  !catalog.items.some(
    (item) =>
      item.name === options.item && item.type !== "registry:base" && item.type !== "registry:style",
  )
) {
  throw new Error(`Unknown installable item: ${options.item}`);
}
if (options.integration && options.item) {
  throw new Error("Integration verification selects its own installation scenarios.");
}
const targets = requestedTargets.length > 0 ? requestedTargets : ["next", "vite"];
const supportedTargets = new Set(["next", "vite"]);

for (const target of targets) {
  if (!supportedTargets.has(target)) throw new Error(`Unknown consumer target: ${target}`);
}

const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "registry-consumer-"));
let registryOrigin = options["registry-url"]?.replace(/\/$/, "") ?? "";
const server = http.createServer(serveRegistryFile);

try {
  if (!registryOrigin) {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Could not start registry server");
    registryOrigin = `http://127.0.0.1:${address.port}`;
  } else if (!["https:", "http:"].includes(new URL(registryOrigin).protocol)) {
    throw new Error("Registry URL must use HTTP or HTTPS");
  }

  for (const target of targets) {
    for (const scenario of options.integration ? ["readme", "existing"] : ["standard"]) {
      await verifyTarget(target, path.join(temporaryRoot, `${target}-${scenario}`), scenario);
    }
  }
} finally {
  const cleanupStarted = performance.now();
  console.log("Closing the registry server and removing the temporary consumer...");
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  await fs.promises.rm(temporaryRoot, { force: true, recursive: true, maxRetries: 3 });
  console.log(
    `Consumer cleanup completed in ${((performance.now() - cleanupStarted) / 1000).toFixed(1)}s.`,
  );
}

async function verifyTarget(target, fixtureDirectory, scenario) {
  fs.mkdirSync(fixtureDirectory, { recursive: true });
  if (target === "next") createNextFixture(fixtureDirectory);
  else createViteFixture(fixtureDirectory);

  const configPath = path.join(fixtureDirectory, "components.json");
  const settings = readJson(configPath);
  settings.registries[`@${catalog.name}`] = `${registryOrigin}/{name}.json`;
  writeJson(configPath, settings);
  if (scenario === "existing" || (scenario === "standard" && product.customAliases)) {
    const config = readJson(configPath);
    config.aliases = {
      components: "@/design-system",
      ui: "@/design-system/ui",
      lib: "@/shared",
      utils: "@/shared/utils",
      hooks: "@/shared/hooks",
    };
    writeJson(configPath, config);
  }

  console.log(`Installing ${target}/${scenario} fixture dependencies...`);
  await run(npmExecutable(), ["install", "--no-audit", "--no-fund"], fixtureDirectory);

  if (scenario === "readme") {
    fs.rmSync(configPath);
    await run(
      npmExecutable(),
      [
        "exec",
        "--yes",
        "--package=shadcn@latest",
        "--",
        "shadcn",
        "init",
        "--defaults",
        "--template",
        target,
        "--base",
        "base",
        "--no-monorepo",
        "--cwd",
        fixtureDirectory,
      ],
      fixtureDirectory,
    );
    assert.ok(fs.existsSync(configPath), "shadcn init must create components.json");
    // Test-only local endpoint override: use this checkout for the documented namespace commands.
    await run(
      npmExecutable(),
      [
        "exec",
        "--yes",
        "--package=shadcn@latest",
        "--",
        "shadcn",
        "registry",
        "add",
        `@${catalog.name}=${registryOrigin}/{name}.json`,
        "--cwd",
        fixtureDirectory,
      ],
      fixtureDirectory,
    );
  }

  const initialConfig = readJson(configPath);
  assert.equal(initialConfig.registries[`@${catalog.name}`], `${registryOrigin}/{name}.json`);
  const buttonPath = path.join(
    fixtureDirectory,
    product.ui(initialConfig.aliases).replace(/^@\//, "src/"),
    "button.tsx",
  );
  const initCreatedButton = scenario === "readme" && fs.existsSync(buttonPath);
  const cssPath = path.join(fixtureDirectory, initialConfig.tailwind.css);
  const sentinelPath = path.join(fixtureDirectory, "src", "consumer-owned.ts");
  const sentinel = 'export const consumerOwned = "keep this application code";\n';
  if (scenario === "existing") {
    writeFile(sentinelPath, sentinel);
    fs.appendFileSync(cssPath, "\n.consumer-sentinel { border-top: 7px solid currentColor; }\n");
  }

  const baseItem = catalog.items.find((item) => item.type === "registry:base");

  const add = async (...names) => {
    const args = [
      "add",
      "--yes",
      ...(scenario === "standard" ? ["--overwrite"] : []),
      "--cwd",
      fixtureDirectory,
      ...names.map((name) =>
        scenario === "readme" || product.customAliases ? `@${catalog.name}/${name}` : itemUrl(name),
      ),
    ];
    if (scenario === "readme") {
      await run(
        npmExecutable(),
        ["exec", "--yes", "--package=shadcn@latest", "--", "shadcn", ...args],
        fixtureDirectory,
        {},
        // Only accept the default Button created by init in this fresh fixture.
        names.includes(baseItem?.name) && product.initUtils
          ? { file: "utils.ts", answer: "y" }
          : initCreatedButton && names.includes("button")
            ? { file: "button.tsx", answer: "y" }
            : undefined,
      );
    } else {
      await run(
        process.execPath,
        [fileURLToPath(import.meta.resolve("shadcn")), ...args],
        root,
        {},
        scenario === "existing" && names.includes("data-table")
          ? { file: "button.tsx", answer: "n" }
          : undefined,
      );
    }
  };
  if (baseItem) {
    await add(baseItem.name);
    assert.ok(
      fs.readFileSync(cssPath, "utf8").includes(product.baseToken),
      "Expected base theme tokens",
    );
    if (scenario !== "readme") await add(product.theme);
  }
  let customizedButton;
  if (scenario === "existing") {
    fs.appendFileSync(cssPath, "\n" + product.customCss + "\n");
    assert.deepEqual(
      readJson(configPath).aliases,
      initialConfig.aliases,
      "base installation reset custom aliases",
    );
    const cssBeforeButton = fs.readFileSync(cssPath, "utf8");
    await add("button");
    assert.equal(
      fs.readFileSync(cssPath, "utf8"),
      cssBeforeButton,
      "Button changed the selected theme",
    );
    fs.appendFileSync(
      buttonPath,
      "\n// Application-owned customization; later installs must retain this file.\n",
    );
    customizedButton = fs.readFileSync(buttonPath, "utf8");
  }
  const cssBeforeItems = fs.readFileSync(cssPath, "utf8");

  const installableItems = catalog.items.filter((item) => {
    if (item.name === baseItem?.name || item.type === "registry:style") return false;
    if (scenario === "readme") return item.name === "button";
    if (options.item) return item.name === options.item;
    if (target === "vite" && isPage(item)) return false;
    if (scenario !== "existing") return true;
    return (
      [
        "button",
        "input",
        "data-table",
        "navigation-menu",
        "dialog",
        "drawer",
        "sheet",
        "popover",
        "pagination",
        "checkbox",
        "select",
        "tabs",
        "combobox",
        "dropdown-menu",
        "menubar",
        "context-menu",
        "input-otp",
        "carousel",
        "slider",
      ].includes(item.name) ||
      (target === "next" && ["input-group", "calendar", "badge"].includes(item.name)) ||
      /^chart-|^template-|-template$/.test(item.name)
    );
  });
  if (installableItems.length === 0) throw new Error(`No selected items support ${target}`);
  await add(...installableItems.map((item) => item.name));

  if (!baseItem)
    assert.equal(
      fs.readFileSync(cssPath, "utf8"),
      cssBeforeItems,
      "Standalone components must preserve host CSS",
    );
  if (scenario === "existing") {
    assert.equal(
      fs.readFileSync(cssPath, "utf8"),
      cssBeforeItems,
      "adding recipes or templates changed the selected theme or custom CSS",
    );
    assert.equal(fs.readFileSync(sentinelPath, "utf8"), sentinel, "consumer-owned source changed");
    assert.equal(
      fs.readFileSync(buttonPath, "utf8"),
      customizedButton,
      "a dependency installation overwrote a customized component",
    );
    assert.deepEqual(readJson(configPath).aliases, initialConfig.aliases);
    for (const item of installableItems) {
      for (const file of item.files ?? []) {
        if (file.type === "registry:page") continue;
        const targetPath = file.target
          ? file.target.replace(
              /^@(components|ui|lib|hooks)\//,
              (_, alias) => `${initialConfig.aliases[alias].replace(/^@\//, "src/")}/`,
            )
          : `${initialConfig.aliases.ui.replace(/^@\//, "src/")}/${path.basename(file.path)}`;
        assert.ok(
          fs.existsSync(path.join(fixtureDirectory, targetPath)),
          `missing custom-alias target: ${targetPath}`,
        );
      }
    }
    assert.ok(
      !fs.existsSync(path.join(fixtureDirectory, "src/components")),
      "installation leaked into the default components path",
    );
  }

  if (scenario === "standard") {
    createBundleEntry(target, fixtureDirectory, initialConfig.aliases);
  } else {
    writeBrowserEntry(
      target,
      fixtureDirectory,
      readJson(configPath).aliases,
      scenario,
      installableItems,
    );
  }
  if (target === "next") {
    product.serverPages?.(fixtureDirectory, readJson(configPath).aliases, installableItems);
  }
  console.log(`Building the fresh ${target}/${scenario} consumer...`);
  await run(npmExecutable(), ["run", "build"], fixtureDirectory, { NEXT_TELEMETRY_DISABLED: "1" });
  if (scenario !== "standard") {
    const { verifyInstalledBrowser } = await import("./verify-installed-browser.mjs");
    await verifyInstalledBrowser({ target, directory: fixtureDirectory, scenario, root });
  }
  console.log(`Fresh ${target}/${scenario} consumer passed: ${options.item ?? "selected items"}.`);
}

function isPage(item) {
  return item.files?.some((file) => file.type === "registry:page");
}
function writeBrowserEntry(target, directory, aliases, scenario, items) {
  const entry = target === "next" ? ["app", "page.tsx"] : ["App.tsx"];
  const existing = scenario === "existing";
  const sample = product.fixture({ directory, aliases, existing, items, writeFile, root });
  const ui = product.ui(aliases);
  if (existing) {
    const fixture = (name) =>
      fs
        .readFileSync(path.join(root, "scripts/fixtures", name + ".tsx"), "utf8")
        .replaceAll("@/components/ui", ui);
    const records = product.records(aliases);
    if (records === "@/records")
      writeFile(path.join(directory, "src/records.tsx"), fixture("records"));
    writeFile(
      path.join(directory, "src/consumer-controls.tsx"),
      fixture("consumer-controls")
        .replace('import Activity from "@/activity";', product.activity(aliases))
        .replace('"@/records"', JSON.stringify(records)),
    );
  }
  const source = [
    '"use client";',
    ...(existing ? ['import ConsumerControls from "@/consumer-controls";'] : []),
    'import { Button } from "' + ui + '/button";',
    ...(existing
      ? [
          'import { Dialog,DialogTrigger,DialogContent,DialogDescription,DialogTitle } from "' +
            ui +
            '/dialog";',
        ]
      : []),
    sample.imports,
    'export default function Page(){return <main className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-8 p-6">',
    '<h1 className="text-2xl font-heading">Installed consumer</h1>',
    sample.start ?? "",
    "<Button>Click me</Button>",
    '<p className="consumer-sentinel">Existing application styles</p>',
    ...(existing
      ? [
          "<Dialog><DialogTrigger render={<Button/>}>Review settings</DialogTrigger><DialogContent><DialogTitle>Settings</DialogTitle><DialogDescription>Check the installed controls.</DialogDescription><Button>Save</Button></DialogContent></Dialog>",
          sample.content,
          "<ConsumerControls/>",
        ]
      : []),
    sample.end ?? "",
    "</main>;}",
  ].join("\n");
  writeFile(path.join(directory, "src", ...entry), source + "\n");
}
function createNextFixture(directory) {
  writeJson(path.join(directory, "package.json"), {
    name: "registry-next-consumer",
    private: true,
    scripts: { build: "next build" },
    dependencies: {
      next: consumerVersions.next,
      react: consumerVersions.react,
      "react-dom": consumerVersions["react-dom"],
    },
    devDependencies: {
      "@tailwindcss/postcss": consumerVersions.tailwindcss,
      "@types/node": consumerVersions["@types/node"],
      "@types/react": consumerVersions["@types/react"],
      "@types/react-dom": consumerVersions["@types/react-dom"],
      tailwindcss: consumerVersions.tailwindcss,
      typescript: consumerVersions.typescript,
    },
  });
  const config = componentsConfig(true);
  config.tailwind.css = "src/app/globals.css";
  writeJson(path.join(directory, "components.json"), config);
  writeJson(path.join(directory, "tsconfig.json"), {
    compilerOptions: {
      target: "ES2017",
      lib: ["dom", "dom.iterable", "esnext"],
      allowJs: true,
      skipLibCheck: true,
      strict: true,
      noEmit: true,
      esModuleInterop: true,
      module: "esnext",
      moduleResolution: "bundler",
      resolveJsonModule: true,
      isolatedModules: true,
      jsx: "react-jsx",
      incremental: true,
      plugins: [{ name: "next" }],
      paths: { "@/*": ["./src/*"] },
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
    exclude: ["node_modules"],
  });
  writeFile(path.join(directory, "next-env.d.ts"), '/// <reference types="next" />\n');
  writeFile(path.join(directory, "next.config.mjs"), "export default {};\n");
  writeFile(
    path.join(directory, "postcss.config.mjs"),
    'export default { plugins: { "@tailwindcss/postcss": {} } };\n',
  );
  writeFile(path.join(directory, "src", "app", "globals.css"), '@import "tailwindcss";\n');
  writeFile(
    path.join(directory, "src", "app", "hydration-ready.tsx"),
    '"use client";\nimport { useEffect } from "react";\nexport default function HydrationReady() { useEffect(() => { document.documentElement.dataset.consumerHydrated = "true"; }, []); return null; }\n',
  );
  writeFile(
    path.join(directory, "src", "app", "layout.tsx"),
    'import "./globals.css";\nimport HydrationReady from "./hydration-ready";\nexport const metadata = { title: "Registry installation verification" };\nexport default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}<HydrationReady /></body></html>; }\n',
  );
  writeFile(
    path.join(directory, "src", "app", "page.tsx"),
    "export default function Page() { return <main>Registry consumer</main>; }\n",
  );
}

function createViteFixture(directory) {
  writeJson(path.join(directory, "package.json"), {
    name: "registry-vite-consumer",
    private: true,
    type: "module",
    scripts: { build: "tsc --noEmit && vite build" },
    dependencies: {
      react: consumerVersions.react,
      "react-dom": consumerVersions["react-dom"],
    },
    devDependencies: {
      "@tailwindcss/vite": consumerVersions["@tailwindcss/vite"],
      "@types/react": consumerVersions["@types/react"],
      "@types/react-dom": consumerVersions["@types/react-dom"],
      "@vitejs/plugin-react": consumerVersions["@vitejs/plugin-react"],
      tailwindcss: consumerVersions.tailwindcss,
      typescript: consumerVersions.typescript,
      vite: consumerVersions.vite,
    },
  });
  writeJson(path.join(directory, "components.json"), componentsConfig(false));
  writeJson(path.join(directory, "tsconfig.json"), {
    compilerOptions: {
      target: "ES2022",
      useDefineForClassFields: true,
      lib: ["ES2022", "DOM", "DOM.Iterable"],
      allowJs: false,
      skipLibCheck: true,
      esModuleInterop: true,
      allowSyntheticDefaultImports: true,
      strict: true,
      forceConsistentCasingInFileNames: true,
      module: "ESNext",
      moduleResolution: "Bundler",
      resolveJsonModule: true,
      isolatedModules: true,
      noEmit: true,
      jsx: "react-jsx",
      types: ["vite/client"],
      paths: { "@/*": ["./src/*"] },
    },
    include: ["src"],
  });
  writeFile(
    path.join(directory, "index.html"),
    '<!doctype html><html lang="en"><head><title>Registry installation verification</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n',
  );
  writeFile(
    path.join(directory, "vite.config.ts"),
    'import path from "node:path";\nimport tailwindcss from "@tailwindcss/vite";\nimport react from "@vitejs/plugin-react";\nimport { defineConfig } from "vite";\nexport default defineConfig({ plugins: [react(), tailwindcss()], resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } } });\n',
  );
  writeFile(path.join(directory, "src", "index.css"), '@import "tailwindcss";\n');
  writeFile(
    path.join(directory, "src", "main.tsx"),
    'import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport App from "./App";\nimport "./index.css";\ncreateRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);\n',
  );
  writeFile(
    path.join(directory, "src", "App.tsx"),
    "export default function App() { return <main>Registry consumer</main>; }\n",
  );
}

function createBundleEntry(target, directory, aliases) {
  const componentFiles = [aliases.components, aliases.lib, aliases.hooks]
    .flatMap((alias) => collectFiles(path.join(directory, alias.replace(/^@\//, "src/"))))
    .filter((file) => /\.[cm]?[jt]sx?$/.test(file) && !file.endsWith(".d.ts"));
  if (componentFiles.length === 0)
    throw new Error("The consumer did not install any component modules");
  const imports = componentFiles
    .sort()
    .map((file, i) => {
      const modulePath = path
        .relative(path.join(directory, "src"), file)
        .replaceAll("\\", "/")
        .replace(/\.[cm]?[jt]sx?$/, "");
      return `import * as item${i} from "@/${modulePath}";`;
    })
    .join("\n");
  const entry = target === "next" ? "app/page.tsx" : "App.tsx";
  // Consume the exports so production builds cannot tree-shake the entire fixture.
  const modules = componentFiles.map((_, i) => "item" + i).join(", ");
  writeFile(
    path.join(directory, "src", entry),
    [
      '"use client";',
      imports,
      "const modules=[" + modules + "];",
      "export default function Page() { return <main>{modules.map(m=>Object.keys(m).join(',')).join(' ')}</main>; }",
    ].join("\n"),
  );
}

function collectFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? collectFiles(entryPath) : [entryPath];
  });
}

function componentsConfig(rsc) {
  return {
    $schema: "https://ui.shadcn.com/schema.json",
    style: product.style,
    rsc,
    tsx: true,
    tailwind: {
      config: "",
      css: "src/index.css",
      baseColor: "neutral",
      cssVariables: true,
      prefix: "",
    },
    iconLibrary: "lucide",
    aliases: {
      components: "@/components",
      utils: "@/lib/utils",
      ui: "@/components/ui",
      lib: "@/lib",
      hooks: "@/hooks",
    },
    registries: {},
  };
}

function serveRegistryFile(request, response) {
  const pathname = new URL(request.url ?? "/", registryOrigin || "http://127.0.0.1").pathname;
  const filePath = path.resolve(outputDirectory, pathname.replace(/^\/+/, ""));
  if (
    !filePath.startsWith(`${path.resolve(outputDirectory)}${path.sep}`) ||
    !fs.existsSync(filePath) ||
    !fs.statSync(filePath).isFile()
  ) {
    response.writeHead(404, { "content-type": "application/json" });
    response.end('{"message":"Registry item not found"}');
    return;
  }
  const content = fs
    .readFileSync(filePath, "utf8")
    .replaceAll(`${catalog.homepage}/r/`, `${registryOrigin}/`);
  response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
  response.end(content);
}

function itemUrl(name) {
  return `${registryOrigin}/${name}.json`;
}
function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}
function writeJson(filePath, value) {
  writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}
function writeFile(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}
function npmExecutable() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}
