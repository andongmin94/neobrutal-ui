import { Check, ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";

const checks = ["Registry schema valid", "Next.js consumer built", "Vite consumer built"];

export default function PopoverDemo() {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="noShadow" />}>View release status</PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PopoverTitle>Release candidate</PopoverTitle>
          <span className="shrink-0 rounded-base border-2 border-border bg-main px-2 py-1 text-xs font-heading text-main-foreground">
            Ready
          </span>
        </div>
        <PopoverDescription className="mt-1 text-sm">
          All required consumer checks completed successfully.
        </PopoverDescription>
        <ul className="mt-3 divide-y-2 divide-border border-y-2 border-border">
          {checks.map((check) => (
            <li key={check} className="flex items-center gap-3 py-2 text-sm">
              <Check className="size-4 shrink-0" aria-hidden="true" />
              {check}
            </li>
          ))}
        </ul>
        <a
          href="/docs/registry"
          className="mt-3 inline-flex items-center gap-2 text-sm font-heading underline underline-offset-4"
        >
          Review registry guidance
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </PopoverContent>
    </Popover>
  );
}
