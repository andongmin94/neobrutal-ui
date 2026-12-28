import * as React from "react";
import { createRoot } from "react-dom/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { ChartContainer, ChartLegendContent, ChartTooltipContent } from "@/components/ui/chart";
import ChartSignupConversion from "@/components/ui/chart-signup-conversion";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";

function BadgeFixture() {
  const outer = React.useRef<HTMLSpanElement>(null);
  const inner = React.useRef<HTMLAnchorElement>(null);
  const [sameRef, setSameRef] = React.useState(false);
  const [calls, setCalls] = React.useState<string[]>([]);
  React.useEffect(
    () => setSameRef(outer.current === inner.current && inner.current?.tagName === "A"),
    [],
  );
  return (
    <section aria-label="Badge composition">
      <Badge
        ref={outer}
        onClick={() => setCalls((current) => [...current, "outer"])}
        style={{ color: "rgb(200, 0, 0)" }}
        render={
          <a
            ref={inner}
            href="#destination"
            style={{ fontWeight: 700 }}
            onClick={() => setCalls((current) => [...current, "inner"])}
          >
            Published
          </a>
        }
      />
      <output data-testid="badge-refs">{String(sameRef)}</output>
      <output data-testid="badge-calls">{calls.join(",")}</output>
    </section>
  );
}

function InputFixture() {
  const [calls, setCalls] = React.useState(0);
  const [cancelled, setCancelled] = React.useState(0);
  const [customButtonCalls, setCustomButtonCalls] = React.useState(0);
  return (
    <section aria-label="Input composition">
      <InputGroup>
        <InputGroupAddon data-testid="normal-addon" onClick={() => setCalls((value) => value + 1)}>
          Search
        </InputGroupAddon>
        <InputGroupInput aria-label="Search field" />
        <InputGroupAddon
          data-testid="cancelled-addon"
          onClick={(event) => {
            event.preventDefault();
            setCancelled((value) => value + 1);
          }}
        >
          Cancel focus
        </InputGroupAddon>
        <InputGroupAddon>
          <InputGroupButton>Keep button focus</InputGroupButton>
        </InputGroupAddon>
        <InputGroupAddon>
          <InputGroupButton
            nativeButton={false}
            render={<div />}
            onClick={() => setCustomButtonCalls((value) => value + 1)}
          >
            <span>Keep custom button focus</span>
          </InputGroupButton>
        </InputGroupAddon>
        <InputGroupAddon>
          <a href="#input-help">
            <span>Input help</span>
          </a>
        </InputGroupAddon>
      </InputGroup>
      <output data-testid="addon-calls">{calls}</output>
      <output data-testid="addon-cancelled">{cancelled}</output>
      <output data-testid="addon-custom-button-calls">{customButtonCalls}</output>
    </section>
  );
}

function InputGroupDisabledFixture() {
  return (
    <section
      aria-label="Input group disabled states"
      style={{ display: "grid", gap: 16, width: 320 }}
    >
      <InputGroup data-testid="disabled-addon-group">
        <InputGroupInput aria-label="Editable message" defaultValue="Draft" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton disabled>Send</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup data-testid="disabled-input-group">
        <InputGroupInput aria-label="Disabled message" defaultValue="Unavailable" disabled />
      </InputGroup>
      <InputGroup data-testid="disabled-textarea-group">
        <InputGroupTextarea aria-label="Disabled notes" defaultValue="Unavailable" disabled />
      </InputGroup>
    </section>
  );
}

function InputGroupDirectionFixture() {
  const direction = new URLSearchParams(location.search).get("direction") === "rtl" ? "rtl" : "ltr";
  const [actions, setActions] = React.useState(0);
  return (
    <section dir={direction} style={{ display: "grid", gap: 16, width: 480 }}>
      {(["text", "button", "kbd"] as const).flatMap((kind) =>
        (["inline-start", "inline-end"] as const).map((align) => (
          <InputGroup key={`${kind}-${align}`} data-testid={`${kind}-${align}`}>
            <InputGroupAddon align={align}>
              {kind === "button" ? (
                <InputGroupButton onClick={() => setActions((current) => current + 1)}>
                  Action
                </InputGroupButton>
              ) : kind === "kbd" ? (
                <kbd>K</kbd>
              ) : (
                <InputGroupText>Unit</InputGroupText>
              )}
            </InputGroupAddon>
            <InputGroupInput aria-label={`${kind} ${align} field`} defaultValue="Initial value" />
          </InputGroup>
        )),
      )}
      <output data-testid="input-group-actions">{actions}</output>
    </section>
  );
}

