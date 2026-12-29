"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartSelect,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const teams = {
  Product: [
    [32, 28],
    [36, 39],
    [34, 31],
    [38, 42],
  ],
  Platform: [
    [24, 26],
    [28, 23],
    [26, 29],
    [30, 30],
  ],
} as const;
const config = {
  planned: { label: "Planned", color: "var(--secondary-background)" },
  delivered: { label: "Delivered", color: "var(--chart-1)" },
  variance: { label: "Delivered minus planned", color: "var(--chart-2)" },
} satisfies ChartConfig;
const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format;
const signed = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 6,
  signDisplay: "exceptZero",
}).format;

export type DeliveryCapacityPoint = { sprint: string; planned: number; delivered: number };

export default function ChartDeliveryCapacity({
  data: supplied,
}: {
  data?: readonly DeliveryCapacityPoint[];
}) {
  const [team, setTeam] = useState<keyof typeof teams>("Product");
  const [view, setView] = useState("compare");
  const data = (
    supplied ??
    teams[team].map(([planned, delivered], index) => ({
      sprint: `S${index + 1}`,
      planned,
      delivered,
    }))
  )
    .filter(
      ({ planned, delivered }) =>
        Number.isFinite(planned) && planned >= 0 && Number.isFinite(delivered) && delivered >= 0,
    )
    .map((row) => ({ ...row, variance: row.delivered - row.planned }));
  const extent = data.reduce((max, row) => Math.max(max, Math.abs(row.variance)), supplied ? 1 : 8);
  if (!data.length) return <p role="status">No delivery data.</p>;
  const planned = data.reduce((total, row) => total + row.planned, 0);
  const delivered = data.reduce((total, row) => total + row.delivered, 0);
  const metPlan = data.filter((row) => row.variance >= 0).length;
  const variance = view === "variance";

  return (
    <Card className="min-w-0 [overflow-wrap:anywhere]" data-chart-recipe="capacity">
      <CardHeader>
        <p className="font-mono text-xs uppercase tracking-widest">
          Delivery / Compare against a plan
        </p>
        <CardTitle>
          <h3>Delivery capacity</h3>
        </CardTitle>
        <CardDescription>Compare item counts planned and delivered in each sprint.</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-6">
        <div className="flex flex-wrap gap-4">
          {supplied === undefined && (
            <ChartSelect
              label="Delivery team"
              value={team}
              onValueChange={(value) => setTeam(value as keyof typeof teams)}
              options={Object.keys(teams).map((value) => ({ value, label: value }))}
            />
          )}
          <ChartSelect
            label="Delivery view"
            value={view}
            onValueChange={setView}
            options={[
              { value: "compare", label: "Planned and delivered" },
              { value: "variance", label: "Signed variance" },
            ]}
          />
        </div>
        <dl className="grid gap-4 border-y-2 border-border py-4 sm:grid-cols-3" aria-live="polite">
          {[
            ["Planned items", count(planned)],
            ["Delivered items", count(delivered)],
            ["Net variance", signed(delivered - planned)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs">{label}</dt>
              <dd className="mt-1 text-2xl font-heading tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <figure
          aria-label={
            variance
              ? "Signed delivery variance by sprint"
              : "Planned and delivered items by sprint"
          }
          className="min-w-0"
        >
          <ChartContainer config={config} className="h-72 w-full min-w-0 aspect-auto">
            <BarChart
              accessibilityLayer
              data={data}
              margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis dataKey="sprint" tickLine={false} axisLine={false} tickMargin={10} />
              <YAxis
                width={40}
                domain={variance ? [-extent, extent] : [0, supplied ? "auto" : 48]}
                tickLine={false}
                axisLine={false}
                allowDecimals={data.some(
                  (row) => !Number.isInteger(row.planned) || !Number.isInteger(row.delivered),
                )}
                tickFormatter={count}
              />
              <ReferenceLine y={0} stroke="var(--foreground)" strokeWidth={2} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value, name) =>
                      `${config[name as keyof typeof config]?.label ?? name}: ${name === "variance" ? signed(Number(value)) : count(Number(value))} items`
                    }
                  />
                }
              />
              {variance ? (
                <Bar
                  dataKey="variance"
                  fill="var(--color-variance)"
                  stroke="var(--foreground)"
                  strokeWidth={2}
                  maxBarSize={48}
                  isAnimationActive={false}
                />
              ) : (
                <>
                  <Bar
                    dataKey="planned"
                    fill="var(--color-planned)"
                    stroke="var(--foreground)"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    maxBarSize={40}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="delivered"
                    fill="var(--color-delivered)"
                    stroke="var(--foreground)"
                    strokeWidth={2}
                    maxBarSize={40}
                    isAnimationActive={false}
                  />
                </>
              )}
            </BarChart>
          </ChartContainer>
          <figcaption className="mt-3 text-xs leading-5">
            {variance
              ? "Above zero: more items delivered than planned. Below zero: fewer."
              : "Outlined / dashed: planned. Filled / solid: delivered. Both start at zero."}
          </figcaption>
        </figure>
        <output className="border-l-4 border-main pl-3 text-sm leading-6">
          {metPlan} of {data.length} sprints met or exceeded plan. The variance is delivered minus
          planned, not a percentage.
        </output>
        <details className="min-w-0 border-t-2 border-border pt-4">
          <summary className="cursor-pointer text-sm font-heading">View delivery data</summary>
          <table className="mt-3 w-full text-left text-xs tabular-nums">
            <caption className="pb-3 text-left">
              {!supplied && `${team}. `}Item counts for {data.length} sprints with both
              measurements.
            </caption>
            <thead>
              <tr>
                {["Sprint", "Planned", "Delivered", "Variance"].map((label) => (
                  <th key={label} scope="col" className="border-b-2 border-border py-2 pr-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.sprint}>
                  <th scope="row" className="py-3 pr-2">
                    {row.sprint}
                  </th>
                  <td>{count(row.planned)}</td>
                  <td>{count(row.delivered)}</td>
                  <td>{signed(row.variance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </CardContent>
    </Card>
  );
}
