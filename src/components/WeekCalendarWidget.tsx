"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { cn } from "../lib/utils";
import { getSubjectColor } from "../lib/subjectColors";

export interface WeekCalendarEventItem {
  id: string;
  title: string;
  note?: string;
  category?: string;
  startTime: Date;
  endTime: Date;
}

export interface WeekCalendarWidgetProps {
  events: WeekCalendarEventItem[];
  accentHex?: string;
  onEventClick: (eventId: string) => void;
  onCreateSlot: () => void;
  embedded?: boolean;
  className?: string;
}

const WEEKDAYS_FR = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

function useDocumentLightMode(): boolean {
  const [isLight, setIsLight] = useState<boolean>(() =>
    typeof document !== "undefined"
      ? !document.documentElement.classList.contains("dark")
      : false
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => {
      setIsLight(!document.documentElement.classList.contains("dark"));
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => mo.disconnect();
  }, []);

  return isLight;
}

function getContrastInk(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#0a0a0c";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58 ? "#141416" : "#ffffff";
}

export const WeekCalendarWidget: React.FC<WeekCalendarWidgetProps> = ({
  events,
  accentHex = "#ffffff",
  onEventClick,
  onCreateSlot,
  embedded = false,
  className,
}) => {
  const isLight = useDocumentLightMode();
  const reduced = useReducedMotion();
  const today = useMemo(() => new Date(), []);

  const [weekStart, setWeekStart] = useState<Date>(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 6 : jsDay - 1;
  });
  const [pressScale, setPressScale] = useState(1);
  const rowRef = useRef<HTMLDivElement>(null);
  const [rowWidth, setRowWidth] = useState(0);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const measure = () => setRowWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );
  const selectedDate = weekDays[selectedDayIdx] ?? weekDays[0];

  const dayEvents = useMemo(() => {
    return events
      .filter((ev) => isSameDay(ev.startTime, selectedDate))
      .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  }, [events, selectedDate]);

  // A week can straddle two months (e.g. 28 Dec – 3 Jan): naming only the
  // middle day's month made the header read "Décembre 2026" on 1 January.
  const monthLabel = useMemo(() => {
    const cap = (raw: string) => raw.charAt(0).toUpperCase() + raw.slice(1);
    const weekEnd = addDays(weekStart, 6);
    const sameMonth =
      weekStart.getMonth() === weekEnd.getMonth() &&
      weekStart.getFullYear() === weekEnd.getFullYear();

    if (sameMonth) return cap(format(weekStart, "MMMM yyyy", { locale: fr }));

    const sameYear = weekStart.getFullYear() === weekEnd.getFullYear();
    const left = format(weekStart, sameYear ? "MMM" : "MMM yyyy", { locale: fr });
    const right = format(weekEnd, "MMM yyyy", { locale: fr });
    return `${cap(left)} – ${cap(right)}`;
  }, [weekStart]);

  const effectiveAccent = accentHex && accentHex.startsWith("#")
    ? accentHex
    : isLight
      ? "#12141a"
      : "#f4f4f5";
  const selectedTextInk = getContrastInk(effectiveAccent);

  // Exact column step matching the 7 equal 28px columns distributed across row width
  const colStep = rowWidth > 28 ? (rowWidth - 28) / 6 : 0;
  const highlightLeft = colStep * selectedDayIdx;

  const handleSelectDay = (idx: number) => {
    if (idx === selectedDayIdx) return;
    setSelectedDayIdx(idx);
    if (!reduced) {
      setPressScale(0.92);
      window.setTimeout(() => setPressScale(1), 170);
    }
  };

  const shiftWeek = (deltaWeeks: number) => {
    setWeekStart((prev) => addDays(prev, deltaWeeks * 7));
  };

  // Theme-adaptive surface tokens matching Calendar Widget geometry (4px outer tray, rounded-[28px] / rounded-[24px])
  const outerStyle: React.CSSProperties = isLight
    ? {
        backgroundColor: "#efefef",
        boxShadow:
          "0 18px 40px -16px rgba(15, 23, 42, 0.14), 0 4px 12px rgba(15, 23, 42, 0.05)",
      }
    : {
        backgroundColor: "#030303",
        boxShadow:
          "inset 0 0 0 1px rgba(255, 255, 255, 0.1), 0 24px 48px -18px rgba(0, 0, 0, 0.95)",
      };

  const cardStyle: React.CSSProperties = isLight
    ? {
        background: "linear-gradient(180deg, #ffffff, #fcfcfc)",
        boxShadow: "0 2px 8px rgba(15, 23, 42, 0.06)",
      }
    : {
        background: "linear-gradient(180deg, #0c0c0c, #070707)",
        boxShadow:
          "inset 0 0 0 1px rgba(255, 255, 255, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
      };

  const btnStyle: React.CSSProperties = isLight
    ? {
        backgroundColor: "#f3f4f6",
        color: "#1e2930",
      }
    : {
        backgroundColor: "#141414",
        color: "#f4f4f5",
        boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.14)",
      };

  const eventCardStyle: React.CSSProperties = isLight
    ? {
        background: "linear-gradient(180deg, #ffffff, #fafafa)",
        boxShadow: "0 1px 4px rgba(15, 23, 42, 0.05)",
      }
    : {
        background: "linear-gradient(180deg, #0e0e0e, #090909)",
        boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
      };

  // Dynamic tray height: empty line 62px, or 1..N event cards (56px each + 4px gaps)
  const visibleEvents = embedded ? dayEvents.slice(0, 4) : dayEvents;
  const dayKey = format(selectedDate, "yyyy-MM-dd");

  return (
    <div
      className={cn(
        "w-full rounded-[28px] p-1 pb-1.5 transition-colors",
        embedded && "flex h-full min-h-0 flex-col",
        className
      )}
      style={outerStyle}
      data-no-drag="true"
    >
      {/* Inner Calendar Card (rounded-[24px]) */}
      <div
        className="flex shrink-0 flex-col gap-5 rounded-[24px] px-5 py-5"
        style={cardStyle}
      >
        {/* Header: prev arrow | month title | next arrow + add button */}
        <div className="flex h-8 items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => shiftWeek(-1)}
            aria-label="Semaine précédente"
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-opacity hover:opacity-80"
            style={btnStyle}
          >
            <ChevronLeft className="size-4" />
          </button>

          <span
            className={cn(
              "min-w-0 truncate text-center text-[17px] font-medium tracking-[-0.02em]",
              isLight ? "text-[#1e2930]" : "text-[#f4f4f5]"
            )}
          >
            {monthLabel}
          </span>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onCreateSlot}
              aria-label="Planifier un créneau"
              title="Planifier un créneau"
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-opacity hover:opacity-85"
              style={{
                backgroundColor: `${effectiveAccent}24`,
                color: effectiveAccent,
              }}
            >
              <Plus className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftWeek(1)}
              aria-label="Semaine suivante"
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-opacity hover:opacity-80"
              style={btnStyle}
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>

        {/* 7-day week row with sliding + pressing highlight behind selected date */}
        <div ref={rowRef} className="relative flex justify-between">
          {/* Sliding highlight */}
          {rowWidth > 0 && (
            <motion.div
              aria-hidden="true"
              animate={{
                x: highlightLeft,
                scale: pressScale,
              }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: 0.42, ease: [0.65, 0, 0.35, 1] }
              }
              className="pointer-events-none absolute top-[20px] left-0 z-[1] size-7 rounded-[6px]"
              style={{
                backgroundColor: effectiveAccent,
                boxShadow: isLight
                  ? "inset 0 1px 0 rgba(255,255,255,0.22)"
                  : `0 0 14px ${effectiveAccent}66, inset 0 1px 0 rgba(255,255,255,0.22)`,
              }}
            />
          )}

          {weekDays.map((day, idx) => {
            const isSelected = idx === selectedDayIdx;
            const isTodayCell = isSameDay(day, today);
            const hasEvents = events.some((ev) => isSameDay(ev.startTime, day));
            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => handleSelectDay(idx)}
                className="relative z-[2] flex w-7 cursor-pointer flex-col items-center gap-2 focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "h-3 text-[11px] font-semibold uppercase leading-none",
                    isLight ? "text-[#1e2930]/55" : "text-white/45"
                  )}
                >
                  {WEEKDAYS_FR[idx]}
                </span>
                <span
                  className={cn(
                    "relative flex size-7 items-center justify-center rounded-[6px] text-[15px] font-medium leading-none tabular-nums transition-colors duration-300",
                    isTodayCell && !isSelected && "ring-1 ring-current/35"
                  )}
                  style={{
                    color: isSelected
                      ? selectedTextInk
                      : isLight
                        ? "#1e2930"
                        : "#f4f4f5",
                  }}
                >
                  {format(day, "d")}
                  {hasEvents && !isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0.5 size-1 rounded-full"
                      style={{ backgroundColor: effectiveAccent }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Reminder Tray (smooth blurred rise/fade layer transition) */}
      <div
        className={cn(
          "relative mt-1 overflow-hidden",
          embedded && "no-scrollbar min-h-0 flex-1 overflow-y-auto"
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={dayKey}
            initial={
              reduced
                ? { opacity: 1 }
                : { opacity: 0, y: 8, filter: "blur(3px)" }
            }
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, y: 8, filter: "blur(3px)" }
            }
            transition={{ duration: 0.34, ease: [0.65, 0, 0.35, 1] }}
            className="flex flex-col gap-1 pt-0.5"
          >
            {visibleEvents.length === 0 ? (
              <div
                className={cn(
                  "flex min-h-[58px] items-center justify-center px-4 py-4 text-center text-[15px] font-normal tracking-[-0.02em]",
                  isLight ? "text-[#1e2930]/55" : "text-white/45"
                )}
              >
                Aucun rappel ce jour
              </div>
            ) : (
              visibleEvents.map((ev) => {
                const subColor = getSubjectColor(ev.title).hex;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onEventClick(ev.id)}
                    className="flex h-14 w-full cursor-pointer items-center rounded-[20px] px-4 pr-5 text-left transition-transform duration-150 hover:scale-[0.995]"
                    style={eventCardStyle}
                  >
                    <span
                      className="mr-3 h-7 w-[3px] shrink-0 rounded-[2px]"
                      style={{
                        backgroundColor: subColor,
                        boxShadow: isLight ? "none" : `0 0 8px ${subColor}66`,
                      }}
                    />
                    <div className="min-w-0 flex-1 pr-3">
                      <div
                        className={cn(
                          "truncate text-[15px] font-medium leading-[18px] tracking-[-0.02em]",
                          isLight ? "text-[#1e2930]" : "text-[#f4f4f5]"
                        )}
                      >
                        {ev.title}
                      </div>
                      <div
                        className={cn(
                          "mt-[3px] truncate text-[12px] leading-[14px]",
                          isLight ? "text-[#1e2930]/56" : "text-white/46"
                        )}
                      >
                        {ev.note || ev.category || format(ev.endTime, "'Jusqu’à' HH:mm")}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "ml-auto shrink-0 text-[14px] font-medium tracking-[-0.02em] tabular-nums",
                        isLight ? "text-[#1e2930]" : "text-[#f4f4f5]"
                      )}
                    >
                      {format(ev.startTime, "HH:mm")}
                    </span>
                  </button>
                );
              })
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default WeekCalendarWidget;
