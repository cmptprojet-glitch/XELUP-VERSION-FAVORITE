"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";

export interface PagedCarouselViewport {
  width: number;
  height: number;
}

export interface PagedCarouselProps {
  /** Total number of discrete pages (each page is replaced atomically on swipe/click). */
  pageCount: number;
  /** Change this key to reset the carousel back to page 0 (e.g. tab/filter/widget size change). */
  resetKey: string;
  /** Accessible label for the carousel region. */
  ariaLabel: string;
  /** Render the single active page using the exact measured inner viewport dimensions. */
  renderPage: (pageIndex: number, viewport: PagedCarouselViewport) => React.ReactNode;
  /** Optional className for the outer wrapper. */
  className?: string;
  /** Gap between arrows and viewport, in px (default 6). */
  arrowGapPx?: number;
  /** Show pagination dots when there are multiple pages (default true). */
  showDots?: boolean;
  /** Minimum height fallback before ResizeObserver resolves (default 100). */
  minHeight?: number;
}

const SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    x: direction >= 0 ? "102%" : "-102%",
    opacity: 0.35,
  }),
  center: {
    x: "0%",
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction >= 0 ? "-102%" : "102%",
    opacity: 0.35,
  }),
};

const SLIDE_TRANSITION = {
  duration: 0.28,
  ease: [0.22, 1, 0.36, 1] as const,
};

/**
 * Deterministic discrete-page carousel.
 * - Left/right arrows sit OUTSIDE the clipped viewport so they never overlap cards/folders.
 * - Only the active page is mounted at rest; on navigation the entire page slides out atomically
 *   while the entire next page slides in (zero peeking, zero mid-drag misalignment).
 * - Supports infinite looping arrows, horizontal wheel/trackpad scrolling, pointer swipe, and keyboard.
 * - Exposes real ResizeObserver viewport dimensions so children always scale cleanly with zero clipping.
 */
