"use client";

import { CheckIcon, ChevronsUpDown } from "lucide-react";

import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { cn } from "@/lib/utils";

const frameworks = [
  {
    value: "next.js",
    label: "Next.js",
  },
  {
    value: "sveltekit",
    label: "SvelteKit",
  },
  {
    value: "nuxt.js",
    label: "Nuxt.js",
  },
  {
    value: "remix",
    label: "Remix",
  },
  {
    value: "astro",
    label: "Astro",
  },
];

export default function FrameworkCombobox() {
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState("");
  const contentId = React.useId();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {/* A button-backed select-only combobox follows the ARIA combobox pattern. */}
      <PopoverTrigger
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || open) return;
          event.preventDefault();
          setOpen(true);
        }}
        render={
          <Button
            variant="noShadow"
            role="combobox"
            aria-label="Select a framework"
            aria-expanded={open}
            aria-controls={open ? contentId : undefined}
            className="w-full justify-between md:max-w-[200px]"
          />
        }
      >
        {value
          ? frameworks.find((framework) => framework.value === value)?.label
          : "Select framework..."}
        <ChevronsUpDown />
      </PopoverTrigger>
      <PopoverContent
        id={contentId}
        aria-label="Choose a framework"
        className="w-(--anchor-width) border-0 p-0"
      >
        <Command className="**:data-[slot=command-input-wrapper]:h-11">
          <CommandInput placeholder="Search framework..." />
          <CommandList className="p-1">
            <CommandEmpty>No framework found.</CommandEmpty>
            <CommandGroup>
              {frameworks.map((framework) => (
                <CommandItem
                  key={framework.value}
                  value={framework.value}
                  onSelect={(currentValue) => {
                    setValue(currentValue === value ? "" : currentValue);
                    setOpen(false);
                  }}
                >
                  {framework.label}
                  <CheckIcon
                    className={cn(
                      "ml-auto",
                      value === framework.value ? "opacity-100" : "opacity-0",
                    )}
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
