"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";

import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

function Button({
  className,
  variant = "default",
  size = "default",
  "aria-disabled": ariaDisabled,
  onClickCapture,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  const blocked = ariaDisabled === true || ariaDisabled === "true";
  return (
    <ButtonPrimitive
      data-slot="button"
      aria-disabled={ariaDisabled}
      onClickCapture={
        blocked
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
            }
          : onClickCapture
      }
      className={
        typeof className === "function"
          ? (state) => cn(buttonVariants({ variant, size }), className(state))
          : cn(buttonVariants({ variant, size }), className)
      }
      {...props}
    />
  );
}

export { Button };
