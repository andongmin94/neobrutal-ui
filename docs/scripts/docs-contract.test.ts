import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import colors from "../src/data/colors";
import {
  COMPONENT_DIRECTORY_LINKS,
  COMPOSITION_RECIPE_SLUGS,
  getComponentInstallMode,
} from "../src/data/component-directory";
import descriptions from "../src/data/component-descriptions.json";
import { Installation } from "../src/site/components/installation";
import {
  createCustomizedTheme,
  defaultThemeSettings,
  serializeThemeCss,
  serializeThemeVariables,
  themeCss,
} from "../src/data/theme-styles";
import { searchResultText } from "../src/site/lib/search-result";

test("search labels read table cells without repeating Markdown syntax or column headers", () => {
  assert.equal(
    searchResultText({
      type: "root",
      children: [
        {
          type: "element",
          tagName: "table",
          properties: {},
          children: [
            {
              type: "element",
              tagName: "thead",
              properties: {},
              children: [
                {
                  type: "element",
                  tagName: "tr",
                  properties: {},
                  children: ["Prop / part", "Purpose", "Default"].map((value) => ({
                    type: "element",
                    tagName: "th",
                    properties: {},
                    children: [{ type: "text", value }],
                  })),
                },
              ],
            },
            {
              type: "element",
              tagName: "tbody",
              properties: {},
              children: [
                {
                  type: "element",
                  tagName: "tr",
                  properties: {},
                  children: [
                    "ResizablePanelGroup.orientation",
                    "Split direction",
                    "horizontal",
                  ].flatMap((value) => [
                    { type: "text" as const, value: "\n" },
                    {
                      type: "element" as const,
                      tagName: "td",
                      properties: {},
                      children: [{ type: "text" as const, value }],
                    },
                  ]),
                },
              ],
            },
          ],
        },
      ],
    }),
    "ResizablePanelGroup.orientation · Split direction · horizontal",
  );
});

test("search labels preserve code punctuation and inline text boundaries", () => {
  assert.equal(
    searchResultText({
      type: "root",
      children: [
        {
          type: "element",
          tagName: "p",
          properties: {},
          children: [
            { type: "text", value: "Read " },
            {
              type: "element",
              tagName: "code",
              properties: {},
              children: [{ type: "text", value: 'React.ComponentProps<"button">' }],
            },
            { type: "text", value: " and " },
            {
              type: "element",
              tagName: "a",
              properties: { href: "/docs/input" },
              children: [{ type: "text", value: "snake_case[0]" }],
            },
            { type: "element", tagName: "br", properties: {}, children: [] },
            { type: "text", value: "without losing symbols." },
          ],
        },
        { type: "comment", value: "Not visible text" },
      ],
    }),
    'Read React.ComponentProps<"button"> and snake_case[0] without losing symbols.',
  );
});

const compositionRecipes = new Set<string>(COMPOSITION_RECIPE_SLUGS);

type CatalogItem = {
  name: string;
  title: string;
  type: string;
  description: string;
  categories?: string[];
  dependencies?: string[];
  registryDependencies?: string[];
  files: { path: string }[];
};

function readCatalog() {
  return JSON.parse(fs.readFileSync("../registry/registry.json", "utf8")) as {
    items: CatalogItem[];
  };
}

function getDocumentedSlugs() {
  return COMPONENT_DIRECTORY_LINKS.map(({ href }) => href.split("/").pop()!);
}

test("all palette exports match the installable registry contract", () => {
  for (const color of colors) {
    const item = JSON.parse(
      fs.readFileSync(`../registry/public/r/theme-${color.name}.json`, "utf8"),
    );
    assert.deepEqual(createCustomizedTheme(color), item.cssVars);
    assert.deepEqual(themeCss, item.css);
    const css = serializeThemeCss(color);
    for (const section of Object.values(item.cssVars) as Record<string, string>[]) {
      for (const [key, value] of Object.entries(section))
        assert.ok(css.includes(`--${key}: ${value};`), `${color.name}: missing ${key}`);
    }
  }
});

