"use client";

import { useState } from "react";
import { Pie, PieChart } from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartSelect,
  ChartTooltip,
  ChartTooltipContent,
  formatChartShare,
  type ChartConfig,
} from "@/components/ui/chart";

const periods = {
  Current: [48, 72, 36, 24],
  Next: [36, 90, 54, 30],
} as const;
const workstreams = ["Design", "Build", "Test", "Operations"];
const config = {
  hours: { label: "Hours" },
} satisfies ChartConfig;

export default function ChartWorkAllocation() {
  const [period, setPeriod] = useState<keyof typeof periods>("Current");
  const [selected, setSelected] = useState(workstreams[0]);
  const data = workstreams.map((work, index) => ({
    work,
    hours: periods[period][index],
    fill: `var(--chart-${index + 1})`,
  }));
  const total = data.reduce((sum, row) => sum + row.hours, 0);
  const selectedRow = data.find((row) => row.work === selected)!;

  return (
    <Card className="min-w-0 [overflow-wrap:anywhere]" data-chart-recipe="allocation">
      <CardHeader>
        <p className="font-mono text-xs uppercase tracking-widest">
          Allocation / Read the whole and its parts
        </p>
        <CardTitle>
          <h3>Work allocation</h3>
        </CardTitle>
        <CardDescription>
          Planned hours across four workstreams. Illustrative planning data, not tracked time.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-6">
        <div className="flex flex-wrap gap-4">
          <ChartSelect
            label="Allocation period"
            value={period}
            onValueChange={(value) => setPeriod(value as keyof typeof periods)}
            options={Object.keys(periods).map((value) => ({ value, label: value }))}
          />
          <ChartSelect
            label="Inspect workstream"
            value={selected}
            onValueChange={setSelected}
            options={workstreams.map((value) => ({ value, label: value }))}
          />
        </div>
        <dl className="grid gap-4 border-y-2 border-border py-4 sm:grid-cols-3" aria-live="polite">
          {[
            ["Total planned", `${total} h`],
            [selected, `${selectedRow.hours} h`],
            ["Share of total", formatChartShare(selectedRow.hours, total)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs">{label}</dt>
              <dd className="mt-1 text-2xl font-heading tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <figure aria-label="Planned hours by workstream" className="min-w-0">
          {total > 0 && (
            <ChartContainer
              config={config}
              className="mx-auto h-72 w-full max-w-md min-w-0 aspect-auto"
            >
              <PieChart accessibilityLayer>
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      nameKey="work"
                      hideLabel
                      formatter={(value, _name, item) => `${item.payload.work}: ${value} h`}
                    />
                  }
                />
                <Pie
                  data={data}
                  dataKey="hours"
                  nameKey="work"
                  startAngle={0}
                  endAngle={-360}
                  innerRadius="55%"
                  outerRadius="85%"
                  paddingAngle={3}
                  stroke="var(--border)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </PieChart>
            </ChartContainer>
          )}
          <figcaption className="mt-3 text-xs leading-5">
            {total
              ? `Clockwise from the right: ${workstreams.join(", ")}. Use the inspector or table for exact values without relying on color.`
              : "No hours planned for this period."}
          </figcaption>
        </figure>
        <output className="border-l-4 border-main pl-3 text-sm leading-6">
          {selected} accounts for {selectedRow.hours} of {total} planned hours. Changing the
          inspector does not remove other workstreams from the total.
        </output>
        <details className="min-w-0 border-t-2 border-border pt-4">
          <summary className="cursor-pointer text-sm font-heading">View allocation data</summary>
          <table className="mt-3 w-full text-left text-xs tabular-nums">
            <caption className="pb-3 text-left">
              {period} period. Shares use the total of all four workstreams.
            </caption>
            <thead>
              <tr>
                {["Workstream", "Hours", "Share"].map((label) => (
                  <th key={label} scope="col" className="border-b-2 border-border py-2 pr-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.work} className={selected === row.work ? "bg-background" : undefined}>
                  <th scope="row" className="py-3 pr-2">
                    {row.work}
                    {selected === row.work && <span className="sr-only">, selected</span>}
                  </th>
                  <td>{row.hours}</td>
                  <td>{formatChartShare(row.hours, total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </CardContent>
    </Card>
  );
}
