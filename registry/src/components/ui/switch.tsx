"use client";

import { useFormReset } from "@/hooks/use-form-reset";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "@/lib/utils";

type SwitchProps = SwitchPrimitive.Root.Props & {
  size?: "sm" | "default";
};

function Switch({ className, nativeButton, render, size = "default", ...props }: SwitchProps) {
  const usesDefaultButton = render === undefined;

  const reset = useFormReset<HTMLInputElement>(
    props.checked !== undefined,
    props.inputRef,
    props.form,
  );
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      nativeButton={nativeButton ?? usesDefaultButton}
      render={render ?? <button type="button" />}
      key={reset.key}
      {...props}
      inputRef={reset.ref}
      className={(state) =>
        cn(
          "peer group/switch relative inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-border bg-secondary-background transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring data-[size=default]:h-6 data-[size=default]:w-12 data-[size=sm]:h-5 data-[size=sm]:w-10 data-checked:bg-main data-unchecked:bg-secondary-background data-disabled:cursor-not-allowed data-disabled:opacity-50",
          typeof className === "function" ? className(state) : className,
        )
      }
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full border-2 border-border bg-white ring-0 transition-transform motion-reduce:transition-none group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-6 group-data-[size=sm]/switch:data-checked:translate-x-5 data-unchecked:translate-x-1 rtl:group-data-[size=default]/switch:data-checked:-translate-x-6 rtl:group-data-[size=sm]/switch:data-checked:-translate-x-5 rtl:data-unchecked:-translate-x-1"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
