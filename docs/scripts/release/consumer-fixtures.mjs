import { entries, site } from "../release-catalog.mjs";

export const glass = Boolean(site.fullscreen);
export const hasNumberField = entries.some((entry) => entry.name === "number-field");
export const nativeSelect = hasNumberField && !glass;
const ui = glass ? "@/components/liquid-glass" : "@/components/ui";
function chartImport(name, slug) {
  if (glass) return `import { Chart${name} as ${name} } from "${ui}/charts/chart-${slug}";`;
  if (nativeSelect)
    return `import { ${name}Chart as ${name} } from "@/components/blocks/${slug}-chart";`;
  return `import ${name} from "${ui}/chart-${slug}";`;
}

// Compile the same small consumer in memory against the installable sources, without docs state.
export const source = `
import React from "react";
import { createRoot } from "react-dom/client";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "${ui}/input-otp";
import { Command, CommandInput, CommandList, CommandGroup, CommandItem, CommandSeparator } from "${ui}/command";
${!hasNumberField ? `import Payments from "${ui}/data-table";` : glass ? `import { SettingsTemplate as Settings } from "${ui}/templates/template-settings";` : 'import { SettingsPanel as Settings } from "@/components/blocks/settings-panel";'}
import { Input } from "${ui}/input";
import { InputGroup, InputGroupInput } from "${ui}/input-group";
${hasNumberField ? `import { Field, FieldControl } from "${ui}/field";` : ""}
import { Slider } from "${ui}/slider";
import { Checkbox } from "${ui}/checkbox";
import { Switch } from "${ui}/switch";
import { RadioGroup, RadioGroupItem } from "${ui}/radio-group";
import { Select, SelectItem${nativeSelect ? "" : ",SelectTrigger,SelectValue,SelectContent"} } from "${ui}/select";
import { PaginationPrevious, PaginationNext } from "${ui}/pagination";
import { Button } from "${ui}/button";
import { Carousel, CarouselContent, CarouselItem, CarouselNext } from "${ui}/carousel";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "${ui}/dropdown-menu";
${nativeSelect ? "" : chartImport("WorkAllocation", "work-allocation")}
${nativeSelect ? "" : chartImport("SignupConversion", "signup-conversion")}
${hasNumberField ? `import { DatePicker } from "${ui}/date-picker";` : ""}
${glass ? 'import { CmsTemplate as CMS } from "@/components/liquid-glass/templates/template-cms";' : hasNumberField ? 'import { CmsWorkspace as CMS } from "@/components/blocks/cms";' : 'import CMS from "@/blocks/templates/cms-template";'}
${glass ? 'import { LinkHubTemplate as LinkHub } from "@/components/liquid-glass/templates/template-link-hub";' : nativeSelect ? 'import { LinkHub } from "@/components/blocks/link-hub";' : 'import LinkHub from "@/blocks/templates/link-hub-template";'}
import { SidebarProvider } from "${ui}/sidebar";
${chartImport("BuildDuration", "build-duration")}
${chartImport("InstallDiagnostics", "install-diagnostics")}
${chartImport("ReleaseActivity", "release-activity")}
${chartImport("ServiceLatency", "service-latency")}
${glass ? chartImport("Channel", "channel") : ""}
${glass ? chartImport("Conversion", "conversion") : ""}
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

function CommandForm() {
  const [locked, lock] = React.useState(false);
  const [result, set] = React.useState("idle");
  return <form onSubmit={event=>{event.preventDefault();set("submitted")}}>
    <Command label="Tools">
      <CommandInput placeholder="Find tools" />
      <CommandList>
        <CommandItem value="chart 버튼" disabled={locked} onSelect={()=>set("chart")}>Chart 버튼</CommandItem>
        <CommandItem value="report" onSelect={()=>set("report")}>Report</CommandItem>
      </CommandList>
    </Command>
    <button type="button" onClick={()=>lock(true)}>Lock chart</button>
    <button type="submit">Save</button>
    <output>{result}</output>
  </form>;
}

function Track() {
  const [locked, lock] = React.useState(true);
  const [changes, changed] = React.useReducer(n=>n+1,0);
  return <form style={{width:260}}>
    <fieldset disabled={locked}>
      <Slider name="level" dir="rtl" aria-label="Level" defaultValue={[20]} onValueChange={changed}/>
    </fieldset>
    <button type="button" onClick={()=>lock(false)}>Unlock</button>
    <output>{changes}</output>
  </form>;
}

function Groups() {
  const [less,refresh] = React.useReducer(b=>!b,false);
  const links = ["Work","Code","News"].map(group=>({
    id:group, group, detail:"Link",description:"Link",href:"#"+group,label:group+" link",title:group+" link"
  }));
  return <>
    <button onClick={refresh}>Refresh links</button>
    <LinkHub profile={{name:"User",initials:"AB",email:"a@example.com",handle:"user",bio:"Bio"}}
      ${glass ? "destinations" : "links"}={less ? links.slice(1) : links}/>
  </>;
}

function RepeatedLabels() {
  const [short,refresh] = React.useState(false);
  const rows = (short ? [["Fri",23]] : [["Mon",11],["Mon",15],["Fri",23]]).map(([label,n])=>({
    label, day:label, release:label, period:label, sprint:label, build:label,
    p50Ms:1,p95Ms:n,p50:1,p95:n,installs:n,updates:2,planned:3,delivered:n,
    cold:n,warm:1,coldSeconds:n,cachedSeconds:1, stage:label, durationMs:n
  }));
  return <>
    <button onClick={()=>refresh(true)}>Replace history</button>
    <ReleaseActivity data={rows}/>
    <ServiceLatency data={rows}/>
    <BuildDuration data={rows}/>
    <DeliveryCapacity data={rows}/>
    <InstallDiagnostics data={rows}/>
  </>;
}

function FineLatency() {
  return <ServiceLatency data={[{label:"Sat",day:"Sat",p50:1,p50Ms:1,p95Ms:300.0004,p95:300.0004}]} budgetMs={300}/>;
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
function SearchSelection({ pendingClose = false, empty = false }) {
  const [query, setQuery] = React.useState("Apple");
  const actions = React.useRef(null);
  function reset() {
    setQuery("Apple");
    // End the previous popup's exit after the form updates its query, before the next task.
    if (pendingClose) queueMicrotask(() => actions.current?.unmount());
  }
  return <form onReset={reset}>
    <Combobox name="fruit" items={["Apple","Blueberry"]} inputValue={query} onInputValueChange={setQuery} defaultValue={empty ? null : "Apple"}
      actionsRef={actions} onOpenChange={(open, details) => {
        if (pendingClose && !open) details.preventUnmountOnClose();
      }}>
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

function Composition() {
  const [count, submit] = React.useReducer(n => n + 1, 0);
  const search = {
    type:"search",
    onKeyDownCapture: event => {event.currentTarget.dataset.lastKey = event.key;}
  };
  return <form onSubmit={event=>{event.preventDefault();submit()}}>
    <Input aria-label="Title" type="text"/>
    <Input aria-label="Search" {...search}/>
    <InputGroup><InputGroupInput aria-label="Grouped" {...search}/></InputGroup>
    ${
      hasNumberField
        ? `
    <Field name="filter"><FieldControl aria-label="Field" {...search}/></Field>
    <Combobox items={["Alpha","Beta"]}><ComboboxInput aria-label="Fruit" {...search}/></Combobox>
    `
        : ""
    }
    <button type="submit">Save</button>
    <output>{count}</output>
  </form>;
}

function Connected() {
  const [ready, show] = React.useState(false);
  const [revision, redraw] = React.useReducer(n => n+1, 0);
  const groupProps = ${hasNumberField ? "{}" : '{form:"profile"}'};
  const itemProps = ${hasNumberField ? '{form:"profile"}' : "{}"};
  return <>
    <Slider name="size" form="profile" defaultValue={[33]} aria-label="Size"/>
    <InputOTP name="code" form="profile" maxLength={4} aria-label="Code">
      <InputOTPGroup>{[0,1,2,3].map(index => <InputOTPSlot key={index} index={index}/>)}</InputOTPGroup>
    </InputOTP>
    <Checkbox name="agree" form="profile" defaultChecked aria-label="Agree"/>
    <Switch name="digest" form="profile" defaultChecked aria-label="Digest"/>
    <RadioGroup name="plan" defaultValue="free" {...groupProps}>
      {ready && ["free","pro"].map(value => <RadioGroupItem {...itemProps} key={value} value={value} aria-label={value}/>)}
    </RadioGroup>
    <RadioGroup defaultValue="left" {...groupProps}>
      {ready && ["left","right"].map(value => <RadioGroupItem {...itemProps} key={value} value={value} aria-label={value}/>)}
    </RadioGroup>
    <Slider form="" defaultValue={[60]} aria-label="Detached"/>
    <form><button type="reset">Unrelated</button></form>
    <button onClick={()=>show(true)}>Connect</button>
    {ready && <form id="profile"><button type="reset">Reset profile</button></form>}
    <button onClick={redraw}>Redraw {revision}</button>
  </>;
}

function ActionList() {
  return <Command>
    <CommandInput aria-label="Actions" placeholder="Filter actions" />
    <CommandList>
      <CommandGroup heading="Edit"><CommandItem>Undo</CommandItem></CommandGroup>
      <CommandSeparator />
      <CommandGroup heading="File"><CommandItem>Save</CommandItem></CommandGroup>
    </CommandList>
  </Command>;
}

function MenuActions() {
  const [locked, setLocked] = React.useState(true);
  const [opens, increment] = React.useReducer(n => n+1, 0);
  const menu = (trigger, label) => <DropdownMenu onOpenChange={open=>{if(open)increment()}}>
    <DropdownMenuTrigger render={trigger}>{label}</DropdownMenuTrigger>
    <DropdownMenuContent><DropdownMenuItem>Export</DropdownMenuItem></DropdownMenuContent>
  </DropdownMenu>;
  return <>
    {menu(<Button aria-disabled={locked}/>, "Options")}
    ${glass ? '{menu(<Button loading={locked} loadingLabel="Working"/>, "Actions")}' : ""}
    <button onClick={()=>setLocked(false)}>Enable</button>
    <output>{opens}</output>
  </>;
}

function Editor({onSave}) {
  const posts = Array.from({length:18},(_,index)=>({
    id:"p"+index, title:"Entry "+index, summary:"Notes", description:"Notes", body:"Intro",
    status:"${glass ? "Draft" : "draft"}", updatedLabel:"Today"
  }));
  return <CMS ${glass ? "initialArticles" : "initialPosts"}={posts} onSave={onSave}/>;
}

function Topics() {
  const [filtered, toggle] = React.useReducer(x=>!x, false);
  const posts = ["Design","Code"].map((topic,i)=>({
    ${glass ? "...demoPosts[i]," : ""}
    topic, slug:"p"+i, title:"Post "+i, summary:"Notes", readTime:"3 min",
    published:"2026-01-01", publishedAt:"2026-01-01", publishedLabel:"Jan 1"
  }));
  return <>
    <button onClick={toggle}>Refresh topics</button>
    <BlogTemplate posts={filtered ? posts.slice(1) : posts}/>
  </>;
}

${
  hasNumberField
    ? `
