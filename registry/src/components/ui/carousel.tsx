"use client";

import * as React from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import useEmblaCarousel, { type UseEmblaCarouselType } from "embla-carousel-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight } from "lucide-react";

type CarouselApi = UseEmblaCarouselType[1];
type UseCarouselParameters = Parameters<typeof useEmblaCarousel>;
type CarouselOptions = UseCarouselParameters[0];
type CarouselPlugin = UseCarouselParameters[1];

type CarouselProps = {
  opts?: CarouselOptions;
  plugins?: CarouselPlugin;
  orientation?: "horizontal" | "vertical";
  setApi?: (api: CarouselApi) => void;
};

type CarouselContextProps = {
  carouselRef: ReturnType<typeof useEmblaCarousel>[0];
  api: ReturnType<typeof useEmblaCarousel>[1];
  scrollPrev: () => void;
  scrollNext: () => void;
  canScrollPrev: boolean;
  canScrollNext: boolean;
} & CarouselProps;

const CarouselContext = React.createContext<CarouselContextProps | null>(null);

function useCarousel() {
  const context = React.useContext(CarouselContext);

  if (!context) {
    throw new Error("useCarousel must be used within a <Carousel />");
  }

  return context;
}

function Carousel({
  orientation = "horizontal",
  opts,
  setApi,
  plugins,
  className,
  children,
  dir,
  onKeyDown,
  onKeyDownCapture,
  ...props
}: React.ComponentProps<"div"> & CarouselProps) {
  // Embla and the slide layout must advance in the same direction.
  const layoutDirection = opts?.direction ?? dir;
  const [inheritedDirection, setInheritedDirection] = React.useState<"ltr" | "rtl">("ltr");
  const direction =
    layoutDirection === "rtl" || layoutDirection === "ltr" ? layoutDirection : inheritedDirection;
  const [emblaRef, api] = useEmblaCarousel(
    { ...opts, axis: orientation === "horizontal" ? "x" : "y", direction },
    plugins,
  );
  const carouselRef = React.useCallback(
    (node: HTMLElement | null) => {
      if (node && layoutDirection !== "rtl" && layoutDirection !== "ltr") {
        setInheritedDirection(getComputedStyle(node).direction === "rtl" ? "rtl" : "ltr");
      }
      emblaRef(node);
    },
    [emblaRef, layoutDirection],
  );
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      api?.on("select", onChange).on("reInit", onChange);
      return () => {
        api?.off("select", onChange).off("reInit", onChange);
      };
    },
    [api],
  );
  const canScrollPrev = React.useSyncExternalStore(
    subscribe,
    () => api?.canScrollPrev() ?? false,
    () => false,
  );
  const canScrollNext = React.useSyncExternalStore(
    subscribe,
    () => api?.canScrollNext() ?? false,
    () => false,
  );

  const scrollPrev = React.useCallback(() => {
    api?.scrollPrev();
  }, [api]);

  const scrollNext = React.useCallback(() => {
    api?.scrollNext();
  }, [api]);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.nativeEvent.isComposing ||
        target.closest('[data-slot="carousel"]') !== event.currentTarget ||
        (target !== event.currentTarget &&
          !target.matches('[data-slot="carousel-previous"], [data-slot="carousel-next"]'))
      )
        return;

      const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
      const previousKey =
        orientation === "horizontal" ? (rtl ? "ArrowRight" : "ArrowLeft") : "ArrowUp";
      const nextKey =
        orientation === "horizontal" ? (rtl ? "ArrowLeft" : "ArrowRight") : "ArrowDown";

      if (event.key === previousKey) {
        event.preventDefault();
        scrollPrev();
      } else if (event.key === nextKey) {
        event.preventDefault();
        scrollNext();
      }
    },
    [orientation, scrollPrev, scrollNext],
  );

  React.useEffect(() => {
    if (!api || !setApi) return;
    setApi(api);
  }, [api, setApi]);

  return (
    <CarouselContext.Provider
      value={{
        carouselRef,
        api: api,
        opts,
        orientation: orientation || (opts?.axis === "y" ? "vertical" : "horizontal"),
        scrollPrev,
        scrollNext,
        canScrollPrev,
        canScrollNext,
      }}
    >
      <div
        onKeyDownCapture={(event) => {
          onKeyDownCapture?.(event);
          // Base UI prevents non-Tab keys on focusable disabled buttons before they bubble.
          if ((event.target as HTMLElement).getAttribute("aria-disabled") === "true") {
            handleKeyDown(event);
          }
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          handleKeyDown(event);
        }}
        className={cn("relative", className)}
        role="region"
        aria-roledescription="carousel"
        data-slot="carousel"
        dir={layoutDirection}
        {...props}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  );
}