function TabsDirectionFixture() {
  const direction = new URLSearchParams(location.search).get("direction") === "rtl" ? "rtl" : "ltr";
  return (
    <Tabs
      data-testid="vertical-tabs"
      dir={direction}
      orientation="vertical"
      defaultValue="overview"
      style={{ width: 480 }}
    >
      <TabsList variant="line" aria-label="Directional views">
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>
      <TabsContent value="overview">
        <p>Overview panel</p>
        <Tabs data-testid="nested-horizontal-tabs" defaultValue="details">
          <TabsList variant="line" aria-label="Nested views">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
          <TabsContent value="details">Nested details panel</TabsContent>
          <TabsContent value="activity">Nested activity panel</TabsContent>
        </Tabs>
      </TabsContent>
      <TabsContent value="history">History panel</TabsContent>
    </Tabs>
  );
}

function NarrowTabsFixture() {
  const direction = new URLSearchParams(location.search).get("direction") === "rtl" ? "rtl" : "ltr";
  const views = [
    "Overview",
    "Activity",
    "Permissions",
    "Audit history",
    "Release notes and deployment history",
  ];

  return (
    <section className="grid w-[200px] gap-4">
      {(["default", "line"] as const).map((variant) => (
        <Tabs key={variant} dir={direction} defaultValue={views[0]}>
          <TabsList variant={variant} aria-label={`${variant} views`}>
            {views.map((view) => (
              <TabsTrigger key={view} value={view}>
                {view}
              </TabsTrigger>
            ))}
          </TabsList>
          {views.map((view) => (
            <TabsContent key={view} value={view}>
              {view} panel
            </TabsContent>
          ))}
        </Tabs>
      ))}
    </section>
  );
}

