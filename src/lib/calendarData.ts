import { format, parse, startOfToday } from "date-fns";
import { SHOW_EXAMPLES } from "./examples.ts";

export const AUTO_SUBJECT_PALETTE = [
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

export function normalizeCalendarTagList(tags?: string[]): string[] | undefined {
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

export function parseTimePair(timeStr: string): [number, number] {
  const m = (timeStr || "09:00").match(/(\d{1,2})[:h](\d{2})?/i);
  if (!m) return [9, 0];
  const hh = Math.max(0, Math.min(23, Number(m[1]) || 9));
  const mm = Math.max(0, Math.min(59, Number(m[2]) || 0));
  return [hh, mm];
}

export function getDurationLabel(start: Date, end: Date): string {
  const diff = Math.max(15 * 60 * 1000, end.getTime() - start.getTime());
  const totalMins = Math.round(diff / 60000);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}
