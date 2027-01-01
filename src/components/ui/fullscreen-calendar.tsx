"use client";

import * as React from "react";
import { SHOW_EXAMPLES } from "../../lib/examples.ts";
import {
  add,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  parse,
  startOfToday,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Filter,
  Grid3x3,
  List,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { cn } from "../../lib/utils";
import {
  getThemeActionColors,
  SIDEBAR_THEME_PRESETS,
  type SidebarThemePalette,
} from "../../types/sidebarTheme";
import { type ColorThemeMode } from "../../types/themeMode";
import { DocumentDownloadModal } from "../DocumentDownloadModal";
import { WeekCalendarWidget } from "../WeekCalendarWidget";
import { type FormatFileProps } from "./file-card-collections";
import {
  inferSmartFormatsForDocument,
  type ExportableDocument,
} from "../../lib/documentExport";
import {
  isScheduleNotificationsEnabled,
  SCHEDULE_NOTIFS_PREF_EVENT,
  setScheduleNotificationsEnabled,
} from "../ScheduleNotificationsHost";

/** Strict overlap test: back-to-back slots (e.g. 16:00–16:30 and 16:30–17:15) do NOT conflict. */
function findConflictingEvents(
  events: ManagerEvent[],
  candidateStart: Date,
  candidateEnd: Date,
  excludeId?: number
): ManagerEvent[] {
  const startMs = candidateStart.getTime();
  const endMs = Math.max(startMs, candidateEnd.getTime());
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [];
  }
  return events.filter((ev) => {
    if (excludeId !== undefined && ev.id === excludeId) return false;
    const evStart = ev.startTime.getTime();
    const evEnd = ev.endTime.getTime();
    if (!Number.isFinite(evStart) || !Number.isFinite(evEnd) || evEnd <= evStart) {
      return false;
    }
    return startMs < evEnd && endMs > evStart;
  });
}

const AUTO_SUBJECT_PALETTE = [
  "#38bdf8",
  "#fb923c",
  "#34d399",
  "#f43f5e",
  "#f59e0b",
  "#a78bfa",
  "#22d3ee",
  "#ec4899",
  "#84cc16",
  "#6366f1",
];

export function inferSubjectLabel(name: string): string {
  const low = name.toLowerCase();
  if (
    low.includes("math") ||
    low.includes("intégral") ||
    low.includes("dériv") ||
    low.includes("suite") ||
    low.includes("probabil") ||
    low.includes("géométr") ||
    low.includes("algèb")
  ) {
    return "Mathématiques";
  }
  if (low.includes("chim") || low.includes("titrage") || low.includes("redox") || low.includes("acide")) {
    return "Chimie";
  }
  if (
    low.includes("phys") ||
    low.includes("optique") ||
    low.includes("newton") ||
    low.includes("électr") ||
    low.includes("méca")
  ) {
    return "Physique";
  }
  if (
    low.includes("svt") ||
    low.includes("bio") ||
    low.includes("génét") ||
    low.includes("adn") ||
    low.includes("arn") ||
    low.includes("protéin") ||
    low.includes("mitose") ||
    low.includes("méiose")
  ) {
    return "SVT / Biologie";
  }
  if (low.includes("philo") || low.includes("dialect")) {
    return "Philosophie";
  }
  if (low.includes("franç") || low.includes("litt") || low.includes("dissert") || low.includes("commentaire")) {
    return "Français / Littérature";
  }
  if (low.includes("hist") || low.includes("géo") || low.includes("géopol") || low.includes("hggsp")) {
    return "Histoire-Géo";
  }
  if (
    low.includes("angl") ||
    low.includes("espag") ||
    low.includes("allem") ||
    low.includes("lang") ||
    low.includes("ital")
  ) {
    return "Langues";
  }
  if (
    low.includes("info") ||
    low.includes("python") ||
    low.includes("algo") ||
    low.includes("sql") ||
    low.includes("nsi")
  ) {
    return "Informatique / NSI";
  }
  if (low.includes("ses") || low.includes("éco") || low.includes("socio")) {
    return "SES / Économie";
  }
  const split = name.split(/[·:\-–]/)[0]?.trim();
  if (split && split.length >= 2 && split.length <= 24) {
    return split;
  }
  return "Autre matière";
}

export function inferSubjectColor(name: string, _fallbackHex?: string): string {
  const label = inferSubjectLabel(name);
  switch (label) {
    case "Mathématiques":
      return "#38bdf8";
    case "Physique":
      return "#fb923c";
    case "Chimie":
      return "#f97316";
    case "SVT / Biologie":
      return "#34d399";
    case "Philosophie":
      return "#f43f5e";
    case "Français / Littérature":
      return "#ec4899";
    case "Histoire-Géo":
      return "#f59e0b";
    case "Langues":
      return "#a78bfa";
    case "Informatique / NSI":
      return "#22d3ee";
    case "SES / Économie":
      return "#84cc16";
    default: {
      const normalized = label.toLowerCase();
      let hash = 0;
      for (let i = 0; i < normalized.length; i += 1) {
        hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
      }
      return AUTO_SUBJECT_PALETTE[hash % AUTO_SUBJECT_PALETTE.length];
    }
  }
}

export interface CalendarEvent {
  id: number;
  name: string;
  time: string;
  datetime: string;
  endTime?: string;
  color?: string;
  category?: string;
  tags?: string[];
  description?: string;
}

export interface CalendarData {
  day: Date;
  events: CalendarEvent[];
}

export interface FullScreenCalendarProps {
  data: CalendarData[];
  onDataChange?: (next: CalendarData[]) => void;
  onEventsCountChange?: (count: number) => void;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
}

export const CALENDAR_STORAGE_KEY = "atelier_noir_calendar_events_v2";

export function serializeCalendarEvents(items: CalendarData[]) {
  return items.map((entry) => ({
    day: format(entry.day, "yyyy-MM-dd"),
    events: entry.events,
  }));
}

export const AVAILABLE_TAGS = ["Important", "Classique"] as const;

export function normalizeCalendarTag(tag: string): "Important" | "Classique" {
  const low = tag.trim().toLowerCase();
  if (low === "important" || low === "urgent" || low === "annale") {
    return "Important";
  }
  return "Classique";
}

function normalizeCalendarTagList(tags?: string[]): string[] | undefined {
  if (!Array.isArray(tags) || tags.length === 0) return undefined;
  const deduped = Array.from(new Set(tags.map(normalizeCalendarTag)));
  return deduped.length > 0 ? deduped : undefined;
}

export function buildDefaultCalendarEvents(): CalendarData[] {
  const base = startOfToday();
  const year = base.getFullYear();
  const month = base.getMonth();
  const todayDate = base.getDate();
  const mkDay = (offset: number) => new Date(year, month, todayDate + offset);

  return [
    {
      day: mkDay(0),
      events: [
        {
          id: 101,
          name: "Maths · Révision suites & récurrence",
          time: "10:00",
          endTime: "11:30",
          datetime: format(mkDay(0), "yyyy-MM-dd"),
          color: "blue",
          category: "Révision",
          tags: ["Important"],
          description: "Exercices progressifs et démonstrations par récurrence.",
        },
        {
          id: 102,
          name: "Physique · Titrage pH-métrique",
          time: "15:00",
          endTime: "16:30",
          datetime: format(mkDay(0), "yyyy-MM-dd"),
          color: "orange",
          category: "Cours",
          tags: ["Classique"],
          description: "Courbes de titrage, équivalence et choix de l'indicateur.",
        },
      ],
    },
    {
      day: mkDay(1),
      events: [
        {
          id: 103,
          name: "SVT · Synthèse des protéines (ARNm)",
          time: "17:00",
          endTime: "18:00",
          datetime: format(mkDay(1), "yyyy-MM-dd"),
          color: "green",
          category: "Révision",
          tags: ["Important"],
          description: "Transcription, traduction et code génétique.",
        },
      ],
    },
    {
      day: mkDay(2),
      events: [
        {
          id: 104,
          name: "Philosophie · Plan dialectique",
          time: "18:00",
          endTime: "19:00",
          datetime: format(mkDay(2), "yyyy-MM-dd"),
          color: "red",
          category: "Exercice",
          tags: ["Classique"],
          description: "Problématisation et transitions argumentées.",
        },
      ],
    },
    {
      day: mkDay(4),
      events: [
        {
          id: 105,
          name: "Chimie · Équations redox",
          time: "16:00",
          endTime: "17:30",
          datetime: format(mkDay(4), "yyyy-MM-dd"),
          color: "orange",
          category: "Exercice",
          tags: ["Important"],
          description: "Demi-équations électroniques en milieu acide.",
        },
      ],
    },
    {
      day: mkDay(5),
      events: [
        {
          id: 106,
          name: "Annale Maths · Sujet type bac",
          time: "10:00",
          endTime: "12:00",
          datetime: format(mkDay(5), "yyyy-MM-dd"),
          color: "purple",
          category: "Examen",
          tags: ["Important"],
          description: "Condition d'examen en temps limité sans calculatrice.",
        },
      ],
    },
  ];
}

