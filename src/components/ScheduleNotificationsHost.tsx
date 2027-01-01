"use client";

import React, { useEffect, useState } from "react";
import { BellRing, CalendarClock, Clock, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { format, isSameDay } from "date-fns";
import { playPomodoroSound } from "../lib/pomodoroSounds";
import {
  getThemeActionColors,
  SIDEBAR_THEME_PRESETS,
  type SidebarThemePalette,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  inferSubjectColor,
  inferSubjectLabel,
  type CalendarData,
} from "./ui/fullscreen-calendar";

export const SCHEDULE_NOTIFS_PREF_KEY = "atelier_noir_schedule_notifs_enabled_v1";
export const SCHEDULE_NOTIFS_SENT_KEY = "atelier_noir_schedule_notifs_sent_v1";
export const SCHEDULE_NOTIFS_PREF_EVENT = "xelup-schedule-notifs-pref";

export function isScheduleNotificationsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(SCHEDULE_NOTIFS_PREF_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

const QUIET_HOURS_KEY = "atelier_noir_notifications_prefs_v1";

/** « Ne pas déranger » : vrai pendant les heures choisies dans le profil, minuit compris. */
export function isQuietTime(now = new Date()): boolean {
  try {
    const prefs = JSON.parse(window.localStorage.getItem(QUIET_HOURS_KEY) ?? "{}") as {
      dndEnabled?: boolean;
      dndStart?: string;
      dndEnd?: string;
    };
    if (!prefs.dndEnabled || !prefs.dndStart || !prefs.dndEnd) return false;
    const time = format(now, "HH:mm");
    return prefs.dndStart <= prefs.dndEnd
      ? time >= prefs.dndStart && time < prefs.dndEnd
      : time >= prefs.dndStart || time < prefs.dndEnd;
  } catch {
    return false;
  }
}

export function setScheduleNotificationsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SCHEDULE_NOTIFS_PREF_KEY, String(enabled));
    window.dispatchEvent(new Event(SCHEDULE_NOTIFS_PREF_EVENT));
  } catch {
    // ignore storage errors
  }
}

function loadSentNotifKeys(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SCHEDULE_NOTIFS_SENT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, number>)
      : {};
  } catch {
    return {};
  }
}

function saveSentNotifKeys(map: Record<string, number>): void {
  if (typeof window === "undefined") return;
  try {
    // Keep only entries from the last 48 hours to stay tiny
    const cutoff = Date.now() - 48 * 3600 * 1000;
    const pruned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(map)) {
      if (typeof ts === "number" && ts >= cutoff) {
        pruned[k] = ts;
      }
    }
    window.localStorage.setItem(SCHEDULE_NOTIFS_SENT_KEY, JSON.stringify(pruned));
  } catch {
    // ignore storage errors
  }
}

function parseTimePair(timeStr: string): [number, number] {
  const m = (timeStr || "09:00").match(/(\d{1,2})[:h](\d{2})?/i);
  if (!m) return [9, 0];
  const hh = Math.max(0, Math.min(23, Number(m[1]) || 9));
  const mm = Math.max(0, Math.min(59, Number(m[2]) || 0));
  return [hh, mm];
}

interface ActiveScheduleToast {
  id: string;
  eventTitle: string;
  subjectLabel: string;
  colorHex: string;
  timeRange: string;
  kind: "before30" | "start";
  headline: string;
  subtitle: string;
}

interface ScheduleNotificationsHostProps {
  calendarData: CalendarData[];
  themePalette?: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  onOpenSchedule: () => void;
}

export const ScheduleNotificationsHost: React.FC<
  ScheduleNotificationsHostProps
