"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "../../lib/utils";

const useIsoLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export interface CoverflowSlide {
  id?: string;
  src?: string;
  alt: string;
  title?: string;
  subtitle?: string;
  /** Optional custom live React preview rendered instead of an image. */
  preview?: React.ReactNode;
  meta?: { label: string; value: string }[];
}

export interface CoverflowCarouselProps {
  slides: CoverflowSlide[];
  /** Degrees the first neighbour tilts. */
  rotate?: number;
  /** How far the first neighbour recedes, as a fraction of card width. */
  depth?: number;
  /** Viewer distance as a multiple of card width — smaller is a wider lens. */
  perspective?: number;
  /** Exponent on distance. Below 1 the rake eases off as cards travel out. */
  falloff?: number;
  /** Opacity lost per step from the centre. */
  fade?: number;
  /** Any CSS length. Everything else is derived from it, so the rake scales. */
  cardWidth?: string;
  /** Card height CSS length (defaults to square matching cardWidth). */
  cardHeight?: string;
  /** Space between cards, as a fraction of card width. */
  gap?: number;
  loop?: boolean;
  showCaption?: boolean;
  showPagination?: boolean;
  showNavigation?: boolean;
  /** Names the carousel for assistive tech. */
  label?: string;
  className?: string;
  cardClassName?: string;
  /** Notified whenever the centered slide index changes. */
  onSelectedChange?: (index: number) => void;
  /** Optional interactive controls rendered below caption meta for the centered slide. */
  renderActiveControls?: (slide: CoverflowSlide, index: number) => React.ReactNode;
}

