import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { cloneElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ChartContainer,
  ChartLegendContent,
  ChartTooltipContent,
  formatChartShare,
} from "../src/components/ui/chart";
import ChartRevenueTarget from "../src/components/ui/chart-revenue-target";
import ChartSignupConversion from "../src/components/ui/chart-signup-conversion";
import ChartServiceLatency from "../src/components/ui/chart-service-latency";
import ChartDeliveryCapacity from "../src/components/ui/chart-delivery-capacity";
import ChartBuildDuration from "../src/components/ui/chart-build-duration";
import ChartWorkAllocation from "../src/components/ui/chart-work-allocation";
import ChartInstallDiagnostics from "../src/components/ui/chart-install-diagnostics";
import { charts } from "../src/data/charts";

const recipeNames = [
  "chart-revenue-target",
  "chart-signup-conversion",
  "chart-service-latency",
  "chart-release-activity",
  "chart-delivery-capacity",
  "chart-build-duration",
  "chart-work-allocation",
  "chart-install-diagnostics",
];

test("custom chart rows drive summaries and empty arrays never fall back to samples", () => {
  function check(chart: React.ReactElement<{ data?: readonly unknown[] }>, summary: string) {
    const html = renderToStaticMarkup(chart);
    assert.ok(html.includes(summary), summary);
    assert.doesNotMatch(html, /NaN|Infinity/);
    const empty = renderToStaticMarkup(cloneElement(chart, { data: [] }));
    assert.match(empty, /<p role="status">No .* data\.<\/p>/);
    assert.doesNotMatch(empty, /<table/);
  }
  check(
    <ChartRevenueTarget
      data={[
        { week: "W1", revenue: 8600, target: 9000 },
        { week: "W2", revenue: 9500, target: 9100 },
      ]}
    />,
    "$18,100",
  );
  check(
    <ChartSignupConversion
      data={[
        { stage: "Started", people: 240 },
        { stage: "Verified", people: 186 },
      ]}
    />,
    "77.5%",
  );
  check(
    <ChartServiceLatency
      data={[
        { day: "Mon", p50: 90, p95: 250 },
        { day: "Tue", p50: 105, p95: 370 },
      ]}
      budgetMs={220}
    />,
    "Daily p95 exceeded budget on Mon, Tue.",
  );
  check(
    <ChartDeliveryCapacity
      data={[
        { sprint: "A", planned: 80, delivered: 72 },
        { sprint: "B", planned: 70, delivered: 91 },
      ]}
    />,
    "1 of 2 sprints met or exceeded plan",
  );
  check(
    <ChartBuildDuration
      data={[
        { build: "v1", cold: 344, warm: 140 },
        { build: "v2", cold: 203, warm: 92 },
      ]}
      budgetSeconds={180}
    />,
    "2 of 2 cold runs exceeded budget",
  );
  check(
    <ChartWorkAllocation
      data={[
        { work: "Design", hours: 12 },
        { work: "Build", hours: 28 },
      ]}
    />,
    "12 of 40 planned hours",
  );
  check(
    <ChartInstallDiagnostics
      data={[
        { stage: "Fetch", durationMs: 710 },
        { stage: "Compile", durationMs: 1820 },
      ]}
    />,
    "Compile takes 1820 ms of 2530 ms.",
  );
});

test("chart shares distinguish zero progress from an undefined ratio", () => {
  assert.equal(formatChartShare(0, 0), "—");
  assert.equal(formatChartShare(3, 0), "—");
  assert.equal(formatChartShare(0, 5), "0.0%");
  assert.equal(formatChartShare(1, 3), "33.3%");
  assert.equal(formatChartShare(5, 4), "125.0%");
});