> = ({
  calendarData,
  themePalette = SIDEBAR_THEME_PRESETS.orange,
  themeMode = "dark",
  onOpenSchedule,
}) => {
  const isLight = themeMode === "light";
  const actionColors = getThemeActionColors(themePalette, themeMode);
  const accentHex = actionColors.accentHex;

  const [enabled, setEnabled] = useState<boolean>(() =>
    isScheduleNotificationsEnabled()
  );
  const [toasts, setToasts] = useState<ActiveScheduleToast[]>([]);

  useEffect(() => {
    const syncPref = () => setEnabled(isScheduleNotificationsEnabled());
    window.addEventListener(SCHEDULE_NOTIFS_PREF_EVENT, syncPref);
    return () => window.removeEventListener(SCHEDULE_NOTIFS_PREF_EVENT, syncPref);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const checkUpcoming = () => {
      const now = new Date();
      if (isQuietTime(now)) return;
      const nowMs = now.getTime();
      const sentMap = loadSentNotifKeys();
      let mapChanged = false;
      const newToasts: ActiveScheduleToast[] = [];

      for (const entry of calendarData) {
        if (!isSameDay(entry.day, now)) continue;
        const dayStr = format(entry.day, "yyyy-MM-dd");

        for (const ev of entry.events) {
          const [sh, sm] = parseTimePair(ev.time);
          const startDate = new Date(
            entry.day.getFullYear(),
            entry.day.getMonth(),
            entry.day.getDate(),
            sh,
            sm,
            0,
            0
          );
          const minsUntil = (startDate.getTime() - nowMs) / 60000;
          const colorHex = inferSubjectColor(ev.name, accentHex);
          const subjectLabel = inferSubjectLabel(ev.name);
          const timeRange = ev.endTime ? `${ev.time} – ${ev.endTime}` : ev.time;

          // 1) Notification 30 minutes before slot starts
          if (minsUntil > 0 && minsUntil <= 30.5) {
            const key30 = `${ev.id}:${dayStr}:before30`;
            if (!sentMap[key30]) {
              sentMap[key30] = nowMs;
              mapChanged = true;
              const roundedMins = Math.max(1, Math.round(minsUntil));
              const headline = `Dans ${roundedMins} min · ${ev.name}`;
              const subtitle = `Séance prévue à ${ev.time}${
                ev.endTime ? ` (jusqu'à ${ev.endTime})` : ""
              }`;
              newToasts.push({
                id: key30,
                eventTitle: ev.name,
                subjectLabel,
                colorHex,
                timeRange,
                kind: "before30",
                headline,
                subtitle,
              });
            }
          }

          // 2) Notification when slot begins
          if (minsUntil <= 0.5 && minsUntil >= -3) {
            const keyStart = `${ev.id}:${dayStr}:start`;
            if (!sentMap[keyStart]) {
              sentMap[keyStart] = nowMs;
              mapChanged = true;
              const headline = `C'est l'heure · ${ev.name}`;
              const subtitle = `Votre créneau (${timeRange}) vient de commencer.`;
              newToasts.push({
                id: keyStart,
                eventTitle: ev.name,
                subjectLabel,
                colorHex,
                timeRange,
                kind: "start",
                headline,
                subtitle,
              });
            }
          }
        }
      }

      if (mapChanged) {
        saveSentNotifKeys(sentMap);
      }

      if (newToasts.length > 0) {
        playPomodoroSound(1);
        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          window.Notification.permission === "granted"
        ) {
          for (const t of newToasts) {
            try {
              new window.Notification(t.headline, {
                body: t.subtitle,
                tag: t.id,
              });
            } catch {
              // ignore browser notification failures
            }
          }
        }
        setToasts((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          const unique = newToasts.filter((x) => !existingIds.has(x.id));
          return [...prev, ...unique].slice(-4);
        });
      }
    };

    checkUpcoming();
    const interval = window.setInterval(checkUpcoming, 15000);
    return () => window.clearInterval(interval);
  }, [accentHex, calendarData, enabled]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-20 z-40 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:right-6 sm:bottom-6"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            style={{
              backgroundColor: isLight ? "#ffffff" : "#141418",
              borderColor: isLight
                ? "rgba(18, 20, 26, 0.16)"
                : "rgba(255, 255, 255, 0.18)",
              color: isLight ? "#12141a" : "#ffffff",
              boxShadow: isLight
                ? "0 18px 46px rgba(18, 20, 26, 0.24)"
                : "0 20px 52px rgba(0, 0, 0, 0.88)",
            }}
            className="pointer-events-auto overflow-hidden rounded-2xl border p-3.5"
          >
            <div className="flex items-start gap-3">
              <div
                className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: `${toast.colorHex}24`,
                  color: toast.colorHex,
                }}
              >
                <BellRing className="size-4" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block size-2 rounded-full"
                    style={{ backgroundColor: toast.colorHex }}
                  />
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider opacity-70">
                    {toast.kind === "before30"
                      ? "Rappel 30 min avant"
                      : "Début du créneau"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-semibold leading-snug">
                  {toast.headline}
                </p>
                <p className="mt-0.5 text-[11px] opacity-75">{toast.subtitle}</p>

                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setToasts((prev) => prev.filter((x) => x.id !== toast.id));
                      onOpenSchedule();
                    }}
                    style={{
                      backgroundColor: toast.colorHex,
                      color: "#0b0b0e",
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-opacity hover:opacity-90"
                  >
                    <CalendarClock className="size-3" />
                    <span>Voir l&apos;emploi du temps</span>
                  </button>
                  <span className="inline-flex items-center gap-1 font-mono text-[10.5px] opacity-65 tabular-nums">
                    <Clock className="size-3" />
                    {toast.timeRange}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((x) => x.id !== toast.id))
                }
                aria-label="Fermer la notification"
                className="cursor-pointer rounded-lg p-1 opacity-60 transition-opacity hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

export default ScheduleNotificationsHost;