export function hydrateCalendarEvents(fallback?: CalendarData[]): CalendarData[] {
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Array<{
        day: string;
        events: CalendarEvent[];
      }>;
      if (Array.isArray(parsed)) {
        return parsed.map((entry) => ({
          day: parse(entry.day, "yyyy-MM-dd", new Date()),
          events: entry.events.map((ev) => ({
            ...ev,
            tags: normalizeCalendarTagList(ev.tags),
          })),
        }));
      }
    }
  } catch {
    // ignore storage errors
  }
  return fallback ?? (SHOW_EXAMPLES ? buildDefaultCalendarEvents() : []);
}

export interface ManagerEvent {
  id: number;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  color: string;
  category?: string;
  tags?: string[];
}

interface ColorOption {
  name: string;
  value: string;
  hex: string;
}

const CATEGORIES = ["Révision", "Cours", "Exercice", "Examen", "Personnel"];

function parseTimePair(timeStr: string): [number, number] {
  const m = (timeStr || "09:00").match(/(\d{1,2})[:h](\d{2})?/i);
  if (!m) return [9, 0];
  const hh = Math.max(0, Math.min(23, Number(m[1]) || 9));
  const mm = Math.max(0, Math.min(59, Number(m[2]) || 0));
  return [hh, mm];
}

export function calendarDataToManagerEvents(
  items: CalendarData[],
  fallbackHex: string
): ManagerEvent[] {
  const out: ManagerEvent[] = [];
  for (const entry of items) {
    const baseDay = new Date(
      entry.day.getFullYear(),
      entry.day.getMonth(),
      entry.day.getDate()
    );
    for (const ev of entry.events) {
      const [sh, sm] = parseTimePair(ev.time);
      const startTime = new Date(baseDay);
      startTime.setHours(sh, sm, 0, 0);

      let endTime: Date;
      if (ev.endTime) {
        const [eh, em] = parseTimePair(ev.endTime);
        endTime = new Date(baseDay);
        endTime.setHours(eh, em, 0, 0);
        if (endTime.getTime() <= startTime.getTime()) {
          endTime = new Date(startTime.getTime() + 60 * 60 * 1000);
        }
      } else {
        endTime = new Date(startTime.getTime() + 60 * 60 * 1000);
      }

      const color = inferSubjectColor(ev.name, fallbackHex);

      out.push({
        id: ev.id,
        title: ev.name,
        description: ev.description,
        startTime,
        endTime,
        color,
        category: ev.category ?? "Révision",
        tags: ev.tags ?? [],
      });
    }
  }
  return out;
}

function managerEventsToCalendarData(events: ManagerEvent[]): CalendarData[] {
  const byDay = new Map<string, { day: Date; events: CalendarEvent[] }>();
  for (const ev of events) {
    const d = new Date(
      ev.startTime.getFullYear(),
      ev.startTime.getMonth(),
      ev.startTime.getDate()
    );
    const key = format(d, "yyyy-MM-dd");
    const bucket = byDay.get(key) ?? { day: d, events: [] };
    bucket.events.push({
      id: ev.id,
      name: ev.title,
      time: format(ev.startTime, "HH:mm"),
      endTime: format(ev.endTime, "HH:mm"),
      datetime: key,
      color: ev.color,
      category: ev.category,
      tags: ev.tags,
      description: ev.description,
    });
    byDay.set(key, bucket);
  }
  return Array.from(byDay.values())
    .sort((a, b) => a.day.getTime() - b.day.getTime())
    .map((entry) => ({
      ...entry,
      events: entry.events.sort((a, b) => a.time.localeCompare(b.time)),
    }));
}

