"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";

import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

function Button({
  className,
  variant = "default",
  size = "default",
  onClickCapture,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  const ariaDisabled = props["aria-disabled"];
  const blocked = ariaDisabled === true || ariaDisabled === "true";
  return (
    <ButtonPrimitive
      data-slot="button"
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
