import path from "node:path";
import { expect, test } from "@playwright/test";
import { build } from "vite";
import { entries, root, site } from "../release-catalog.mjs";

const glass = Boolean(site.fullscreen);
const hasNumberField = entries.some((entry) => entry.name === "number-field");
const nativeSelect = hasNumberField && !glass;
const ui = glass ? "@/components/liquid-glass" : "@/components/ui";
function chartImport(name, slug) {
  if (glass) return `import { Chart${name} as ${name} } from "${ui}/charts/chart-${slug}";`;
  if (nativeSelect)
    return `import { ${name}Chart as ${name} } from "@/components/blocks/${slug}-chart";`;
  return `import ${name} from "${ui}/chart-${slug}";`;
}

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
import { Button } from "${ui}/button";
import { Carousel, CarouselContent, CarouselItem, CarouselNext } from "${ui}/carousel";
import { SidebarProvider } from "${ui}/sidebar";
${chartImport("BuildDuration", "build-duration")}
${chartImport("InstallDiagnostics", "install-diagnostics")}
${chartImport("ReleaseActivity", "release-activity")}
${chartImport("ServiceLatency", "service-latency")}
${chartImport("DeliveryCapacity", "delivery-capacity")}
${nativeSelect ? "" : chartImport("RevenueTarget", "revenue-target")}
${hasNumberField ? `import { Marquee } from "${ui}/marquee";` : ""}
${nativeSelect ? 'import { DataManager as DataManagerTemplate } from "@/components/blocks/data-manager";' : ""}
${glass ? `import { PortfolioTemplate } from "${ui}/templates/template-portfolio";` : ""}
${
  glass
    ? ""
    : hasNumberField
      ? 'import { Blog as BlogTemplate } from "@/components/blocks/blog";'
      : 'import BlogTemplate from "@/blocks/templates/blog-template";'
}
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

function Controlled() {
  const [checked, setChecked] = React.useState(false);
  const [enabled, setEnabled] = React.useState(false);
  const [choice, setChoice] = React.useState("A");
  return <form onReset={event => {
    if (event.currentTarget.dataset.clear) {
      setChecked(false);
      setEnabled(false);
      setChoice("A");
    }
  }}>
    <Checkbox name="check" checked={checked} onCheckedChange={setChecked} aria-label="Check" />
    <Switch name="switch" checked={enabled} onCheckedChange={setEnabled} aria-label="Switch" />
    <RadioGroup name="radio" value={choice} onValueChange={setChoice}>
      <RadioGroupItem value="A" aria-label="One"/>
      <RadioGroupItem value="B" aria-label="Two"/>
    </RadioGroup>
    <output>{[checked,enabled,choice].join(",")}</output>
    <button type="reset">Reset</button>
  </form>;
}

function Actions() {
  const [calls, count] = React.useReducer(n => n + 1, 0);
  return <form onSubmit={event => { event.preventDefault(); count() }}>
    <Button type="submit" aria-disabled onClick={count}>Blocked</Button>
    <Button type="submit" aria-disabled="true" onClick={count}>Locked</Button>
    <Button type="submit" aria-disabled="false" onClick={count}>Send</Button>
    <output>{calls}</output>
    <Slider aria-label="Volume" defaultValue={[10]}/>
    <span id="seats">Seats</span>
    <Slider aria-labelledby="seats" defaultValue={[2]}/>
    <Slider defaultValue={[5,9]} ${glass || hasNumberField ? 'thumbLabels={["Min","Max"]}' : 'getAriaLabel={i => i ? "Max" : "Min"}'}/>
  </form>;
}

function Codes() {
  const [changes,count] = React.useReducer(n => n+1,0);
  const cancel = e => e.preventDefault();
  return <form>
    {[{onPasteCapture:cancel},{onPaste:cancel},{readOnly:true},{}].map((props,i) =>
      <InputOTP key={i} name={"c"+i} maxLength={4} pasteTransformer={s=>s.replaceAll("-","")} onChange={count} {...props}>
        <InputOTPGroup>{[0,1,2,3].map(index => <InputOTPSlot index={index} key={index}/>)}</InputOTPGroup>
      </InputOTP>
    )}
    <output>{changes}</output>
  </form>;
}

