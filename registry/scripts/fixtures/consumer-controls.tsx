"use client";
import { useState } from "react";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import * as D from "@/components/ui/dropdown-menu";
import * as C from "@/components/ui/context-menu";
import * as M from "@/components/ui/menubar";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
} from "@/components/ui/drawer";
import Activity from "@/activity";
import Records from "@/records";

function Code({ readOnly }: { readOnly: boolean }) {
  const [captures, setCaptures] = useState(0);
  const [changes, setChanges] = useState(0);
  return (
    <div data-paste={readOnly ? "locked" : "editable"}>
      <InputOTP
        defaultValue="1234"
        maxLength={4}
        readOnly={readOnly}
        aria-label={readOnly ? "Locked code" : "Editable code"}
        onPasteCapture={() => setCaptures((c) => c + 1)}
        onChange={() => setChanges((c) => c + 1)}
        pasteTransformer={(text) => text.replaceAll("-", "")}
      >
        <InputOTPGroup>
          {[0, 1, 2, 3].map((index) => (
            <InputOTPSlot key={index} index={index} />
          ))}
        </InputOTPGroup>
      </InputOTP>
      <output>
        {captures}/{changes}
      </output>
    </div>
  );
}

function Menus({ dir }: { dir: "ltr" | "rtl" }) {
  const [action, setAction] = useState("");
  return (
    <DirectionProvider direction={dir}>
      <section
        dir={dir}
        data-menus={dir}
        style={{ display: "grid", justifyItems: "center", gap: 12 }}
      >
        <D.DropdownMenu>
          <D.DropdownMenuTrigger>Dropdown</D.DropdownMenuTrigger>
          <D.DropdownMenuContent align="start">
            <D.DropdownMenuSub>
              <D.DropdownMenuSubTrigger>Export</D.DropdownMenuSubTrigger>
              <D.DropdownMenuSubContent>
                <D.DropdownMenuItem onClick={() => setAction("Dropdown")}>JSON</D.DropdownMenuItem>
              </D.DropdownMenuSubContent>
            </D.DropdownMenuSub>
          </D.DropdownMenuContent>
        </D.DropdownMenu>
        <C.ContextMenu>
          <C.ContextMenuTrigger tabIndex={0}>Context</C.ContextMenuTrigger>
          <C.ContextMenuContent>
            <C.ContextMenuSub>
              <C.ContextMenuSubTrigger>Export</C.ContextMenuSubTrigger>
              <C.ContextMenuSubContent>
                <C.ContextMenuItem onClick={() => setAction("Context")}>JSON</C.ContextMenuItem>
              </C.ContextMenuSubContent>
            </C.ContextMenuSub>
          </C.ContextMenuContent>
        </C.ContextMenu>
        <M.Menubar aria-label={"File menu " + dir}>
          <M.MenubarMenu>
            <M.MenubarTrigger>File</M.MenubarTrigger>
            <M.MenubarContent>
              <M.MenubarSub>
                <M.MenubarSubTrigger>Export</M.MenubarSubTrigger>
                <M.MenubarSubContent>
                  <M.MenubarItem onClick={() => setAction("File")}>JSON</M.MenubarItem>
                </M.MenubarSubContent>
              </M.MenubarSub>
            </M.MenubarContent>
          </M.MenubarMenu>
        </M.Menubar>
        <output>{action}</output>
      </section>
    </DirectionProvider>
  );
}

function OverlayCases() {
  const [clicks, setClicks] = useState(0);
  return (
    <div data-overlay-cases="" className="flex flex-wrap gap-3">
      <button
        type="button"
        data-background=""
        className="min-h-10"
        onClick={() => setClicks((n) => n + 1)}
      >
        Background {clicks}
      </button>
      {[true, false].map((modal) => {
        const mode = modal ? "Modal" : "Nonmodal";
        return (
          <div key={mode} className="flex gap-3">
            <Dialog modal={modal}>
              <DialogTrigger className="min-h-10">{mode} dialog</DialogTrigger>
              <DialogContent>
                <DialogTitle>{mode} dialog</DialogTitle>
                <DialogDescription>Background input test</DialogDescription>
                <DialogClose>Dismiss</DialogClose>
              </DialogContent>
            </Dialog>
            <Drawer modal={modal}>
              <DrawerTrigger className="min-h-10">{mode} drawer</DrawerTrigger>
              <DrawerContent>
                <DrawerTitle>{mode} drawer</DrawerTitle>
                <DrawerDescription>Background input test</DrawerDescription>
                <DrawerClose>Dismiss</DrawerClose>
              </DrawerContent>
            </Drawer>
          </div>
        );
      })}
    </div>
  );
}

const payments = Array.from({ length: 11 }, (_, i) => ({
  id: String(i),
  status: "success" as const,
  amount: i + 1,
  email: "user" + String(i).padStart(2, "0") + "@example.com",
}));
const label = "MobileAcquisitionReleaseWithLongUnbrokenLabel";
export default function ConsumerControls() {
  const [changed, setChanged] = useState(false);
  return (
    <details data-regressions="" className="min-w-0">
      <summary style={{ color: "CanvasText", backgroundColor: "Canvas" }}>
        Installed component checks
      </summary>
      <OverlayCases />
      <Code readOnly />
      <Code readOnly={false} />
      <Menus dir="ltr" />
      <Menus dir="rtl" />
      <div data-records="">
        <Records data={payments} />
      </div>
      <div data-activity="" className="min-w-0">
        <button type="button" onClick={() => setChanged(true)}>
          Refresh series
        </button>
        <Activity
          data={[
            { release: label, installs: changed ? 60 : 30, updates: changed ? 20 : 10 },
            { release: "Next", installs: 5, updates: 5 },
          ]}
        />
      </div>
    </details>
  );
}