function toDatetimeLocalValue(d: Date): string {
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

function getDurationLabel(start: Date, end: Date): string {
  const diff = Math.max(15 * 60 * 1000, end.getTime() - start.getTime());
  const totalMins = Math.round(diff / 60000);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

type ViewType = "month" | "week" | "day" | "list";

export function FullScreenCalendar({
  data,
  onDataChange,
  onEventsCountChange,
  themePalette = SIDEBAR_THEME_PRESETS.orange,
  themeMode = "dark",
}: FullScreenCalendarProps) {
  const isLight = themeMode === "light";
  const edgeCss = themePalette.edgeRgb.replace(/ /g, ",");
  const actionColors = getThemeActionColors(themePalette, themeMode);
  const accentHex = actionColors.accentHex;
  const buttonBg = actionColors.buttonBg;
  const buttonText = actionColors.buttonText;

  const [internalData, setInternalData] = React.useState<CalendarData[]>(data);
  React.useEffect(() => {
    setInternalData(data);
  }, [data]);
  const calendarData = onDataChange ? data : internalData;

  const events = React.useMemo(
    () => calendarDataToManagerEvents(calendarData, accentHex),
    [calendarData, accentHex]
  );

  const commitEvents = React.useCallback(
    (nextEvents: ManagerEvent[]) => {
      const nextData = managerEventsToCalendarData(nextEvents);
      if (onDataChange) {
        onDataChange(nextData);
      } else {
        setInternalData(nextData);
      }
    },
    [onDataChange]
  );

  const onEventsCountChangeRef = React.useRef(onEventsCountChange);
  onEventsCountChangeRef.current = onEventsCountChange;
  const lastEventsCountRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    // Quand l'appli fournit les données, c'est elle qui les enregistre : ici s'y
    // mêlent des événements d'agendas reliés, qui ne doivent pas être copiés.
    if (!onDataChange) {
      try {
        localStorage.setItem(
          CALENDAR_STORAGE_KEY,
          JSON.stringify(serializeCalendarEvents(calendarData))
        );
      } catch {
        // ignore
      }
    }
    if (onEventsCountChangeRef.current) {
      const total = calendarData.reduce(
        (acc, entry) => acc + entry.events.length,
        0
      );
      if (lastEventsCountRef.current !== total) {
        lastEventsCountRef.current = total;
        onEventsCountChangeRef.current(total);
      }
    }
  }, [calendarData, onDataChange]);

  const [currentDate, setCurrentDate] = React.useState<Date>(() => new Date());
  const [view, setView] = React.useState<ViewType>("week");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedTags, setSelectedTags] = React.useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = React.useState<string[]>([]);
  const [openDropdown, setOpenDropdown] = React.useState<
    "tags" | "categories" | "more" | null
  >(null);
  const [notifsEnabled, setNotifsEnabled] = React.useState<boolean>(() =>
    isScheduleNotificationsEnabled()
  );
  const dropdownContainerRef = React.useRef<HTMLDivElement>(null);
  const moreMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const sync = () => setNotifsEnabled(isScheduleNotificationsEnabled());
    window.addEventListener(SCHEDULE_NOTIFS_PREF_EVENT, sync);
    return () => window.removeEventListener(SCHEDULE_NOTIFS_PREF_EVENT, sync);
  }, []);

  const handleToggleNotifs = () => {
    const next = !notifsEnabled;
    setNotifsEnabled(next);
    setScheduleNotificationsEnabled(next);
    if (
      next &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      window.Notification.permission === "default"
    ) {
      void window.Notification.requestPermission().catch(() => {});
    }
  };

  const [draggedEvent, setDraggedEvent] = React.useState<ManagerEvent | null>(null);
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [isCreating, setIsCreating] = React.useState(false);
  const [selectedEvent, setSelectedEvent] = React.useState<ManagerEvent | null>(null);
  // Numéro négatif : créneau affiché depuis un agenda relié, en lecture seule ici.
  const isFromLinkedCalendar = !isCreating && (selectedEvent?.id ?? 0) < 0;
  const [draftEvent, setDraftEvent] = React.useState<{
    title: string;
    description: string;
    startTime: Date;
    endTime: Date;
    category: string;
    tags: string[];
  }>(() => {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    return {
      title: "",
      description: "",
      startTime: start,
      endTime: new Date(start.getTime() + 60 * 60 * 1000),
      category: CATEGORIES[0],
      tags: [],
    };
  });

  const scheduleContainerRef = React.useRef<HTMLDivElement>(null);
  const [exportTarget, setExportTarget] = React.useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);

  React.useEffect(() => {
    if (!openDropdown) return;
    const handlePointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (
        !dropdownContainerRef.current?.contains(t) &&
        !moreMenuRef.current?.contains(t)
      ) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenDropdown(null);
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openDropdown]);

  const filteredEvents = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((event) => {
      if (q) {
        const matches =
          event.title.toLowerCase().includes(q) ||
          event.description?.toLowerCase().includes(q) ||
          event.category?.toLowerCase().includes(q) ||
          event.tags?.some((t) => t.toLowerCase().includes(q));
        if (!matches) return false;
      }
      if (
        selectedTags.length > 0 &&
        !event.tags?.some((t) => selectedTags.includes(t))
      ) {
        return false;
      }
      if (
        selectedCategories.length > 0 &&
        (!event.category || !selectedCategories.includes(event.category))
      ) {
        return false;
      }
      return true;
    });
  }, [events, searchQuery, selectedTags, selectedCategories]);

  const hasActiveFilters =
    selectedTags.length > 0 || selectedCategories.length > 0;

  const clearFilters = () => {
    setSelectedTags([]);
    setSelectedCategories([]);
    setSearchQuery("");
  };

  const getColorOption = React.useCallback(
    (colorValue: string): ColorOption => {
      const hex = colorValue.startsWith("#")
        ? colorValue
        : inferSubjectColor(colorValue, accentHex);
      return {
        name: "Matière",
        value: hex,
        hex,
      };
    },
    [accentHex]
  );

  const openCreateDialogAt = (baseDate?: Date, hour?: number) => {
    const start = baseDate ? new Date(baseDate) : new Date(currentDate);
    start.setHours(hour ?? 10, 0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    setDraftEvent({
      title: "",
      description: "",
      startTime: start,
      endTime: end,
      category: CATEGORIES[0],
      tags: [],
    });
    setSelectedEvent(null);
    setIsCreating(true);
    setIsDialogOpen(true);
  };

  const openEditDialog = (ev: ManagerEvent) => {
    setSelectedEvent({ ...ev });
    setIsCreating(false);
    setIsDialogOpen(true);
  };

  const handleCreateEvent = () => {
    if (!draftEvent.title.trim()) return;
    const cleanTitle = draftEvent.title.trim();
    const created: ManagerEvent = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      title: cleanTitle,
      description: draftEvent.description.trim() || undefined,
      startTime: draftEvent.startTime,
      endTime:
        draftEvent.endTime.getTime() > draftEvent.startTime.getTime()
          ? draftEvent.endTime
          : new Date(draftEvent.startTime.getTime() + 60 * 60 * 1000),
      color: inferSubjectColor(cleanTitle, accentHex),
      category: draftEvent.category,
      tags: draftEvent.tags,
    };
    commitEvents([...events, created]);
    setIsDialogOpen(false);
    setIsCreating(false);
  };

  const handleUpdateEvent = () => {
    if (!selectedEvent || !selectedEvent.title.trim()) return;
    const cleanTitle = selectedEvent.title.trim();
    const normalized: ManagerEvent = {
      ...selectedEvent,
      title: cleanTitle,
      color: inferSubjectColor(cleanTitle, accentHex),
      endTime:
        selectedEvent.endTime.getTime() > selectedEvent.startTime.getTime()
          ? selectedEvent.endTime
          : new Date(selectedEvent.startTime.getTime() + 60 * 60 * 1000),
    };
    commitEvents(events.map((e) => (e.id === normalized.id ? normalized : e)));
    setIsDialogOpen(false);
    setSelectedEvent(null);
  };

  const handleDeleteEvent = (id: number) => {
    commitEvents(events.filter((e) => e.id !== id));
    setIsDialogOpen(false);
    setSelectedEvent(null);
  };

  const [conflictToast, setConflictToast] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!conflictToast) return;
    const id = window.setTimeout(() => setConflictToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [conflictToast]);

  const conflictingEventIds = React.useMemo(() => {
    const ids = new Set<number>();
    for (let i = 0; i < events.length; i++) {
      for (let j = i + 1; j < events.length; j++) {
        const a = events[i];
        const b = events[j];
        const aS = a.startTime.getTime();
        const aE = a.endTime.getTime();
        const bS = b.startTime.getTime();
        const bE = b.endTime.getTime();
        if (aE > aS && bE > bS && aS < bE && aE > bS) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [events]);

  const activeModalConflicts = React.useMemo(() => {
    if (!isDialogOpen) return [];
    const targetStart = isCreating
      ? draftEvent.startTime
      : selectedEvent?.startTime;
    const targetEnd = isCreating ? draftEvent.endTime : selectedEvent?.endTime;
    if (!targetStart || !targetEnd) return [];
    return findConflictingEvents(
      events,
      targetStart,
      targetEnd,
      isCreating ? undefined : selectedEvent?.id
    );
  }, [
    isDialogOpen,
    isCreating,
    draftEvent.startTime,
    draftEvent.endTime,
    selectedEvent,
    events,
  ]);

  const handleShiftAfterConflicts = () => {
    if (activeModalConflicts.length === 0) return;
    const latestEnd = new Date(
      Math.max(...activeModalConflicts.map((c) => c.endTime.getTime()))
    );
    if (isCreating) {
      const duration = Math.max(
        30 * 60 * 1000,
        draftEvent.endTime.getTime() - draftEvent.startTime.getTime()
      );
      setDraftEvent((p) => ({
        ...p,
        startTime: latestEnd,
        endTime: new Date(latestEnd.getTime() + duration),
      }));
    } else if (selectedEvent) {
      const duration = Math.max(
        30 * 60 * 1000,
        selectedEvent.endTime.getTime() - selectedEvent.startTime.getTime()
      );
      setSelectedEvent({
        ...selectedEvent,
        startTime: latestEnd,
        endTime: new Date(latestEnd.getTime() + duration),
      });
    }
  };

  const handleDropOnSlot = React.useCallback(
    (targetDate: Date, hour?: number) => {
      if (!draggedEvent) return;
      const duration = Math.max(
        30 * 60 * 1000,
        draggedEvent.endTime.getTime() - draggedEvent.startTime.getTime()
      );
      const nextStart = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth(),
        targetDate.getDate(),
        hour !== undefined ? hour : draggedEvent.startTime.getHours(),
        hour !== undefined ? 0 : draggedEvent.startTime.getMinutes(),
        0,
        0
      );
      const nextEnd = new Date(nextStart.getTime() + duration);
      const overlaps = findConflictingEvents(
        events,
        nextStart,
        nextEnd,
        draggedEvent.id
      );
      const updated = events.map((e) =>
        e.id === draggedEvent.id
          ? { ...e, startTime: nextStart, endTime: nextEnd }
          : e
      );
      commitEvents(updated);
      if (overlaps.length > 0) {
        setConflictToast(
          `Chevauchement avec « ${overlaps[0].title} » (${format(overlaps[0].startTime, "HH:mm")}–${format(overlaps[0].endTime, "HH:mm")}).`
        );
      }
      setDraggedEvent(null);
    },
    [commitEvents, draggedEvent, events]
  );

  const navigateDate = (direction: "prev" | "next") => {
    const step = direction === "next" ? 1 : -1;
    setCurrentDate((prev) => {
      if (view === "month") return add(prev, { months: step });
      if (view === "week") return add(prev, { weeks: step });
      if (view === "day") return add(prev, { days: step });
      return prev;
    });
  };

  const openScheduleExportModal = () => {
    setOpenDropdown(null);
    const sortedEntries = [...calendarData].sort(
      (a, b) => a.day.getTime() - b.day.getTime()
    );
    const rows = sortedEntries.flatMap((entry) =>
      entry.events.map((ev) => ({
        Date: format(entry.day, "yyyy-MM-dd"),
        Jour: format(entry.day, "EEEE d MMMM yyyy", { locale: fr }),
        Heure: ev.endTime ? `${ev.time} - ${ev.endTime}` : ev.time,
        Séance: ev.name,
        Catégorie: ev.category ?? "Révision",
      }))
    );
    const markdown = [
      `# Emploi du temps (${format(currentDate, "MMMM yyyy", { locale: fr })})`,
      `${rows.length} créneau(x) planifié(s).`,
      "",
      ...sortedEntries.map((entry) => {
        const dayTitle = format(entry.day, "EEEE d MMMM yyyy", { locale: fr });
        const lines = entry.events.map(
          (ev) =>
            `- **${ev.time}${ev.endTime ? `–${ev.endTime}` : ""}** · ${ev.name}`
        );
        return `## ${dayTitle}\n${lines.join("\n")}`;
      }),
    ].join("\n\n");

    const doc: ExportableDocument = {
      title: `Emploi du temps - ${format(currentDate, "MMMM yyyy", { locale: fr })}`,
      subtitle: `${rows.length} créneau(x) de révision`,
      category: "Export Emploi du temps",
      content: markdown,
      markdown,
      rows,
      jsonPayload: serializeCalendarEvents(calendarData),
      captureElement: scheduleContainerRef.current,
    };
    setExportTarget({
      doc,
      formats: inferSmartFormatsForDocument(doc, "schedule"),
    });
  };

  const weekStartDate = startOfWeek(currentDate, { weekStartsOn: 1 });
  const headerTitle =
    view === "month"
      ? format(currentDate, "MMMM yyyy", { locale: fr })
      : view === "week"
        ? `${format(weekStartDate, "d MMM", { locale: fr })} – ${format(
            add(weekStartDate, { days: 6 }),
            "d MMM yyyy",
            { locale: fr }
          )}`
        : view === "day"
          ? format(currentDate, "EEEE d MMMM yyyy", { locale: fr })
          : "Tous les créneaux";

  const toggleDraftOrSelectedTag = (tag: string) => {
    if (isCreating) {
      setDraftEvent((prev) => ({
        ...prev,
        tags: prev.tags.includes(tag)
          ? prev.tags.filter((t) => t !== tag)
          : [...prev.tags, tag],
      }));
    } else if (selectedEvent) {
      const curr = selectedEvent.tags ?? [];
      setSelectedEvent({
        ...selectedEvent,
        tags: curr.includes(tag)
          ? curr.filter((t) => t !== tag)
          : [...curr, tag],
      });
    }
  };

  return (
    <div className="no-scrollbar relative flex h-full w-full flex-1 flex-col overflow-y-auto bg-[var(--background)] px-4 py-6 text-[var(--foreground)] sm:px-8 sm:py-7">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-44 right-16 h-[380px] w-[520px] rounded-full opacity-55 transition-colors duration-500"
        style={{
          background: `radial-gradient(closest-side, rgba(${edgeCss}, 0.08), transparent 72%)`,
        }}
      />

      <div
        ref={scheduleContainerRef}
        className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3"
      >
        {/* Single-Row Top Bar: Date Title + Nav + Right-aligned View Switcher + Reminders + New Event + More */}
        <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-nowrap">
          <div className="flex shrink-0 items-center gap-2.5">
            <h1 className="text-lg font-semibold tracking-tight capitalize whitespace-nowrap sm:text-xl">
              {headerTitle}
            </h1>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => navigateDate("prev")}
                aria-label="Période précédente"
                className="grid size-9 cursor-pointer place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date())}
                className="h-9 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] whitespace-nowrap transition-colors hover:bg-[var(--surface-elevated)]"
              >
                Aujourd&apos;hui
              </button>
              <button
                type="button"
                onClick={() => navigateDate("next")}
                aria-label="Période suivante"
                className="grid size-9 cursor-pointer place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* Mobile View Selector */}
            <div className="relative sm:hidden">
              <select
                value={view}
                onChange={(e) => setView(e.target.value as ViewType)}
                aria-label="Mode d'affichage du calendrier"
                className="h-9 cursor-pointer appearance-none rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] pr-8 pl-3 text-xs font-medium text-[var(--foreground)] focus:outline-none"
              >
                <option value="week">Vue Semaine</option>
                <option value="month">Vue Mois</option>
                <option value="day">Vue Jour</option>
                <option value="list">Vue Liste</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-[var(--foreground-muted)]" />
            </div>

            {/* Desktop View Switcher */}
            <div className="hidden h-9 items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5 sm:flex">
              {(
                [
                  { id: "month", label: "Mois", icon: CalendarIcon },
                  { id: "week", label: "Semaine", icon: Grid3x3 },
                  { id: "day", label: "Jour", icon: Clock },
                  { id: "list", label: "Liste", icon: List },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = view === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setView(id)}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1 rounded-[9px] px-2 text-xs font-medium whitespace-nowrap transition-colors",
                      active
                        ? "bg-[var(--surface-elevated)] font-semibold text-[var(--foreground)] shadow-xs"
                        : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                    )}
                  >
                    <Icon className="size-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleToggleNotifs}
              title={
                notifsEnabled
                  ? "Rappels actifs (30 min avant et au début du créneau)"
                  : "Activer les rappels de créneaux"
              }
              style={
                notifsEnabled
                  ? {
                      borderColor: `rgba(${edgeCss}, 0.4)`,
                      backgroundColor: `rgba(${edgeCss}, 0.12)`,
                    }
                  : undefined
              }
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--foreground)] whitespace-nowrap transition-colors hover:bg-[var(--surface-elevated)]"
            >
              {notifsEnabled ? (
                <Bell className="size-3.5 shrink-0" style={{ color: accentHex }} />
              ) : (
                <BellOff className="size-3.5 shrink-0 text-[var(--foreground-muted)]" />
              )}
              <span className="hidden xl:inline">
                {notifsEnabled ? "Rappels -30m" : "Rappels coupés"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openCreateDialogAt()}
              style={{ backgroundColor: buttonBg, color: buttonText }}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
            >
              <Plus className="size-4 shrink-0" />
              <span>Nouvel événement</span>
            </button>

            {/* Three-dot menu containing Export */}
            <div ref={moreMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown((prev) => (prev === "more" ? null : "more"))
                }
                aria-label="Options du calendrier"
                aria-expanded={openDropdown === "more"}
                className="grid size-9 cursor-pointer place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
              >
                <MoreHorizontal className="size-4" />
              </button>

              {openDropdown === "more" && (
                <div
                  style={{
                    backgroundColor: themeMode === "light" ? "#ffffff" : "#141418",
                  }}
                  className="absolute top-full right-0 z-50 mt-1.5 w-56 rounded-xl border border-[var(--border-strong)] p-1.5 shadow-2xl"
                >
                  <button
                    type="button"
                    onClick={openScheduleExportModal}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <Download
                      className="size-3.5 shrink-0"
                      style={{ color: accentHex }}
                    />
                    <span>Exporter l&apos;emploi du temps</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Search & Filters Bar */}
        <div
          ref={dropdownContainerRef}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--foreground-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un cours, une matière ou un créneau…"
              className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] pr-8 pl-9 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-faint)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Effacer la recherche"
                className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tags Filter */}
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown((p) => (p === "tags" ? null : "tags"))
                }
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
              >
                <Filter className="size-3.5 text-[var(--foreground-muted)]" />
                <span>Tags</span>
                {selectedTags.length > 0 && (
                  <span className="rounded-md bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                    {selectedTags.length}
                  </span>
                )}
              </button>
              {openDropdown === "tags" && (
                <div className="absolute top-full left-0 z-50 mt-1.5 w-48 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 shadow-2xl sm:right-0 sm:left-auto">
                  <div className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                    Filtrer par tag
                  </div>
                  {AVAILABLE_TAGS.map((tag) => {
                    const checked = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSelectedTags((prev) =>
                            checked
                              ? prev.filter((t) => t !== tag)
                              : [...prev, tag]
                          )
                        }
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)]"
                      >
                        <span>{tag}</span>
                        {checked && (
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: accentHex }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Categories Filter */}
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown((p) =>
                    p === "categories" ? null : "categories"
                  )
                }
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-elevated)]"
              >
                <Filter className="size-3.5 text-[var(--foreground-muted)]" />
                <span>Catégories</span>
                {selectedCategories.length > 0 && (
                  <span className="rounded-md bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                    {selectedCategories.length}
                  </span>
                )}
              </button>
              {openDropdown === "categories" && (
                <div className="absolute top-full left-0 z-50 mt-1.5 w-48 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 shadow-2xl sm:right-0 sm:left-auto">
                  <div className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                    Filtrer par catégorie
                  </div>
                  {CATEGORIES.map((category) => {
                    const checked = selectedCategories.includes(category);
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() =>
                          setSelectedCategories((prev) =>
                            checked
                              ? prev.filter((c) => c !== category)
                              : [...prev, category]
                          )
                        }
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)]"
                      >
                        <span>{category}</span>
                        {checked && (
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: accentHex }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                <X className="size-3.5" />
                <span>Effacer</span>
              </button>
            )}
          </div>
        </div>

        {/* Active Filter Badges */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[var(--foreground-muted)]">
              Filtres actifs :
            </span>
            {selectedTags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 text-xs font-medium"
              >
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedTags((prev) => prev.filter((x) => x !== tag))
                  }
                  className="cursor-pointer opacity-60 hover:opacity-100"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
            {selectedCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 text-xs font-medium"
              >
                <span>{cat}</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedCategories((prev) =>
                      prev.filter((x) => x !== cat)
                    )
                  }
                  className="cursor-pointer opacity-60 hover:opacity-100"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {conflictToast && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span>{conflictToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setConflictToast(null)}
              aria-label="Fermer"
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Views */}
        {view === "week" && (
          <WeekView
            currentDate={currentDate}
            events={filteredEvents}
            conflictingIds={conflictingEventIds}
            accentHex={accentHex}
            isLight={isLight}
            onEventClick={openEditDialog}
            onSlotClick={(day, hour) => openCreateDialogAt(day, hour)}
            onDragStart={setDraggedEvent}
            onDragEnd={() => setDraggedEvent(null)}
            onDrop={handleDropOnSlot}
            getColorOption={getColorOption}
          />
        )}

        {view === "month" && (
          <MonthView
            currentDate={currentDate}
            events={filteredEvents}
            conflictingIds={conflictingEventIds}
            accentHex={accentHex}
            buttonBg={buttonBg}
            buttonText={buttonText}
            onEventClick={openEditDialog}
            onDayClick={(day) => openCreateDialogAt(day, 10)}
            onDragStart={setDraggedEvent}
            onDragEnd={() => setDraggedEvent(null)}
            onDrop={handleDropOnSlot}
            getColorOption={getColorOption}
          />
        )}

        {view === "day" && (
          <DayView
            currentDate={currentDate}
            events={filteredEvents}
            conflictingIds={conflictingEventIds}
            onEventClick={openEditDialog}
            onSlotClick={(day, hour) => openCreateDialogAt(day, hour)}
            onDragStart={setDraggedEvent}
            onDragEnd={() => setDraggedEvent(null)}
            onDrop={handleDropOnSlot}
            getColorOption={getColorOption}
          />
        )}

        {view === "list" && (
          <ListView
            events={filteredEvents}
            conflictingIds={conflictingEventIds}
            onEventClick={openEditDialog}
            getColorOption={getColorOption}
          />
        )}

        {/* Restored Bottom Sections: Upcoming Slots & Subject Distribution */}
        <ScheduleBottomOverview
          events={filteredEvents}
          accentHex={accentHex}
          onEventClick={openEditDialog}
          onCreateSlot={() => openCreateDialogAt()}
        />
      </div>

      {/* Create / Edit Event Modal */}
      {isDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            isCreating ? "Créer un créneau" : "Détails du créneau"
          }
          onClick={() => {
            setIsDialogOpen(false);
            setIsCreating(false);
            setSelectedEvent(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="no-scrollbar max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 text-[var(--foreground)] shadow-2xl"
          >
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">
                  {isCreating ? "Nouveau créneau" : "Détails du créneau"}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                  {isCreating
                    ? "Ajoute une séance à ton emploi du temps"
                    : isFromLinkedCalendar
                      ? `Vient de ${selectedEvent?.category ?? "ton agenda"}. Pour le modifier, ouvre cet agenda.`
                      : "Consulte ou modifie ce créneau"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsDialogOpen(false);
                  setIsCreating(false);
                  setSelectedEvent(null);
                }}
                aria-label="Fermer"
                className="grid size-8 cursor-pointer place-items-center rounded-lg text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              >
                <X className="size-4" />
              </button>
            </div>

            <fieldset disabled={isFromLinkedCalendar} className="min-w-0 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Titre
                </label>
                <input
                  type="text"
                  autoFocus
                  value={isCreating ? draftEvent.title : selectedEvent?.title ?? ""}
                  onChange={(e) =>
                    isCreating
                      ? setDraftEvent((p) => ({ ...p, title: e.target.value }))
                      : setSelectedEvent((p) =>
                          p ? { ...p, title: e.target.value } : null
                        )
                  }
                  placeholder="Ex : Maths · Intégrales & primitives"
                  className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={
                    isCreating
                      ? draftEvent.description
                      : selectedEvent?.description ?? ""
                  }
                  onChange={(e) =>
                    isCreating
                      ? setDraftEvent((p) => ({
                          ...p,
                          description: e.target.value,
                        }))
                      : setSelectedEvent((p) =>
                          p ? { ...p, description: e.target.value } : null
                        )
                  }
                  placeholder="Notions ou exercices à travailler…"
                  className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                    Début
                  </label>
                  <input
                    type="datetime-local"
                    value={
                      isCreating
                        ? toDatetimeLocalValue(draftEvent.startTime)
                        : selectedEvent
                          ? toDatetimeLocalValue(selectedEvent.startTime)
                          : ""
                    }
                    onChange={(e) => {
                      const d = new Date(e.target.value);
                      if (Number.isNaN(d.getTime())) return;
                      if (isCreating) {
                        setDraftEvent((p) => ({ ...p, startTime: d }));
                      } else {
                        setSelectedEvent((p) =>
                          p ? { ...p, startTime: d } : null
                        );
                      }
                    }}
                    className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 text-xs text-[var(--foreground)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                    Fin
                  </label>
                  <input
                    type="datetime-local"
                    value={
                      isCreating
                        ? toDatetimeLocalValue(draftEvent.endTime)
                        : selectedEvent
                          ? toDatetimeLocalValue(selectedEvent.endTime)
                          : ""
                    }
                    onChange={(e) => {
                      const d = new Date(e.target.value);
                      if (Number.isNaN(d.getTime())) return;
                      if (isCreating) {
                        setDraftEvent((p) => ({ ...p, endTime: d }));
                      } else {
                        setSelectedEvent((p) =>
                          p ? { ...p, endTime: d } : null
                        );
                      }
                    }}
                    className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 text-xs text-[var(--foreground)] focus:outline-none"
                  />
                </div>
              </div>

              {activeModalConflicts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-800 dark:text-amber-300">
                  <div className="flex min-w-0 items-center gap-2">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    <span className="min-w-0">
                      Conflit avec{" "}
                      <strong>{activeModalConflicts[0].title}</strong> (
                      {format(activeModalConflicts[0].startTime, "HH:mm")}–
                      {format(activeModalConflicts[0].endTime, "HH:mm")})
                      {activeModalConflicts.length > 1
                        ? ` +${activeModalConflicts.length - 1}`
                        : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleShiftAfterConflicts}
                    className="shrink-0 cursor-pointer rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[10.5px] font-semibold transition-colors hover:bg-amber-500/25"
                  >
                    Décaler après
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                    Catégorie
                  </label>
                  <select
                    value={
                      isCreating
                        ? draftEvent.category
                        : selectedEvent?.category ?? CATEGORIES[0]
                    }
                    onChange={(e) =>
                      isCreating
                        ? setDraftEvent((p) => ({
                            ...p,
                            category: e.target.value,
                          }))
                        : setSelectedEvent((p) =>
                            p ? { ...p, category: e.target.value } : null
                          )
                    }
                    className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 text-xs text-[var(--foreground)] focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--foreground-muted)]">
                    Matière &amp; couleur auto
                  </label>
                  {(() => {
                    const liveTitle = isCreating
                      ? draftEvent.title
                      : selectedEvent?.title ?? "";
                    const autoHex = inferSubjectColor(liveTitle, accentHex);
                    const autoSubject = inferSubjectLabel(liveTitle);
                    return (
                      <div className="flex h-9 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-xs">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: autoHex }}
                        />
                        <span className="truncate font-medium text-[var(--foreground)]">
                          {liveTitle.trim() ? autoSubject : "Détectée auto"}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--foreground-muted)]">
                  Tags
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AVAILABLE_TAGS.map((tag) => {
                    const active = isCreating
                      ? draftEvent.tags.includes(tag)
                      : Boolean(selectedEvent?.tags?.includes(tag));
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleDraftOrSelectedTag(tag)}
                        style={
                          active
                            ? { backgroundColor: buttonBg, color: buttonText }
                            : undefined
                        }
                        className={cn(
                          "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all",
                          active
                            ? "border-transparent"
                            : "border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                        )}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </fieldset>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
              {!isCreating && selectedEvent && !isFromLinkedCalendar && (
                <button
                  type="button"
                  onClick={() => handleDeleteEvent(selectedEvent.id)}
                  className="mr-auto inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 text-xs font-medium text-rose-500 transition-colors hover:bg-rose-500/20"
                >
                  <Trash2 className="size-3.5" />
                  <span>Supprimer</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsDialogOpen(false);
                  setIsCreating(false);
                  setSelectedEvent(null);
                }}
                className="h-8.5 cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
              >
                {isFromLinkedCalendar ? "Fermer" : "Annuler"}
              </button>
              {!isFromLinkedCalendar && (
                <button
                  type="button"
                  onClick={isCreating ? handleCreateEvent : handleUpdateEvent}
                  style={{ backgroundColor: buttonBg, color: buttonText }}
                  className="h-8.5 cursor-pointer rounded-xl px-4 text-xs font-semibold transition-opacity hover:opacity-90"
                >
                  {isCreating ? "Créer" : "Enregistrer"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <DocumentDownloadModal
        open={Boolean(exportTarget)}
        documentData={exportTarget?.doc ?? null}
        formats={exportTarget?.formats ?? []}
        accentHex={accentHex}
        onClose={() => setExportTarget(null)}
      />
    </div>
  );
}

function EventCard({
  event,
  hasConflict = false,
  onEventClick,
  onDragStart,
  onDragEnd,
  getColorOption,
  variant = "default",
}: {
  event: ManagerEvent;
  hasConflict?: boolean;
  onEventClick: (event: ManagerEvent) => void;
  onDragStart: (event: ManagerEvent) => void;
  onDragEnd: () => void;
  getColorOption: (color: string) => ColorOption;
  variant?: "default" | "compact" | "detailed";
}) {
  const [isHovered, setIsHovered] = React.useState(false);
  const colorOpt = getColorOption(event.color);

  const startFormatted = format(event.startTime, "HH:mm");
  const endFormatted = format(event.endTime, "HH:mm");
  const durationLabel = getDurationLabel(event.startTime, event.endTime);

  return (
    <div
      draggable={event.id >= 0}
      onDragStart={(e) => {
        e.stopPropagation();
        onDragStart(event);
      }}
      onDragEnd={onDragEnd}
      onClick={(e) => {
        e.stopPropagation();
        onEventClick(event);
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative"
    >
      {variant === "detailed" ? (
        <div
          style={{
            backgroundColor: `${colorOpt.hex}22`,
            borderColor: `${colorOpt.hex}66`,
          }}
          className={cn(
            "cursor-pointer rounded-xl border-l-4 border p-3 transition-all duration-200",
            isHovered && "scale-[1.01] shadow-lg"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--foreground)] sm:text-sm">
              {event.title}
            </span>
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: colorOpt.hex }}
            />
          </div>
          {event.description && (
            <p className="mt-1 line-clamp-2 text-xs text-[var(--foreground-muted)]">
              {event.description}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--foreground-muted)]">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="size-3" />
              {startFormatted} – {endFormatted}
            </span>
            {event.category && (
              <span className="rounded-md bg-[var(--surface)]/80 px-1.5 py-0.5 text-[10px] font-medium">
                {event.category}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div
          style={{
            backgroundColor: `${colorOpt.hex}24`,
            borderLeftColor: colorOpt.hex,
          }}
          className={cn(
            "cursor-pointer rounded-lg border border-transparent border-l-[3px] px-2 py-1 text-[11px] font-medium text-[var(--foreground)] transition-all duration-200",
            hasConflict && "ring-1 ring-amber-500/70",
            isHovered && "z-10 scale-[1.03] shadow-md"
          )}
        >
          <div className="flex items-center gap-1 truncate font-semibold">
            {hasConflict && (
              <AlertTriangle className="size-3 shrink-0 text-amber-500" />
            )}
            <span className="truncate">{event.title}</span>
          </div>
          {variant === "default" && (
            <div className="font-mono text-[10px] text-[var(--foreground-muted)] tabular-nums">
              {startFormatted}
            </div>
          )}
        </div>
      )}

      {isHovered && variant !== "detailed" && (
        <div className="pointer-events-none absolute top-full left-0 z-50 mt-1.5 w-64 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-3 text-[var(--foreground)] shadow-2xl">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-xs font-semibold leading-snug">
                {event.title}
              </h4>
              <span
                className="mt-0.5 size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: colorOpt.hex }}
              />
            </div>
            {event.description && (
              <p className="line-clamp-2 text-[11px] text-[var(--foreground-muted)]">
                {event.description}
              </p>
            )}
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
              <Clock className="size-3 shrink-0" />
              <span>
                {startFormatted} – {endFormatted}
              </span>
              <span className="opacity-70">({durationLabel})</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {event.category && (
                <span className="rounded-md bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-medium">
                  {event.category}
                </span>
              )}
              {event.tags?.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function WeekView({
  currentDate,
  events,
  conflictingIds,
  accentHex,
  isLight,
  onEventClick,
  onSlotClick,
  onDragStart,
  onDragEnd,
  onDrop,
  getColorOption,
}: {
  currentDate: Date;
  events: ManagerEvent[];
  conflictingIds: Set<number>;
  accentHex: string;
  isLight: boolean;
  onEventClick: (event: ManagerEvent) => void;
  onSlotClick: (day: Date, hour: number) => void;
  onDragStart: (event: ManagerEvent) => void;
  onDragEnd: () => void;
  onDrop: (date: Date, hour: number) => void;
  getColorOption: (color: string) => ColorOption;
}) {
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) =>
    add(weekStart, { days: i })
  );
  const hours = Array.from({ length: 15 }, (_, i) => i + 7); // 07:00 → 21:00 plus compact, scroll or full 00..23
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);

  const getEventsForDayAndHour = (date: Date, hour: number) =>
    events.filter(
      (ev) =>
        isSameDay(ev.startTime, date) && ev.startTime.getHours() === hour
    );

  // Include early/late events if any exist outside 07-21
  const minHour = Math.min(
    7,
    ...events.map((e) => e.startTime.getHours())
  );
  const maxHour = Math.max(
    21,
    ...events.map((e) => e.startTime.getHours())
  );
  const visibleHours =
    minHour < 7 || maxHour > 21
      ? Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i)
      : hours;

  return (
    <div
      ref={scrollContainerRef}
      className="overflow-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)]"
    >
      <div className="min-w-[680px]">
        <div className="grid grid-cols-[68px_repeat(7,minmax(0,1fr))] border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60">
          <div className="border-r border-[var(--border-subtle)] p-2.5 text-center text-xs font-medium text-[var(--foreground-muted)]">
            Heure
          </div>
          {weekDays.map((day) => {
            const today = isSameDay(day, new Date());
            return (
              <div
                key={day.toISOString()}
                className="border-r border-[var(--border-subtle)] p-2 text-center last:border-r-0"
              >
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
                  {format(day, "EEE", { locale: fr })}
                </div>
                <div className="mt-0.5 flex items-center justify-center">
                  <span
                    style={
                      today
                        ? {
                            backgroundColor: accentHex,
                            color: isLight ? "#ffffff" : "#0b0b0e",
                          }
                        : undefined
                    }
                    className={cn(
                      "inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold",
                      !today && "text-[var(--foreground)]"
                    )}
                  >
                    {format(day, "d MMM", { locale: fr })}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-[68px_repeat(7,minmax(0,1fr))]">
          {visibleHours.map((hour) => (
            <React.Fragment key={`row-${hour}`}>
              <div className="border-r border-b border-[var(--border-subtle)] px-2 py-1.5 text-right font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                {String(hour).padStart(2, "0")}:00
              </div>
              {weekDays.map((day) => {
                const slotEvents = getEventsForDayAndHour(day, hour);
                return (
                  <div
                    key={`${day.toISOString()}-${hour}`}
                    onClick={() => onSlotClick(day, hour)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDrop(day, hour)}
                    className="min-h-11 cursor-pointer border-r border-b border-[var(--border-subtle)] p-1 transition-colors last:border-r-0 hover:bg-[var(--surface-subtle)]"
                  >
                    <div className="space-y-1">
                      {slotEvents.map((ev) => (
                        <EventCard
                          key={ev.id}
                          event={ev}
                          hasConflict={conflictingIds.has(ev.id)}
                          onEventClick={onEventClick}
                          onDragStart={onDragStart}
                          onDragEnd={onDragEnd}
                          getColorOption={getColorOption}
                          variant="default"
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

function MonthView({
  currentDate,
  events,
  conflictingIds,
  buttonBg,
  buttonText,
  onEventClick,
  onDayClick,
  onDragStart,
  onDragEnd,
  onDrop,
  getColorOption,
}: {
  currentDate: Date;
  events: ManagerEvent[];
  conflictingIds: Set<number>;
  accentHex: string;
  buttonBg: string;
  buttonText: string;
  onEventClick: (event: ManagerEvent) => void;
  onDayClick: (day: Date) => void;
  onDragStart: (event: ManagerEvent) => void;
  onDragEnd: () => void;
  onDrop: (date: Date) => void;
  getColorOption: (color: string) => ColorOption;
}) {
  const firstDayOfMonth = new Date(
    currentDate.getFullYear(),
    currentDate.getMonth(),
    1
  );
  const days = eachDayOfInterval({
    start: startOfWeek(firstDayOfMonth, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(firstDayOfMonth), { weekStartsOn: 1 }),
  });

  const getEventsForDay = (date: Date) =>
    events.filter((ev) => isSameDay(ev.startTime, date));

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)]">
      <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60">
        {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((day) => (
          <div
            key={day}
            className="border-r border-[var(--border-subtle)] p-1.5 text-center text-xs font-semibold text-[var(--foreground-muted)] last:border-r-0"
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const dayEvents = getEventsForDay(day);
          const isCurrentMonth = day.getMonth() === currentDate.getMonth();
          const today = isSameDay(day, new Date());

          return (
            <div
              key={day.toISOString()}
              onClick={() => onDayClick(day)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop(day)}
              className={cn(
                "min-h-[68px] cursor-pointer border-r border-b border-[var(--border-subtle)] p-1 transition-colors last:border-r-0 hover:bg-[var(--surface-subtle)] sm:min-h-[78px] sm:p-1.5",
                !isCurrentMonth && "bg-[var(--surface-subtle)]/60 opacity-60"
              )}
            >
              <div
                style={
                  today
                    ? { backgroundColor: buttonBg, color: buttonText }
                    : undefined
                }
                className={cn(
                  "mb-1 flex size-5.5 items-center justify-center rounded-full text-[11px] font-semibold",
                  !today && "text-[var(--foreground)]"
                )}
              >
                {day.getDate()}
              </div>
              <div className="space-y-1">
                {dayEvents.slice(0, 3).map((ev) => (
                  <EventCard
                    key={ev.id}
                    event={ev}
                    hasConflict={conflictingIds.has(ev.id)}
                    onEventClick={onEventClick}
                    onDragStart={onDragStart}
                    onDragEnd={onDragEnd}
                    getColorOption={getColorOption}
                    variant="compact"
                  />
                ))}
                {dayEvents.length > 3 && (
                  <div className="px-1 text-[10px] font-medium text-[var(--foreground-muted)]">
                    +{dayEvents.length - 3} autre{dayEvents.length - 3 > 1 ? "s" : ""}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DayView({
  currentDate,
  events,
  conflictingIds,
  onEventClick,
  onSlotClick,
  onDragStart,
  onDragEnd,
  onDrop,
  getColorOption,
}: {
  currentDate: Date;
  events: ManagerEvent[];
  conflictingIds: Set<number>;
  onEventClick: (event: ManagerEvent) => void;
  onSlotClick: (date: Date, hour: number) => void;
  onDragStart: (event: ManagerEvent) => void;
  onDragEnd: () => void;
  onDrop: (date: Date, hour: number) => void;
  getColorOption: (color: string) => ColorOption;
}) {
  const hours = Array.from({ length: 16 }, (_, i) => i + 7);
  const getEventsForHour = (hour: number) =>
    events.filter(
      (ev) =>
        isSameDay(ev.startTime, currentDate) && ev.startTime.getHours() === hour
    );

  return (
    <div className="overflow-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)]">
      {hours.map((hour) => {
        const hourEvents = getEventsForHour(hour);
        return (
          <div
            key={hour}
            onClick={() => onSlotClick(currentDate, hour)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => onDrop(currentDate, hour)}
            className="flex cursor-pointer border-b border-[var(--border-subtle)] transition-colors last:border-b-0 hover:bg-[var(--surface-subtle)]"
          >
            <div className="w-16 shrink-0 border-r border-[var(--border-subtle)] p-2 text-right font-mono text-xs text-[var(--foreground-muted)] tabular-nums sm:w-20 sm:p-2">
              {String(hour).padStart(2, "0")}:00
            </div>
            <div className="min-h-12 flex-1 space-y-1.5 p-1.5">
              {hourEvents.map((ev) => (
                <EventCard
                  key={ev.id}
                  event={ev}
                  hasConflict={conflictingIds.has(ev.id)}
                  onEventClick={onEventClick}
                  onDragStart={onDragStart}
                  onDragEnd={onDragEnd}
                  getColorOption={getColorOption}
                  variant="detailed"
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ListView({
  events,
  conflictingIds,
  onEventClick,
  getColorOption,
}: {
  events: ManagerEvent[];
  conflictingIds: Set<number>;
  onEventClick: (event: ManagerEvent) => void;
  getColorOption: (color: string) => ColorOption;
}) {
  const sorted = [...events].sort(
    (a, b) => a.startTime.getTime() - b.startTime.getTime()
  );

  const grouped = sorted.reduce(
    (acc, ev) => {
      const key = format(ev.startTime, "EEEE d MMMM yyyy", { locale: fr });
      if (!acc[key]) acc[key] = [];
      acc[key].push(ev);
      return acc;
    },
    {} as Record<string, ManagerEvent[]>
  );

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5">
      {Object.keys(grouped).length === 0 ? (
        <div className="py-12 text-center text-sm text-[var(--foreground-muted)]">
          Aucun créneau trouvé pour ces filtres.
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([dateLabel, dayEvents]) => (
            <div key={dateLabel} className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)] capitalize">
                {dateLabel}
              </h3>
              <div className="space-y-2">
                {dayEvents.map((ev) => {
                  const colorOpt = getColorOption(ev.color);
                  return (
                    <div
                      key={ev.id}
                      onClick={() => onEventClick(ev)}
                      className="group cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 p-3.5 transition-all hover:border-[var(--border-strong)] hover:shadow-sm"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className="mt-1.5 size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: colorOpt.hex }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="flex items-center gap-1.5 truncate text-sm font-semibold text-[var(--foreground)]">
                                {conflictingIds.has(ev.id) && (
                                  <AlertTriangle className="size-3.5 shrink-0 text-amber-500" />
                                )}
                                <span className="truncate">{ev.title}</span>
                              </h4>
                              {ev.description && (
                                <p className="mt-0.5 line-clamp-2 text-xs text-[var(--foreground-muted)]">
                                  {ev.description}
                                </p>
                              )}
                            </div>
                            {ev.category && (
                              <span className="rounded-lg bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--foreground-muted)]">
                                {ev.category}
                              </span>
                            )}
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3" />
                              {format(ev.startTime, "HH:mm")} –{" "}
                              {format(ev.endTime, "HH:mm")}
                            </span>
                            {ev.tags && ev.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 font-sans">
                                {ev.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-md border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function UpcomingScheduleSlotsCard({
  events,
  accentHex,
  onEventClick,
  onCreateSlot,
  maxItems = 6,
  embedded = false,
  className,
}: {
  events: ManagerEvent[];
  accentHex: string;
  onEventClick: (event: ManagerEvent) => void;
  onCreateSlot: () => void;
  maxItems?: number;
  embedded?: boolean;
  className?: string;
}) {
  void maxItems;
  const widgetEvents = React.useMemo(
    () =>
      events.map((ev) => ({
        id: String(ev.id),
        title: ev.title,
        note: ev.description,
        category: ev.category,
        startTime: ev.startTime,
        endTime: ev.endTime,
      })),
    [events]
  );

  return (
    <WeekCalendarWidget
      events={widgetEvents}
      accentHex={accentHex}
      embedded={embedded}
      className={className}
      onCreateSlot={onCreateSlot}
      onEventClick={(id) => {
        const matched = events.find((e) => String(e.id) === id);
        if (matched) onEventClick(matched);
      }}
    />
  );
}

function ScheduleBottomOverview({
  events,
  accentHex,
  onEventClick,
  onCreateSlot,
}: {
  events: ManagerEvent[];
  accentHex: string;
  onEventClick: (event: ManagerEvent) => void;
  onCreateSlot: () => void;
}) {
  const subjectStats = React.useMemo(() => {
    const map = new Map<
      string,
      { label: string; colorHex: string; totalMinutes: number; count: number }
    >();
    let grandTotal = 0;

    for (const ev of events) {
      const label = inferSubjectLabel(ev.title);
      const colorHex = inferSubjectColor(ev.title, accentHex);
      const mins = Math.max(
        15,
        Math.round((ev.endTime.getTime() - ev.startTime.getTime()) / 60000)
      );
      grandTotal += mins;
      const existing = map.get(label) ?? {
        label,
        colorHex,
        totalMinutes: 0,
        count: 0,
      };
      existing.totalMinutes += mins;
      existing.count += 1;
      map.set(label, existing);
    }

    const items = Array.from(map.values()).sort(
      (a, b) => b.totalMinutes - a.totalMinutes
    );
    return { items, grandTotal };
  }, [accentHex, events]);

  const formatHours = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h}h${String(m).padStart(2, "0")}`;
    if (h > 0) return `${h}h`;
    return `${m} min`;
  };

  return (
    <div className="mt-2 grid grid-cols-1 gap-4 pb-6 lg:grid-cols-2">
      {/* 1. Créneaux du jour & à venir */}
      <UpcomingScheduleSlotsCard
        events={events}
        accentHex={accentHex}
        onEventClick={onEventClick}
        onCreateSlot={onCreateSlot}
      />

      {/* 2. Répartition par matière */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Répartition par matière
            </h2>
            <p className="text-[11px] text-[var(--foreground-muted)]">
              Volume horaire planifié · couleurs attribuées automatiquement
            </p>
          </div>
          <span className="rounded-lg bg-[var(--surface-elevated)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--foreground)] tabular-nums">
            {formatHours(subjectStats.grandTotal)}
          </span>
        </div>

        {subjectStats.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-6 text-center text-xs text-[var(--foreground-muted)]">
            Ajoutez des créneaux pour visualiser votre répartition par matière.
          </div>
        ) : (
          <div className="space-y-2.5">
            {subjectStats.items.map((item) => {
              const pct =
                subjectStats.grandTotal > 0
                  ? Math.round((item.totalMinutes / subjectStats.grandTotal) * 100)
                  : 0;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--foreground)]">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.colorHex }}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                      {formatHours(item.totalMinutes)} · {item.count} séance
                      {item.count > 1 ? "s" : ""} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-elevated)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(6, pct)}%`,
                        backgroundColor: item.colorHex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export function CalendarDemo({
  calendarData,
  onCalendarDataChange,
  onEventsCountChange,
  themePalette,
  themeMode,
}: {
  calendarData?: CalendarData[];
  onCalendarDataChange?: (next: CalendarData[]) => void;
  onEventsCountChange?: (count: number) => void;
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
}) {
  const initialEvents = React.useMemo<CalendarData[]>(
    () => buildDefaultCalendarEvents(),
    []
  );

  return (
    <FullScreenCalendar
      data={calendarData ?? initialEvents}
      onDataChange={onCalendarDataChange}
      onEventsCountChange={onEventsCountChange}
      themePalette={themePalette}
      themeMode={themeMode}
    />
  );
}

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

export default FullScreenCalendar;