function CarouselFixture() {
  const [blocked, setBlocked] = React.useState(false);
  const [locked, setLocked] = React.useState(false);
  const [nextCalls, setNextCalls] = React.useState(0);
  const [previousCalls, setPreviousCalls] = React.useState(0);
  const [api, setApi] = React.useState<CarouselApi>();
  const [selected, setSelected] = React.useState(0);
  const orientation =
    new URLSearchParams(location.search).get("orientation") === "vertical"
      ? "vertical"
      : "horizontal";
  const direction = new URLSearchParams(location.search).get("direction") === "rtl" ? "rtl" : "ltr";
  React.useEffect(() => {
    if (!api) return;
    const onSelect = () => setSelected(api.selectedScrollSnap());
    onSelect();
    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api]);
  return (
    <section aria-label="Carousel composition" dir={direction}>
      <Button onClick={() => setBlocked((value) => !value)} aria-pressed={blocked}>
        Block next navigation
      </Button>
      <Button onClick={() => setLocked((value) => !value)} aria-pressed={locked}>
        Lock navigation buttons
      </Button>
      <Carousel
        aria-label="Composed slides"
        tabIndex={0}
        orientation={orientation}
        opts={{ direction }}
        setApi={setApi}
        style={{ width: 300, marginBlock: 48 }}
        onKeyDown={(event) => {
          if (blocked) event.preventDefault();
        }}
      >
        <CarouselContent
          style={{ display: "flex", height: orientation === "vertical" ? 180 : undefined }}
        >
          {["One", "Two", "Three"].map((title) => (
            <CarouselItem key={title} style={{ flex: "0 0 100%", minWidth: 0, minHeight: 0 }}>
              {title}
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious
          disabled={locked}
          onClick={() => setPreviousCalls((value) => value + 1)}
        />
        <CarouselNext
          disabled={locked}
          onClick={(event) => {
            setNextCalls((value) => value + 1);
            if (blocked) event.preventDefault();
          }}
        />
      </Carousel>
      <output data-testid="next-calls">{nextCalls}</output>
      <output data-testid="previous-calls">{previousCalls}</output>
      <output data-testid="carousel-selection">{selected}</output>
    </section>
  );
}

function SidebarControls() {
  const { state } = useSidebar();
  const [cancel, setCancel] = React.useState(false);
  const [calls, setCalls] = React.useState(0);
  const [railCalls, setRailCalls] = React.useState(0);
  const [disabledCalls, setDisabledCalls] = React.useState(0);
  return (
    <>
      <Button aria-pressed={cancel} onClick={() => setCancel((value) => !value)}>
        Cancel sidebar toggle
      </Button>
      <SidebarTrigger
        onClick={(event) => {
          setCalls((value) => value + 1);
          if (cancel) event.preventDefault();
        }}
      />
      <SidebarRail onClick={() => setRailCalls((value) => value + 1)} />
      <SidebarMenuButton
        disabled
        tooltip="Unavailable action"
        onClick={() => setDisabledCalls((value) => value + 1)}
      >
        Unavailable action
      </SidebarMenuButton>
      <output data-testid="sidebar-state">{state}</output>
      <output data-testid="sidebar-calls">{calls}</output>
      <output data-testid="rail-calls">{railCalls}</output>
      <output data-testid="disabled-calls">{disabledCalls}</output>
    </>
  );
}

function SidebarFixture() {
  const [observed, setObserved] = React.useState<boolean>();
  return (
    <section aria-label="Sidebar composition">
      <SidebarProvider defaultOpen={false} onOpenChange={setObserved}>
        <SidebarControls />
        <output data-testid="sidebar-observed">{String(observed)}</output>
      </SidebarProvider>
    </section>
  );
}

function SidebarFormFixture() {
  const [submissions, setSubmissions] = React.useState(0);
  const Control =
    new URLSearchParams(location.search).get("control") === "action"
      ? SidebarMenuAction
      : SidebarMenuButton;
  const controlStyle = { position: "static", width: "auto", height: "auto", padding: 8 } as const;
  return (
    <SidebarProvider className="min-h-0">
      <form
        style={{ display: "grid", gap: 16 }}
        onSubmit={(event) => {
          event.preventDefault();
          setSubmissions((value) => value + 1);
        }}
      >
        <Control style={controlStyle}>Default action</Control>
        <Control style={controlStyle} render={<button aria-label="Rendered action" />}>
          Rendered action
        </Control>
        <Control style={controlStyle} render={(props) => <button {...props} />}>
          Callback action
        </Control>
        <Control style={controlStyle} type="submit" render={<button aria-label="Submit form" />}>
          Submit form
        </Control>
        <Control
          style={controlStyle}
          render={<button type="submit" aria-label="Submit from rendered button" />}
        >
          Submit from rendered button
        </Control>
        <Control
          style={controlStyle}
          nativeButton={false}
          render={<a href="#destination" aria-label="Navigation link" />}
        >
          Navigation link
        </Control>
        <output data-testid="sidebar-form-submissions">{submissions}</output>
      </form>
    </SidebarProvider>
  );
}

function SelectFixture({ removal = false, cancelClear = false }) {
  const [value, setValue] = React.useState<string | null>("a");
  const [hasAlpha, setHasAlpha] = React.useState(true);
  const [calls, setCalls] = React.useState<(string | null)[]>([]);
  return (
    <section aria-label="Select controlled state">
      <output data-testid="selection-value">{value ?? "null"}</output>
      <output data-testid="selection-calls">{JSON.stringify(calls)}</output>
      <Button onClick={() => setHasAlpha(false)}>Remove Alpha</Button>
      <Select
        name="selection"
        value={value}
        items={[
          ...(hasAlpha ? [{ value: "a", label: "Alpha" }] : []),
          { value: "b", label: "Bravo" },
        ]}
        onValueChange={(nextValue, details) => {
          setCalls((current) => [...current, nextValue]);
          if (nextValue === null && cancelClear) details.cancel();
          else setValue(nextValue);
        }}
      >
        <SelectTrigger aria-label="Selection">
          <SelectValue placeholder="No selection" />
        </SelectTrigger>
        <SelectContent>
          {hasAlpha && <SelectItem value="a">Alpha</SelectItem>}
          <SelectItem value="b">Bravo</SelectItem>
          {!removal && <SelectItem value={null}>Clear selection</SelectItem>}
        </SelectContent>
      </Select>
    </section>
  );
}

function SelectDirectionFixture() {
  const direction = new URLSearchParams(location.search).get("direction") === "rtl" ? "rtl" : "ltr";
  const aligned = new URLSearchParams(location.search).get("aligned") !== "false";
  const options = [
    { value: "a", label: "Alpha" },
    { value: "b", label: "Bravo" },
  ];

  return (
    <section dir={direction} className="max-w-xs" data-testid="select-direction">
      <Select dir={direction} defaultValue="a" items={options} name="directional-selection">
        <SelectTrigger
          aria-label="Directional selection"
          style={aligned ? undefined : { width: 224 }}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          alignItemWithTrigger={aligned}
          align={aligned ? undefined : "start"}
          style={aligned ? undefined : { width: 320 }}
        >
          <SelectGroup>
            <SelectLabel>Options</SelectLabel>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                <span data-testid={`select-${option.value}-text`}>{option.label}</span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </section>
  );
}

const workspaceItems = Array.from({ length: 80 }, (_, index) => ({
  value: `workspace-${index}`,
  label: `Workspace ${index + 1}`,
}));

function LongSelectFixture() {
  const aligned = new URLSearchParams(location.search).get("aligned") === "true";
  return (
    <div style={{ paddingTop: aligned ? 120 : 0 }}>
      <Select defaultValue="workspace-39" items={workspaceItems}>
        <SelectTrigger aria-label="Workspace">
          <SelectValue placeholder="Choose workspace" />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={aligned}>
          {workspaceItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function EmptyCommandFixture() {
  const [loaded, setLoaded] = React.useState(false);
  return (
    <>
      <Button onClick={() => setLoaded((current) => !current)}>Toggle available options</Button>
      <Command>
        <CommandInput placeholder="Find options" />
        <CommandList>
          <CommandEmpty>No options available</CommandEmpty>
          {loaded && <CommandItem>Loaded option</CommandItem>}
        </CommandList>
      </Command>
    </>
  );
}

function SwitchFixture() {
  const [checked, setChecked] = React.useState(true);
  return (
    <>
      {(["ltr", "rtl"] as const).map((direction) => (
        <div key={direction} dir={direction}>
          {(["default", "sm"] as const).map((size) => (
            <Switch
              key={size}
              size={size}
              checked={checked}
              onCheckedChange={setChecked}
              aria-label={`${direction} ${size}`}
            />
          ))}
        </div>
      ))}
    </>
  );
}

function LongAlertFixture() {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button />}>Open long confirmation</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Archive all project records?</AlertDialogTitle>
          <AlertDialogDescription>
            {Array.from(
              { length: 8 },
              () =>
                "The records will leave the active review queue. Review each consequence before confirming this operation. ",
            ).join("")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep active</AlertDialogCancel>
          <AlertDialogAction>Archive records</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ChartHtmlPropsFixture() {
  const tooltip = React.useRef<HTMLDivElement>(null);
  const legend = React.useRef<HTMLDivElement>(null);
  const [refs, setRefs] = React.useState("");
  const [tooltipCalls, setTooltipCalls] = React.useState(0);
  const [legendCalls, setLegendCalls] = React.useState(0);
  React.useEffect(() => setRefs(`${tooltip.current?.id},${legend.current?.id}`), []);
  return (
    <>
      <ChartContainer
        config={{ visits: { label: "Visits", color: "blue" } }}
        style={{ width: 300, height: 200 }}
      >
        <div style={{ width: 300, height: 200 }}>
          <ChartTooltipContent
            active
            payload={[{ graphicalItemId: "visits", dataKey: "visits", name: "Visits", value: 120 }]}
            htmlProps={{
              id: "composition-tooltip",
              ref: tooltip,
              onClick: () => setTooltipCalls((current) => current + 1),
            }}
          />
          <ChartLegendContent
            payload={[{ dataKey: "visits", value: "Visits", color: "blue", type: "square" }]}
            htmlProps={{
              id: "composition-legend",
              ref: legend,
              onClick: () => setLegendCalls((current) => current + 1),
            }}
          />
        </div>
      </ChartContainer>
      <output data-testid="chart-refs">{refs}</output>
      <output data-testid="tooltip-calls">{tooltipCalls}</output>
      <output data-testid="legend-calls">{legendCalls}</output>
    </>
  );
}

function SonnerFixture() {
  const appearance = new URLSearchParams(location.search).get("appearance") ?? "default";
  return (
    <>
      <Button
        onClick={() =>
          toast("Preferences saved", { description: "Your workspace preferences are up to date." })
        }
      >
        Show configured notification
      </Button>
      <Toaster
        toastOptions={{
          duration: 1500,
          closeButton: true,
          ...(appearance !== "default"
            ? { classNames: { description: "consumer-description" } }
            : {}),
          ...(appearance === "native" ? { unstyled: false } : {}),
        }}
      />
    </>
  );
}

const surface = new URLSearchParams(location.search).get("surface");
if (surface) await import("./component-composition.css");

const fixtures = {
  "input-group-disabled": <InputGroupDisabledFixture />,
  "input-group-direction": <InputGroupDirectionFixture />,
  "tabs-direction": <TabsDirectionFixture />,
  "tabs-narrow": <NarrowTabsFixture />,
  "sidebar-form": <SidebarFormFixture />,
  "carousel-keyboard": (
    <div style={{ padding: 64 }}>
      <CarouselFixture />
    </div>
  ),
  "select-clear": <SelectFixture />,
  "select-remove": <SelectFixture removal />,
  "select-cancel": <SelectFixture cancelClear />,
  "select-direction": <SelectDirectionFixture />,
  "select-long": <LongSelectFixture />,
  "command-empty": <EmptyCommandFixture />,
  switch: <SwitchFixture />,
  "alert-long": <LongAlertFixture />,
  "chart-long-stages": (
    <ChartSignupConversion
      data={[
        { stage: "AccountRegistrationStarted", people: 240 },
        { stage: "이메일 인증 완료 고객", people: 186 },
      ]}
    />
  ),
  "chart-html-props": <ChartHtmlPropsFixture />,
  "sonner-options": <SonnerFixture />,
};

createRoot(document.getElementById("root")!).render(
  surface && surface in fixtures ? (
    <main style={{ padding: 16 }}>{fixtures[surface as keyof typeof fixtures]}</main>
  ) : (
    <>
      <BadgeFixture />
      <InputFixture />
      <CarouselFixture />
      <SidebarFixture />
    </>
  ),
);
