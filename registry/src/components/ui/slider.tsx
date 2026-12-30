"use client";

import { useFormReset } from "@/hooks/use-form-reset";

import { DirectionProvider } from "@base-ui/react/direction-provider";
import { Slider as SliderPrimitive } from "@base-ui/react/slider";

import { cn } from "@/lib/utils";

type SliderProps = SliderPrimitive.Root.Props<number[]> & {
  dir?: "ltr" | "rtl";
  getAriaLabel?: (index: number) => string;
  getAriaValueText?: SliderPrimitive.Thumb.Props["getAriaValueText"];
};

function Slider({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  defaultValue,
  dir,
  getAriaLabel,
  getAriaValueText,
  min = 0,
  orientation = "horizontal",
  thumbCollisionBehavior = "swap",
  value,
  ...props
}: SliderProps) {
  const reset = useFormReset<HTMLDivElement>(value !== undefined, props.ref, props.form);
  const initialValues = defaultValue ?? [min];
  const values = value ?? initialValues;
  const slider = (
    <SliderPrimitive.Root<number[]>
      key={reset.key}
      dir={dir}
      data-slot="slider"
      aria-label={values.length > 1 ? ariaLabel : undefined}
      aria-labelledby={values.length > 1 ? ariaLabelledBy : undefined}
      className={(state) =>
        cn(
          "w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-auto",
          typeof className === "function" ? className(state) : className,
        )
      }
      defaultValue={initialValues}
      value={value}
      min={min}
      orientation={orientation}
      thumbCollisionBehavior={thumbCollisionBehavior}
      {...props}
      ref={reset.ref}
    >
      <SliderPrimitive.Control
        onPointerDownCapture={(event) => {
          // A disabled fieldset disables the native thumb but not the track.
          if (event.currentTarget.querySelector("input:disabled")) event.preventDefault();
        }}
        className="relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col"
      >
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="relative h-3 w-full grow overflow-hidden rounded-base border-2 border-border bg-secondary-background select-none data-[orientation=vertical]:h-full data-[orientation=vertical]:w-3"
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="bg-main select-none data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
          />
        </SliderPrimitive.Track>
        {values.map((_, index) => (
          <SliderPrimitive.Thumb
            key={index}
            data-slot="slider-thumb"
            index={index}
            aria-label={getAriaLabel?.(index) ?? (values.length === 1 ? ariaLabel : undefined)}
            aria-labelledby={values.length === 1 && !getAriaLabel ? ariaLabelledBy : undefined}
            getAriaValueText={getAriaValueText}
            className="relative block size-5 shrink-0 rounded-full border-2 border-border bg-white transition-colors select-none after:absolute after:-inset-2 has-focus-visible:outline-none has-focus-visible:ring-1 has-focus-visible:ring-ring data-disabled:pointer-events-none data-disabled:opacity-50"
          />
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
  return dir ? <DirectionProvider direction={dir}>{slider}</DirectionProvider> : slider;
}

export { Slider };
