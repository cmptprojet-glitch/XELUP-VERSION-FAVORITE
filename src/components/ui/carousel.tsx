"use client";

import * as React from "react";
import useEmblaCarousel, {
  type UseEmblaCarouselType,
} from "embla-carousel-react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "./button";
import { cn } from "../../lib/utils";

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
  slideCount: number;
  loopEnabled: boolean;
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
  ...props
}: React.ComponentProps<"div"> & CarouselProps) {
  const loopEnabled = opts?.loop ?? true;
  const [carouselRef, api] = useEmblaCarousel(
    {
      duration: 22,
      loop: loopEnabled,
      containScroll: loopEnabled ? false : "trimSnaps",
      ...opts,
      axis: orientation === "horizontal" ? "x" : "y",
    },
    plugins
  );
  const [canScrollPrev, setCanScrollPrev] = React.useState(false);
  const [canScrollNext, setCanScrollNext] = React.useState(false);
  const [slideCount, setSlideCount] = React.useState(0);

  const onSelect = React.useCallback(
    (instance: CarouselApi) => {
      if (!instance) return;
      const snaps = instance.scrollSnapList().length;
      setSlideCount(snaps);
      if (loopEnabled && snaps > 1) {
        setCanScrollPrev(true);
        setCanScrollNext(true);
      } else {
        setCanScrollPrev(instance.canScrollPrev());
        setCanScrollNext(instance.canScrollNext());
      }
    },
    [loopEnabled]
  );

  const scrollPrev = React.useCallback(() => {
    if (!api) return;
    if (loopEnabled && api.scrollSnapList().length > 1 && !api.canScrollPrev()) {
      api.scrollTo(api.scrollSnapList().length - 1);
      return;
    }
    api.scrollPrev();
  }, [api, loopEnabled]);

  const scrollNext = React.useCallback(() => {
    if (!api) return;
    if (loopEnabled && api.scrollSnapList().length > 1 && !api.canScrollNext()) {
      api.scrollTo(0);
      return;
    }
    api.scrollNext();
  }, [api, loopEnabled]);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        scrollPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        scrollNext();
      }
    },
    [scrollPrev, scrollNext]
  );

  React.useEffect(() => {
    if (!api || !setApi) return;
    setApi(api);
  }, [api, setApi]);

  React.useEffect(() => {
    if (!api) return;
    onSelect(api);
    api.on("reInit", onSelect);
    api.on("select", onSelect);

    return () => {
      api.off("reInit", onSelect);
      api.off("select", onSelect);
    };
  }, [api, onSelect]);

  return (
    <CarouselContext.Provider
      value={{
        carouselRef,
        api,
        opts,
        orientation:
          orientation || (opts?.axis === "y" ? "vertical" : "horizontal"),
        scrollPrev,
        scrollNext,
        canScrollPrev,
        canScrollNext,
        slideCount,
        loopEnabled,
      }}
    >
      <div
        onKeyDownCapture={handleKeyDown}
        className={cn("relative min-w-0", className)}
        role="region"
        aria-roledescription="carousel"
        data-slot="carousel"
        {...props}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  );
}

function CarouselContent({ className, ...props }: React.ComponentProps<"div">) {
  const { carouselRef, orientation, scrollNext, scrollPrev, slideCount } =
    useCarousel();
  const localViewportRef = React.useRef<HTMLDivElement | null>(null);
  const wheelLockUntilRef = React.useRef(0);
  const wheelAccRef = React.useRef(0);

  const setMergedRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      localViewportRef.current = node;
      carouselRef(node);
    },
    [carouselRef]
  );

  React.useEffect(() => {
    const node = localViewportRef.current;
    if (!node || orientation !== "horizontal" || slideCount <= 1) return;

    const handleWheel = (event: WheelEvent) => {
      // Support trackpad horizontal scroll (deltaX) and Shift + mouse wheel
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.shiftKey
            ? event.deltaY
            : 0;

      if (Math.abs(delta) < 4) return;

      event.preventDefault();
      event.stopPropagation();

      const now = performance.now();
      if (now < wheelLockUntilRef.current) return;

      wheelAccRef.current += delta;
      if (Math.abs(wheelAccRef.current) >= 24) {
        const direction = wheelAccRef.current > 0 ? 1 : -1;
        wheelAccRef.current = 0;
        wheelLockUntilRef.current = now + 260;
        if (direction > 0) scrollNext();
        else scrollPrev();
      }
    };

    node.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      node.removeEventListener("wheel", handleWheel);
    };
  }, [orientation, scrollNext, scrollPrev, slideCount]);

  return (
    <div
      ref={setMergedRef}
      className="w-full min-w-0 max-w-full overflow-hidden select-none cursor-grab active:cursor-grabbing"
      style={{
        touchAction: orientation === "horizontal" ? "pan-y" : "pan-x",
      }}
      data-slot="carousel-content"
    >
      <div
        className={cn(
          "flex will-change-transform [transform:translate3d(0,0,0)]",
          orientation === "horizontal" ? "-ml-3" : "-mt-3 flex-col",
          className
        )}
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
        "w-full min-w-0 max-w-full shrink-0 grow-0 basis-full overflow-hidden [backface-visibility:hidden]",
        orientation === "horizontal" ? "pl-3" : "pt-3",
        className
      )}
      {...props}
    />
  );
}

function CarouselPrevious({
  className,
  variant = "outline",
  size = "icon",
  ...props
}: React.ComponentProps<typeof Button>) {
  const { orientation, scrollPrev, canScrollPrev, slideCount, loopEnabled } =
    useCarousel();
  const isDisabled = slideCount <= 1 || (!loopEnabled && !canScrollPrev);

  return (
    <Button
      type="button"
      data-no-drag="true"
      data-slot="carousel-previous"
      variant={variant}
      size={size}
      className={cn(
        "absolute z-20 size-7 rounded-full border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]",
        orientation === "horizontal"
          ? "top-1/2 left-1 -translate-y-1/2"
          : "top-1 left-1/2 -translate-x-1/2 rotate-90",
        className
      )}
      disabled={isDisabled}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        scrollPrev();
      }}
      {...props}
    >
      <ArrowLeft className="size-3.5" />
      <span className="sr-only">Précédent</span>
    </Button>
  );
}

function CarouselNext({
  className,
  variant = "outline",
  size = "icon",
  ...props
}: React.ComponentProps<typeof Button>) {
  const { orientation, scrollNext, canScrollNext, slideCount, loopEnabled } =
    useCarousel();
  const isDisabled = slideCount <= 1 || (!loopEnabled && !canScrollNext);

  return (
    <Button
      type="button"
      data-no-drag="true"
      data-slot="carousel-next"
      variant={variant}
      size={size}
      className={cn(
        "absolute z-20 size-7 rounded-full border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]",
        orientation === "horizontal"
          ? "top-1/2 right-1 -translate-y-1/2"
          : "bottom-1 left-1/2 -translate-x-1/2 rotate-90",
        className
      )}
      disabled={isDisabled}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        scrollNext();
      }}
      {...props}
    >
      <ArrowRight className="size-3.5" />
      <span className="sr-only">Suivant</span>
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
};