test("tooltips include zero measurements and omit missing measurements", () => {
  const payload = [
    { graphicalItemId: "missing", dataKey: "missing", name: "Missing", value: undefined },
    { graphicalItemId: "zero", dataKey: "zero", name: "Recorded", value: 0 },
  ];
  const html = renderToStaticMarkup(
    <ChartContainer config={{}}>
      <ChartTooltipContent active payload={payload} />
    </ChartContainer>,
  );
  assert.doesNotMatch(html, /Missing/);
  assert.match(html, /Recorded/);
  assert.match(html, />0<\/span>/);
});

test("chart containers preserve native IDs and isolate colors for IDs that normalize alike", () => {
  const cases = [
    { id: "revenue:q1", color: "red" },
    { id: "revenue-q1", color: "blue" },
  ];
  const html = renderToStaticMarkup(
    <>
      {cases.map(({ id, color }) => (
        <ChartContainer key={id} id={id} config={{ total: { color } }}>
          <div />
        </ChartContainer>
      ))}
    </>,
  );
  const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((match) => match[1]);
  assert.equal(styles.length, cases.length);
  const scopes = cases.map(({ id, color }, index) => {
    const container = html.match(new RegExp(`<div\\b[^>]*\\bid="${id}"[^>]*>`))?.[0];
    assert.ok(container, `${id}: native ID is preserved`);
    const scope = container.match(/\bdata-chart="([^"]+)"/)?.[1];
    assert.ok(scope, `${id}: chart has a CSS scope`);
    assert.ok(styles[index].includes(`[data-chart="${scope}"]`));
    assert.ok(styles[index].includes(`--color-total: ${color};`));
    return scope;
  });
  assert.equal(new Set(scopes).size, cases.length, "each chart has an independent CSS scope");
});

test("tooltip formatters can calculate each series share from the complete payload", () => {
  const row = { month: "January", desktop: 30, mobile: 70 };
  const payload = [
    {
      graphicalItemId: "desktop",
      dataKey: "desktop",
      name: "Desktop",
      value: row.desktop,
      payload: row,
    },
    {
      graphicalItemId: "mobile",
      dataKey: "mobile",
      name: "Mobile",
      value: row.mobile,
      payload: row,
    },
  ] satisfies NonNullable<ComponentProps<typeof ChartTooltipContent>["payload"]>;
  let calls = 0;
  const html = renderToStaticMarkup(
    <ChartContainer config={{}}>
      <ChartTooltipContent
        active
        payload={payload}
        formatter={(value, name, item, index, entries) => {
          assert.equal(entries, payload);
          assert.equal(item, payload[index]);
          calls += 1;
          const total = entries.reduce(
            (sum, entry) => sum + (typeof entry.value === "number" ? entry.value : 0),
            0,
          );
          return <span>{`${name}: ${(Number(value) / total) * 100}%`}</span>;
        }}
      />
    </ChartContainer>,
  );
  assert.equal(calls, 2);
  assert.match(html, /Desktop: 30%/);
  assert.match(html, /Mobile: 70%/);
});

test("tooltip formatters preserve zero and empty series names", () => {
  const payload = [
    { graphicalItemId: "zero", dataKey: "zero", name: 0, value: 12 },
    { graphicalItemId: "empty", dataKey: "empty", name: "", value: 7 },
  ] satisfies NonNullable<ComponentProps<typeof ChartTooltipContent>["payload"]>;
  const names: Array<string | number> = [];
  const html = renderToStaticMarkup(
    <ChartContainer config={{}}>
      <ChartTooltipContent
        active
        payload={payload}
        formatter={(value, name, item, index, entries) => {
          assert.ok(name !== undefined);
          names.push(name);
          assert.equal(entries, payload);
          assert.equal(item, payload[index]);
          return <span>{`Formatted ${item.dataKey}: $${value}`}</span>;
        }}
      />
    </ChartContainer>,
  );
  assert.deepEqual(names, [0, ""]);
  assert.match(html, /Formatted zero: \$12/);
  assert.match(html, /Formatted empty: \$7/);
});