test("customization changes the same light/dark variables without dropping tokens", () => {
  const settings = {
    ...defaultThemeSettings,
    radius: 12,
    shadowX: -2,
    shadowY: 6,
    baseWeight: 600,
    headingWeight: 900,
  };
  const vars = createCustomizedTheme(colors[0], settings);
  assert.equal(vars.light.radius, "12px");
  assert.equal(vars.dark.radius, "12px");
  assert.equal(vars.dark["box-shadow-x"], "-2px");
  assert.equal(vars.light["base-font-weight"], "600");
  assert.ok(
    vars.theme["color-primary"] && vars.theme["color-sidebar"] && vars.theme["color-destructive"],
  );
});

test("managed registry sources are byte-identical after synchronization", () => {
  const sharedFiles = [
    ["src/data/theme.ts", "../registry/src/data/theme.ts"],
    ["src/data/theme-styles.ts", "../registry/src/data/theme-styles.ts"],
    ["src/data/colors.ts", "../registry/src/data/colors.ts"],
    ["src/lib/blog-posts.ts", "../registry/src/lib/blog-posts.ts"],
    ["src/lib/link-hub-data.ts", "../registry/src/lib/link-hub-data.ts"],
    ["src/lib/utils.ts", "../registry/src/lib/utils.ts"],
    ["src/hooks/use-mobile.ts", "../registry/src/hooks/use-mobile.ts"],
    ["src/hooks/use-form-reset.ts", "../registry/src/hooks/use-form-reset.ts"],
  ] as const;

  for (const [docsPath, registryPath] of sharedFiles)
    assert.equal(fs.readFileSync(docsPath, "utf8"), fs.readFileSync(registryPath, "utf8"));

  const manifest = JSON.parse(fs.readFileSync(".registry-sync-manifest.json", "utf8")) as {
    version: number;
    ui: string[];
  };
  assert.equal(manifest.version, 1);
  for (const relativePath of manifest.ui)
    assert.equal(
      fs.readFileSync(`src/components/ui/${relativePath}`, "utf8"),
      fs.readFileSync(`../registry/src/components/ui/${relativePath}`, "utf8"),
      relativePath,
    );

  for (const fileName of fs
    .readdirSync("src/components/templates")
    .filter((name) => name.endsWith("-template.tsx")))
    assert.equal(
      fs.readFileSync(`src/components/templates/${fileName}`, "utf8"),
      fs.readFileSync(`../registry/src/blocks/templates/${fileName}`, "utf8"),
      fileName,
    );
});

test("the deployed registry landing page is generated from one source", () => {
  assert.equal(
    fs.readFileSync("../registry/public/index.html", "utf8"),
    fs.readFileSync("../registry/index.html", "utf8"),
  );
});

test("component directory covers the registry UI and recipes exactly once", () => {
  const catalog = readCatalog();
  const registrySlugs = catalog.items
    .filter((item) => item.type === "registry:ui" || item.categories?.includes("recipe") === true)
    .map((item) => item.name);
  const documentedSlugs = getDocumentedSlugs();
  const expectedSlugs = [...registrySlugs, ...compositionRecipes].sort();
  const expectedRecipeSlugs = new Set([
    ...catalog.items
      .filter((item) => item.categories?.includes("recipe") === true)
      .map((item) => item.name),
    ...compositionRecipes,
  ]);

  assert.equal(new Set(documentedSlugs).size, documentedSlugs.length, "duplicate directory slug");
  assert.deepEqual([...documentedSlugs].sort(), expectedSlugs);

  for (const slug of documentedSlugs) {
    assert.equal(
      getComponentInstallMode(slug),
      expectedRecipeSlugs.has(slug) ? "Recipe" : "Component",
      `${slug}: install mode drift`,
    );
  }

  for (const item of catalog.items.filter((candidate) => registrySlugs.includes(candidate.name)))
    assert.equal(
      (descriptions as Record<string, string>)[item.name],
      item.description,
      `${item.name}: description drift`,
    );
});

test("every directory card has a purpose-specific description", () => {
  for (const slug of getDocumentedSlugs())
    assert.ok((descriptions as Record<string, string>)[slug]?.length > 15, slug);
});

test("markdown typography never uses bare descendant element selectors", () => {
  const css = fs.readFileSync("src/site/styles/content.css", "utf8");
  assert.doesNotMatch(css, /\.docs-content\s+(?:h[1-6]|p|a|ol|ul|li|strong)\b/);
});

