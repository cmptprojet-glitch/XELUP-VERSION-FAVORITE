import type { CalendarData, CalendarEvent } from "../components/ui/fullscreen-calendar.tsx";

export interface RemoteEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
}

/** Les événements venus d'un autre agenda portent un numéro négatif : ils ne sont jamais
 *  enregistrés dans XELUP ni renvoyés vers leur agenda d'origine. */
export const isRemote = (event: Pick<CalendarEvent, "id">) => event.id < 0;

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function toCalendarEvents(events: RemoteEvent[], category: string): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  const add = (event: RemoteEvent, day: Date, time: string, endTime: string) =>
    out.push({
      id: -(out.length + 1),
      name: event.title || "Occupé",
      time,
      endTime,
      datetime: dayKey(day),
      category,
      description: [event.allDay ? "Toute la journée" : "", event.location ?? ""].filter(Boolean).join(" · ") || undefined,
    });
  for (const event of events) {
    if (event.allDay) {
      // « 2027-01-05 » est un jour, pas minuit en temps universel. Le dernier jour est exclu.
      const day = new Date(`${event.start.slice(0, 10)}T00:00`);
      const last = event.end.slice(0, 10);
      if (Number.isNaN(day.getTime())) continue;
      for (let n = 0; n < 62 && (n === 0 || dayKey(day) < last); n++) {
        add(event, day, "08:00", "08:30");
        day.setDate(day.getDate() + 1);
      }
      continue;
    }
    const start = new Date(event.start);
    const end = new Date(event.end);
    if (Number.isNaN(start.getTime())) continue;
    add(event, start, clock(start), dayKey(start) === dayKey(end) ? clock(end) : "23:59");
  }
  return out;
}

/** Mélange l'emploi du temps de XELUP et les agendas reliés, pour l'affichage. */
export function mergeCalendars(own: CalendarData[], remote: CalendarEvent[]): CalendarData[] {
  if (!remote.length) return own;
  const days = new Map(own.map((entry) => [dayKey(entry.day), { ...entry, events: [...entry.events] }]));
  for (const event of remote) {
    const entry = days.get(event.datetime) ?? { day: new Date(`${event.datetime}T00:00`), events: [] };
    entry.events.push(event);
    days.set(event.datetime, entry);
  }
  return [...days.values()].sort((a, b) => a.day.getTime() - b.day.getTime());
}

export const ownOnly = (data: CalendarData[]): CalendarData[] =>
  data.map((entry) => ({ ...entry, events: entry.events.filter((e) => !isRemote(e)) })).filter((e) => e.events.length > 0);

/** Créneaux présents dans « next » et absents de « previous ». */
export function addedEvents(previous: CalendarData[], next: CalendarData[]): CalendarEvent[] {
  const known = new Set(previous.flatMap((entry) => entry.events.map((e) => e.id)));
  return next.flatMap((entry) => entry.events.filter((e) => !known.has(e.id) && !isRemote(e)).map((e) => ({ ...e, datetime: dayKey(entry.day) })));
}