test("tooltip formatter indices match the complete payload when a series is hidden", () => {
  const payload = [
    { graphicalItemId: "hidden", dataKey: "hidden", name: "Hidden", value: 5, type: "none" },
    { graphicalItemId: "revenue", dataKey: "revenue", name: "Revenue", value: 12 },
  ] satisfies NonNullable<ComponentProps<typeof ChartTooltipContent>["payload"]>;
  const indices: number[] = [];
  const html = renderToStaticMarkup(
    <ChartContainer config={{}}>
      <ChartTooltipContent
        active
        payload={payload}
        formatter={(value, name, item, index, entries) => {
          indices.push(index);
          assert.equal(entries, payload);
          assert.equal(item, entries[index]);
          return <span>{`${name}: $${value}`}</span>;
        }}
      />
    </ChartContainer>,
  );
  assert.deepEqual(indices, [1]);
  assert.match(html, /Revenue: \$12/);
  assert.doesNotMatch(html, /Hidden: \$5/);
});

test("tooltip formatter tuples use the styled indicator, name, and value layout", () => {
  const payload = [
    { graphicalItemId: "hidden", dataKey: "hidden", name: "Hidden", value: 5, type: "none" },
    { graphicalItemId: "revenue", dataKey: "revenue", name: "Revenue", value: 1234, color: "blue" },
  ] satisfies NonNullable<ComponentProps<typeof ChartTooltipContent>["payload"]>;
  const indices: number[] = [];
  const html = renderToStaticMarkup(
    <ChartContainer config={{ revenue: { label: "Configured revenue" } }}>
      <ChartTooltipContent
        active
        hideLabel
        payload={payload}
        formatter={(value, name, item, index, entries) => {
          indices.push(index);
          assert.equal(value, 1234);
          assert.equal(name, "Revenue");
          assert.equal(item, payload[index]);
          assert.equal(entries, payload);
          return [<strong key="value">$1,234</strong>, <em key="name">Net revenue</em>];
        }}
      />
    </ChartContainer>,
  );
  assert.deepEqual(indices, [1]);
  assert.match(html, /style="--color-bg:blue;--color-border:blue"/);
  assert.match(html, /<span class="text-foreground"><em>Net revenue<\/em><\/span>/);
  assert.match(
    html,
    /<span class="font-mono font-medium text-foreground tabular-nums"><strong>\$1,234<\/strong><\/span>/,
  );
  assert.doesNotMatch(html, /Configured revenue|Hidden|\$1,234Net revenue/);
});

test("tooltip tuples preserve array values and explicit zero, empty, or null parts", () => {
  const payload = [
    { graphicalItemId: "range", dataKey: "range", name: 0, value: [100, 200] },
    { graphicalItemId: "empty", dataKey: "empty", name: "", value: 7 },
    { graphicalItemId: "missing", dataKey: "missing", name: "Missing", value: 8 },
  ] satisfies NonNullable<ComponentProps<typeof ChartTooltipContent>["payload"]>;
  const names: Array<string | number> = [];
  const html = renderToStaticMarkup(
    <ChartContainer
      config={{ range: { label: "Configured range" }, empty: { label: "Configured empty" } }}
    >
      <ChartTooltipContent
        active
        hideLabel
        hideIndicator
        payload={payload}
        formatter={(value, name, _item, index) => {
          assert.ok(name !== undefined);
          names.push(name);
          if (index === 0) {
            assert.deepEqual(value, [100, 200]);
            return [[<b key="low">$100</b>, "–", <b key="high">$200</b>], 0];
          }
          return index === 1 ? [0, ""] : [null, "Unavailable"];
        }}
      />
    </ChartContainer>,
  );
  assert.deepEqual(names, [0, "", "Missing"]);
  assert.match(html, /<span class="text-foreground">0<\/span>/);
  assert.match(html, /<span class="text-foreground"><\/span>/);
  assert.match(
    html,
    /<span class="font-mono font-medium text-foreground tabular-nums"><b>\$100<\/b>–<b>\$200<\/b><\/span>/,
  );
  assert.match(html, /<span class="font-mono font-medium text-foreground tabular-nums">0<\/span>/);
  assert.match(html, /<span class="text-foreground">Unavailable<\/span>/);
  assert.equal(
    (html.match(/class="font-mono font-medium text-foreground tabular-nums"/g) ?? []).length,
    2,
  );
  assert.doesNotMatch(html, /Configured range|Configured empty|>7<|>8</);
});

