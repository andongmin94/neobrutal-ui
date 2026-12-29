"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartSelect,
  ChartTooltip,
  ChartTooltipContent,
  formatChartShare,
  type ChartConfig,
} from "@/components/ui/chart";

const traces = {
  Local: [120, 840, 210, 90],
  CI: [181, 1480, 240, 109],
};
const millis = new Intl.NumberFormat("en-US", { useGrouping: false, maximumFractionDigits: 6 });
const seconds = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
});
const labels = ["Resolve", "Download", "Transform", "Write"];

export type InstallDiagnosticsPoint = { stage: string; durationMs: number };

export default function ChartInstallDiagnostics({
  data: supplied,
}: {
  data?: readonly InstallDiagnosticsPoint[];
}) {
  const [profile, setProfile] = useState<keyof typeof traces>("Local");
  const [unit, setUnit] = useState("ms");
  const stages = (
    supplied ?? labels.map((stage, index) => ({ stage, durationMs: traces[profile][index] }))
  )
    .filter((row) => Number.isFinite(row.durationMs) && row.durationMs >= 0)
    .map((row, index) => ({ ...row, key: `step${index}` }));
  if (!stages.length) return <p role="status">No installation data.</p>;
  // Keep caller-supplied labels out of SVG attributes and CSS identifiers.
  const config: ChartConfig = Object.fromEntries(
    stages.map(({ key, stage }, index) => [
      key,
      { label: stage, color: `var(--chart-${(index % 5) + 1})` },
    ]),
  );
  const total = stages.reduce((sum, row) => sum + row.durationMs, 0);
  const largest = stages.reduce((best, row) => (row.durationMs > best.durationMs ? row : best));
  const formatDuration = (milliseconds: number) =>
    unit === "ms"
      ? `${millis.format(milliseconds)} ms`
      : `${seconds.format(milliseconds / 1000)} s`;
  const data = [
    {
      profile: supplied ? "Trace" : profile,
      ...Object.fromEntries(stages.map(({ key, durationMs }) => [key, durationMs])),
    },
  ];

  return (
    <Card className="min-w-0 [overflow-wrap:anywhere]" data-chart-recipe="diagnostics">
      <CardHeader>
        <p className="font-mono text-xs uppercase tracking-widest">
          Diagnostics / Locate the bottleneck
        </p>
        <CardTitle>
          <h3>Installation trace</h3>
        </CardTitle>
        <CardDescription>
          Elapsed time and share of the sequential installation for each stage.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-6">
        <div className="flex flex-wrap gap-4">
          {supplied === undefined && (
            <ChartSelect
              label="Install environment"
              value={profile}
              onValueChange={(value) => setProfile(value as keyof typeof traces)}
              options={Object.keys(traces).map((value) => ({ value, label: value }))}
            />
          )}
          <ChartSelect
            label="Duration unit"
            value={unit}
            onValueChange={setUnit}
            options={[
              { value: "ms", label: "Milliseconds" },
              { value: "s", label: "Seconds" },
            ]}
          />
        </div>
        <dl className="grid gap-4 border-y-2 border-border py-4 sm:grid-cols-3" aria-live="polite">
          {[
            ["Total duration", formatDuration(total)],
            ["Longest stage", total ? largest.stage : "—"],
            ["Longest-stage share", formatChartShare(largest.durationMs, total)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs">{label}</dt>
              <dd className="mt-1 text-2xl font-heading tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <figure aria-label="Sequential installation stage durations" className="min-w-0">
          <ChartContainer config={config} className="h-48 w-full min-w-0 aspect-auto">
            <BarChart
              accessibilityLayer
              data={data}
              layout="vertical"
              margin={{ top: 12, right: 12, bottom: 8, left: 0 }}
            >
              <CartesianGrid horizontal={false} />
              <XAxis
                type="number"
                domain={[0, supplied ? "auto" : 2200]}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => formatDuration(Number(value))}
                minTickGap={32}
              />
              <YAxis
                type="category"
                dataKey="profile"
                width={40}
                tickLine={false}
                axisLine={false}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value, name) =>
                      `${config[name as keyof typeof config]?.label ?? name}: ${formatDuration(Number(value))}`
                    }
                  />
                }
              />
              {stages.map(({ key }) => (
                <Bar
                  key={key}
                  dataKey={key}
                  stackId="trace"
                  fill={`var(--color-${key})`}
                  stroke="var(--foreground)"
                  strokeWidth={2}
                  maxBarSize={56}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ChartContainer>
          <figcaption className="mt-3 text-xs leading-5">
            Left to right: {stages.map((row) => row.stage).join(", ")}. These sequential stages add
            up to the total; parallel work cannot be interpreted this way.
          </figcaption>
        </figure>
        <output className="border-l-4 border-main pl-3 text-sm leading-6">
          {total
            ? `${largest.stage} takes ${formatDuration(largest.durationMs)} of ${formatDuration(total)}. Unit changes only affect formatting, not the underlying measurements.`
            : "No elapsed time was recorded for these stages."}
        </output>
        <details className="min-w-0 border-t-2 border-border pt-4">
          <summary className="cursor-pointer text-sm font-heading">View installation data</summary>
          <table className="mt-3 w-full text-left text-xs tabular-nums">
            <caption className="pb-3 text-left">
              {!supplied && `${profile} trace. `}All durations displayed in{" "}
              {unit === "ms" ? "milliseconds" : "seconds"}.
            </caption>
            <thead>
              <tr>
                {["Stage", "Duration", "Share"].map((label) => (
                  <th key={label} scope="col" className="border-b-2 border-border py-2 pr-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stages.map(({ key, stage, durationMs }) => (
                <tr key={key}>
                  <th scope="row" className="py-3 pr-2">
                    {stage}
                  </th>
                  <td>{formatDuration(durationMs)}</td>
                  <td>{formatChartShare(durationMs, total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </CardContent>
    </Card>
  );
}
