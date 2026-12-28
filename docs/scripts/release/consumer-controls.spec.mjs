import path from "node:path";
import { expect, test } from "@playwright/test";
import { build } from "vite";
import { entries, root, site } from "../release-catalog.mjs";

const glass = Boolean(site.fullscreen);
const hasNumberField = entries.some((entry) => entry.name === "number-field");
const nativeSelect = hasNumberField && !glass;
const ui = glass ? "@/components/liquid-glass" : "@/components/ui";
const chart = glass
  ? '{ ChartBuildDuration as Duration } from "@/components/liquid-glass/charts/chart-build-duration"'
  : hasNumberField
    ? '{ BuildDurationChart as Duration } from "@/components/blocks/build-duration-chart"'
    : 'Duration from "@/components/ui/chart-build-duration"';

// Compile the same small consumer in memory against the installable sources, without docs state.
const source = `
import React from "react";
import { createRoot } from "react-dom/client";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "${ui}/input-otp";
import { Slider } from "${ui}/slider";
import { Checkbox } from "${ui}/checkbox";
import { Switch } from "${ui}/switch";
import { RadioGroup, RadioGroupItem } from "${ui}/radio-group";
import { Select, SelectItem${nativeSelect ? "" : ",SelectTrigger,SelectValue,SelectContent"} } from "${ui}/select";
import { PaginationPrevious, PaginationNext } from "${ui}/pagination";
import ${chart};
${
  hasNumberField
    ? `
import { NumberField, NumberFieldInput, NumberFieldGroup, NumberFieldIncrement } from "${ui}/number-field";
import { Combobox, ComboboxInput, ComboboxContent, ComboboxList, ComboboxItem } from "${ui}/combobox";`
    : ""
}
${
  glass
    ? `
import { DataManagerTemplate } from "${ui}/templates/template-data-manager";
import { BlogTemplate } from "${ui}/templates/template-blog";
import { demoPosts } from "${ui}/templates/blog-data";`
    : ""
}

function Controls() {
  const choices = <><SelectItem value="A">First</SelectItem><SelectItem value="B">Second</SelectItem></>;
  return <>
    <form id="settings" onReset={e => {if (e.currentTarget.dataset.cancel) e.preventDefault()}}>
      <Checkbox name="check" defaultChecked aria-label="Check" />
      <Switch name="switch" defaultChecked aria-label="Switch" />
      <RadioGroup name="radio" defaultValue="A">
        <RadioGroupItem value="A" aria-label="Option A" />
        <RadioGroupItem value="B" aria-label="Option B" />
      </RadioGroup>
      <Select name="choice" defaultValue="A">
        ${nativeSelect ? "{choices}" : '<SelectTrigger aria-label="Choice"><SelectValue /></SelectTrigger><SelectContent>{choices}</SelectContent>'}
      </Select>
      <Slider name="range" defaultValue={[10]} />
      ${
        hasNumberField
          ? `
        <NumberField name="amount" defaultValue={1}>
          <NumberFieldGroup><NumberFieldInput /><NumberFieldIncrement aria-label="Increase"/></NumberFieldGroup>
        </NumberField>
        <Combobox name="fruit" items={["Apple","Blueberry"]} defaultValue="Apple">
          <ComboboxInput aria-label="Fruit"/>
          <ComboboxContent><ComboboxList>{item => <ComboboxItem key={item} value={item}>{item}</ComboboxItem>}</ComboboxList></ComboboxContent>
        </Combobox>`
          : ""
      }
      <button type="reset">Reset</button>
    </form>
    <InputOTP name="code" form="settings" maxLength={4}>
      <InputOTPGroup>{[0,1,2,3].map(index => <InputOTPSlot index={index} key={index}/>)}</InputOTPGroup>
    </InputOTP>
  </>;
}

function Guards() {
  const [calls, add] = React.useReducer(n => n + 1, 0);
  const cancel = e => e.preventDefault();
  return <form>
    <Checkbox name="check" readOnly onCheckedChange={add} />
    <Switch name="switch" readOnly onCheckedChange={add} />
    ${
      hasNumberField
        ? `
      <Checkbox name="blocked" onClick={cancel} onCheckedChange={add} />
      <Switch name="locked" onChange={cancel} onCheckedChange={add} />
      <RadioGroup name="radio" defaultValue="A" onValueChange={add}>
        <RadioGroupItem value="A" aria-label="Option A"/>
        <RadioGroupItem value="B" aria-label="Option B" onClick={cancel}/>
      </RadioGroup>`
        : ""
    }
    <PaginationPrevious aria-disabled="true" href="#older" onClick={add}/>
    <PaginationNext aria-disabled href="#newer" onClick={add}/>
    <output>{calls}</output>
  </form>;
}

function Report() {
  const data = [[0.3,0.2],[0.301,0.299]].map(([cold,warm],i) =>
    ({build:String(i),label:String(i),cold,warm,coldSeconds:cold,cachedSeconds:warm}));
  return <Duration data={data} budgetSeconds={0.3} />;
}

${
  glass
    ? `function Dates() {
  const values = ["", "2026-02-30", "2026-02-28"];
  return <>
    <DataManagerTemplate initialRecords={values.map((updated,i)=>({id:String(i), name:"File "+i, owner:"Mina",status:"Active",updated}))} />
    <BlogTemplate posts={values.map((published,i)=>({...demoPosts[i],published}))} />
  </>;
}`
    : ""
}
const Example = { Controls, Guards, Report${glass ? ", Dates" : ""} }[document.body.dataset.example];
createRoot(document.querySelector("#root")).render(<Example/>);
`;