${
  hasNumberField
    ? `
function SearchSelection() {
  const [query, setQuery] = React.useState("Apple");
  return <form onReset={()=>setQuery("Apple")}>
    <Combobox name="fruit" items={["Apple","Blueberry"]} inputValue={query} onInputValueChange={setQuery} defaultValue="Apple">
      <ComboboxInput aria-label="Fruit"/>
      <ComboboxContent><ComboboxList>{item => <ComboboxItem key={item} value={item}>{item}</ComboboxItem>}</ComboboxList></ComboboxContent>
    </Combobox>
    <button type="reset">Reset</button>
  </form>;
}
`
    : ""
}

function Slides() {
  return <Carousel dir="rtl" style={{width:240}} opts={{duration:0}}>
    <CarouselContent style={{display:"flex"}}>
      {["First","Second","Last"].map(text=><CarouselItem style={{flex:"0 0 100%"}} key={text}>{text}</CarouselItem>)}
    </CarouselContent>
    <CarouselNext />
  </Carousel>;
}

function Archive() {
  const dates=["2025-02-04","","2026-01-01","2025-12-31","2026-02-30"];
  const posts=dates.map((date,i)=>({
    ${glass ? "...demoPosts[i]," : ""}
    slug:"post"+i,title:"Entry "+i,topic:"News",summary:"Notes",readTime:"3 min",
    publishedAt:date,publishedLabel:date,published:date
  }));
  return <BlogTemplate posts={posts}/>;
}

function Plans() {
  const [loaded, setLoaded] = React.useState(false);
  const [renders, redraw] = React.useReducer(n => n + 1, 0);
  return <form>
    <RadioGroup name="plan" defaultValue="free" aria-label="Plan">
      {loaded && <>
        <RadioGroupItem value="free" aria-label="Free"/>
        <RadioGroupItem value="pro" aria-label="Pro"/>
      </>}
    </RadioGroup>
    <RadioGroup defaultValue="left" aria-label="Layout">
      <RadioGroupItem value="left" aria-label="Left"/>
      <RadioGroupItem value="right" aria-label="Right"/>
    </RadioGroup>
    <button type="button" onClick={()=>setLoaded(true)}>Load plans</button>
    <button type="reset">Reset</button>
    <button type="button" onClick={redraw}>Redraw {renders}</button>
  </form>;
}

function Shortcuts() {
  const [calls, toggle] = React.useReducer(n => n + 1, 0);
  return <SidebarProvider onOpenChange={toggle}><button>Project</button><output>{calls}</output></SidebarProvider>;
}

function Activity() {
  const [size, setSize] = React.useState(2);
  const valid = Array.from({length:size}, (_, i) => ({release:"v"+(i+1), installs:i+1, updates:0}));
  const invalid = [[-1,4],[10,-2],[0.5,1],[2,NaN],[Infinity,2]].map(([installs,updates],i) =>
    ({release:"bad"+i,installs,updates}));
  return <>
    <button onClick={()=>setSize(9)}>Load history</button>
    <button onClick={()=>setSize(0)}>Clear history</button>
    <ReleaseActivity data={[...valid, ...invalid]}/>
  </>;
}

function Latency() {
  const [empty, clear] = React.useState(false);
  const pairs = [[0,0],[10,45],[-1,40],[15,-2],[700,100],[NaN,10],[10,Infinity]];
  const times = pairs.map(([p50,p95],i) => ({label:"Day"+i,day:"Day"+i,p50,p95,p50Ms:p50,p95Ms:p95}));
  return <>
    <button onClick={()=>clear(true)}>Clear samples</button>
    <ServiceLatency data={empty ? times.slice(2) : times} budgetMs={40}/>
  </>;
}

