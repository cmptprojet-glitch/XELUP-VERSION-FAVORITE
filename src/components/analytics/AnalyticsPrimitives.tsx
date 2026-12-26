"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from "motion/react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Info,
  X,
} from "lucide-react";
import {
  DAYPART_LABELS,
  DAYPART_SHORT,
  WEEKDAY_LABELS,
  type AnalyticsRowItem,
  type BarDatum,
  type DonutPart,
  type SplinePoint,
} from "../../lib/studyAnalytics";

export const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
export const BACK: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const CALM: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const numFmt = (n: number) => Math.round(n).toLocaleString("fr-FR");
export const pctFmt = (n: number, d = 0) => `${(n * 100).toFixed(d)}%`;
const fillY = (v: number, max: number) =>
  max <= 0 ? 100 : (1 - Math.min(1, v / max)) * 100;

export function useMeasureSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e) {
        setSize({ w: e.contentRect.width, h: e.contentRect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export function Count({
  value,
  format,
  duration = 1.0,
  delay = 0,
  className = "",
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const ctrl = animate(mv, value, {
      duration,
      delay,
      ease: [0.33, 1, 0.68, 1],
    });
    return () => ctrl.stop();
  }, [value, duration, delay, reduce, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

export function Odometer({ value }: { value: number }) {
  const s = numFmt(value);
  return (
    <span
      className="inline-flex h-[1.3em] overflow-hidden leading-[1.3] tabular-nums"
      aria-hidden="true"
    >
      {[...s].map((ch, i) =>
        /\d/.test(ch) ? (
          <span
            key={s.length - i}
            className="inline-block h-[1.3em] w-[.6em] overflow-hidden text-center"
          >
            <motion.span
              className="flex flex-col"
              initial={false}
              animate={{ y: `${-Number(ch) * 1.3}em` }}
              transition={{ duration: 0.8, ease: EXPO }}
            >
              {"0123456789".split("").map((d) => (
                <span key={d} className="h-[1.3em]">
                  {d}
                </span>
              ))}
            </motion.span>
          </span>
        ) : (
          <span key={`s${s.length - i}`}>{ch}</span>
        )
      )}
    </span>
  );
}

export function RiseTitle({ text }: { text: string }) {
  const words = text.split(" ");
  let n = 0;
  return (
    <h1
      aria-label={text}
      className="flex flex-wrap gap-x-[0.26em] text-[22px] font-semibold leading-[1.14] tracking-[-0.025em] text-[var(--an-text)] sm:text-[28px]"
      style={{ textWrap: "balance" }}
    >
      {words.map((w, wi) => (
        <span
          key={`${text}-${wi}`}
          aria-hidden="true"
          className="inline-block overflow-hidden pb-[.08em] -mb-[.08em]"
        >
          {[...w].map((c, ci) => {
            const d = n++ * 0.015;
            return (
              <motion.span
                key={ci}
                className="inline-block"
                initial={{ y: "108%" }}
                animate={{ y: 0 }}
                transition={{ duration: 0.65, ease: EXPO, delay: d }}
              >
                {c}
              </motion.span>
            );
          })}
        </span>
      ))}
    </h1>
  );
}

export function Land({
  i = 0,
  className = "",
  children,
  as = "section",
  label,
}: {
  i?: number;
  className?: string;
  children: ReactNode;
  as?: "section" | "div";
  label?: string;
}) {
  const Comp = as === "section" ? motion.section : motion.div;
  return (
    <Comp
      aria-label={label}
      className={`min-w-0 overflow-hidden ${className}`}
      initial={{ opacity: 0, y: 18, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.7, ease: EXPO, delay: 0.04 + i * 0.05 }}
    >
      {children}
    </Comp>
  );
}

export function InfoDot({ text }: { text: string }) {
  return (
    <span
      className="an-faint inline-grid shrink-0 cursor-help place-items-center rounded-full transition-colors hover:text-[var(--an-text)]"
      tabIndex={0}
      role="note"
      aria-label={text}
      title={text}
    >
      <Info size={13.5} aria-hidden="true" />
    </span>
  );
}

export function DeltaIndicator({
  value,
  suffix = "%",
  neutralLabel,
}: {
  value: number;
  suffix?: string;
  neutralLabel?: string;
}) {
  if (neutralLabel) {
    return (
      <span className="an-faint inline-flex items-center gap-1 text-[11px] font-medium">
        {neutralLabel}
      </span>
    );
  }
  const down = value < 0;
  const formatted =
    value === 0
      ? `0${suffix}`
      : `${value > 0 ? "+" : "−"}${Math.abs(value)}${suffix}`;

  return (
    <span
      className={`inline-flex h-5 items-center gap-0.5 rounded-full px-2 text-[11px] font-bold tabular-nums ${
        down
          ? "bg-red-500/18 text-red-700 dark:text-red-400"
          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
      }`}
    >
      {down ? (
        <ArrowDown size={11} strokeWidth={2.5} aria-hidden="true" />
      ) : (
        <ArrowUp size={11} strokeWidth={2.5} aria-hidden="true" />
      )}
      <span>{formatted}</span>
    </span>
  );
}

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  tabs = false,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  small?: boolean;
  tabs?: boolean;
}) {
  const i = Math.max(
    0,
    items.findIndex((x) => x.id === value)
  );
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n =
      (i + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length;
    const next = items[n];
    if (!next) return;
    onChange(next.id);
    const btn = e.currentTarget.querySelectorAll("button")[n];
    btn?.focus();
  };

  return (
    <div
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      onKeyDown={onKey}
      className="an-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]"
    >
      <span
        className="pointer-events-none absolute inset-y-[3px] left-[3px]"
        style={{ width: `calc((100% - 6px) / ${items.length})` }}
        aria-hidden="true"
      >
        <motion.span
          className="block h-full rounded-full bg-[var(--an-glass-3)] shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
          initial={false}
          animate={{ x: `${i * 100}%` }}
          transition={{ duration: 0.45, ease: EXPO }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? on : undefined}
            aria-pressed={tabs ? undefined : on}
            tabIndex={tabs && !on ? -1 : 0}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors ${
              small ? "h-7 px-3 text-[11.5px]" : "h-8 px-3.5 text-[12px]"
            } ${on ? "text-[var(--an-text)]" : "an-muted hover:text-[var(--an-text)]"}`}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

export interface PillItem<T extends string> {
  id: T;
  label: string;
  count?: number | string;
  attrs?: ButtonHTMLAttributes<HTMLButtonElement>;
}

export function PillTabs<T extends string>({
  items,
  value,
  onSelect,
  label,
}: {
  items: PillItem<T>[];
  value: T;
  onSelect: (v: T) => void;
  label: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const l = useMotionValue(0);
  const r = useMotionValue(0);
  const t = useMotionValue(0);
  const b = useMotionValue(0);
  const op = useMotionValue(0);
  const clip = useTransform(
    [l, r, t, b],
    ([a, c, d, e]) => `inset(${d}px ${c}px ${e}px ${a}px round 999px)`
  );
  const prev = useRef<[number, number] | null>(null);
  const reduce = useReducedMotion();

  const place = useCallback(
    (animated: boolean) => {
      const box = track.current;
      if (!box) return;
      const el = box.querySelector<HTMLElement>(`[data-tab="${value}"]`);
      if (!el || !el.offsetWidth) {
        animate(op, 0, { duration: 0.2 });
        prev.current = null;
        return;
      }
      const W = box.scrollWidth;
      const H = box.offsetHeight;
      const L0 = el.offsetLeft;
      const R0 = W - (el.offsetLeft + el.offsetWidth);
      t.set(el.offsetTop);
      b.set(H - (el.offsetTop + el.offsetHeight));
      const p = prev.current;
      prev.current = [L0, R0];
      if (!animated || reduce || !p) {
        l.set(L0);
        r.set(R0);
        animate(op, 1, { duration: p || !animated ? 0 : 0.25 });
        return;
      }
      animate(op, 1, { duration: 0.2 });
      const right = L0 > p[0];
      animate(l, L0, {
        duration: right ? 0.48 : 0.32,
        ease: right ? IN_OUT : CALM,
      });
      animate(r, R0, {
        duration: right ? 0.32 : 0.48,
        ease: right ? CALM : IN_OUT,
      });
    },
    [value, reduce, l, r, t, b, op]
  );

  useLayoutEffect(() => {
    place(true);
  }, [place]);

  useEffect(() => {
    const box = track.current;
    if (!box) return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    return () => ro.disconnect();
  }, [place]);

  const renderRow = (isOverlay: boolean) =>
    items.map((it) => {
      const on = it.id === value;
      const inner = (
        <>
          <span>{it.label}</span>
          {it.count !== undefined && (
            <span
              className={`min-w-[18px] rounded-full px-1.5 text-center font-mono text-[10.5px] font-semibold leading-[16px] tabular-nums ${
                isOverlay
                  ? "bg-black/20 text-[var(--an-on-pill)]"
                  : "bg-[var(--an-well)] text-[var(--an-muted)]"
              }`}
            >
              {it.count}
            </span>
          )}
        </>
      );
      const cls =
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[12.5px] font-semibold";

      return isOverlay ? (
        <span key={it.id} className={cls}>
          {inner}
        </span>
      ) : (
        <button
          key={it.id}
          type="button"
          data-tab={it.id}
          aria-current={on ? "page" : undefined}
          {...it.attrs}
          onClick={() => onSelect(it.id)}
          className={`${cls} relative z-[1] cursor-pointer transition-colors ${
            on
              ? ""
              : "text-[var(--an-muted)] hover:bg-[var(--an-well)] hover:text-[var(--an-text)]"
          }`}
        >
          {inner}
        </button>
      );
    });

  return (
    <nav
      aria-label={label}
      className="no-scrollbar min-w-0 max-w-full overflow-x-auto rounded-full bg-[var(--an-glass)] shadow-[inset_0_0_0_1px_var(--an-rim)]"
    >
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {renderRow(false)}
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] flex gap-0.5 bg-[var(--an-pill)] p-1 text-[var(--an-on-pill)]"
          style={{ clipPath: clip, opacity: op }}
        >
          {renderRow(true)}
        </motion.span>
      </div>
    </nav>
  );
}

/**
 * Lightweight, unified hairline-divided horizontal stat bar (SkStats style from Corbel).
 * Avoids stacking 4 oversized colorful KPI boxes on every page.
 */
export interface StatStripItem {
  label: string;
  value: number;
  format: (n: number) => string;
  subText: string;
  deltaValue?: number;
  deltaSuffix?: string;
  progressRatio?: number;
  onClick?: () => void;
}

export function StatDividerStrip({ items }: { items: StatStripItem[] }) {
  return (
    <div className="an-pane col-span-12 grid grid-cols-2 divide-y divide-[var(--an-line)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
      {items.map((item, idx) => {
        const inner = (
          <div className="flex h-full min-w-0 flex-col justify-between gap-2 px-4 py-3.5 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="an-muted truncate text-[12px] font-medium">
                {item.label}
              </span>
              {item.deltaValue !== undefined ? (
                <DeltaIndicator
                  value={item.deltaValue}
                  suffix={item.deltaSuffix ?? "%"}
                />
              ) : null}
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[22px] font-semibold leading-none tracking-[-0.025em] text-[var(--an-text)] tabular-nums">
                <Count value={item.value} format={item.format} duration={0.9} />
              </p>
              <span className="an-faint truncate text-[11.5px]">
                {item.subText}
              </span>
            </div>
            {typeof item.progressRatio === "number" && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--an-well)]">
                <motion.div
                  className="h-full rounded-full"
                  style={{
                    background:
                      item.progressRatio <= 0.25
                        ? "#ef4444"
                        : item.progressRatio < 0.5
                          ? "#f97316"
                          : "var(--an-primary)",
                  }}
                  initial={{ width: 0 }}
                  animate={{
                    width: `${Math.max(4, Math.min(100, Math.round(item.progressRatio * 100)))}%`,
                  }}
                  transition={{ duration: 0.75, ease: EXPO, delay: 0.1 + idx * 0.05 }}
                />
              </div>
            )}
          </div>
        );

        return item.onClick ? (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className="min-w-0 cursor-pointer text-left transition-colors hover:bg-[var(--an-glass-2)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--an-primary)]"
          >
            {inner}
          </button>
        ) : (
          <div key={item.label} className="min-w-0">
            {inner}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Ergonomic Collapsible / Expandable section wrapper so secondary breakdowns
 * never crowd the primary charts.
 */
export function CollapsiblePane({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  headerRight,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  badge?: string | number;
  defaultOpen?: boolean;
  headerRight?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      className={`an-pane min-w-0 overflow-hidden ${className}`}
      aria-label={title}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left focus-visible:outline-none"
        >
          <span
            className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[var(--an-line-2)] bg-[var(--an-glass-2)] text-[var(--an-muted)] transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          >
            <ChevronDown size={14} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[14.5px] font-semibold text-[var(--an-text)]">
                {title}
              </h2>
              {badge !== undefined && (
                <span className="an-faint font-mono text-[11.5px] tabular-nums">
                  ({badge})
                </span>
              )}
            </div>
            {subtitle && (
              <p className="an-faint mt-0.5 truncate text-[12px]">{subtitle}</p>
            )}
          </div>
        </button>

        {open && headerRight ? (
          <div className="shrink-0">{headerRight}</div>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="shrink-0 cursor-pointer rounded-full border border-[var(--an-line-2)] bg-[var(--an-glass-2)] px-3 py-1 text-[11.5px] font-medium text-[var(--an-muted)] transition-colors hover:bg-[var(--an-well)] hover:text-[var(--an-text)]"
          >
            {open ? "Réduire" : "Déployer"}
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: CALM }}
            className="overflow-hidden border-t border-[var(--an-line)]"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function MiniRing({
  share,
  size = 44,
  delay = 0.2,
  colorOverride,
}: {
  share: number;
  size?: number;
  delay?: number;
  colorOverride?: string;
}) {
  const clamped = Math.max(0, Math.min(1, share));
  const strokeColor =
    colorOverride ??
    (clamped <= 0.25 && clamped > 0
      ? "#ef4444"
      : clamped < 0.5 && clamped > 0
        ? "#f97316"
        : "var(--an-primary)");

  return (
    <span
      className="relative inline-block shrink-0"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={4.5}
          stroke="var(--an-well)"
        />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={4.5}
          stroke={strokeColor}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: clamped }}
          transition={{ duration: 1.0, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[10.5px] font-semibold text-[var(--an-text)] tabular-nums">
        <Count
          value={clamped * 100}
          format={(n) => `${Math.round(n)}%`}
          duration={0.9}
          delay={delay}
        />
      </b>
    </span>
  );
}

export function MasteryStars({ count, max = 5 }: { count: number; max?: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`Maîtrise ${count} sur ${max}`}
    >
      {Array.from({ length: max }, (_, i) => {
        const filled = i < count;
        return (
          <svg key={i} viewBox="0 0 24 24" className="h-3.5 w-3.5">
            <path
              d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"
              strokeWidth="1.6"
              strokeLinejoin="round"
              style={{
                fill: filled ? "var(--an-primary)" : "transparent",
                stroke: filled ? "var(--an-primary)" : "var(--an-line-2)",
              }}
            />
          </svg>
        );
      })}
    </span>
  );
}

const TICKS = 31;
const GAUGE_ARC = "M30 124 A90 90 0 0 1 210 124";
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
  const r1 = 103;
  const r2 = i % 5 === 0 ? 112 : 108;
  return {
    x1: 120 + r1 * Math.cos(a),
    y1: 124 - r1 * Math.sin(a),
    x2: 120 + r2 * Math.cos(a),
    y2: 124 - r2 * Math.sin(a),
  };
});

/**
 * ScoreGauge with dynamic severity color transitions:
 * - >= 50: uses active Profile Theme color (--an-primary / --an-primary-2)
 * - 26..49: progressively shifts slightly toward red (#f97316 -> #ef4444)
 * - <= 25: completely red (#ef4444 / #dc2626)
 * Negative deltaPoints always show red arrow + minus badge.
 */
export function ScoreGauge({
  score,
  deltaPoints,
}: {
  score: number;
  deltaPoints: number;
}) {
  const id = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const v = useMotionValue(0);
  const first = useRef(true);

  useEffect(() => {
    if (reduce) {
      v.set(score);
      return;
    }
    const c = animate(v, score, {
      duration: 1.35,
      delay: first.current ? 0.18 : 0,
      ease: IN_OUT,
    });
    first.current = false;
    return () => c.stop();
  }, [score, reduce, v]);

  const len = useTransform(v, (x) => Math.max(0, Math.min(1, x / 100)));
  const kx = useTransform(
    v,
    (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI)
  );
  const ky = useTransform(
    v,
    (x) => 124 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI)
  );
  const txt = useTransform(v, (x) => String(Math.round(x)));
  const [lit, setLit] = useState(-1);

  useMotionValueEvent(v, "change", (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1;
    setLit((p) => (p === n ? p : n));
  });

  // Dynamic color graduation below 50% and full red at <= 25%
  const isCriticalRed = score <= 25;
  const isWarningShift = score > 25 && score < 50;
  const severityRatio = isCriticalRed
    ? 1
    : isWarningShift
      ? Math.max(0.25, (50 - score) / 25) // 0.25 near 49% up to 1.0 near 25%
      : 0;

  const gaugePrimary = isCriticalRed
    ? "#ef4444"
    : isWarningShift
      ? `color-mix(in srgb, #ef4444 ${Math.round(severityRatio * 78)}%, var(--an-primary))`
      : "var(--an-primary)";

  const gaugeSecondary = isCriticalRed
    ? "#fca5a5"
    : isWarningShift
      ? `color-mix(in srgb, #f87171 ${Math.round(severityRatio * 75)}%, var(--an-primary-2))`
      : "var(--an-primary-2)";

  const gaugeStart = isCriticalRed
    ? "#991b1b"
    : isWarningShift
      ? `color-mix(in srgb, #dc2626 ${Math.round(severityRatio * 70)}%, var(--an-c2))`
      : "var(--an-c2)";

  const isNegativeDelta = deltaPoints < 0;

  return (
    <div className="relative mx-auto mt-1 w-full max-w-[260px] overflow-hidden px-1">
      <svg
        viewBox="0 0 240 144"
        className="block h-auto w-full"
        role="img"
        aria-label={`Indice de progression ${score} sur 100`}
      >
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: gaugeStart }} />
            <stop offset=".55" style={{ stopColor: gaugePrimary }} />
            <stop offset="1" style={{ stopColor: gaugeSecondary }} />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={gaugePrimary}
              strokeWidth={2}
              strokeLinecap="round"
              style={{
                opacity: i <= lit ? 0.92 : 0.16,
                transition: "opacity .25s, stroke .4s",
              }}
            />
          ))}
        </g>
        <path
          d={GAUGE_ARC}
          fill="none"
          stroke="var(--an-well)"
          strokeWidth={15}
          strokeLinecap="round"
        />
        <motion.path
          d={GAUGE_ARC}
          fill="none"
          stroke={`url(#${id}g)`}
          strokeWidth={15}
          strokeLinecap="round"
          style={{ pathLength: len }}
        />
        <motion.circle
          r={9.5}
          cx={kx}
          cy={ky}
          fill="var(--an-surface)"
          stroke={gaugePrimary}
          strokeWidth={3}
        />
        <motion.circle r={3.8} cx={kx} cy={ky} fill={gaugePrimary} />
      </svg>

      <div className="pointer-events-none absolute inset-x-0 bottom-2 grid justify-items-center gap-0.5">
        <p className="flex items-center gap-1.5">
          <motion.b
            className="text-[32px] font-semibold leading-none tracking-[-0.035em] tabular-nums transition-colors duration-300"
            style={{
              color: isCriticalRed
                ? "var(--an-gauge-crit)"
                : isWarningShift
                  ? "var(--an-gauge-warn)"
                  : "var(--an-gauge-text)",
            }}
          >
            {txt}
          </motion.b>
          {deltaPoints !== 0 && (
            <span
              className={`inline-flex h-5 items-center gap-0.5 rounded-full px-2 text-[11px] font-bold tabular-nums ${
                isNegativeDelta
                  ? "bg-red-500/20 text-red-700 dark:text-red-400"
                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
              }`}
            >
              {isNegativeDelta ? (
                <ArrowDown size={11} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <ArrowUp size={11} strokeWidth={2.5} aria-hidden="true" />
              )}
              <span>
                {isNegativeDelta ? "−" : "+"}
                {Math.abs(deltaPoints)}
              </span>
            </span>
          )}
        </p>
        <small className="an-faint text-[11.5px]">sur 100 points</small>
      </div>
    </div>
  );
}