let script;
test.beforeAll(async () => {
  const entry = path.resolve("consumer.tsx").replaceAll("\\", "/");
  const result = await build({
    configFile: false,
    logLevel: "silent",
    resolve: {
      dedupe: ["react", "react-dom", "recharts", "@base-ui/react", "lucide-react"],
      alias: { "@": path.join(root, "registry/src").replaceAll("\\", "/") },
    },
    plugins: [
      {
        name: "consumer",
        resolveId(id) {
          if (id === entry) return entry;
        },
        load(id) {
          if (id === entry) return source;
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      rolldownOptions: { input: entry, output: { format: "iife" } },
    },
  });
  script = result.output.find((file) => file.type === "chunk" && file.isEntry).code;
});

async function mount(page, example) {
  await page.setContent(`<body data-example="${example}"><div id="root"></div></body>`);
  await page.addScriptTag({ content: script });
  await expect(page.locator("#root > *").first()).toBeAttached();
}
const submitted = (page) =>
  page.locator("form").evaluate((form) => Object.fromEntries(new FormData(form)));

test("native reset restores submitted and displayed defaults and respects cancellation", async ({
  page,
}) => {
  await mount(page, "Controls");
  const checkbox = page.getByRole("checkbox");
  const toggle = page.getByRole("switch");
  const slider = page.getByRole("slider");
  const choice = page.getByRole("combobox").first();
  const visibleChoice = choice.locator(
    '[data-slot="select-value"]:not([inert] *, [aria-hidden=true] *)',
  );
  const code = page.locator('input[name="code"]');
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  const initial = {
    check: "on",
    switch: "on",
    radio: "A",
    choice: "A",
    range: "10",
    code: "",
    ...(hasNumberField ? { amount: "1", fruit: "Apple" } : {}),
  };
  const edited = {
    radio: "B",
    choice: "B",
    range: "11",
    code: "4259",
    ...(hasNumberField ? { amount: "2", fruit: "Blueberry" } : {}),
  };
  await expect.poll(() => submitted(page)).toEqual(initial);
  await checkbox.press("Space");
  await toggle.press("Space");
  await page.getByRole("radio", { name: "Option B" }).press("Space");
  await slider.press("ArrowRight");
  if (nativeSelect) await choice.selectOption("B");
  else {
    const first = page.getByRole("option", { name: "First" });
    const second = page.getByRole("option", { name: "Second" });
    await choice.press("Enter");
    await expect(first).toBeFocused();
    await page.keyboard.press("End");
    await expect(second).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(choice).toBeFocused();
    await expect(visibleChoice).toHaveText("B");
  }
  if (hasNumberField) {
    await page.getByRole("button", { name: "Increase" }).press("Enter");
    const fruit = page.getByRole("combobox", { name: "Fruit" });
    await fruit.fill("Blue");
    await expect(page.getByRole("option", { name: "Blueberry" })).toBeVisible();
    await fruit.press("ArrowDown");
    await fruit.press("Enter");
  }
  await code.pressSequentially("4259");
  await expect.poll(() => submitted(page)).toEqual(edited);
  await page.locator("form").evaluate(async (form) => {
    form.dataset.cancel = "true";
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    delete form.dataset.cancel;
  });
  expect(await submitted(page)).toEqual(edited);
  await reset.press("Enter");
  await expect.poll(() => submitted(page)).toEqual(initial);
  await expect(checkbox).toBeChecked();
  await expect(toggle).toBeChecked();
  await expect(page.getByRole("radio", { name: "Option A" })).toBeChecked();
  await expect(slider).toHaveValue("10");
  await expect(code).toHaveValue("");
  if (nativeSelect) await expect(choice).toHaveValue("A");
  else await expect(visibleChoice).toHaveText("A");
  if (hasNumberField)
    await expect(page.getByRole("combobox", { name: "Fruit" })).toHaveValue("Apple");
});

test("read-only, canceled controls and disabled page links reject activation", async ({ page }) => {
  await mount(page, "Guards");
  for (const control of await page.getByRole("checkbox").or(page.getByRole("switch")).all()) {
    await control.press("Space");
    await expect(control).not.toBeChecked();
  }
  if (hasNumberField) {
    await page.getByRole("radio", { name: "Option B" }).press("Space");
    await expect(page.getByRole("radio", { name: "Option A" })).toBeChecked();
  }
  expect(await submitted(page)).toEqual(hasNumberField ? { radio: "A" } : {});
  const links = page.getByRole("link");
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) {
    await expect(link).toBeDisabled();
    await expect(link).not.toHaveAttribute("href");
    await expect(link).toHaveAttribute("tabindex", "-1");
    await link.press("Enter");
    await link.evaluate((node) => node.click());
  }
  await expect(page.locator("output")).toHaveText("0");
  expect(new URL(page.url()).hash).toBe("");
});

test("duration tables retain milliseconds without floating-point residue", async ({ page }) => {
  await mount(page, "Report");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.first().locator("td").last()).toHaveText(/^0\.1(?: sec)?$/);
  await expect(rows.last().locator("td").last()).toHaveText(/^0\.002(?: sec)?$/);
  await expect(rows.last()).toContainText("0.301");
  await expect(rows.last()).toContainText("0.299");
  await expect(page.locator("body")).toContainText("0.3005 s");
  await expect(page.locator("body")).toContainText("0.2495 s");
});

if (glass)
  test("invalid dates leave valid records and blog posts usable", async ({ page }) => {
    await mount(page, "Dates");
    await expect(page.getByText("Date unavailable", { exact: true })).toHaveCount(4);
    await expect(page.locator("time")).toHaveCount(2);
    await expect(page.locator("tbody tr").first()).toContainText("File 2");
    await expect(page.locator("body")).not.toContainText("March 2, 2026");
    await page
      .getByRole("button", { name: /^Read / })
      .last()
      .click();
    await expect(page.getByRole("button", { name: "Back to articles" })).toBeVisible();
    await expect(page.locator("header .lq-journal-byline")).toContainText("Date unavailable");
  });
