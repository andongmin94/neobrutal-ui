"use client";

import { useFormReset } from "@/hooks/use-form-reset";

import * as React from "react";
import { OTPInput, OTPInputContext } from "input-otp";

import { cn } from "@/lib/utils";
import { DotIcon } from "lucide-react";

function InputOTP({
  className,
  containerClassName,
  onPaste,
  onPasteCapture,
  ...props
}: React.ComponentProps<typeof OTPInput> & {
  containerClassName?: string;
}) {
  const reset = useFormReset<HTMLInputElement>(props.value !== undefined, props.ref, props.form);
  return (
    <OTPInput
      key={reset.key}
      data-slot="input-otp"
      containerClassName={cn(
        "cn-input-otp flex min-w-0 max-w-full items-center gap-2 has-disabled:opacity-50",
        containerClassName,
      )}
      spellCheck={false}
      className={cn("disabled:cursor-not-allowed", className)}
      {...props}
      ref={reset.ref}
      onPasteCapture={(event) => {
        onPasteCapture?.(event);
        // input-otp transforms the clipboard before calling its own onPaste.
        if (!event.currentTarget.readOnly && !event.isPropagationStopped()) onPaste?.(event);
        if (event.currentTarget.readOnly || event.defaultPrevented) event.stopPropagation();
      }}
    />
  );
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-group"
      className={cn("flex min-w-0 items-center", className)}
      {...props}
    />
  );
}

function InputOTPSlot({
  index,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  index: number;
}) {
  const inputOTPContext = React.useContext(OTPInputContext);
  const { char, placeholderChar, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {};

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive}
      className={cn(
        "relative flex h-10 w-10 min-w-0 items-center justify-center border-y-2 border-e-2 border-input bg-secondary-background text-sm font-base text-foreground transition-all motion-reduce:transition-none first:rounded-s-base first:border-s-2 last:rounded-e-base data-[active=true]:z-10 data-[active=true]:ring-1 data-[active=true]:ring-ring",
        className,
      )}
      {...props}
    >
      {char ?? (placeholderChar && <span className="text-foreground/65">{placeholderChar}</span>)}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-4 w-px animate-caret-blink bg-current duration-1000 motion-reduce:animate-none" />
        </div>
      )}
    </div>
  );
}

function InputOTPSeparator({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-separator"
      className={cn("flex items-center [&_svg:not([class*='size-'])]:size-4", className)}
      role="separator"
      {...props}
    >
      <DotIcon />
    </div>
  );
}

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator };
