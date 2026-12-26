"use client";

import React, { forwardRef, useEffect, useId, useState, type RefObject } from "react";
import { motion } from "motion/react";
import { cn } from "../../lib/utils";

export interface AnimatedBeamProps {
  className?: string;
  containerRef: RefObject<HTMLElement | null>;
  fromRef: RefObject<HTMLElement | null>;
  toRef: RefObject<HTMLElement | null>;
  curvature?: number;
  reverse?: boolean;
  pathColor?: string;
  pathWidth?: number;
  pathOpacity?: number;
  gradientStartColor?: string;
  gradientStopColor?: string;
  delay?: number;
  duration?: number;
  startXOffset?: number;
  startYOffset?: number;
  endXOffset?: number;
  endYOffset?: number;
  /** When false, renders a static red dashed line instead of an animated beam. */
  connected?: boolean;
  dashedColor?: string;
}

const WAVE_INDICES = [0, 1, 2] as const;

export const AnimatedBeam: React.FC<AnimatedBeamProps> = ({
  className,
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  reverse = false,
  duration = 7.4,
  delay = 0,
  pathColor = "currentColor",
  pathWidth = 2,
  pathOpacity = 0.2,
  gradientStartColor = "#ffaa40",
  gradientStopColor = "#9c40ff",
  startXOffset = 0,
  startYOffset = 0,
  endXOffset = 0,
  endYOffset = 0,
  connected = true,
  dashedColor = "#ef4444",
}) => {
  const id = useId();
  const [pathD, setPathD] = useState("");
  const [svgDimensions, setSvgDimensions] = useState({ width: 0, height: 0 });

  const initialCoords = reverse
    ? { x1: "118%", x2: "140%", y1: "0%", y2: "0%" }
    : { x1: "-18%", x2: "-40%", y1: "0%", y2: "0%" };

  const gradientCoordinates = reverse
    ? {
        x1: ["118%", "-18%"],
        x2: ["140%", "4%"],
        y1: ["0%", "0%"],
        y2: ["0%", "0%"],
      }
    : {
        x1: ["-18%", "118%"],
        x2: ["-40%", "96%"],
        y1: ["0%", "0%"],
        y2: ["0%", "0%"],
      };

  useEffect(() => {
    const updatePath = () => {
      if (containerRef.current && fromRef.current && toRef.current) {
        const containerRect = containerRef.current.getBoundingClientRect();
        const rectA = fromRef.current.getBoundingClientRect();
        const rectB = toRef.current.getBoundingClientRect();

        const svgWidth = containerRect.width;
        const svgHeight = containerRect.height;
        setSvgDimensions({ width: svgWidth, height: svgHeight });

        const startX =
          rectA.left - containerRect.left + rectA.width / 2 + startXOffset;
        const startY =
          rectA.top - containerRect.top + rectA.height / 2 + startYOffset;
        const endX =
          rectB.left - containerRect.left + rectB.width / 2 + endXOffset;
        const endY =
          rectB.top - containerRect.top + rectB.height / 2 + endYOffset;

        const controlY = startY - curvature;
        const d = `M ${startX},${startY} Q ${(startX + endX) / 2},${controlY} ${endX},${endY}`;
        setPathD(d);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      updatePath();
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    updatePath();
    const raf = window.requestAnimationFrame(updatePath);

    return () => {
      window.cancelAnimationFrame(raf);
      resizeObserver.disconnect();
    };
  }, [
    containerRef,
    fromRef,
    toRef,
    curvature,
    startXOffset,
    startYOffset,
    endXOffset,
    endYOffset,
  ]);

  return (
    <svg
      fill="none"
      width={svgDimensions.width}
      height={svgDimensions.height}
      xmlns="http://www.w3.org/2000/svg"
      className={cn(
        "pointer-events-none absolute top-0 left-0 transform-gpu",
        className
      )}
      viewBox={`0 0 ${svgDimensions.width} ${svgDimensions.height}`}
    >
      {!connected ? (
        <path
          d={pathD}
          stroke={dashedColor}
          strokeWidth={pathWidth + 0.4}
          strokeOpacity={0.85}
          strokeDasharray="6 6"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path
            d={pathD}
            stroke={pathColor}
            strokeWidth={pathWidth}
            strokeOpacity={pathOpacity}
            strokeLinecap="round"
          />
          {WAVE_INDICES.map((waveIdx) => {
            const waveId = `${id}-wave-${waveIdx}`;
            return (
              <path
                key={waveId}
                d={pathD}
                strokeWidth={pathWidth + 0.4}
                stroke={`url(#${waveId})`}
                strokeOpacity="1"
                strokeLinecap="round"
              />
            );
          })}
          <defs>
            {WAVE_INDICES.map((waveIdx) => {
              const waveId = `${id}-wave-${waveIdx}`;
              return (
                <motion.linearGradient
                  key={waveId}
                  className="transform-gpu"
                  id={waveId}
                  gradientUnits="userSpaceOnUse"
                  initial={initialCoords}
                  animate={gradientCoordinates}
                  transition={{
                    delay: delay + waveIdx * 0.7,
                    duration,
                    ease: "linear",
                    repeat: Infinity,
                    repeatDelay: 1.6,
                  }}
                >
                  <stop offset="0%" stopColor={gradientStartColor} stopOpacity="0" />
                  <stop offset="22%" stopColor={gradientStartColor} stopOpacity="0.95" />
                  <stop offset="68%" stopColor={gradientStopColor} stopOpacity="0.9" />
                  <stop offset="100%" stopColor={gradientStopColor} stopOpacity="0" />
                </motion.linearGradient>
              );
            })}
          </defs>
        </>
      )}
    </svg>
  );
};

export interface BeamNodeProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
  connected?: boolean;
  accentColor?: string;
}

export const BeamCircle = forwardRef<HTMLDivElement, BeamNodeProps>(
  ({ className, children, label, connected, accentColor, ...props }, ref) => {
    return (
      <div className="z-10 flex flex-col items-center gap-1">
        <div
          ref={ref}
          style={
            connected && accentColor
              ? {
                  borderColor: `${accentColor}75`,
                  boxShadow: `0 0 18px ${accentColor}26`,
                }
              : undefined
          }
          className={cn(
            "relative flex size-11 items-center justify-center rounded-full border bg-[var(--surface)] p-2.5 shadow-sm transition-all sm:size-12",
            connected === false
              ? "border-rose-500/45 opacity-85"
              : "border-[var(--border-strong)]",
            className
          )}
          {...props}
        >
          {children}
          {typeof connected === "boolean" && (
            <span
              className={cn(
                "absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-[var(--surface)]",
                connected ? "bg-emerald-500" : "bg-rose-500"
              )}
            />
          )}
        </div>
        {label && (
          <span className="max-w-[78px] truncate text-center text-[10px] font-medium text-[var(--foreground-muted)]">
            {label}
          </span>
        )}
      </div>
    );
  }
);

BeamCircle.displayName = "BeamCircle";