function Totals() {
  const work = [[0.3,0.4],[1.4,1.3]].map(([planned,delivered],i) =>
    ({planned,delivered,sprint:"S"+i,period:"S"+i}));
  return <>
    <div id="work"><DeliveryCapacity data={work}/></div>
    ${
      nativeSelect
        ? ""
        : `<div id="sales"><RevenueTarget data={[[0.3,0.1],[0,0.2]].map(([revenue,target],i) =>
      ({revenue,target,week:"W"+i,label:"W"+i}))}/></div>`
    }
  </>;
}

${
  hasNumberField
    ? `
function Ticker() {
  return <form>
    <Marquee items={[<a key="a" id="news" href="#news">News</a>, <input key="b" aria-label="Region" name="region" defaultValue="north"/>]}/>
    <Marquee items={["News","Updates"]}/>
  </form>;
}

function Records() {
  const records = ["Alpha","Beta","Gamma"].map((name,i) => ({
    id:"k"+i, name, title:name, owner:"Mina", status:"${glass ? "Active" : "active"}", dueDate:"2026-11-05",updated:"2026-11-05"
  }));
  return <DataManagerTemplate initialRecords={records} onSave={async draft=>({...draft,id:"k1"})}/>;
}`
    : ""
}
${
  glass
    ? `function Inquiry() {
  const [sent, setSent] = React.useState(0);
  return <><PortfolioTemplate onInquiry={()=>setSent(n => n+1)}/><output id="sent">{sent}</output></>;
}`
    : ""
}

function Timings() {
  const pairs = [[1,2],[-1,1],[NaN,4],[2,Infinity],[2,-1],[0,0]].map(([cold,warm],i) =>
    ({build:"CI"+i,label:"CI"+i,cold,warm,coldSeconds:cold,cachedSeconds:warm}));
  const trace = [0.1,-1,NaN,Infinity,0.2,0].map((durationMs,i)=>({stage:"Step"+i, durationMs}));
  return <>
    <div id="build"><BuildDuration data={pairs} budgetSeconds={0}/></div>
    <div id="trace"><InstallDiagnostics data={trace}/></div>
  </>;
}

function Report() {
  const data = [[0.3,0.2],[0.301,0.299]].map(([cold,warm],i) =>
    ({build:String(i),label:String(i),cold,warm,coldSeconds:cold,cachedSeconds:warm}));
  return <BuildDuration data={data} budgetSeconds={0.3} />;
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
const Example = { Plans, Shortcuts, Activity, Latency, Totals${hasNumberField ? ", Ticker, Records" : ""}${glass ? ", Inquiry" : ""}, Controls, Guards, Controlled, Actions, Slides, Archive, Timings, Codes${hasNumberField ? ", SearchSelection" : ""}, Report${glass ? ", Dates" : ""} }[document.body.dataset.example];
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

test("late radio items reset across rerenders and unnamed groups stay out of form data", async ({
  page,
}) => {
  await mount(page, "Plans");
  const radio = (name) => page.getByRole("radio", { name });
  await page.getByRole("button", { name: "Load plans" }).press("Enter");
  await expect(radio("Free")).toBeChecked();
  await radio("Left").press("ArrowRight");
  await expect(radio("Right")).toBeChecked();
  await radio("Pro").press("Space");
  await expect.poll(() => submitted(page)).toEqual({ plan: "pro" });
  await page.getByRole("button", { name: "Reset" }).press("Enter");
  await expect(radio("Free")).toBeChecked();
  await page.getByRole("button", { name: /Redraw/ }).press("Enter");
  await expect(page.getByRole("button", { name: "Redraw 1" })).toBeVisible();
  await expect(radio("Free")).toBeChecked();
  await expect(radio("Left")).toBeChecked();
  expect(await submitted(page)).toEqual({ plan: "free" });
});

test("sidebar handles only a single unmodified Ctrl or Meta B shortcut", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await mount(page, "Shortcuts");
  const button = page.getByRole("button", { name: "Project" });
  const press = (modifiers) =>
    button.evaluate(
      (el, modifiers) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", { key: "b", bubbles: true, cancelable: true, ...modifiers }),
        ),
      modifiers,
    );
  for (const extra of [{ shiftKey: true }, { altKey: true }, { repeat: true }, { metaKey: true }]) {
    expect(await press({ ctrlKey: true, ...extra })).toBe(true);
  }
  await expect(page.locator("output")).toHaveText("0");
  for (const [index, key] of ["ctrlKey", "metaKey"].entries()) {
    expect(await press({ [key]: true })).toBe(false);
    await expect(page.locator("output")).toHaveText(String(index + 1));
  }
});

