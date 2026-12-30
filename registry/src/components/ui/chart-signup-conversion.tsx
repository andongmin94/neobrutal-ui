"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Text, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartDataDetails,
  ChartSelect,
  ChartTooltip,
  ChartTooltipContent,
  formatChartShare,
  type ChartConfig,
} from "@/components/ui/chart";

const chartRowKeys = new WeakSet<KeyboardEvent>();

function navigateChartRows(event: React.KeyboardEvent<HTMLElement>) {
  const { key, target, nativeEvent } = event;
  if (
    chartRowKeys.has(nativeEvent) ||
    nativeEvent.isComposing ||
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return;
  if (!(target instanceof Element && target.matches("svg.recharts-surface"))) return;
  if (key !== "ArrowDown" && key !== "ArrowUp" && key !== "ArrowLeft" && key !== "ArrowRight")
    return;

  // Recharts advances to the next row with Left in its vertical layout.
  // Keep its tooltip and screen reader behavior while matching the chart's visual direction.
  const rechartsKey = key === "ArrowDown" || key === "ArrowRight" ? "ArrowLeft" : "ArrowRight";
  const forwarded = new KeyboardEvent("keydown", {
    key: rechartsKey,
    bubbles: true,
    cancelable: true,
  });
  chartRowKeys.add(forwarded);
  event.preventDefault();
  event.stopPropagation();
  target.dispatchEvent(forwarded);
}

const cohorts = {
  "Self-serve": [4800, 1800, 840, 520],
  "Sales-led": [1600, 960, 650, 470],
} as const;
const stages = ["Visited", "Signed up", "Activated", "Paid"];
const config = { people: { label: "People", color: "var(--chart-2)" } } satisfies ChartConfig;
const number = new Intl.NumberFormat("en-US");

export type SignupConversionPoint = { stage: string; people: number };

export default function ChartSignupConversion({
  data: supplied,
}: {
  data?: readonly SignupConversionPoint[];
}) {
  const [cohort, setCohort] = useState<keyof typeof cohorts>("Self-serve");
  const data =
    supplied ?? stages.map((stage, index) => ({ stage, people: cohorts[cohort][index] }));
  // Omitting a stage would compare the wrong steps or change the conversion endpoint.
  if (data.some(({ people }) => !Number.isSafeInteger(people) || people < 0)) {
    return <p role="status">Each stage needs a non-negative whole number of people.</p>;
  }
  if (data.some(({ people }, index) => index > 0 && people > data[index - 1].people)) {
    return <p role="status">Stage counts cannot increase within a single cohort.</p>;
  }
  if (!data.length) return <p role="status">No signup conversion data.</p>;
  const counts = data.map((row) => row.people);
  const last = data[data.length - 1];
  const drops = data.slice(1).map((row, index) => ({
    from: data[index].stage,
    to: row.stage,
    lost: counts[index] - row.people,
  }));
  const largestDrop = drops.reduce<(typeof drops)[number] | undefined>(
    (largest, drop) => (!largest || drop.lost > largest.lost ? drop : largest),
    undefined,
  );

  return (
    <Card className="h-full min-w-0 [overflow-wrap:anywhere]" data-chart-recipe="conversion">
      <CardHeader>
        <p className="font-mono text-xs uppercase tracking-widest">02 / Find the friction</p>
        <CardTitle>
          <h3>Signup conversion</h3>
        </CardTitle>
        <CardDescription>People remaining at each stage of a single signup cohort.</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-6">
        {supplied === undefined && (
          <ChartSelect
            label="Acquisition cohort"
            value={cohort}
            onValueChange={(value) => setCohort(value as keyof typeof cohorts)}
            options={Object.keys(cohorts).map((value) => ({ value, label: value }))}
          />
        )}
        <dl className="grid grid-cols-2 gap-4 border-y-2 border-border py-4" aria-live="polite">
          <div>
            <dt className="text-xs text-foreground/75">
              {supplied ? "Overall conversion" : "Visit to paid"}
            </dt>
            <dd className="mt-1 text-2xl font-heading tabular-nums">
              {formatChartShare(last.people, counts[0])}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-foreground/75">
              {supplied ? last.stage : "Paid customers"}
            </dt>
            <dd className="mt-1 text-2xl font-heading tabular-nums">
              {number.format(last.people)}
            </dd>
          </div>
        </dl>
        <figure className="min-w-0" aria-label="People remaining at each signup stage">
          <ChartContainer
            onKeyDownCapture={navigateChartRows}
            config={config}
            className="h-64 w-full min-w-0 aspect-auto"
          >
            <BarChart
              accessibilityLayer
              data={data}
              layout="vertical"
              margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
            >
              <CartesianGrid horizontal={false} />
              <XAxis
                type="number"
                domain={[0, counts.reduce((max, count) => Math.max(max, count), 1)]}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => number.format(Number(value))}
              />
              <YAxis
                type="category"
                dataKey="stage"
                width={72}
                tickLine={false}
                axisLine={false}
                tick={({ x, y, payload }) => (
                  <Text
                    x={x}
                    y={y}
                    textAnchor="end"
                    verticalAnchor="middle"
                    width={62}
                    maxLines={1}
                    breakAll
                    style={{ fontSize: 12 }}
                    fill="currentColor"
                  >
                    {payload.value}
                  </Text>
                )}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => `${number.format(Number(value))} people`}
                  />
                }
              />
              <Bar
                dataKey="people"
                fill="var(--color-people)"
                radius={[0, 3, 3, 0]}
                maxBarSize={36}
                isAnimationActive={false}
              />
            </BarChart>
          </ChartContainer>
        </figure>
        <output className="border-l-4 border-main pl-3 text-sm leading-6">
          {largestDrop && largestDrop.lost > 0
            ? `Largest drop: ${largestDrop.from} → ${largestDrop.to}. ${number.format(largestDrop.lost)} people did not reach the next stage.`
            : "No drop between stages."}
        </output>
        <ChartDataDetails label="View conversion data">
          <table className="w-full text-left text-xs tabular-nums">
            <caption className="pb-3 text-left text-foreground/75">
              {!supplied && `${cohort}. `}Step conversion uses the previous stage as its
              denominator.
            </caption>
            <thead>
              <tr>
                {["Stage", "People", "From previous"].map((label) => (
                  <th key={label} scope="col" className="border-b-2 border-border py-2 pr-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, index) => (
                <tr key={index}>
                  <th scope="row" className="py-2 pr-3">
                    {row.stage}
                  </th>
                  <td className="pr-3">{number.format(row.people)}</td>
                  <td>{index === 0 ? "—" : formatChartShare(row.people, counts[index - 1])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ChartDataDetails>
      </CardContent>
    </Card>
  );
}
