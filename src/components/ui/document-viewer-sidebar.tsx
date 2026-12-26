"use client";

import * as React from "react";
import { cn } from "../../lib/utils";

const INLINE_THRESHOLD_PX = 640;

export function useElementWidth<T extends HTMLElement = HTMLElement>(): [
  React.RefObject<T | null>,
  number,
] {
  const ref = React.useRef<T | null>(null);
  const [width, setWidth] = React.useState(0);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => setWidth(el.clientWidth);
    update();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}

export function useInlineThumbnailSidebar(shellWidth: number): boolean {
  return shellWidth === 0 || shellWidth >= INLINE_THRESHOLD_PX;
}

export function DocumentViewerSidebarSkeleton({
  className,
  inline,
}: {
  className?: string;
  inline: boolean;
}) {
  return (
    <div
      className={cn(
        "flex h-full shrink-0 flex-col gap-3 border-r border-[var(--border-subtle)] bg-[var(--surface)] p-4",
        !inline && "absolute inset-y-0 left-0 z-30 shadow-xl",
        className
      )}
    >
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex flex-col items-center gap-1.5">
          <div className="h-28 w-24 animate-pulse rounded-md bg-[var(--surface-subtle)]" />
          <div className="h-3 w-6 animate-pulse rounded bg-[var(--surface-subtle)]" />
        </div>
      ))}
    </div>
  );
}

export function DocumentViewerThumbnailSidebar({
  children,
  closedInlineClassName,
  inline,
  open,
  widthClassName,
}: {
  children: React.ReactNode;
  closedInlineClassName: string;
  inline: boolean;
  open: boolean;
  widthClassName: string;
}) {
  return (
    <aside
      aria-hidden={!open}
      className={cn(
        "shrink-0 overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--surface)] transition-[margin,transform,opacity] duration-200 ease-out",
        widthClassName,
        inline
          ? open
            ? "relative ml-0 opacity-100"
            : cn("relative opacity-0 pointer-events-none", closedInlineClassName)
          : open
            ? "absolute inset-y-0 left-0 z-30 translate-x-0 shadow-2xl"
            : "absolute inset-y-0 left-0 z-30 -translate-x-full pointer-events-none"
      )}
    >
      {children}
    </aside>
  );
}
