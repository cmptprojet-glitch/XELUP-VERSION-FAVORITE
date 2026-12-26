"use client";

import { useEffect, useRef, useState } from "react";
import { Slot } from "@radix-ui/react-slot";
import { motion, useAnimation } from "motion/react";
import { Bell, BellRing } from "lucide-react";
import { cn } from "../../lib/utils";

export interface NotificationBellProps {
  /** Number of unread notifications (dot/badge hidden when 0). */
  count?: number;
  /** Cap shown in badge, e.g. 99 -> "99+". */
  maxCount?: number;
  /** Display mode: full badge with number or compact dot indicator. */
  variant?: "badge" | "dot";
  /** Click handler. */
  onClick?: () => void;
  /** Visual size preset. */
  size?: "sm" | "md" | "lg";
  /** Accessible label for screen readers. */
  ariaLabel?: string;
  /** Custom bell icon override via Lucide or ReactNode. */
  icon?: "bell" | "bell-ring";
  /** Enable ring + sparkle burst when unread count increments. */
  animateOnIncrement?: boolean;
  /** Optional Radix Slot composition (`asChild`). */
  asChild?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    button: "size-7 rounded-[9px]",
    icon: "size-3.5",
    badge: "min-w-[15px] h-[15px] px-1 text-[9px] -top-1 -right-1",
    dot: "size-2 -top-0.5 -right-0.5",
  },
  md: {
    button: "size-8 rounded-[10px]",
    icon: "size-4",
    badge: "min-w-[17px] h-[17px] px-1 text-[10px] -top-1 -right-1",
    dot: "size-2 -top-0.5 -right-0.5",
  },
  lg: {
    button: "size-10 rounded-xl",
    icon: "size-5",
    badge: "min-w-[19px] h-[19px] px-1.5 text-[11px] -top-1 -right-1",
    dot: "size-2.5 -top-0.5 -right-0.5",
  },
} as const;

export function NotificationBell({
  count = 0,
  maxCount = 99,
  variant = "badge",
  onClick,
  size = "sm",
  ariaLabel,
  icon = "bell",
  animateOnIncrement = true,
  asChild = false,
  className,
}: NotificationBellProps) {
  const prevCountRef = useRef(count);
  const controls = useAnimation();
  const [bursting, setBursting] = useState(false);

  useEffect(() => {
    const prev = prevCountRef.current;
    prevCountRef.current = count;
    if (!animateOnIncrement || count <= prev || count <= 0) return;

    setBursting(true);
    void controls.start({
      rotate: [0, -16, 14, -10, 6, 0],
      transition: { duration: 0.55, ease: "easeInOut" },
    });
    const timer = window.setTimeout(() => setBursting(false), 620);
    return () => window.clearTimeout(timer);
  }, [animateOnIncrement, controls, count]);

  const IconComponent = icon === "bell-ring" ? BellRing : Bell;
  const preset = SIZE_STYLES[size];
  const displayCount =
    count > maxCount ? `${maxCount}+` : String(Math.max(0, count));
  const resolvedAriaLabel =
    ariaLabel ??
    (count > 0
      ? `Notifications (${count} non lue${count > 1 ? "s" : ""})`
      : "Notifications");

  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      type={asChild ? undefined : "button"}
      onClick={onClick}
      aria-label={resolvedAriaLabel}
      className={cn(
        "relative inline-flex shrink-0 cursor-pointer items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2",
        preset.button,
        className
      )}
    >
      <motion.span
        animate={controls}
        style={{ originX: 0.5, originY: 0.15 }}
        className="inline-flex items-center justify-center"
      >
        <IconComponent className={preset.icon} />
      </motion.span>

      {bursting && (
        <motion.span
          aria-hidden="true"
          initial={{ scale: 0.7, opacity: 0.7 }}
          animate={{ scale: 1.7, opacity: 0 }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] border border-current"
        />
      )}

      {count > 0 && variant === "badge" && (
        <motion.span
          key={displayCount}
          initial={{ scale: 0.65, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", duration: 0.3, bounce: 0.45 }}
          className={cn(
            "pointer-events-none absolute flex items-center justify-center rounded-full bg-rose-500 font-semibold leading-none text-white ring-2 ring-[var(--surface)] tabular-nums",
            preset.badge
          )}
        >
          {displayCount}
        </motion.span>
      )}

      {count > 0 && variant === "dot" && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute rounded-full bg-rose-500 ring-2 ring-[var(--surface)]",
            preset.dot
          )}
        />
      )}
    </Comp>
  );
}

export default NotificationBell;
