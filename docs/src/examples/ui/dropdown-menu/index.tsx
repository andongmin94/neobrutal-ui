"use client";
import { useState } from "react";
import { BookOpen, Copy, FileJson, Palette, Plus, Settings, UploadCloud } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function DropdownMenuDemo() {
  const [feedback, setFeedback] = useState("");
  const [saved, setSaved] = useState(false);
  const [color, setColor] = useState("");
  const command = "npx shadcn@latest add https://neobrutal-ui.andongmin.com/r/dropdown-menu.json";
  async function copyInstall() {
    try {
      await navigator.clipboard.writeText(command);
      setFeedback("Install command copied.");
    } catch {
      setFeedback(command);
    }
  }
  return (
    <div className="grid min-w-0 justify-items-center gap-3">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="noShadow"
              style={color ? { backgroundColor: color, color: "#151515" } : undefined}
            />
          }
        >
          Registry actions
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>neobrutal-ui</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() =>
                window.location.assign("https://neobrutal-ui.andongmin.com/docs/installation")
              }
            >
              <BookOpen aria-hidden="true" />
              Open documentation
            </DropdownMenuItem>
            <DropdownMenuItem onClick={copyInstall}>
              <Copy aria-hidden="true" />
              Copy install command
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                window.location.assign("https://neobrutal-ui.andongmin.com/r/dropdown-menu.json")
              }
            >
              <FileJson aria-hidden="true" />
              Inspect registry JSON
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Palette aria-hidden="true" />
              Apply theme
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>
                <DropdownMenuItem
                  onClick={() => {
                    setColor("#fde047");
                    setFeedback("Yellow theme applied.");
                  }}
                >
                  Yellow
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setColor("#93c5fd");
                    setFeedback("Blue theme applied.");
                  }}
                >
                  Blue
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setColor("#fda4af");
                    setFeedback("Rose theme applied.");
                  }}
                >
                  Rose
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
          <DropdownMenuItem
            onClick={() => {
              setSaved(!saved);
              setFeedback(saved ? "Removed from collection." : "Added to collection.");
            }}
          >
            <Plus aria-hidden="true" />
            {saved ? "Remove from collection" : "Add to collection"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => window.location.assign("https://neobrutal-ui.andongmin.com/styling")}
          >
            <Settings aria-hidden="true" />
            Theme settings
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            <UploadCloud aria-hidden="true" />
            Publish release
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <output className="max-w-full text-sm [overflow-wrap:anywhere]">{feedback}</output>
    </div>
  );
}
