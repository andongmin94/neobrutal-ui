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
const sampleLabels = ["Design", "Build", "Test", "Operations"];
const config = {
  hours: { label: "Hours" },
} satisfies ChartConfig;

export type WorkAllocationPoint = { work: string; hours: number };

export default function ChartWorkAllocation({
  data: supplied,
}: {
  data?: readonly WorkAllocationPoint[];
}) {
  const [period, setPeriod] = useState<keyof typeof periods>("Current");
  const [choice, setSelected] = useState<string>();
  const rows =
    supplied ?? sampleLabels.map((work, index) => ({ work, hours: periods[period][index] }));
  const occurrences = new Map<string, number>();
  const data = rows
    .filter((row) => Number.isFinite(row.hours) && row.hours >= 0)
    .map(({ work, hours }, index) => {
      const occurrence = (occurrences.get(work) ?? 0) + 1;
      occurrences.set(work, occurrence);
      return {
        id: `${occurrence}:${work}`,
        work: occurrence === 1 ? work : `${work} (${occurrence})`,
        hours,
        fill: `var(--chart-${(index % 5) + 1})`,
      };
    });
  if (!data.length) return <p role="status">No work allocation data.</p>;
  const workstreams = data.map((row) => row.work);
  const total = data.reduce((sum, row) => sum + row.hours, 0);
  const totalHours = total.toLocaleString("en-US", {
    maximumSignificantDigits: 15,
    useGrouping: false,
  });
  const selectedRow = data.find((row) => row.id === choice) ?? data[0];
  const selected = selectedRow.work;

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
          Compare planned hours and each workstream’s share of the total.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-6">
        <div className="flex flex-wrap gap-4">
          {supplied === undefined && (
            <ChartSelect
              label="Allocation period"
              value={period}
              onValueChange={(value) => setPeriod(value as keyof typeof periods)}
              options={Object.keys(periods).map((value) => ({ value, label: value }))}
            />
          )}
          <ChartSelect
            label="Inspect workstream"
            value={selectedRow.id}
            onValueChange={setSelected}
            options={data.map((row) => ({ value: row.id, label: row.work }))}
          />
        </div>
        <dl className="grid gap-4 border-y-2 border-border py-4 sm:grid-cols-3" aria-live="polite">
          {[
            ["Total planned", `${totalHours} h`],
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
          {selected} accounts for {selectedRow.hours} of {totalHours} planned hours. Changing the
          inspector does not remove other workstreams from the total.
        </output>
        <details className="min-w-0 border-t-2 border-border pt-4">
          <summary className="cursor-pointer text-sm font-heading">View allocation data</summary>
          <table className="mt-3 w-full text-left text-xs tabular-nums">
            <caption className="pb-3 text-left">
              {!supplied && `${period} period. `}Shares use the total of all workstreams.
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
                <tr key={row.id} className={selectedRow === row ? "bg-background" : undefined}>
                  <th scope="row" className="py-3 pr-2">
                    {row.work}
                    {selectedRow === row && <span className="sr-only">, selected</span>}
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