/**
 * Dual-Series Smooth Bezier Area + Dashed Baseline Chart (adapted from Corbel AnalyticsSketch).
 * Clamps all tooltip coordinates cleanly inside the plot card.
 */
export function DualSplineAreaChart({
  title,
  subtitle,
  primaryLabel,
  baselineLabel,
  unit,
  points,
}: {
  title: string;
  subtitle: string;
  primaryLabel: string;
  baselineLabel: string;
  unit: string;
  points: SplinePoint[];
}) {
  const id = useId().replace(/:/g, "");
  const safePts =
    points.length >= 2
      ? points
      : [
          { label: "Lun", shortLabel: "Lun", primary: 0, baseline: 1, meta: "" },
          { label: "Dim", shortLabel: "Dim", primary: 0, baseline: 1, meta: "" },
        ];
  const [activeIdx, setActiveIdx] = useState(safePts.length - 1);

  const rawMax = Math.max(
    4,
    ...safePts.map((p) => Math.max(p.primary, p.baseline))
  );
  const niceMax = Math.max(4, Math.ceil(rawMax / 4) * 4);
  const W = 520;
  const H = 184;
  const PAD_LEFT = 42;
  const PAD_RIGHT = 18;
  const PAD_TOP = 24;
  const PAD_BOT = 18;
  const usableW = W - PAD_LEFT - PAD_RIGHT;
  const usableH = H - PAD_TOP - PAD_BOT;

  const coordOf = (val: number, i: number): [number, number] => {
    const x = PAD_LEFT + (i / Math.max(1, safePts.length - 1)) * usableW;
    const y = PAD_TOP + usableH * (1 - Math.min(1, val / niceMax));
    return [x, y];
  };

  const buildSmoothPath = (vals: number[]) => {
    const pts = vals.map((v, i) => coordOf(v, i));
    if (pts.length === 0) return "";
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const cx = ((x0 + x1) / 2).toFixed(1);
      d += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const primaryLine = buildSmoothPath(safePts.map((p) => p.primary));
  const baselineLine = buildSmoothPath(safePts.map((p) => p.baseline));
  const lastCoord = coordOf(
    safePts[safePts.length - 1]?.primary ?? 0,
    safePts.length - 1
  );
  const firstCoord = coordOf(safePts[0]?.primary ?? 0, 0);
  const areaPath = `${primaryLine} L ${lastCoord[0].toFixed(1)} ${H - PAD_BOT} L ${firstCoord[0].toFixed(1)} ${H - PAD_BOT} Z`;

  const clampedIdx = Math.min(activeIdx, safePts.length - 1);
  const activePt = safePts[clampedIdx] ?? safePts[0];
  const [hx, hy] = coordOf(activePt.primary, clampedIdx);

  return (
    <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--an-text)]">
            {title}
            <InfoDot text="Courbe pleine : activité réelle. Ligne pointillée : repère objectif." />
          </h2>
          <p className="an-faint mt-0.5 text-[12px]">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3 text-[11.5px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--an-muted)]">
            <i
              className="h-2 w-2 rounded-full"
              style={{ background: "var(--an-primary)" }}
            />
            {primaryLabel}
          </span>
          <span className="an-faint inline-flex items-center gap-1.5">
            <i className="h-[2px] w-3 border-t border-dashed border-[var(--an-faint)]" />
            {baselineLabel}
          </span>
        </div>
      </header>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-[190px] w-full overflow-hidden"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id={`${id}-area`} x1="0" x2="0" y1="0" y2="1">
              <stop
                offset="0%"
                style={{ stopColor: "var(--an-primary)", stopOpacity: 0.28 }}
              />
              <stop
                offset="100%"
                style={{ stopColor: "var(--an-primary)", stopOpacity: 0 }}
              />
            </linearGradient>
          </defs>

          {/* Y-axis unit caption */}
          <text
            x={PAD_LEFT - 8}
            y={12}
            textAnchor="end"
            fill="var(--an-faint)"
            fontSize="9.5"
            fontFamily="var(--font-mono), monospace"
          >
            {unit}
          </text>

          {/* Horizontal gridlines + Y-axis numeric ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((step) => {
            const y = PAD_TOP + usableH * (1 - step);
            const tickVal = Math.round(niceMax * step);
            return (
              <g key={step}>
                {step > 0 && (
                  <line
                    x1={PAD_LEFT}
                    x2={W - PAD_RIGHT}
                    y1={y}
                    y2={y}
                    stroke="var(--an-line)"
                    strokeDasharray="3 4"
                  />
                )}
                <line
                  x1={PAD_LEFT - 4}
                  x2={PAD_LEFT}
                  y1={y}
                  y2={y}
                  stroke="var(--an-line)"
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--an-faint)"
                  fontSize="10"
                  fontFamily="var(--font-mono), monospace"
                >
                  {tickVal}
                </text>
              </g>
            );
          })}

          {/* Explicit Y & X Axes */}
          <line
            x1={PAD_LEFT}
            x2={PAD_LEFT}
            y1={PAD_TOP}
            y2={H - PAD_BOT}
            stroke="var(--an-line)"
            strokeWidth={1.2}
          />
          <line
            x1={PAD_LEFT}
            x2={W - PAD_RIGHT}
            y1={H - PAD_BOT}
            y2={H - PAD_BOT}
            stroke="var(--an-line)"
            strokeWidth={1.2}
          />

          <motion.path
            d={areaPath}
            fill={`url(#${id}-area)`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.2 }}
          />
          <motion.path
            d={baselineLine}
            fill="none"
            stroke="var(--an-faint)"
            strokeOpacity={0.5}
            strokeWidth={1.75}
            strokeDasharray="5 5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, ease: IN_OUT, delay: 0.1 }}
          />
          <motion.path
            d={primaryLine}
            fill="none"
            stroke="var(--an-primary)"
            strokeWidth={2.5}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.0, ease: IN_OUT, delay: 0.15 }}
          />

          {/* Vertical guide line & active marker */}
          <line
            x1={hx}
            x2={hx}
            y1={PAD_TOP}
            y2={H - PAD_BOT}
            stroke="var(--an-line)"
            strokeDasharray="2 3"
          />
          <circle
            cx={hx}
            cy={hy}
            r={5}
            fill="var(--an-surface)"
            stroke="var(--an-primary)"
            strokeWidth={2.5}
          />

          {/* X-axis tick notches */}
          {safePts.map((_, idx) => {
            const tx = PAD_LEFT + (idx / Math.max(1, safePts.length - 1)) * usableW;
            return (
              <line
                key={`xtick-${idx}`}
                x1={tx}
                x2={tx}
                y1={H - PAD_BOT}
                y2={H - PAD_BOT + 4}
                stroke="var(--an-line)"
              />
            );
          })}

          {/* Invisible hover columns for clean keyboard & mouse scrubbing */}
          {safePts.map((_, idx) => {
            const colW = usableW / safePts.length;
            const cx = PAD_LEFT + idx * colW;
            return (
              <rect
                key={idx}
                x={idx === 0 ? PAD_LEFT : cx - colW * 0.15}
                y={0}
                width={colW + (idx === safePts.length - 1 ? PAD_RIGHT : 0)}
                height={H}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              />
            );
          })}
        </svg>

        {/* X labels strictly aligned below plot area */}
        <div
          className="mt-1 flex items-center justify-between"
          style={{
            paddingLeft: `${(PAD_LEFT / W) * 100}%`,
            paddingRight: `${(PAD_RIGHT / W) * 100}%`,
          }}
        >
          {safePts.map((p, idx) => (
            <button
              key={`${p.shortLabel}-${idx}`}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`cursor-pointer text-[11px] transition-colors ${
                idx === clampedIdx
                  ? "font-semibold text-[var(--an-text)]"
                  : "an-faint hover:text-[var(--an-text)]"
              }`}
            >
              {p.shortLabel}
            </button>
          ))}
        </div>

        <div className="an-faint mt-1 text-center font-mono text-[10px] tracking-wide">
          Jours de la semaine
        </div>

        {/* Clean inline detail bar inside card (never protrudes out of card bounds!) */}
        <div
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[12px]"
          style={{
            borderColor: "var(--an-line)",
            background: "var(--an-glass-2)",
          }}
        >
          <span className="font-semibold text-[var(--an-text)]">
            {activePt.label}
          </span>
          <span className="an-muted truncate">{activePt.meta}</span>
          <span className="font-mono font-semibold text-[var(--an-primary-text)] tabular-nums">
            {activePt.primary} {unit}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * LensBarChart with strict containment:
 * - Generous top clearance so floating tooltip never clips above card edge
 * - Clamped horizontal alignment so first & last bar tooltips stay strictly inside plot box
 */