if (hasNumberField) {
  test("marquee renders focusable items once and only scrolls the text list", async ({ page }) => {
    await mount(page, "Ticker");
    await expect(page.locator("#news")).toHaveCount(1);
    const region = page.getByRole("textbox", { name: "Region" });
    await page.getByRole("link", { name: "News" }).press("Tab");
    await expect(region).toBeFocused();
    await region.fill("south");
    expect(
      await page.locator("form").evaluate((form) => new FormData(form).getAll("region")),
    ).toEqual(["south"]);
    const lists = page.locator('[data-slot="marquee"]');
    await expect(lists.first().locator('[data-slot="marquee-track"]')).toHaveCount(0);
    await expect(lists.last().locator('[data-slot="marquee-copy"]')).toHaveCount(1);
  });

  test("a saved record adopting an existing ID replaces both rows with one selectable result", async ({
    page,
  }) => {
    await mount(page, "Records");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Edit Alpha").press("Enter");
    await page
      .getByRole("textbox", { name: glass ? "Record name" : "Title", exact: true })
      .fill("Revised");
    await button("Save record").press("Enter");
    await expect(button("Edit Revised")).toBeVisible();
    await expect(button("Edit Alpha")).toHaveCount(0);
    await expect(button("Edit Beta")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Select Revised" }).press("Space");
    await expect(page.getByRole("checkbox", { name: "Select Revised" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Select Gamma" })).not.toBeChecked();
  });
}

if (glass)
  test("portfolio restores whitespace validation when reopening an inquiry", async ({ page }) => {
    await mount(page, "Inquiry");
    const start = page.getByRole("button", { name: "Start a project" });
    await start.press("Enter");
    const fields = page.getByRole("dialog").getByRole("textbox");
    await fields.nth(0).fill("Mina");
    await fields.nth(1).fill("mina@example.com");
    const brief = fields.nth(2);
    await brief.fill("   ");
    await brief.press("Escape");
    await expect(page.locator("textarea")).toHaveCount(0);
    await start.press("Enter");
    await expect(brief).toHaveValue("   ");
    const send = page.getByRole("button", { name: "Send inquiry" });
    await send.press("Enter");
    expect(await brief.evaluate((el) => el.validity.customError)).toBe(true);
    await expect(page.locator("#sent")).toHaveText("0");
    await brief.fill("A design review");
    await send.press("Enter");
    await expect(page.locator("#sent")).toHaveText("1");
  });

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

test("controlled checks keep the app selection on reset unless the app clears it", async ({
  page,
}) => {
  await mount(page, "Controlled");
  const check = page.getByRole("checkbox");
  const toggle = page.getByRole("switch");
  const two = page.getByRole("radio", { name: "Two" });
  const reset = page.getByRole("button", { name: "Reset" });
  await check.press("Space");
  await toggle.press("Space");
  await two.press("Space");
  const selected = { check: "on", switch: "on", radio: "B" };
  await expect.poll(() => submitted(page)).toEqual(selected);
  await reset.press("Enter");
  await expect(page.locator("output")).toHaveText("true,true,B");
  expect(await submitted(page)).toEqual(selected);
  for (const control of [check, toggle, two]) await expect(control).toBeChecked();
  await page.locator("form").evaluate((form) => (form.dataset.clear = "yes"));
  await reset.press("Enter");
  await expect(page.locator("output")).toHaveText("false,false,A");
  expect(await submitted(page)).toEqual({ radio: "A" });
  for (const control of [check, toggle, two]) await expect(control).not.toBeChecked();
});

if (hasNumberField)
  test("combobox resets selection separately from the controlled query", async ({ page }) => {
    await mount(page, "SearchSelection");
    const fruit = page.getByRole("combobox", { name: "Fruit" });
    await fruit.fill("Blue");
    await expect(page.getByRole("option", { name: "Blueberry" })).toBeVisible();
    await fruit.press("ArrowDown");
    await fruit.press("Enter");
    await expect.poll(() => submitted(page)).toEqual({ fruit: "Blueberry" });
    await page.getByRole("button", { name: "Reset" }).press("Enter");
    await expect(fruit).toHaveValue("Apple");
    await expect.poll(() => submitted(page)).toEqual({ fruit: "Apple" });
  });

test("aria-disabled submit actions retain focus without clicking or submitting", async ({
  page,
}) => {
  await mount(page, "Actions");
  for (const name of ["Blocked", "Locked"]) {
    const button = page.getByRole("button", { name, exact: true });
    await button.focus();
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await button.evaluate((el) => el.click());
    await expect(page.locator("output")).toHaveText("0");
  }
  await page.getByRole("button", { name: "Send", exact: true }).press("Enter");
  await expect(page.locator("output")).toHaveText("2");
});

test("slider accessible names identify the operable thumbs", async ({ page }) => {
  await mount(page, "Actions");
  for (const name of ["Volume", "Seats", "Min", "Max"])
    await expect(page.getByRole("slider", { name, exact: true })).toHaveCount(1);
  const volume = page.getByRole("slider", { name: "Volume" });
  await volume.press("ArrowRight");
  await expect(volume).toHaveValue("11");
});

test("transformed OTP paste respects cancellation and read-only inputs", async ({ page }) => {
  await mount(page, "Codes");
  for (const name of ["c0", "c1", "c2", "c3"]) {
    const code = page.locator('input[name="' + name + '"]');
    await code.focus();
    // Exercise the real transform without reading or changing the OS clipboard.
    await code.evaluate((input) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: { getData: () => "12-34" } });
      input.dispatchEvent(event);
    });
    await expect(code).toHaveValue(name === "c3" ? "1234" : "");
  }
  expect(await submitted(page)).toEqual({ c0: "", c1: "", c2: "", c3: "1234" });
  await expect(page.locator("output")).toHaveText("1");
});

test("RTL carousel keeps slides in view and leaves modified arrows alone", async ({ page }) => {
  await mount(page, "Slides");
  const next = page.getByRole("button", { name: "Next slide", exact: true });
  const slides = page.locator('[data-slot="carousel-item"]');
  const position = async (index) =>
    slides
      .nth(index)
      .evaluate((el) =>
        Math.round(
          el.getBoundingClientRect().left -
            el.closest('[data-slot="carousel-content"]').getBoundingClientRect().left,
        ),
      );
  await expect(next).toBeEnabled();
  await next.focus();
  for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) {
    const allowed = await next.evaluate(
      (el, mod) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "ArrowLeft",
            bubbles: true,
            cancelable: true,
            [mod]: true,
          }),
        ),
      modifier,
    );
    expect(allowed).toBe(true);
  }
  expect(await position(0)).toBe(0);
  await next.press("ArrowLeft");
  await expect.poll(() => position(1)).toBe(0);
  await next.press("ArrowRight");
  await expect.poll(() => position(0)).toBe(0);
});