function CarouselContent({ className, ...props }: React.ComponentProps<"div">) {
  const { carouselRef, orientation } = useCarousel();

  return (
    <div ref={carouselRef} className="overflow-hidden" data-slot="carousel-content">
      <div
        className={cn("flex", orientation === "horizontal" ? "-ms-4" : "-mt-4 flex-col", className)}
        {...props}
      />
    </div>
  );
}

function CarouselItem({ className, ...props }: React.ComponentProps<"div">) {
  const { orientation } = useCarousel();

  return (
    <div
      role="group"
      aria-roledescription="slide"
      data-slot="carousel-item"
      className={cn(
        "min-w-0 shrink-0 grow-0 basis-full",
        orientation === "horizontal" ? "ps-4" : "pt-4",
        className,
      )}
      {...props}
    />
  );
}

function CarouselPrevious({
  className,
  variant = "noShadow",
  size = "icon",
  disabled,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { orientation, scrollPrev, canScrollPrev } = useCarousel();

  return (
    <Button
      data-slot="carousel-previous"
      variant={variant}
      size={size}
      className={(state) =>
        cn(
          "absolute size-8 rounded-base aria-disabled:pointer-events-none aria-disabled:opacity-50",
          orientation === "horizontal"
            ? "top-1/2 -start-12 -translate-y-1/2"
            : "-top-12 left-1/2 -translate-x-1/2 rotate-90",
          typeof className === "function" ? className(state) : className,
        )
      }
      disabled={disabled || !canScrollPrev}
      focusableWhenDisabled={!disabled}
      {...props}
      onClick={
        mergeProps<"button">(
          {
            onClick: (event) => {
              if (!event.defaultPrevented) scrollPrev();
            },
          },
          { onClick },
        ).onClick
      }
    >
      <ArrowLeft className={orientation === "horizontal" ? "rtl:rotate-180" : undefined} />
      <span className="sr-only">Previous slide</span>
    </Button>
  );
}

function CarouselNext({
  className,
  variant = "noShadow",
  size = "icon",
  disabled,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { orientation, scrollNext, canScrollNext } = useCarousel();

  return (
    <Button
      data-slot="carousel-next"
      variant={variant}
      size={size}
      className={(state) =>
        cn(
          "absolute h-8 w-8 rounded-base aria-disabled:pointer-events-none aria-disabled:opacity-50",
          orientation === "horizontal"
            ? "-end-12 top-1/2 -translate-y-1/2"
            : "-bottom-12 left-1/2 -translate-x-1/2 rotate-90",
          typeof className === "function" ? className(state) : className,
        )
      }
      disabled={disabled || !canScrollNext}
      focusableWhenDisabled={!disabled}
      {...props}
      onClick={
        mergeProps<"button">(
          {
            onClick: (event) => {
              if (!event.defaultPrevented) scrollNext();
            },
          },
          { onClick },
        ).onClick
      }
    >
      <ArrowRight className={orientation === "horizontal" ? "rtl:rotate-180" : undefined} />
      <span className="sr-only">Next slide</span>
    </Button>
  );
}

export {
  type CarouselApi,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  useCarousel,
};
