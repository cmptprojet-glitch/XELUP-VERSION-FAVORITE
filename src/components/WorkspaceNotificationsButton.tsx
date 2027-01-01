"use client";

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { NotificationBell } from "./ui/notification-bell";
import { type KanbanCard } from "./ui/kanban-board";
import { type CalendarData } from "./ui/fullscreen-calendar";
import { type SidebarNavId } from "./SafelightSidebar";
import type { SidebarThemePresetId } from "../types/sidebarTheme";
import {
  getPomodoroRemainingSeconds,
  getPomodoroStoreSnapshot,
  setPomodoroConcentrationOpen,
  subscribePomodoroStore,
} from "../lib/pomodoroStore";
import {
  VortexNotificationsPanel,
  type VortexNotificationItem,
} from "./VortexNotificationsPanel";

const READ_NOTIF_STORAGE_KEY = "atelier_noir_read_notifications_v1";

interface WorkspaceNotificationItem {
  id: string;
  category: "task" | "schedule" | "flashcards" | "focus";
  appLabel: string;
  timeLabel: string;
  title: string;
  subtitle: string;
  targetNav: SidebarNavId;
  hue: [string, string];
  iconPath: string;
  action?: () => void;
}

function loadReadIds(): Set<string> {
  try {
    const raw = localStorage.getItem(READ_NOTIF_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(ids: Set<string>) {
  try {
    localStorage.setItem(
      READ_NOTIF_STORAGE_KEY,
      JSON.stringify(Array.from(ids).slice(-120))
    );
  } catch {
    // ignore storage errors
  }
}

function startOfToday(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export interface WorkspaceNotificationsButtonProps {
  isLight: boolean;
  accentHex: string;
  themePresetId?: SidebarThemePresetId;
  kanbanCards: KanbanCard[];
  calendarData: CalendarData[];
  dueFlashcardsCount: number;
  onSelectNav: (nav: SidebarNavId) => void;
  isRail?: boolean;
}

const ICONS = {
  focus: "M12 6v6l4 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z",
  schedule: "M4 6h16v14H4zM4 10h16M9 3v5M15 3v5",
  flashcards:
    "M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5V5A2.5 2.5 0 0 1 6.5 2.5H20v19H6.5a2.5 2.5 0 0 1 0-5H20",
  task: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
};

/**
 * Turns a task due date ("2027-01-02T05:18") into something readable.
 * Notifications used to show the raw ISO string.
 */
function formatDueLabel(dueDate: string | undefined, today: Date): string {
  if (!dueDate) return "";
  const parsed = new Date(dueDate);
  if (Number.isNaN(parsed.getTime())) return "";

  const hasTime = dueDate.includes("T");
  const time = hasTime
    ? parsed.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : "";
  const dayDiff = Math.round(
    (startOfToday(parsed).getTime() - today.getTime()) / 86400000
  );

  if (dayDiff === 0) return time ? `Aujourd'hui · ${time}` : "Aujourd'hui";
  if (dayDiff === 1) return time ? `Demain · ${time}` : "Demain";
  if (dayDiff === -1) return time ? `Hier · ${time}` : "Hier";

  const date = parsed.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    ...(Math.abs(dayDiff) > 300 ? { year: "numeric" } : {}),
  });
  if (dayDiff < 0) return time ? `Retard · ${date} · ${time}` : `Retard · ${date}`;
  return time ? `${date} · ${time}` : date;
}

export const WorkspaceNotificationsButton: React.FC<
  WorkspaceNotificationsButtonProps
> = ({
  isLight,
  accentHex,
  themePresetId,
  kanbanCards,
  calendarData,
  dueFlashcardsCount,
  onSelectNav,
  isRail = false,
}) => {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => loadReadIds());
  const containerRef = useRef<HTMLDivElement>(null);
  const [anchorPos, setAnchorPos] = useState<{ top: number; left: number }>({
    top: 56,
    left: 16,
  });

  const pomodoro = useSyncExternalStore(
    subscribePomodoroStore,
    getPomodoroStoreSnapshot,
    getPomodoroStoreSnapshot
  );

  const notifications = useMemo<WorkspaceNotificationItem[]>(() => {
    const list: WorkspaceNotificationItem[] = [];
    const today = startOfToday();
    const todayKey = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;

    const isTimerRunning = pomodoro.endsAt !== null;
    if (isTimerRunning) {
      const remMins = Math.max(
        1,
        Math.ceil(getPomodoroRemainingSeconds(pomodoro, Date.now()) / 60)
      );
      list.push({
        id: `focus-running-${pomodoro.mode}-${pomodoro.endsAt}`,
        category: "focus",
        appLabel: "Focus",
        timeLabel: "maintenant",
        title:
          pomodoro.mode === "focus"
            ? "Concentration en cours"
            : "Pause en cours",
        subtitle: `${remMins} min restantes${pomodoro.task ? ` · ${pomodoro.task}` : ""}`,
        targetNav: "schedule",
        hue: ["#ff6a2b", "#8a2a0c"],
        iconPath: ICONS.focus,
        action: () => setPomodoroConcentrationOpen(true),
      });
    }

    for (const dayEntry of calendarData) {
      const entryDate = startOfToday(new Date(dayEntry.day));
      if (entryDate.getTime() === today.getTime()) {
        for (const ev of dayEntry.events.slice(0, 3)) {
          list.push({
            id: `schedule-${todayKey}-${ev.id}`,
            category: "schedule",
            appLabel: "Agenda",
            timeLabel: ev.time || "Aujourd'hui",
            title: ev.name,
            subtitle: `Aujourd'hui · ${ev.time}`,
            targetNav: "schedule",
            hue: ["#4f78ff", "#1a2478"],
            iconPath: ICONS.schedule,
          });
        }
      }
    }

    const urgentTasks = kanbanCards
      .filter((c) => c.columnId !== "done")
      .sort((a, b) => {
        const w = { high: 3, medium: 2, low: 1 };
        return (w[b.priority] ?? 0) - (w[a.priority] ?? 0);
      })
      .slice(0, 4);

    for (const card of urgentTasks) {
      if (card.priority === "high" || card.dueDate) {
        const high = card.priority === "high";
        const due = formatDueLabel(card.dueDate, today);
        list.push({
          id: `task-${card.id}-${card.priority}`,
          category: "task",
          appLabel: "Tâches",
          timeLabel: due || "À faire",
          title: card.title,
          subtitle: `${high ? "Priorité haute" : "Tâche active"}${
            due ? ` · ${due}` : ""
          }`,
          targetNav: "tasks",
          hue: high ? ["#ff4f9a", "#7a1645"] : ["#9b6bff", "#3b1d8f"],
          iconPath: ICONS.task,
        });
      }
    }

    if (dueFlashcardsCount > 0) {
      list.push({
        id: `flashcards-due-${todayKey}-${dueFlashcardsCount}`,
        category: "flashcards",
        appLabel: "Flashcards",
        timeLabel: "Aujourd'hui",
        title: `${dueFlashcardsCount} flashcard${dueFlashcardsCount > 1 ? "s" : ""} à réviser`,
        subtitle: "Révision espacée prête dans Apprentissage",
        targetNav: "flashcards",
        hue: ["#2fd6a0", "#0d5c4a"],
        iconPath: ICONS.flashcards,
      });
    }

    return list;
  }, [calendarData, dueFlashcardsCount, kanbanCards, pomodoro]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !readIds.has(item.id)).length,
    [notifications, readIds]
  );

  // Position bubble directly underneath the bell icon, clamped inside viewport
  useLayoutEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const popWidth = Math.min(344, window.innerWidth - 24);
      const preferredLeft = rect.left;
      const clampedLeft = Math.max(
        12,
        Math.min(window.innerWidth - popWidth - 12, preferredLeft)
      );
      const top = Math.min(window.innerHeight - 160, rect.bottom + 10);
      setAnchorPos({ top, left: clampedLeft });
    };
    updatePos();
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    return () => {
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("xelup-notif-open-change", { detail: { open } })
      );
    }
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("xelup-notif-open-change", { detail: { open: false } })
        );
      }
    };
  }, []);

  const markAsRead = (id: string) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveReadIds(next);
      return next;
    });
  };

  const markAllRead = () => {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const n of notifications) next.add(n.id);
      saveReadIds(next);
      return next;
    });
  };

  const restoreUnreadForCurrent = () => {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const n of notifications) next.delete(n.id);
      saveReadIds(next);
      return next;
    });
  };

  const vortexItems = useMemo<VortexNotificationItem[]>(
    () =>
      notifications
        .filter((item) => !readIds.has(item.id))
        .map((item) => ({
          id: item.id,
          app: item.appLabel,
          time: item.timeLabel,
          title: item.title,
          body: item.subtitle,
          hue: item.hue,
          icon: item.iconPath,
          unread: true,
          onClick: () => {
            markAsRead(item.id);
            setOpen(false);
            if (item.action) {
              item.action();
            } else {
              onSelectNav(item.targetNav);
            }
          },
        })),
    [notifications, onSelectNav, readIds]
  );

  return (
    <div ref={containerRef} className="relative">
      <NotificationBell
        count={unreadCount}
        size="sm"
        variant={isRail ? "dot" : "badge"}
        icon={unreadCount > 0 ? "bell-ring" : "bell"}
        onClick={() => setOpen((prev) => !prev)}
        ariaLabel="Ouvrir les notifications"
        className={
          isLight
            ? "bg-black/[0.05] text-[#12141a]/80 hover:bg-black/[0.1] hover:text-[#12141a] focus-visible:ring-black/25"
            : "bg-white/[0.08] text-[#fbfaf8]/80 hover:bg-white/[0.14] hover:text-white focus-visible:ring-white/30"
        }
      />

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <>
                {/* Subtle blurred backdrop behind the bubble */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => setOpen(false)}
                  className={`fixed inset-0 z-[219] backdrop-blur-[6px] ${
                    isLight ? "bg-black/15" : "bg-black/45"
                  }`}
                />
                {/* Compact bubble anchored right below the bell icon */}
                <motion.div
                  data-notif-popover="true"
                  initial={{ opacity: 0, scale: 0.94, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -6 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    top: anchorPos.top,
                    left: anchorPos.left,
                    transformOrigin: "top left",
                  }}
                  className="fixed z-[220]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <VortexNotificationsPanel
                    open={open}
                    items={vortexItems}
                    isLight={isLight}
                    themePresetId={themePresetId}
                    accentHex={accentHex}
                    onMarkAllRead={markAllRead}
                    onRestoreList={restoreUnreadForCurrent}
                    onClose={() => setOpen(false)}
                  />
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default WorkspaceNotificationsButton;