function DueDate() {
  const [value, set] = React.useState(new Date(""));
  return <form><DatePicker label="Due" name="due" value={value} onValueChange={set}/></form>;
}`
    : ""
}

${
  nativeSelect
    ? ""
    : `
function Allocation() {
  const work = [0.1, 0.2, -1, NaN, 0].map((hours,i)=>{
    const name = i < 2 ? "Ops" : "Team "+i;
    return {work:name, workstream:name, hours};
  });
  return <WorkAllocation data={work}/>;
}

function Funnel() {
  const [last, set] = React.useState(-5);
  const data = [100,35,last].map((people,i)=>({stage:"Stage "+i,people}));
  return <>
    <button onClick={()=>set(110)}>Increasing stages</button>
    <button onClick={()=>set(0)}>Zero completed</button>
    <SignupConversion data={data}/>
  </>;
}`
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

${
  glass
    ? `
function Traffic() {
  const data = [[10,5],[5,7],[-3,2],[0,0],[4,-8],[0,1],[1.5,1]].map(([visits,converted],i) =>
    ({visits,converted,channel:"Channel"+i,label:"Day"+i}));
  const sales = [[3,4],[2,NaN],[Infinity,1],[null,null]].map(([revenue,target],i) =>
    ({label:"Day"+i,revenue,target}));
  return <>
    <div id="channels"><Channel data={data}/></div>
    <div id="conversion"><Conversion data={data}/></div>
    <div id="sales"><RevenueTarget data={sales}/></div>
  </>;
}`
    : ""
}

function Totals() {
  const work = [[0.3,0.4],[1.4,1.3],[-4,6],[5,-1],[NaN,2],[4,Infinity]].map(([planned,delivered],i) =>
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

function holdSave(draft) {
  window.attempts = (window.attempts ?? 0) + 1;
  return new Promise((resolve,reject) => {
    window.completeSave = () => resolve(draft);
    window.failSave = () => reject(Error("Retry"));
  });
}
const PendingEditor = () => <Editor onSave={holdSave}/>;
const PendingRecords = () => <Records onSave={holdSave}/>;
const PendingSettings = () => <Settings
  initialValues={{name:"Alex", displayName:"Alex",projectUpdates:true, email:"alex@example.com",bio:"About me",notifications:true,weeklyDigest:false}}
  onSave={holdSave}
/>;

function Records({onSave = async draft=>({...draft,id:"k1"}), dueDate="2026-11-05"}) {
  const records = ["Alpha","Beta","Gamma"].map((name,i) => ({
    id:"k"+i, name, title:name, owner:"Mina", status:"${glass ? "Active" : "active"}", dueDate,updated:"2026-11-05"
  }));
  return <DataManagerTemplate initialRecords={records} onSave={onSave}/>;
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
const Example = {
  CommandForm, Track, Groups, RepeatedLabels, FineLatency,
  Composition, Controls, Guards, Controlled, Actions, Slides, Archive, Timings, Codes, Report,
  Plans, Shortcuts, Activity, Latency, Totals, Connected, ActionList, MenuActions, Topics, Editor,
  ${hasNumberField ? "Ticker, Records, SearchSelection, DueDate, PendingEditor, PendingSettings, PendingRecords, ClosingSelection: () => <SearchSelection pendingClose/>, EmptySelection: () => <SearchSelection pendingClose empty/>," : "Payments,"}
  ${nativeSelect ? 'InvalidRecord: () => <Records dueDate="2026-02-30" onSave={async record=>{window.savedRecord=record;return record}}/>,' : ""}
  ${glass ? "Inquiry, Dates, Traffic," : ""}
  ${nativeSelect ? "" : "Allocation, Funnel,"}
}[document.body.dataset.example];
createRoot(document.querySelector("#root")).render(<Example/>);
`;