test("invalid archive dates follow valid dates in either sort order", async ({ page }) => {
  await mount(page, "Archive");
  const times = page.locator("time");
  const order = () => times.evaluateAll((nodes) => nodes.map((node) => node.dateTime));
  const dates = ["2025-02-04", "2025-12-31", "2026-01-01"];
  const unavailable = page.getByText("Date unavailable", { exact: true });
  const titles = page.getByText(/^Entry \d$/);
  for (const sort of ["newest", "oldest"]) {
    if (sort === "oldest")
      await page.locator('select:has(option[value="oldest"])').selectOption(sort);
    await expect.poll(order).toEqual(sort === "oldest" ? dates : [...dates].reverse());
    const expected =
      sort === "oldest" ? ["Entry 0", "Entry 3", "Entry 2"] : ["Entry 2", "Entry 3", "Entry 0"];
    // The glass archive shows four posts per page.
    await expect(titles).toHaveText([...expected, "Entry 1", ...(glass ? [] : ["Entry 4"])]);
    await expect(unavailable).toHaveCount(glass ? 1 : 2);
    if (glass) {
      await page.getByRole("button", { name: "Next page" }).press("Enter");
      await expect(titles).toHaveText(["Entry 4"]);
      await expect(unavailable).toHaveCount(1);
      await page.getByRole("button", { name: "Previous page" }).press("Enter");
    }
  }
});