test("the docs stylesheet uses the same imports and default theme as installed components", () => {
  const normalize = (value: string) =>
    value.replace(/#[0-9a-fA-F]{3,8}\b/g, (hex) => hex.toLowerCase()).replace(/\s+/g, "");
  assert.equal(
    normalize(fs.readFileSync("src/styling/theme.css", "utf8")),
    normalize(serializeThemeVariables()),
  );
  const globals = fs.readFileSync("src/styling/globals.css", "utf8");
  for (const rule of Object.keys(themeCss).filter((key) => key.startsWith("@import ")))
    assert.ok(globals.includes(`${rule};`), `docs stylesheet is missing ${rule}`);
});

test("every component document has complete usage, API, accessibility and installation guidance", () => {
  const catalog = readCatalog();
  for (const slug of getDocumentedSlugs()) {
    const source = fs.readFileSync(`content/docs/${slug}.mdx`, "utf8");
    for (const heading of ["Installation", "Usage", "API reference", "Accessibility"])
      assert.ok(source.includes(`## ${heading}\n`), `${slug}: missing ${heading}`);
    const item = catalog.items.find((entry) => entry.name === slug);
    const installationMatch = source.match(/<Installation\b([^>]*)>([\s\S]*?)<\/Installation>/);
    const installation = installationMatch?.[2];
    if (!item) {
      assert.ok(compositionRecipes.has(slug));
      assert.ok(!installation, `${slug}: composition must not advertise a nonexistent endpoint`);
      continue;
    }
    assert.ok(installation, `${slug}: manual installation missing`);
    assert.equal(
      installationMatch?.[1].match(/component="([^"]+)"/)?.[1],
      slug,
      `${slug}: installation uses a different registry item`,
    );
    for (const file of item.files)
      assert.ok(
        installation.includes(`./${file.path}`),
        `${slug}: missing manual file ${file.path}`,
      );
    assert.doesNotMatch(
      installation,
      /\bnpm install\b/,
      `${slug}: manual package commands must use the generated registry dependencies`,
    );
    const rendered = renderToStaticMarkup(createElement(Installation, { component: slug }));
    if (item.dependencies?.length) {
      assert.ok(
        rendered.includes(`<code>npm install ${item.dependencies.join(" ")}</code>`),
        `${slug}: rendered manual package command differs from the registry`,
      );
    } else {
      assert.doesNotMatch(rendered, /\bnpm install\b/, `${slug}: unexpected package command`);
    }
    for (const dependency of item.registryDependencies ?? []) {
      const dependencySlug = new URL(dependency).pathname
        .split("/")
        .pop()!
        .replace(/\.json$/, "");
      assert.ok(
        installation.includes(`](/docs/${dependencySlug})`),
        `${slug}: missing manual installation link for registry dependency ${dependencySlug}`,
      );
    }
  }
});

test("documentation includes and internal content links resolve", () => {
  const files = fs
    .readdirSync("content", { recursive: true })
    .filter((entry): entry is string => typeof entry === "string" && entry.endsWith(".mdx"));
  const routes = new Set([
    "/",
    ...files.map(
      (name) =>
        `/${name
          .replaceAll("\\", "/")
          .replace(/\.mdx$/, "")
          .replace(/\/index$/, "")}`,
    ),
  ]);
  for (const file of files) {
    const source = fs.readFileSync(`content/${file}`, "utf8");
    for (const include of source.matchAll(/<include\b[^>]*>\s*([^<]+?)\s*<\/include>/g))
      assert.ok(fs.existsSync(include[1].trim()), `${file}: missing include ${include[1]}`);
    const prose = source.replace(/```[\s\S]*?```/g, "").replace(/`[^`]*`/g, "");
    for (const match of prose.matchAll(/\]\((\/[^)\s]+)\)|(?:href|to)="(\/[^"\s]+)"/g)) {
      const destination = (match[1] ?? match[2]).split(/[?#]/)[0].replace(/\/$/, "") || "/";
      assert.ok(
        routes.has(destination) || fs.existsSync(`public${destination}`),
        `${file}: broken internal link ${destination}`,
      );
    }
  }
});

test("all component Usage examples compile against the installed component types", async () => {
  const { readDocsExamples, verifyDocsExamples } = await import("./verify-docs-examples");
  const examples = readDocsExamples("usage");
  assert.deepEqual(
    [...new Set(examples.map(({ slug }) => slug))].sort(),
    getDocumentedSlugs().sort(),
  );
  assert.equal(verifyDocsExamples(examples), examples.length);
});