export const PagedCarousel: React.FC<PagedCarouselProps> = ({
  pageCount,
  resetKey,
  ariaLabel,
  renderPage,
  className = "",
  showDots = true,
  minHeight = 100,
}) => {
  const safeCount = Math.max(1, pageCount);
  const canNavigate = safeCount > 1;

  const [state, setState] = useState<{
    index: number;
    direction: number;
    resetKey: string;
  }>({
    index: 0,
    direction: 1,
    resetKey,
  });

  // Reset synchronously during render when resetKey changes so no stale page flashes
  let activeIndex = state.index;
  let activeDirection = state.direction;
  if (state.resetKey !== resetKey) {
    activeIndex = 0;
    activeDirection = 1;
  } else if (activeIndex >= safeCount) {
    activeIndex = 0;
  }

  useEffect(() => {
    if (state.resetKey !== resetKey || state.index >= safeCount) {
      setState({
        index: 0,
        direction: 1,
        resetKey,
      });
    }
  }, [resetKey, safeCount, state.resetKey, state.index]);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<PagedCarouselViewport>({
    width: 0,
    height: 0,
  });

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const update = () => {
      const w = Math.floor(el.clientWidth);
      const h = Math.floor(el.clientHeight);
      if (w <= 0 || h <= 0) return;
      setViewport((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const goBy = useCallback(
    (delta: 1 | -1) => {
      if (safeCount <= 1) return;
      setState((prev) => {
        const baseIndex =
          prev.resetKey === resetKey && prev.index < safeCount ? prev.index : 0;
        const nextIndex = (baseIndex + delta + safeCount) % safeCount;
        return {
          index: nextIndex,
          direction: delta,
          resetKey,
        };
      });
    },
    [safeCount, resetKey]
  );

  const goTo = useCallback(
    (targetIndex: number) => {
      if (safeCount <= 1) return;
      const clamped = ((targetIndex % safeCount) + safeCount) % safeCount;
      setState((prev) => {
        const baseIndex =
          prev.resetKey === resetKey && prev.index < safeCount ? prev.index : 0;
        if (clamped === baseIndex) return prev;
        return {
          index: clamped,
          direction: clamped > baseIndex ? 1 : -1,
          resetKey,
        };
      });
    },
    [safeCount, resetKey]
  );

  // Horizontal wheel / trackpad gesture: flips exactly one full page per swipe
  const wheelLockUntilRef = useRef(0);
  const wheelAccRef = useRef(0);
  const wheelResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node || !canNavigate) return;

    const handleWheel = (event: WheelEvent) => {
      const useHorizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = useHorizontal
        ? event.deltaX
        : event.shiftKey
          ? event.deltaY
          : 0;

      if (Math.abs(delta) < 3) return;

      event.preventDefault();
      event.stopPropagation();

      const now = performance.now();
      if (now < wheelLockUntilRef.current) return;

      wheelAccRef.current += delta;
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      wheelResetTimerRef.current = window.setTimeout(() => {
        wheelAccRef.current = 0;
      }, 180);

      if (Math.abs(wheelAccRef.current) >= 22) {
        const dir: 1 | -1 = wheelAccRef.current > 0 ? 1 : -1;
        wheelAccRef.current = 0;
        wheelLockUntilRef.current = now + 360;
        goBy(dir);
      }
    };

    node.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      node.removeEventListener("wheel", handleWheel);
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
    };
  }, [canNavigate, goBy]);

  // Pointer swipe / drag (mouse + touch) with click suppression so swiping never opens a card
  const pointerStartRef = useRef<{
    id: number;
    x: number;
    y: number;
    swiped: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!canNavigate) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointerStartRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      swiped: false,
    };
    suppressClickRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId || start.swiped) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 8) {
      suppressClickRef.current = true;
    }
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      start.swiped = true;
      suppressClickRef.current = true;
      goBy(dx < 0 ? 1 : -1);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    if (!start.swiped) {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) > 8) {
        suppressClickRef.current = true;
      }
      if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        suppressClickRef.current = true;
        goBy(dx < 0 ? 1 : -1);
      }
    }
    pointerStartRef.current = null;
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!canNavigate) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      e.stopPropagation();
      goBy(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      goBy(1);
    }
  };

  return (
    <div
      data-no-drag="true"
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={(e) => e.stopPropagation()}
      className={`flex h-full min-h-0 w-full min-w-0 flex-col justify-between gap-1 outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] ${className}`}
    >
      <div className="flex min-h-0 w-full min-w-0 flex-1 items-center gap-1.5">
        <button
          type="button"
          data-no-drag="true"
          disabled={!canNavigate}
          aria-label="Page précédente"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            goBy(-1);
          }}
          className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] shadow-xs transition-colors hover:bg-[var(--surface-elevated)] disabled:cursor-default disabled:opacity-35 dark:border-white/25 dark:bg-black/90 dark:text-white dark:hover:border-white/50 dark:hover:bg-neutral-950"
        >
          <ArrowLeft className="size-3.5" />
        </button>

        <div
          ref={viewportRef}
          data-no-drag="true"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onClickCapture={handleClickCapture}
          style={{ minHeight, touchAction: "pan-y" }}
          className="relative h-full min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl select-none cursor-grab active:cursor-grabbing"
        >
          {viewport.width > 0 && viewport.height > 0 && (
            <AnimatePresence
              initial={false}
              custom={activeDirection}
              mode="sync"
            >
              <motion.div
                key={`${resetKey}-${activeIndex}`}
                custom={activeDirection}
                variants={SLIDE_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={SLIDE_TRANSITION}
                className="absolute inset-0 flex h-full w-full min-w-0 items-center justify-center overflow-hidden"
              >
                {renderPage(activeIndex, viewport)}
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        <button
          type="button"
          data-no-drag="true"
          disabled={!canNavigate}
          aria-label="Page suivante"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            goBy(1);
          }}
          className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] shadow-xs transition-colors hover:bg-[var(--surface-elevated)] disabled:cursor-default disabled:opacity-35 dark:border-white/25 dark:bg-black/90 dark:text-white dark:hover:border-white/50 dark:hover:bg-neutral-950"
        >
          <ArrowRight className="size-3.5" />
        </button>
      </div>

      {showDots && canNavigate && (
        <div
          className="flex shrink-0 items-center justify-center gap-1.5 pt-0.5"
          aria-label="Pages du carrousel"
        >
          {Array.from({ length: safeCount }).map((_, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={`dot-${idx}`}
                type="button"
                data-no-drag="true"
                aria-label={`Aller à la page ${idx + 1} sur ${safeCount}`}
                aria-current={isActive ? "true" : undefined}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  goTo(idx);
                }}
                className={`h-1.5 cursor-pointer rounded-full transition-all duration-200 ${
                  isActive
                    ? "w-4 bg-[var(--foreground)]"
                    : "w-1.5 bg-[var(--foreground-faint)]/45 hover:bg-[var(--foreground-muted)]"
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PagedCarousel;