export function LensBarChart({
  title,
  subtitle,
  unit,
  bars,
  avgValue,
  emptyText,
}: {
  title: string;
  subtitle: string;
  unit: string;
  bars: BarDatum[];
  avgValue: number;
  emptyText?: string;
}) {
  const safeBars =
    bars.length > 0
      ? bars
      : [{ label: "—", shortLabel: "—", value: 0, meta: "" }];
  const N = safeBars.length;
  const [pinned, setPinned] = useState(Math.max(0, N - 1));
  const [shown, setShown] = useState(Math.max(0, N - 1));
  const [capKey, setCapKey] = useState(0);
  const [entered, setEntered] = useState(false);
  const [plotRef, plot] = useMeasureSize<HTMLDivElement>();
  const colsRef = useRef<HTMLDivElement>(null);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const reduce = useReducedMotion();

  useEffect(() => {
    setPinned(Math.max(0, N - 1));
    setShown(Math.max(0, N - 1));
  }, [N, title]);

  useEffect(() => {
    const t = window.setTimeout(() => setEntered(true), reduce ? 0 : 750);
    return () => window.clearTimeout(t);
  }, [reduce]);

  const rawTop = Math.max(...safeBars.map((b) => b.value), avgValue, 0);
  const axisTop = rawTop <= 0 ? 4 : Math.ceil((rawTop * 1.18) / 4) * 4;
  const isAllZero = safeBars.every((b) => b.value === 0);

  const curIdx = Math.min(shown, N - 1);
  const curBar = safeBars[curIdx] ?? safeBars[0];
  const H = plot.h || 196;
  const barTop = (H * fillY(curBar.value, axisTop)) / 100;
  // Clamp tipY inside [2, H - 56] so tooltip never escapes top or bottom of plot!
  const tipY = Math.max(2, Math.min(H - 56, barTop - 62));

  const nearest = (x: number) => {
    const box = colsRef.current?.getBoundingClientRect();
    if (!box || !box.width) return curIdx;
    return Math.max(0, Math.min(N - 1, Math.floor(((x - box.left) / box.width) * N)));
  };

  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const n =
      e.key === "ArrowRight"
        ? i + 1
        : e.key === "ArrowLeft"
          ? i - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? N - 1
              : -1;
    if (n < 0 || n >= N) return;
    e.preventDefault();
    setPinned(n);
    setShown(n);
    btns.current[n]?.focus();
  };

  const glide = entered
    ? { duration: 0.42, ease: EXPO }
    : { duration: 0.55, ease: EXPO, delay: 0.25 };

  return (
    <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--an-text)]">
            <span className="truncate">{title}</span>
            <InfoDot text="Survolez ou cliquez sur une colonne pour inspecter le détail." />
          </h2>
          <p className="an-faint mt-0.5 truncate text-[12px]">{subtitle}</p>
        </div>

        {!isAllZero && (
          <span className="shrink-0 rounded-md bg-[var(--an-primary-soft)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--an-primary-text)] tabular-nums">
            moy. {avgValue.toFixed(1)} {unit}
          </span>
        )}
      </header>

      {emptyText ? (
        <div className="mb-3 rounded-xl border border-dashed border-[var(--an-line-2)] bg-[var(--an-glass-2)] px-3.5 py-2.5 text-[12px] text-[var(--an-muted)]">
          {emptyText}
        </div>
      ) : null}

      <div className="relative pt-2 pb-7">
        <div ref={plotRef} className="relative h-[196px]">
          {/* Horizontal dashed grid lines */}
          <div
            className="absolute inset-0 flex flex-col justify-between"
            aria-hidden="true"
          >
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="relative h-0 pl-9">
                <motion.i
                  className="block origin-left border-t border-dashed border-[var(--an-line-2)]"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.85, ease: EXPO, delay: 0.12 + i * 0.04 }}
                />
                <span className="an-faint absolute left-0 -top-2 w-7 text-right font-mono text-[10px] tabular-nums">
                  {Math.round(axisTop * (1 - i / 4))}
                </span>
              </div>
            ))}
          </div>

          {/* Dashed average line */}
          {!isAllZero && (
            <motion.div
              className="pointer-events-none absolute left-9 right-0 top-0 z-[2] h-0 border-t-[1.5px] border-dashed border-[var(--an-primary)] opacity-70"
              initial={{ opacity: 0, y: H }}
              animate={{ opacity: 0.7, y: H * (1 - avgValue / axisTop) }}
              transition={{ duration: 0.85, ease: EXPO, delay: 0.2 }}
              aria-hidden="true"
            />
          )}

          {/* Columns */}
          <div
            ref={colsRef}
            role="group"
            aria-label={`${title}. Utilisez les flèches pour parcourir chaque colonne.`}
            style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))` }}
            className="absolute inset-y-0 left-9 right-0 grid"
            onPointerMove={(e) => {
              if (e.pointerType === "mouse") {
                const i = nearest(e.clientX);
                if (i !== curIdx) setShown(i);
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setShown(pinned);
            }}
            onClick={(e) => {
              const i = nearest(e.clientX);
              setPinned(i);
              setShown(i);
              setCapKey((k) => k + 1);
            }}
          >
            {/* Travelling Gradient Lens */}
            <motion.div
              className="pointer-events-none absolute inset-y-0 left-0 z-[1] flex justify-center"
              style={{ width: `calc(100% / ${N})` }}
              initial={{ x: "0%", opacity: 0 }}
              animate={{ x: `${curIdx * 100}%`, opacity: isAllZero ? 0.35 : 1 }}
              transition={{
                x: glide,
                opacity: { duration: 0.3, delay: entered ? 0 : 0.2 },
              }}
              aria-hidden="true"
            >
              <span className="relative h-full w-[min(28px,64%)] overflow-hidden rounded-full">
                <motion.span
                  className={`an-lens absolute inset-0 rounded-full ${
                    curBar.isForecast ? "is-fc" : ""
                  }`}
                  initial={{ y: "100%" }}
                  animate={{
                    y: `${curBar.value === 0 ? 96 : fillY(curBar.value, axisTop)}%`,
                  }}
                  transition={{ duration: 0.5, ease: EXPO }}
                >
                  <motion.span
                    key={capKey}
                    className="absolute left-1/2 top-[5px] -ml-[3.5px] h-[7px] w-[7px] rounded-full bg-white shadow-[0_0_0_3px_rgba(255,255,255,0.28)]"
                    initial={{ scale: capKey ? 1.6 : 1 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.45, ease: BACK }}
                  />
                </motion.span>
              </span>
            </motion.div>

            {safeBars.map((b, i) => (
              <button
                key={`${b.label}-${i}`}
                ref={(el) => {
                  btns.current[i] = el;
                }}
                type="button"
                tabIndex={i === pinned ? 0 : -1}
                aria-label={`${b.label}: ${b.value} ${unit}`}
                onFocus={() => setShown(i)}
                onBlur={() => setShown(pinned)}
                onKeyDown={onKey(i)}
                className="group relative flex h-full cursor-pointer justify-center rounded-[10px] focus-visible:outline-offset-[-2px]"
              >
                <span className="relative h-full w-[min(28px,64%)] overflow-hidden rounded-full">
                  <motion.span
                    className={`absolute inset-0 rounded-full ${
                      b.isForecast ? "an-hatch-fc" : "an-hatch"
                    }`}
                    initial={{ y: "100%" }}
                    animate={{
                      y: `${b.value === 0 ? 96 : fillY(b.value, axisTop)}%`,
                    }}
                    transition={{
                      duration: 0.72,
                      ease: EXPO,
                      delay: 0.08 + i * 0.035,
                    }}
                  />
                </span>
                <motion.span
                  className={`absolute -bottom-[22px] max-w-full truncate px-0.5 text-[10.5px] transition-colors ${
                    i === curIdx ? "font-semibold text-[var(--an-text)]" : "an-faint"
                  }`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.14 + i * 0.025 }}
                >
                  {b.shortLabel}
                </motion.span>
              </button>
            ))}

            {/* Contained riding tooltip */}
            <motion.div
              className="pointer-events-none absolute left-0 top-0 z-[3]"
              style={{ width: `calc(100% / ${N})` }}
              initial={{ x: "0%", y: tipY, opacity: 0, scale: 0.94 }}
              animate={{
                x: `${curIdx * 100}%`,
                y: tipY,
                opacity: 1,
                scale: 1,
              }}
              transition={{
                x: glide,
                y: glide,
                opacity: { duration: 0.3, delay: entered ? 0 : 0.35 },
                scale: { duration: 0.4, ease: BACK, delay: entered ? 0 : 0.35 },
              }}
              aria-hidden="true"
            >
              <motion.div
                className="an-tip absolute left-1/2 top-0 w-[158px] rounded-xl px-2.5 py-2 text-[11.5px]"
                initial={false}
                animate={{
                  x: `-${N > 1 ? 8 + (curIdx / (N - 1)) * 84 : 50}%`,
                }}
                transition={glide}
              >
                <p className="mb-0.5 flex items-center justify-between gap-2 font-semibold text-[var(--an-text)]">
                  <span className="truncate">{curBar.label}</span>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--an-primary-text)] tabular-nums">
                    {curBar.value} {unit}
                  </span>
                </p>
                <p className="truncate text-[10.5px] text-[var(--an-muted)]">
                  {curBar.meta}
                </p>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Horizontal Ranked Progress Bars (from AnalyticsSketch in Corbel reference).
 */
export function HorizontalRankedBars({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: Array<{
    label: string;
    value: number;
    max: number;
    valueLabel: string;
    colorHex?: string;
  }>;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const totalSum = Math.max(
    1,
    items.reduce((acc, it) => acc + Math.max(0, it.value), 0)
  );
  const activeItem = hoverIdx !== null ? items[hoverIdx] : null;

  return (
    <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden">
      <header className="mb-3.5 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--an-text)]">
            {title}
            <InfoDot text="Classement interactif basé sur vos chapitres, sessions de focus et ressources par matière." />
          </h2>
          <p className="an-faint mt-0.5 text-[12px]">{subtitle}</p>
        </div>
        {activeItem && (
          <motion.span
            key={activeItem.label}
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            className="shrink-0 rounded-full border border-[var(--an-line-2)] bg-[var(--an-glass-2)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--an-text)] tabular-nums"
          >
            {activeItem.label} · {activeItem.valueLabel} (
            {Math.round((Math.max(0, activeItem.value) / totalSum) * 100)}%)
          </motion.span>
        )}
      </header>

      <div className="grid gap-2">
        {items.map((item, idx) => {
          const pct =
            item.max > 0
              ? Math.max(6, Math.min(100, (item.value / item.max) * 100))
              : 6;
          const sharePct = Math.round((Math.max(0, item.value) / totalSum) * 100);
          const isHovered = hoverIdx === idx;
          const isDimmed = hoverIdx !== null && hoverIdx !== idx;
          const barColor =
            item.colorHex ||
            (item.value <= 25
              ? "#f43f5e"
              : item.value < 50
                ? "#f59e0b"
                : "var(--an-primary)");

          return (
            <button
              key={item.label}
              type="button"
              onPointerEnter={() => setHoverIdx(idx)}
              onPointerLeave={() => setHoverIdx(null)}
              onFocus={() => setHoverIdx(idx)}
              onBlur={() => setHoverIdx(null)}
              className={`group grid w-full cursor-pointer gap-1.5 rounded-xl border px-3 py-2 text-left transition-all duration-200 ${
                isHovered
                  ? "border-[var(--an-line-2)] bg-[var(--an-glass-2)]"
                  : "border-transparent hover:bg-[var(--an-well)]/60"
              } ${isDimmed ? "opacity-50" : "opacity-100"}`}
            >
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--an-text)]">
                  <span
                    className="inline-flex size-4 shrink-0 items-center justify-center rounded-md font-mono text-[9.5px] font-bold"
                    style={{
                      backgroundColor: `${barColor}22`,
                      color: barColor,
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="an-faint">{sharePct}%</span>
                  <span className="font-semibold text-[var(--an-text)]">
                    {item.valueLabel}
                  </span>
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--an-well)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex justify-evenly"
                >
                  <span className="h-full w-px bg-black/5 dark:bg-white/5" />
                  <span className="h-full w-px bg-black/5 dark:bg-white/5" />
                  <span className="h-full w-px bg-black/5 dark:bg-white/5" />
                </div>
                <motion.div
                  className="relative h-full rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${barColor}cc, ${barColor})`,
                    boxShadow: isHovered ? `0 0 12px ${barColor}66` : "none",
                  }}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{
                    duration: 0.72,
                    ease: EXPO,
                    delay: 0.05 + idx * 0.04,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 7-day / Daily Consistency Strip (from HelpSketch uptime bars in Corbel reference).
 */
export function UptimeStripMatrix({
  title,
  subtitle,
  segments,
}: {
  title: string;
  subtitle: string;
  segments: Array<{ label: string; ratio: number; minutes: number }>;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  return (
    <div className="flex min-w-0 flex-col gap-3 overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14.5px] font-semibold text-[var(--an-text)]">{title}</h2>
          <p className="an-faint text-[11.5px]">{subtitle}</p>
        </div>
        {hoverIdx !== null && segments[hoverIdx] ? (
          <span className="font-mono text-[11.5px] text-[var(--an-primary-text)] tabular-nums">
            {segments[hoverIdx].label} : {segments[hoverIdx].minutes} min
          </span>
        ) : null}
      </header>

      <div className="grid grid-cols-7 gap-2">
        {segments.map((seg, i) => {
          const activeBlocks = Math.round(seg.ratio * 4);
          return (
            <button
              key={seg.label}
              type="button"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onFocus={() => setHoverIdx(i)}
              className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-[var(--an-line)] bg-[var(--an-glass-2)] p-2 transition-colors hover:border-[var(--an-line-2)]"
            >
              <div className="flex h-7 w-full items-end gap-[3px]">
                {[0, 1, 2, 3].map((slot) => (
                  <span
                    key={slot}
                    className="flex-1 rounded-[3px] transition-opacity"
                    style={{
                      height: `${50 + slot * 16}%`,
                      background:
                        slot < activeBlocks
                          ? "var(--an-primary)"
                          : "var(--an-well)",
                      opacity: slot < activeBlocks ? 0.9 : 1,
                    }}
                  />
                ))}
              </div>
              <span className="an-faint truncate text-[10.5px] font-medium">
                {seg.label.replace(" (Auj.)", "*")}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Kanban Pipeline Stage Flow (for Tasks rubric).
 */
export function KanbanPipelineFlow({
  backlog,
  progress,
  review,
  done,
  highPriority,
  mediumPriority,
  lowPriority,
}: {
  backlog: number;
  progress: number;
  review: number;
  done: number;
  highPriority: number;
  mediumPriority: number;
  lowPriority: number;
}) {
  const adjustedBacklog = backlog + review;
  const total = Math.max(1, adjustedBacklog + progress + done);
  const stages = [
    { label: "À faire", count: adjustedBacklog, color: "#f59e0b" },
    { label: "En cours", count: progress, color: "var(--an-primary)" },
    { label: "Terminé", count: done, color: "#34d399" },
  ];

  return (
    <div className="flex h-full min-w-0 flex-col justify-between gap-4 overflow-hidden">
      <header>
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--an-text)]">
          Flux du tableau Kanban
          <InfoDot text="Avancement de vos tâches à travers les 3 étapes." />
        </h2>
        <p className="an-faint mt-0.5 text-[12px]">
          {done} terminée(s) sur {adjustedBacklog + progress + done} tâches
        </p>
      </header>

      <div className="grid gap-3">
        {stages.map((st, idx) => {
          const share = Math.round((st.count / total) * 100);
          return (
            <div key={st.label} className="grid gap-1">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="flex items-center gap-2 font-medium text-[var(--an-text)]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: st.color }}
                  />
                  {st.label}
                </span>
                <span className="font-mono text-[12px] text-[var(--an-text)] tabular-nums">
                  {st.count}{" "}
                  <span className="an-faint text-[11px]">({share}%)</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--an-well)]">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: st.color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(st.count > 0 ? 5 : 0, share)}%` }}
                  transition={{ duration: 0.7, ease: EXPO, delay: idx * 0.06 }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Priority mini strip */}
      <div className="grid grid-cols-3 gap-2 border-t border-[var(--an-line)] pt-3">
        <div className="rounded-xl bg-red-500/10 px-2.5 py-2">
          <span className="text-[11px] font-medium text-red-700 dark:text-red-300">
            Haute
          </span>
          <p className="mt-0.5 font-mono text-[15px] font-semibold text-[var(--an-text)] tabular-nums">
            {highPriority}
          </p>
        </div>
        <div className="rounded-xl bg-amber-500/10 px-2.5 py-2">
          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Moyenne
          </span>
          <p className="mt-0.5 font-mono text-[15px] font-semibold text-[var(--an-text)] tabular-nums">
            {mediumPriority}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-500/10 px-2.5 py-2">
          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            Basse
          </span>
          <p className="mt-0.5 font-mono text-[15px] font-semibold text-[var(--an-text)] tabular-nums">
            {lowPriority}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * AI Automation Pipeline Cards (inspired by AutomationsSketch in Corbel reference).
 */
export function AutomationPipelineCards({
  tasksCount,
  scheduleCount,
  timerCount,
  flashcardsCount,
}: {
  tasksCount: number;
  scheduleCount: number;
  timerCount: number;
  flashcardsCount: number;
}) {
  const flows = [
    {
      title: "Création de tâches",
      sub: "Chat IA → Tableau Kanban",
      count: tasksCount,
      steps: ["Prompt", "Analyse", "Kanban"],
    },
    {
      title: "Planification agenda",
      sub: "Chat IA → Emploi du temps",
      count: scheduleCount,
      steps: ["Date", "Horaire", "Agenda"],
    },
    {
      title: "Lancement Pomodoro",
      sub: "Chat IA → Chronomètre",
      count: timerCount,
      steps: ["Durée", "Focus", "XP"],
    },
    {
      title: "Génération Flashcards",
      sub: "Chat IA → Paquets cartes",
      count: flashcardsCount,
      steps: ["Notions", "Recto/Verso", "Deck"],
    },
  ];

  return (
    <div className="flex h-full min-w-0 flex-col justify-between gap-3 overflow-hidden">
      <header>
        <h2 className="text-[15px] font-semibold text-[var(--an-text)]">
          Automatisations déclenchées
        </h2>
        <p className="an-faint mt-0.5 text-[12px]">
          Pipelines exécutés par l&apos;assistant sur votre espace
        </p>
      </header>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {flows.map((flow) => (
          <div
            key={flow.title}
            className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--an-line)] bg-[var(--an-glass-2)] p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-[var(--an-text)]">
                  {flow.title}
                </p>
                <p className="an-faint truncate text-[11px]">{flow.sub}</p>
              </div>
              <span className="shrink-0 font-mono text-[15px] font-semibold text-[var(--an-primary-text)] tabular-nums">
                {flow.count}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {flow.steps.map((st, idx) => (
                <div key={st} className="contents">
                  {idx > 0 && (
                    <span className="h-[1.5px] flex-1 bg-[var(--an-line-2)]" />
                  )}
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                    style={{
                      background:
                        flow.count > 0 && idx === 0
                          ? "var(--an-primary-soft)"
                          : "var(--an-well)",
                      color:
                        flow.count > 0 && idx === 0
                          ? "var(--an-primary-text)"
                          : "var(--an-muted)",
                    }}
                  >
                    {st}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * ActivityHeatmap with smart edge-clamped tooltip so hover popovers
 * NEVER clip outside the left/right/top borders of the card!
 */
export function ActivityHeatmap({
  matrix,
  maxCell,
  busiestLabel,
}: {
  matrix: number[][];
  maxCell: number;
  busiestLabel: string;
}) {
  const level = (v: number) =>
    v <= 0 || maxCell <= 0 ? 0 : Math.max(1, Math.ceil((v / maxCell) * 4));
  const [hot, setHot] = useState<{
    r: number;
    c: number;
    x: number;
    y: number;
    flipBelow: boolean;
  } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const show = (r: number, c: number, el: HTMLElement) => {
    const card = cardRef.current?.getBoundingClientRect();
    const rc = el.getBoundingClientRect();
    if (!card) return;
    const rawX = rc.left - card.left + rc.width / 2;
    const rawY = rc.top - card.top;
    // Clamp horizontal center so a ~144px tooltip stays strictly inside card bounds
    const clampedX = Math.max(78, Math.min(card.width - 78, rawX));
    const flipBelow = rawY < 64;
    setHot({
      r,
      c,
      x: clampedX,
      y: flipBelow ? rawY + rc.height + 8 : rawY - 46,
      flipBelow,
    });
  };

  return (
    <div ref={cardRef} className="relative overflow-hidden">
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center gap-2.5">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--an-text)]">
          Rythme hebdomadaire
          <InfoDot text="Créneaux planifiés, cycles Pomodoro et échanges IA par jour et tranche horaire." />
        </h2>
        <div
          className="an-faint ml-auto flex items-center gap-1 text-[11px]"
          aria-hidden="true"
        >
          <span className="mr-1">0</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <i
              key={l}
              className="h-3 w-3 rounded-[3px]"
              style={{ background: `var(--an-heat-${l})` }}
            />
          ))}
          <span className="ml-1 font-mono tabular-nums">{maxCell}</span>
        </div>
      </header>

      <div
        className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] items-center gap-[5px] sm:grid-cols-[92px_repeat(7,minmax(0,1fr))] sm:gap-[6px]"
        role="img"
        aria-label={`Pic d'activité : ${busiestLabel}`}
        onPointerLeave={() => setHot(null)}
      >
        <span />
        {WEEKDAY_LABELS.map((d) => (
          <span key={d} className="an-faint text-center text-[11px]">
            {d}
          </span>
        ))}
        {matrix.map((row, r) => (
          <div key={r} className="contents">
            <span className="an-faint truncate text-[11px]">
              <span className="hidden sm:inline">{DAYPART_LABELS[r]}</span>
              <span className="sm:hidden">{DAYPART_SHORT[r]}</span>
            </span>
            {row.map((v, c) => (
              <span
                key={c}
                className="h-7 sm:h-8"
                onPointerEnter={(e) => show(r, c, e.currentTarget)}
              >
                <motion.i
                  className="block h-full rounded-[8px]"
                  style={{
                    background: `var(--an-heat-${level(v)})`,
                    boxShadow:
                      hot && hot.r === r && hot.c === c
                        ? "0 0 0 2px var(--an-surface), 0 0 0 3.5px var(--an-primary)"
                        : undefined,
                    transition: "background-color .25s, box-shadow .2s",
                  }}
                  initial={{ scale: 0.45, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{
                    duration: 0.5,
                    ease: BACK,
                    delay: 0.08 + (r * 7 + c) * 0.015,
                  }}
                />
              </span>
            ))}
          </div>
        ))}
      </div>

      <p className="an-faint mt-3 truncate text-[11.5px]">
        Pic observé :{" "}
        <span className="font-medium text-[var(--an-text)]">{busiestLabel}</span>
      </p>

      <AnimatePresence>
        {hot && (
          <motion.div
            className="an-tip pointer-events-none absolute left-0 top-0 z-[4] grid w-[148px] gap-px whitespace-nowrap rounded-[10px] px-2.5 py-1.5 text-[11.5px]"
            initial={{ opacity: 0, scale: 0.94, x: hot.x, y: hot.y }}
            animate={{ opacity: 1, scale: 1, x: hot.x, y: hot.y }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{
              x: { duration: 0.24, ease: CALM },
              y: { duration: 0.24, ease: CALM },
              default: { duration: 0.18, ease: BACK },
            }}
            style={{ translateX: "-50%" }}
            aria-hidden="true"
          >
            <b className="font-semibold text-[var(--an-text)] tabular-nums">
              {matrix[hot.r]?.[hot.c] ?? 0} activité(s)
            </b>
            <span className="truncate text-[10.5px] text-[var(--an-muted)]">
              {WEEKDAY_LABELS[hot.c]}, {DAYPART_LABELS[hot.r]}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const DONUT_GAP = 1.6;

export function SplitDonut({
  title,
  tip,
  total,
  totalLabel,
  parts,
  isEmpty = false,
}: {
  title: string;
  tip: string;
  total: number;
  totalLabel: string;
  parts: DonutPart[];
  isEmpty?: boolean;
}) {
  const [focus, setFocus] = useState(-1);
  const safeTotal = Math.max(1, total);

  let acc = 0;
  const segs =
    isEmpty || total === 0
      ? []
      : parts.map((p) => {
          const len = (p.value / safeTotal) * 100;
          const s = { start: acc, len };
          acc += len;
          return s;
        });

  const big = parts.reduce(
    (b, p, j) => (p.value > (parts[b]?.value ?? 0) ? j : b),
    0
  );
  const k = focus < 0 ? big : focus;
  const activePart = parts[k];
  const centerPct =
    isEmpty || total === 0 || !activePart
      ? 0
      : (activePart.value / safeTotal) * 100;

  return (
    <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden">
      <header className="mb-3 flex min-h-7 items-center">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--an-text)]">
          <span className="truncate">{title}</span>
          <InfoDot text={tip} />
        </h2>
      </header>

      <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,1fr)_144px]">
        <div className="min-w-0">
          <p className="text-[24px] font-semibold leading-[1.1] tracking-[-0.025em] text-[var(--an-text)] tabular-nums">
            <Count value={total} format={numFmt} duration={0.95} delay={0.12} />
          </p>
          <p className="an-faint mt-1 text-[12px]">{totalLabel}</p>

          <ul className="m-0 mt-3 grid list-none gap-0.5 p-0">
            {parts.map((part, i) => (
              <li key={part.label}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onFocus={() => setFocus(i)}
                  onBlur={() => setFocus(-1)}
                  onClick={() => setFocus((f) => (f === i ? -1 : i))}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-[var(--an-well)] ${
                    focus >= 0 && focus !== i ? "opacity-40" : ""
                  }`}
                >
                  <i
                    className="h-2.5 w-2.5 flex-none rounded-[3px]"
                    style={{
                      background: isEmpty
                        ? "var(--an-line-2)"
                        : `var(--an-c${(i % 5) + 1})`,
                    }}
                  />
                  <span className="an-muted flex-1 truncate text-left text-[12px]">
                    {part.label}
                  </span>
                  <b className="shrink-0 text-[12px] font-semibold text-[var(--an-text)] tabular-nums">
                    {numFmt(part.value)}
                  </b>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative aspect-square w-[144px] shrink-0 justify-self-center p-1">
          <svg
            viewBox="0 0 160 160"
            className="block h-full w-full"
            role="img"
            aria-label={title}
          >
            <circle
              cx="80"
              cy="80"
              r="58"
              fill="none"
              stroke="var(--an-well)"
              strokeWidth={17}
            />
            {segs.map((s, i) => (
              <motion.circle
                key={`${title}-${i}`}
                cx="80"
                cy="80"
                r="58"
                fill="none"
                strokeWidth={17}
                stroke={`var(--an-c${(i % 5) + 1})`}
                className="cursor-pointer"
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{
                  pathLength: Math.max(0, s.len - DONUT_GAP) / 100,
                  rotate: -90 + (s.start + DONUT_GAP / 2) * 3.6,
                  opacity: focus < 0 || focus === i ? 1 : 0.32,
                  scale: focus === i ? 1.035 : 1,
                }}
                transition={{
                  pathLength: {
                    duration: 0.85,
                    ease: IN_OUT,
                    delay: 0.12 + i * 0.1,
                  },
                  rotate: {
                    duration: 0.85,
                    ease: IN_OUT,
                    delay: 0.12 + i * 0.1,
                  },
                  default: { duration: 0.35, ease: CALM },
                }}
                style={{ originX: "50%", originY: "50%" }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[22px] font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--an-text)] tabular-nums">
              <Count
                value={centerPct}
                format={(n) => `${Math.round(n)}%`}
                duration={0.5}
              />
            </b>
            <small className="an-faint max-w-[92px] truncate text-[10.5px]">
              {isEmpty ? "Vide" : activePart?.label}
            </small>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DetailSheet({
  item,
  onClose,
  onNavigate,
}: {
  item: AnalyticsRowItem | null;
  onClose: () => void;
  onNavigate: (page: AnalyticsRowItem["targetPage"]) => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [held, setHeld] = useState<AnalyticsRowItem | null>(item);
  useEffect(() => {
    if (item) setHeld(item);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const t = window.setTimeout(() => closeRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [item, onClose]);

  const active = item ?? held;
  const doneCount = active ? active.steps.filter((s) => s.done).length : 0;
  const reachRatio =
    active && active.steps.length > 1
      ? Math.max(0, doneCount - 1) / (active.steps.length - 1)
      : 0;

  return (
    <AnimatePresence>
      {item && active && (
        <div className="fixed inset-0 z-[70]">
          <motion.div
            className="absolute inset-0 bg-black/65 backdrop-blur-[5px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={active.title}
            className="an-float absolute bottom-3 right-3 top-3 flex w-[min(440px,calc(100vw-24px))] flex-col overflow-hidden rounded-[26px] max-sm:inset-0 max-sm:w-full max-sm:rounded-none"
            initial={{ x: "105%" }}
            animate={{ x: 0 }}
            exit={{ x: "105%" }}
            transition={{ duration: 0.45, ease: EXPO }}
          >
            <div className="flex items-start gap-3 border-b border-[var(--an-line)] px-5 py-4">
              <div className="min-w-0 flex-1">
                <span className="an-faint text-[11.5px] font-medium">
                  {active.category} · {active.statusLabel}
                </span>
                <h2 className="mt-0.5 truncate text-[18px] font-semibold tracking-[-0.015em] text-[var(--an-text)]">
                  {active.title}
                </h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Fermer le panneau"
                className="an-muted grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full transition-colors hover:bg-[var(--an-well)] hover:text-[var(--an-text)]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="no-scrollbar grid flex-1 content-start gap-5 overflow-y-auto p-5">
              <p className="text-[13.5px] leading-relaxed text-[var(--an-muted)]">
                {active.subtitle}
              </p>

              {/* Progress stepper */}
              <div className="rounded-2xl border border-[var(--an-line)] bg-[var(--an-glass-2)] p-4">
                <div className="mb-3 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--an-text)]">
                    Avancement
                  </span>
                  <span className="font-mono text-[var(--an-primary-text)] tabular-nums">
                    {Math.round(active.progressRatio * 100)}%
                  </span>
                </div>
                <ol
                  className="relative m-0 grid list-none grid-cols-4 p-0"
                  aria-label="Étapes de progression"
                >
                  <span
                    className="an-well absolute left-[12.5%] right-[12.5%] top-[13px] h-[3px] rounded-full"
                    aria-hidden="true"
                  >
                    <motion.span
                      className="block h-full origin-left rounded-full bg-[var(--an-primary)]"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: reachRatio }}
                      transition={{ duration: 0.65, ease: EXPO, delay: 0.15 }}
                    />
                  </span>
                  {active.steps.map((st, idx) => (
                    <li
                      key={st.label}
                      className="relative grid justify-items-center gap-1.5 text-center"
                    >
                      <span
                        className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold ${
                          st.done
                            ? "bg-[var(--an-pill)] text-[var(--an-on-pill)]"
                            : "an-faint bg-[var(--an-well)] shadow-[inset_0_0_0_1.5px_var(--an-line-2)]"
                        }`}
                      >
                        {st.done ? (
                          <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <span
                        className={`text-[10.5px] ${
                          st.done ? "font-semibold text-[var(--an-text)]" : "an-faint"
                        }`}
                      >
                        {st.label}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Key details */}
              <section
                className="grid grid-cols-2 gap-2.5"
                aria-label="Indicateurs détaillés"
              >
                {active.details.map((d) => (
                  <div
                    key={d.label}
                    className="rounded-[14px] border border-[var(--an-line)] bg-[var(--an-glass-2)] p-3"
                  >
                    <p className="an-faint text-[11px] font-medium">{d.label}</p>
                    <p className="mt-1 truncate text-[14px] font-semibold text-[var(--an-text)] tabular-nums">
                      {d.value}
                    </p>
                  </div>
                ))}
              </section>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--an-line)] px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-xs font-semibold text-[var(--an-muted)] hover:bg-[var(--an-well)] hover:text-[var(--an-text)]"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(active.targetPage);
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--an-pill)] px-4 text-xs font-semibold text-[var(--an-on-pill)] transition-opacity hover:opacity-90"
              >
                <span>{active.targetLabel}</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
