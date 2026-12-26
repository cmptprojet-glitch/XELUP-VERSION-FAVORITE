"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

interface MarqueeTextProps {
  text?: string;
  children?: React.ReactNode;
  className?: string;
  innerClassName?: string;
  align?: "left" | "center";
  speedPxPerSec?: number;
  title?: string;
}

export const MarqueeText: React.FC<MarqueeTextProps> = ({
  text,
  children,
  className = "",
  innerClassName = "",
  align = "left",
  speedPxPerSec = 36,
  title,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  const label = text ?? (typeof children === "string" ? children : undefined);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const measure = () => {
      const cWidth = container.clientWidth;
      const tWidth = content.scrollWidth;
      const diff = Math.ceil(tWidth - cWidth);
      setOverflowPx(diff > 3 ? diff + 8 : 0);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    ro.observe(content);
    return () => ro.disconnect();
  }, [label, children]);

  useEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;
    const diff = Math.ceil(content.scrollWidth - container.clientWidth);
    setOverflowPx(diff > 3 ? diff + 8 : 0);
  }, [label]);

  const isOverflowing = overflowPx > 0;
  const durationSec = Math.max(6.5, Math.min(20, (overflowPx / speedPxPerSec) * 2 + 4.5));

  return (
    <div
      ref={containerRef}
      title={title ?? label}
      className={`xelup-marquee-root relative w-full min-w-0 overflow-hidden whitespace-nowrap ${
        isOverflowing
          ? "text-left [mask-image:linear-gradient(to_right,black_0%,black_91%,transparent_100%)]"
          : align === "center"
            ? "text-center"
            : "text-left"
      } ${className}`}
    >
      <span
        ref={contentRef}
        style={
          isOverflowing
            ? ({
                "--xelup-marquee-shift": `${overflowPx}px`,
                "--xelup-marquee-duration": `${durationSec.toFixed(2)}s`,
              } as React.CSSProperties)
            : undefined
        }
        className={`inline-block whitespace-nowrap ${
          isOverflowing ? "xelup-marquee-track pr-2" : ""
        } ${innerClassName}`}
      >
        {children ?? text}
      </span>
    </div>
  );
};

export default MarqueeText;