export function CoverflowCarousel({
  slides,
  rotate = 44,
  depth = 0.6,
  perspective = 3,
  falloff = 0.56,
  fade = 0.1,
  cardWidth = "clamp(148px, 22vw, 260px)",
  cardHeight,
  gap = 0.05,
  loop = true,
  showCaption = false,
  showPagination = false,
  showNavigation = false,
  label = "Cover carousel",
  className,
  cardClassName,
  onSelectedChange,
  renderActiveControls,
}: CoverflowCarouselProps) {
  const count = slides.length;

  const frameRef = React.useRef<HTMLDivElement>(null);
  const cardRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const posRef = React.useRef(0);
  const targetRef = React.useRef(0);
  const widthRef = React.useRef(0);
  const rafRef = React.useRef<number | null>(null);
  const moveRafRef = React.useRef<number | null>(null);
  const wheelAccRef = React.useRef(0);
  const wheelLockUntilRef = React.useRef(0);
  const selectedRef = React.useRef(0);
  const dragRef = React.useRef<{
    id: number;
    x: number;
    pos: number;
    v: number;
    t: number;
    moved: boolean;
  } | null>(null);

  const [selected, setSelected] = React.useState(0);

  React.useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  // Clamp selected index when slide count shrinks (e.g., search/category filter)
  React.useEffect(() => {
    if (count === 0) return;
    if (selected >= count) {
      selectedRef.current = 0;
      setSelected(0);
      posRef.current = 0;
      targetRef.current = 0;
    }
  }, [count, selected]);

  React.useEffect(() => {
    onSelectedChange?.(selected);
  }, [selected, onSelectedChange]);

  const indexAt = React.useCallback(
    (pos: number) =>
      count === 0 ? 0 : ((Math.round(pos) % count) + count) % count,
    [count]
  );

  const paint = React.useCallback(() => {
    const width = widthRef.current;
    if (!width || count === 0) return;
    const pitch = width * (1 + gap);
    const pos = posRef.current;

    cardRefs.current.forEach((card, index) => {
      if (!card) return;

      let offset = index - pos;
      if (loop && count > 1) {
        offset = ((offset % count) + count) % count;
        if (offset > count / 2) offset -= count;
      }

      const distance = Math.abs(offset);
      if (distance > 3.2) {
        if (card.style.visibility !== "hidden") {
          card.style.opacity = "0";
          card.style.visibility = "hidden";
          card.style.pointerEvents = "none";
        }
        return;
      }

      if (card.style.visibility === "hidden") {
        card.style.visibility = "visible";
        card.style.pointerEvents = "auto";
      }

      const ramp = Math.pow(distance, falloff);
      const tilt = Math.min(rotate * ramp, 82) * Math.sign(offset);
      const tx = offset * pitch - width * 0.5;
      const tz = -depth * width * ramp;

      card.style.transform =
        `translate3d(${tx.toFixed(2)}px, 0, ${tz.toFixed(2)}px) rotateY(${(-tilt).toFixed(2)}deg)`;

      const edge =
        loop && count > 2 ? Math.min(1, Math.max(0, count / 2 - distance)) : 1;
      card.style.opacity = (Math.max(0, 1 - fade * distance) * edge).toFixed(3);
      card.style.zIndex = String(100 - Math.round(distance));
    });
  }, [count, depth, fade, falloff, gap, loop, rotate]);

  const settle = React.useCallback(
    (target: number) => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (moveRafRef.current !== null) {
        cancelAnimationFrame(moveRafRef.current);
        moveRafRef.current = null;
      }
      targetRef.current = target;
      const nextIndex = indexAt(target);
      if (nextIndex !== selectedRef.current) {
        selectedRef.current = nextIndex;
        setSelected(nextIndex);
      }

      let lastTime = performance.now();
      const step = (now: number) => {
        const dt = Math.min(64, Math.max(1, now - lastTime));
        lastTime = now;
        const remaining = target - posRef.current;
        if (Math.abs(remaining) < 0.0005) {
          posRef.current = target;
          paint();
          rafRef.current = null;
          return;
        }
        // Frame-rate-independent damping (~0.2 per 16.67ms frame)
        const alpha = 1 - Math.pow(0.8, dt / 16.67);
        posRef.current += remaining * alpha;
        paint();
        rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [indexAt, paint]
  );

  const clamp = React.useCallback(
    (pos: number) =>
      loop && count > 1 ? pos : Math.max(0, Math.min(Math.max(0, count - 1), pos)),
    [count, loop]
  );

  const goTo = React.useCallback(
    (index: number) => {
      if (count === 0) return;
      const target =
        loop && count > 1
          ? index + Math.round((targetRef.current - index) / count) * count
          : index;
      settle(clamp(target));
    },
    [clamp, count, loop, settle]
  );

  const nudge = React.useCallback(
    (by: number) => settle(clamp(Math.round(targetRef.current) + by)),
    [clamp, settle]
  );

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, input, textarea, select, [data-no-drag='true']")) {
      return;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    targetRef.current = posRef.current;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      pos: posRef.current,
      v: 0,
      t: performance.now(),
      moved: false,
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;

    const pitch = widthRef.current * (1 + gap);
    if (!pitch) return;

    if (Math.abs(event.clientX - drag.x) > 4) {
      drag.moved = true;
    }

    const now = performance.now();
    const previous = posRef.current;
    posRef.current = clamp(drag.pos - (event.clientX - drag.x) / pitch);
    drag.v = ((posRef.current - previous) / Math.max(now - drag.t, 1)) * 1000;
    drag.t = now;

    const index = indexAt(posRef.current);
    if (index !== selectedRef.current) {
      selectedRef.current = index;
      setSelected(index);
    }
    if (moveRafRef.current === null) {
      moveRafRef.current = requestAnimationFrame(() => {
        moveRafRef.current = null;
        paint();
      });
    }
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) {
      settle(clamp(Math.round(posRef.current)));
      return;
    }
    const carried = Math.max(-2, Math.min(2, drag.v * 0.18));
    settle(clamp(Math.round(posRef.current + carried)));
  };

  useIsoLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const measure = () => {
      const card = cardRefs.current[0];
      if (!card) return;
      widthRef.current = card.offsetWidth;
      paint();
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [paint, count]);

  React.useEffect(() => {
    const frame = frameRef.current;
    if (!frame || count <= 1) return;

    const handleWheel = (event: WheelEvent) => {
      // Pick the dominant axis so both vertical mouse wheels and horizontal trackpads work naturally
      const primary =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (Math.abs(primary) < 1) return;

      event.preventDefault();
      event.stopPropagation();

      const now = performance.now();
      if (now < wheelLockUntilRef.current) return;

      wheelAccRef.current += primary;
      const threshold = 42;
      if (Math.abs(wheelAccRef.current) >= threshold) {
        const direction = wheelAccRef.current > 0 ? 1 : -1;
        wheelAccRef.current = 0;
        wheelLockUntilRef.current = now + 170;
        nudge(direction);
      }
    };

    frame.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      frame.removeEventListener("wheel", handleWheel);
    };
  }, [count, nudge]);

  React.useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (moveRafRef.current !== null) cancelAnimationFrame(moveRafRef.current);
    },
    []
  );

  if (count === 0) return null;

  const active = slides[selected] ?? slides[0];
  const resolvedHeight = cardHeight ?? "var(--cf-card)";

  return (
    <div
      className={cn("w-full", className)}
      style={{ ["--cf-card" as string]: cardWidth }}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div className="relative">
        <div
          ref={frameRef}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              nudge(-1);
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              nudge(1);
            }
          }}
          className="cursor-grab overflow-hidden py-4 outline-none ring-ring focus-visible:ring-2 active:cursor-grabbing"
          style={{
            perspective: `calc(var(--cf-card) * ${perspective})`,
            touchAction: "pan-y",
          }}
        >
          <div
            className="relative select-none"
            style={{
              height: resolvedHeight,
              transformStyle: "preserve-3d",
            }}
          >
            {slides.map((slide, index) => (
              <div
                key={slide.id ?? index}
                ref={(node) => {
                  cardRefs.current[index] = node;
                }}
                role="group"
                aria-roledescription="slide"
                aria-label={`${index + 1} sur ${count}`}
                onClick={() => {
                  if (index !== selected && !dragRef.current?.moved) {
                    goTo(index);
                  }
                }}
                className={cn(
                  "absolute top-0 left-1/2 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-md will-change-transform",
                  !cardHeight && "aspect-square",
                  cardClassName
                )}
                style={{
                  width: "var(--cf-card)",
                  height: resolvedHeight,
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  contain: "layout style paint",
                }}
              >
                {slide.preview ? (
                  <div className="flex h-full w-full items-center justify-center">
                    {slide.preview}
                  </div>
                ) : slide.src ? (
                  <img
                    src={slide.src}
                    alt={slide.alt}
                    draggable={false}
                    className="h-full w-full object-cover select-none"
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>

        {showNavigation && count > 1 && (
          <>
            <button
              type="button"
              aria-label="Élément précédent"
              onClick={() => nudge(-1)}
              className="absolute top-1/2 left-3 z-[200] -translate-y-1/2 cursor-pointer rounded-full border border-black/15 bg-white p-2.5 text-[#12141a] shadow-lg transition hover:bg-neutral-100 dark:border-white/30 dark:bg-black/90 dark:text-white dark:hover:border-white/55 dark:hover:bg-neutral-950"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Élément suivant"
              onClick={() => nudge(1)}
              className="absolute top-1/2 right-3 z-[200] -translate-y-1/2 cursor-pointer rounded-full border border-black/15 bg-white p-2.5 text-[#12141a] shadow-lg transition hover:bg-neutral-100 dark:border-white/30 dark:bg-black/90 dark:text-white dark:hover:border-white/55 dark:hover:bg-neutral-950"
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
      </div>

      {showCaption && active?.title && (
        <div
          key={active.id ?? selected}
          className="mt-1 flex flex-col items-center px-6 text-center"
        >
          <p className="text-[16px] font-semibold tracking-tight text-[var(--foreground)]">
            {active.title}
          </p>
          {active.subtitle && (
            <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)]">
              {active.subtitle}
            </p>
          )}
          {active.meta && active.meta.length > 0 && (
            <dl className="mt-3 w-full max-w-[440px] divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-1 text-[12.5px]">
              {active.meta.map((row) => (
                <div
                  key={row.label}
                  className="flex items-start justify-between gap-4 py-2 text-left"
                >
                  <dt className="shrink-0 text-[var(--foreground-muted)]">
                    {row.label}
                  </dt>
                  <dd className="text-right font-medium text-[var(--foreground)]">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {renderActiveControls?.(active, selected)}
        </div>
      )}

      {showPagination && count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2">
          {slides.map((slide, index) => (
            <button
              key={slide.id ?? index}
              type="button"
              aria-label={`Aller à ${slide.title ?? index + 1}`}
              aria-current={index === selected}
              onClick={() => goTo(index)}
              className={cn(
                "size-2 cursor-pointer rounded-full bg-[var(--foreground)] transition-opacity",
                index === selected ? "opacity-100" : "opacity-25 hover:opacity-55"
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
