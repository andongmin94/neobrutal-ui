"use client";

import { Input as InputPrimitive } from "@base-ui/react/input";
import * as React from "react";

import { cn } from "@/lib/utils";

// A composition key can otherwise submit the form or clear the whole search, including committed text.
export function guardInputComposition(event: React.KeyboardEvent<HTMLInputElement>) {
  if (!event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) return;
  if (event.key === "Enter" || (event.key === "Escape" && event.currentTarget.type === "search")) {
    event.preventDefault();
  }
}

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "flex h-10 w-full rounded-base border-2 border-input bg-secondary-background selection:bg-main selection:text-main-foreground px-3 py-2 text-sm font-base text-foreground file:border-0 file:bg-transparent file:text-sm file:font-heading placeholder:text-foreground/50 focus-visible:border-ring focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
      onKeyDownCapture={(event) => {
        guardInputComposition(event);
        props.onKeyDownCapture?.(event);
      }}
    />
  );
}

export { Input };
