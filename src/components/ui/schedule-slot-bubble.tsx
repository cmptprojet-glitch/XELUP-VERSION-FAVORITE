import { format, isSameDay, parse, startOfToday } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronRight, Clock } from "lucide-react";
import { getDurationLabel, inferSubjectColor, parseTimePair } from "../../lib/calendarData.ts";

export interface ScheduleSlotChatBubbleProps {
  slot: {
    name: string;
    date: string;
    time: string;
    endTime?: string;
    durationMinutes?: number;
    category?: string;
    tags?: string[];
    description?: string;
    color?: string;
  };
  accentHex?: string;
  isLight?: boolean;
  onClick?: () => void;
}

const SLOT_COLOR_MAP: Record<string, string> = {
  blue: "#38bdf8",
  orange: "#f97316",
  green: "#34d399",
  red: "#f43f5e",
  purple: "#a78bfa",
};

export function ScheduleSlotChatBubble({
  slot,
  accentHex,
  onClick,
}: ScheduleSlotChatBubbleProps) {
  const [sh, sm] = parseTimePair(slot.time);
  const parsedDay = parse(slot.date, "yyyy-MM-dd", new Date());
  const validDay = Number.isNaN(parsedDay.getTime()) ? new Date() : parsedDay;
  const startDate = new Date(
    validDay.getFullYear(),
    validDay.getMonth(),
    validDay.getDate(),
    sh,
    sm,
    0,
    0
  );

  let endDate: Date;
  if (slot.endTime) {
    const [eh, em] = parseTimePair(slot.endTime);
    endDate = new Date(startDate);
    endDate.setHours(eh, em, 0, 0);
    if (endDate.getTime() <= startDate.getTime()) {
      endDate = new Date(
        startDate.getTime() + (slot.durationMinutes ?? 60) * 60 * 1000
      );
    }
  } else {
    endDate = new Date(
      startDate.getTime() + (slot.durationMinutes ?? 60) * 60 * 1000
    );
  }

  const startFormatted = format(startDate, "HH:mm");
  const endFormatted = format(endDate, "HH:mm");
  const durationLabel = getDurationLabel(startDate, endDate);
  const today = startOfToday();
  const isTodaySlot = isSameDay(validDay, today);
  const dayLabel = isTodaySlot
    ? "Aujourd'hui"
    : format(validDay, "EEE d MMM", { locale: fr });

  const resolvedColorHex =
    (slot.color && SLOT_COLOR_MAP[slot.color]) ||
    (slot.color && /^#[0-9a-fA-F]{6}$/.test(slot.color) ? slot.color : null) ||
    inferSubjectColor(slot.name, accentHex);

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        backgroundColor: `${resolvedColorHex}1c`,
        borderColor: `${resolvedColorHex}58`,
        borderLeftColor: resolvedColorHex,
      }}
      className="group w-full cursor-pointer rounded-2xl border border-l-4 p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: resolvedColorHex }}
            />
            <span className="truncate text-[13px] font-semibold text-[var(--foreground)] sm:text-sm">
              {slot.name}
            </span>
          </div>
          {slot.description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--foreground-muted)]">
              {slot.description}
            </p>
          )}
        </div>

        <span className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]/80 px-2 py-0.5 text-[10.5px] font-semibold capitalize text-[var(--foreground)]">
          {dayLabel}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--foreground-muted)]">
          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--foreground)]">
            <Clock className="size-3 shrink-0" style={{ color: resolvedColorHex }} />
            {startFormatted} – {endFormatted}
            <span className="opacity-70">({durationLabel})</span>
          </span>

          <span className="rounded-md bg-[var(--surface)]/85 px-1.5 py-0.5 text-[10px] font-medium text-[var(--foreground)]">
            {slot.category || "Révision"}
          </span>

          {slot.tags?.map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)]/45 px-1.5 py-0.5 text-[10px] text-[var(--foreground-muted)]"
            >
              {tag}
            </span>
          ))}
        </div>

        <span
          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold whitespace-nowrap transition-transform group-hover:translate-x-0.5"
          style={{ color: resolvedColorHex }}
        >
          <span>Ouvrir Emploi du temps</span>
          <ChevronRight className="size-3.5" />
        </span>
      </div>
    </button>
  );
}