test("null tooltip formatter results omit their rows while JSX remains complete row content", () => {
  const payload = [
    { graphicalItemId: "null", dataKey: "null", name: "Null row", value: 5 },
    { graphicalItemId: "undefined", dataKey: "undefined", name: "Undefined row", value: 7 },
    { graphicalItemId: "custom", dataKey: "custom", name: "Custom row", value: 9, color: "purple" },
  ] satisfies NonNullable<ComponentProps<typeof ChartTooltipContent>["payload"]>;
  const html = renderToStaticMarkup(
    <ChartContainer config={{ custom: { label: "Configured custom" } }}>
      <ChartTooltipContent
        active
        hideLabel
        payload={payload}
        formatter={(_value, _name, _item, index) => {
          if (index === 0) return null;
          if (index === 1) return undefined;
          return <mark>Complete custom row</mark>;
        }}
      />
    </ChartContainer>,
  );
  assert.match(html, /<mark>Complete custom row<\/mark>/);
  assert.equal((html.match(/class="flex w-full flex-wrap\b/g) ?? []).length, 1);
  assert.doesNotMatch(html, /Null row|Undefined row|Configured custom|--color-bg:purple/);
});

test("chart content keeps explicit HTML attributes separate from injected Recharts props", () => {
  const tooltipProps = {
    active: true,
    payload: [{ graphicalItemId: "visits", dataKey: "visits", name: "Visits", value: 120 }],
    coordinate: { x: 20, y: 30 },
    activeIndex: "0",
    contentStyle: { color: "purple" },
    wrapperStyle: { opacity: 0.5 },
    viewBox: { x: 0, y: 0, width: 320, height: 200 },
    allowEscapeViewBox: { x: false, y: false },
    isAnimationActive: false,
  };
  const legendProps = {
    payload: [{ dataKey: "visits", value: "Visits", color: "blue" }],
    layout: "horizontal",
    iconSize: 14,
    wrapperStyle: { color: "purple" },
    chartWidth: 320,
    chartHeight: 200,
  };
  const content = [
    cloneElement(
      <ChartTooltipContent
        className="tooltip-appearance"
        htmlProps={{
          id: "consumer-tooltip",
          role: "status",
          "aria-label": "Visits breakdown",
          "data-content": "tooltip",
          title: "Inspect visits",
          className: "tooltip-html",
          style: { letterSpacing: "1px" },
        }}
      />,
      tooltipProps,
    ),
    cloneElement(
      <ChartLegendContent
        className="legend-appearance"
        htmlProps={{
          id: "consumer-legend",
          role: "list",
          "aria-label": "Chart series",
          "data-content": "legend",
          title: "Inspect series",
          className: "legend-html",
          style: { letterSpacing: "1px" },
        }}
      />,
      legendProps,
    ),
  ];

  for (const [index, part] of content.entries()) {
    const html = renderToStaticMarkup(<ChartContainer config={{}}>{part}</ChartContainer>);
    const name = index === 0 ? "tooltip" : "legend";
    const tag = html.match(new RegExp(`<div\\b[^>]*id="consumer-${name}"[^>]*>`))?.[0];
    assert.ok(tag);
    assert.match(tag, index === 0 ? /role="status"/ : /role="list"/);
    assert.match(tag, index === 0 ? /aria-label="Visits breakdown"/ : /aria-label="Chart series"/);
    assert.match(tag, index === 0 ? /title="Inspect visits"/ : /title="Inspect series"/);
    assert.match(tag, /style="letter-spacing:1px"/);
    assert.ok(tag.includes(`data-content="${name}"`));
    assert.ok(tag.includes(`${name}-appearance`));
    assert.ok(tag.includes(`${name}-html`));
    assert.doesNotMatch(
      tag,
      /\b(?:payload|coordinate|activeIndex|contentStyle|wrapperStyle|viewBox|allowEscapeViewBox|isAnimationActive|layout|iconSize|chartWidth|chartHeight)=/i,
    );
  }
});

test("tooltip announcements follow the Recharts accessibility layer and explicit HTML overrides", () => {
  const payload = [{ graphicalItemId: "visits", dataKey: "visits", name: "Visits", value: 120 }];
  for (const accessibilityLayer of [false, true]) {
    const html = renderToStaticMarkup(
      <ChartContainer config={{}}>
        <ChartTooltipContent
          active
          payload={payload}
          accessibilityLayer={accessibilityLayer}
          htmlProps={{ id: "announcement" }}
        />
      </ChartContainer>,
    );
    const tag = html.match(/<div\b[^>]*id="announcement"[^>]*>/)?.[0];
    assert.ok(tag);
    if (accessibilityLayer) {
      assert.match(tag, /role="status"/);
      assert.match(tag, /aria-live="assertive"/);
    } else {
      assert.doesNotMatch(tag, /\brole=|aria-live=/);
    }
  }

  const html = renderToStaticMarkup(
    <ChartContainer config={{}}>
      <ChartTooltipContent
        active
        payload={payload}
        accessibilityLayer
        htmlProps={{ id: "custom-announcement", role: "tooltip", "aria-live": "polite" }}
      />
    </ChartContainer>,
  );
  const tag = html.match(/<div\b[^>]*id="custom-announcement"[^>]*>/)?.[0];
  assert.ok(tag);
  assert.match(tag, /role="tooltip"/);
  assert.match(tag, /aria-live="polite"/);
});

test("tooltip headers preserve numeric axis labels including zero", () => {
  const payload = [{ graphicalItemId: "visits", dataKey: "visits", name: "Visits", value: 120 }];
  for (const label of [0, 7, "7"]) {
    const html = renderToStaticMarkup(
      <ChartContainer config={{ visits: { label: "Visits" } }}>
        <ChartTooltipContent active payload={payload} label={label} />
      </ChartContainer>,
    );
    assert.match(html, new RegExp(`<div class="font-medium">${label}</div>`));
  }
  let formattedLabel: unknown;
  renderToStaticMarkup(
    <ChartContainer config={{ visits: { label: "Visits" } }}>
      <ChartTooltipContent
        active
        payload={payload}
        label={0}
        labelFormatter={(label) => {
          formattedLabel = label;
          return `Sample ${label}`;
        }}
      />
    </ChartContainer>,
  );
  assert.equal(formattedLabel, 0);
});

test("tooltip rows use series config keys and hide configured icons on request", () => {
  const payload = [
    { graphicalItemId: "visits", dataKey: "visits", name: "Native name", value: 120 },
  ] satisfies NonNullable<ComponentProps<typeof ChartTooltipContent>["payload"]>;
  const config = {
    visits: { label: "Configured visits", icon: () => <span data-series-icon="">Marker</span> },
  };
  for (const hideIndicator of [false, true]) {
    const html = renderToStaticMarkup(
      <ChartContainer config={config}>
        <ChartTooltipContent
          active
          payload={payload}
          label="January"
          hideIndicator={hideIndicator}
        />
      </ChartContainer>,
    );
    assert.match(html, /Configured visits/);
    assert.doesNotMatch(html, /Native name/);
    assert.equal(html.includes("data-series-icon"), !hideIndicator);
  }
});

test("single-series custom tooltip rows preserve their heading", () => {
  const payload = [{ graphicalItemId: "visits", dataKey: "visits", value: 120, name: "Visits" }];
  for (const indicator of ["dot", "line", "dashed"] as const) {
    for (const hideLabel of [false, true]) {
      const html = renderToStaticMarkup(
        <ChartContainer config={{ visits: { label: "Visits" } }}>
          <ChartTooltipContent
            active
            payload={payload}
            label="January"
            indicator={indicator}
            hideLabel={hideLabel}
            formatter={() => <strong>120 visits</strong>}
          />
        </ChartContainer>,
      );
      assert.match(html, /<strong>120 visits<\/strong>/);
      assert.equal(html.includes("January"), !hideLabel);
    }
  }
});

test("legends use native series names unless an explicit config label is supplied", () => {
  const payload = [{ dataKey: "visits", value: "Visits", color: "blue" }];
  for (const [label, expected] of [
    [undefined, "Visits"],
    [0, "0"],
    [<strong key="configured">Configured label</strong>, "<strong>Configured label</strong>"],
  ] as const) {
    const html = renderToStaticMarkup(
      <ChartContainer config={{ visits: { color: "blue", label } }}>
        <ChartLegendContent payload={payload} />
      </ChartContainer>,
    );
    if (label === 0) assert.match(html, /<\/div>0<\/div>/);
    else assert.ok(html.includes(expected));
    if (label !== undefined) assert.ok(!html.includes("Visits"));
  }
});

test("all analytical recipes share one source across registry, gallery, and docs", () => {
  assert.deepEqual(charts.map((chart) => chart.registryName).sort(), [...recipeNames].sort());
  assert.ok(!fs.existsSync("src/examples/ui/chart"), "obsolete chart implementations remain");
  assert.deepEqual(
    fs.readdirSync("public/chart-source").sort(),
    recipeNames.map((name) => `${name}.json`).sort(),
  );

  for (const chart of charts) {
    const name = chart.registryName;
    const source = fs.readFileSync(`../registry/src/components/ui/${name}.tsx`, "utf8");
    const item = JSON.parse(fs.readFileSync(`public/r/${name}.json`, "utf8"));
    const payload = JSON.parse(fs.readFileSync(`public/chart-source/${name}.json`, "utf8"));
    assert.ok(payload.code === source, `${name}: source payload differs from the recipe`);
    assert.equal(typeof payload.highlightedCode, "string");
    const prefix = payload.highlightedCode.slice(0, 400);
    assert.ok(/<code\b/.test(payload.highlightedCode), `${name}: missing code element: ${prefix}`);
    assert.ok(
      /--shiki-dark:/.test(payload.highlightedCode),
      `${name}: missing dark syntax variables: ${prefix}`,
    );
    assert.ok(!("code" in chart), "gallery metadata must not embed source text");
    assert.equal(fs.readFileSync(`src/components/ui/${name}.tsx`, "utf8"), source);
    assert.equal(item.type, "registry:component");
    assert.equal(item.files.length, 1);
    assert.equal(item.files[0].content, source);
    assert.equal(item.files[0].type, "registry:ui");
    assert.equal(item.files[0].target, undefined);
    assert.ok(item.categories.includes("recipe"));
    assert.ok(item.dependencies.some((dependency: string) => dependency.startsWith("recharts@")));
    for (const dependency of ["chart", "card"]) {
      assert.ok(
        item.registryDependencies.some((url: string) => url.endsWith(`/r/${dependency}.json`)),
      );
    }
    assert.ok(
      !item.registryDependencies.some((url: string) => url.endsWith("/r/neobrutal-ui.json")),
    );
    assert.equal(typeof chart.component, "function");
    assert.match(source, /<table\b/);
    assert.match(source, /<caption\b/);
    assert.match(source, /<output\b/);
    assert.match(source, /isAnimationActive=\{false\}/);
  }
});