test("release activity counts every valid release after a data refresh", async ({ page }) => {
  await mount(page, "Activity");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Load history" }).press("Enter");
  await expect(rows).toHaveCount(9);
  await expect(rows.first()).toContainText("v1");
  await expect(rows.last()).toContainText("v9");
  await expect(page.locator("#root")).toContainText(/Total (activity|events)\s*45/);
  if (!hasNumberField) {
    const period = page.getByRole("combobox", { name: /Release period/ });
    await expect(period).toContainText("All 9 releases");
    await period.press("Enter");
    await page.getByRole("option", { name: "Latest 3 releases" }).press("Enter");
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText("v7");
    await expect(page.locator("#root")).toContainText(/Total activity\s*24/);
  }
  await page.getByRole("button", { name: "Clear history" }).press("Enter");
  await expect(rows).toHaveCount(0);
  await expect(page.locator("#root")).not.toContainText(/NaN|Infinity|-\d+%/);
});

test("latency rejects impossible percentiles without hiding zero or claiming an empty success", async ({
  page,
}) => {
  await mount(page, "Latency");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Day0");
  await expect(rows.last()).toContainText("Day1");
  await expect(page.locator("#root")).toContainText(/45 ms/);
  await expect(page.locator("#root")).toContainText(/1\s*\/\s*2/);
  await page.getByRole("button", { name: "Clear samples" }).press("Enter");
  await expect(rows).toHaveCount(0);
  await expect(page.locator("#root")).not.toContainText(/within budget|NaN|Infinity/i);
});

test("capacity and revenue variances avoid floating point residue and signed zero", async ({
  page,
}) => {
  await mount(page, "Totals");
  const work = page.locator("#work");
  await expect(work.locator("tbody tr td:last-child")).toHaveText(["+0.1", "-0.1"]);
  await expect(work).toContainText(/Net variance\s*0/);
  await expect(work).toContainText(/Delivered( items)?\s*1\.7/);
  await expect(work).not.toContainText(/0000000|9999999|e-\d+/);
  if (!nativeSelect) {
    const sales = page.locator("#sales");
    await expect(sales).toContainText(/Variance\s*\$0/);
    await expect(sales.locator("tbody tr td:last-child")).toHaveText([
      /^\+?\$0\.20?$/,
      /^-\$0\.20?$/,
    ]);
  }
});

test("timing charts omit invalid durations and preserve zero and fractional milliseconds", async ({
  page,
}) => {
  await mount(page, "Timings");
  const builds = page.locator("#build tbody tr");
  const stages = page.locator("#trace tbody tr");
  await expect(builds).toHaveCount(2);
  await expect(builds.first()).toContainText("CI0");
  await expect(builds.last()).toContainText("CI5");
  await expect(builds.first().locator("td").last()).toHaveText(/^-1(?: sec)?$/);
  await expect(stages).toHaveCount(3);
  await expect(stages.first()).toContainText("Step0");
  await expect(stages.nth(1)).toContainText("Step4");
  await expect(stages.last()).toContainText("Step5");
  await expect(page.locator("#trace")).toContainText("0.3 ms");
  await expect(page.locator("body")).not.toContainText(/NaN|Infinity|0000000/);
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
