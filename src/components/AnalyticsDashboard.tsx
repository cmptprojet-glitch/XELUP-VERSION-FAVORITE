"use client";

import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  Download,
  Layers,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { ExpandingSearch, type ExpandingSearchItem } from "./ui/expanding-search";
import { ExpandOnHoverButton } from "./ui/ExpandOnHoverButton";
import { type SidebarNavId } from "./SafelightSidebar";
import { type CalendarData } from "../lib/calendarData.ts";
import { type KanbanCard } from "./ui/kanban-board";
import { type ChatSession } from "../types/chat";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  WEEKDAY_LABELS,
  computeStudyAnalytics,
  getRubricBarData,
  getRubricDonutData,
  getRubricRows,
  type AnalyticsRangeId,
  type AnalyticsRowItem,
  type AnalyticsRubricId,
  type SplinePoint,
} from "../lib/studyAnalytics";
import {
  AutomationPipelineCards,
  CALM,
  CollapsiblePane,
  Count,
  DetailSheet,
  DualSplineAreaChart,
  HorizontalRankedBars,
  KanbanPipelineFlow,
  Land,
  LensBarChart,
  MasteryStars,
  MiniRing,
  Odometer,
  PillTabs,
  RiseTitle,
  Segmented,
  SplitDonut,
  StatDividerStrip,
  UptimeStripMatrix,
  numFmt,
  type StatStripItem,
} from "./analytics/AnalyticsPrimitives";
import { DocumentDownloadModal } from "./DocumentDownloadModal";
import { type FormatFileProps } from "./ui/file-card-collections";
import {
  inferSmartFormatsForDocument,
  type ExportableDocument,
} from "../lib/documentExport";

export interface AnalyticsDashboardProps {
  kanbanCards: KanbanCard[];
  calendarData: CalendarData[];
  sessions: ChatSession[];
  modelNames: Record<string, string>;
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgressPercent: number;
  themePalette: SidebarThemePalette;
  themeMode?: ColorThemeMode;
  onNavigate: (nav: SidebarNavId) => void;
}

const RUBRIC_TABS: Array<{ id: AnalyticsRubricId; label: string }> = [
  { id: "global", label: "Vue globale" },
  { id: "subjects", label: "Matières & Cours" },
  { id: "tasks", label: "Tâches & Chrono" },
  { id: "schedule", label: "Emploi du temps" },
  { id: "flashcards", label: "Apprentissage" },
  { id: "chat", label: "Chat IA" },
];

const RUBRIC_TITLES: Record<AnalyticsRubricId, string> = {
  global: "Progrès · Vue globale",
  subjects: "Progrès · Matières & Cours",
  tasks: "Progrès · Tâches & Chrono",
  schedule: "Progrès · Emploi du temps",
  flashcards: "Progrès · Espace d'apprentissage",
  chat: "Progrès · Chat IA",
};

const RANGE_OPTIONS: Array<{ id: AnalyticsRangeId; label: string }> = [
  { id: "7d", label: "7 jours" },
  { id: "30d", label: "30 jours" },
  { id: "all", label: "Tout" },
];

const STATUS_DOT_COLOR: Record<AnalyticsRowItem["statusTone"], string> = {
  up: "var(--an-up)",
  warn: "var(--an-warn)",
  primary: "var(--an-primary)",
  sea: "var(--an-sea)",
  muted: "var(--an-faint)",
  down: "var(--an-down)",
};

function contrastOnHex(hex: string): string {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length !== 6) return "#0b0b0e";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.36 ? "#09090b" : "#fbfaf8";
}

const ANALYTICS_STYLE = `
.an-scope{
  --an-bg:#000000;
  --an-glass:rgba(16,16,20,0.88);
  --an-glass-2:rgba(255,255,255,0.045);
  --an-glass-3:rgba(255,255,255,0.12);
  --an-rim:rgba(255,255,255,0.09);
  --an-float:#111115;
  --an-surface:#0e0e11;
  --an-well:rgba(255,255,255,0.055);
  --an-line:rgba(255,255,255,0.08);
  --an-line-2:rgba(255,255,255,0.15);
  --an-text:#fbfaf8;
  --an-muted:rgba(236,236,238,0.68);
  --an-faint:rgba(236,236,238,0.48);
  --an-shadow:0 1px 0 rgba(255,255,255,0.04) inset,0 20px 42px -28px rgba(0,0,0,0.85);
  --an-shadow-pop:0 28px 70px rgba(0,0,0,0.88),0 0 0 1px rgba(255,255,255,0.09);
  --an-up:#34d399;
  --an-up-soft:rgba(52,211,153,0.14);
  --an-down:#ef4444;
  --an-down-soft:rgba(239,68,68,0.16);
  --an-warn:#fbbf24;
  --an-sea:#38bdf8;
  font-variant-numeric:tabular-nums;
}
:root:not(.dark) .an-scope{
  --an-bg:#f6f7fb;
  --an-glass:rgba(255,255,255,0.92);
  --an-glass-2:rgba(15,23,42,0.04);
  --an-glass-3:rgba(15,23,42,0.09);
  --an-rim:rgba(15,23,42,0.09);
  --an-float:#ffffff;
  --an-surface:#ffffff;
  --an-well:rgba(15,23,42,0.055);
  --an-line:rgba(15,23,42,0.09);
  --an-line-2:rgba(15,23,42,0.15);
  --an-text:#0f172a;
  --an-muted:rgba(15,23,42,0.7);
  --an-faint:rgba(15,23,42,0.5);
  --an-shadow:0 1px 0 rgba(255,255,255,0.8) inset,0 14px 32px -20px rgba(15,23,42,0.14);
  --an-shadow-pop:0 24px 60px rgba(15,23,42,0.16),0 0 0 1px rgba(15,23,42,0.09);
}
:root:not(.dark) .an-scope .text-\[\#fbfaf8\],
:root:not(.dark) .an-scope .text-\[\#ececee\],
:root:not(.dark) .an-scope .text-white{
  color:var(--an-text);
}
:root:not(.dark) .an-scope .an-tip{
  background:#ffffff;
  color:#0f172a;
  box-shadow:0 16px 40px rgba(15,23,42,0.15),inset 0 0 0 1px rgba(15,23,42,0.1);
}
.an-muted{color:var(--an-muted)}
.an-faint{color:var(--an-faint)}
.an-well{background:var(--an-well)}
.an-pane{
  position:relative;
  min-width:0;
  border-radius:20px;
  background:var(--an-glass);
  box-shadow:inset 0 0 0 1px var(--an-rim),var(--an-shadow);
}
.an-float{
  background:var(--an-float);
  box-shadow:var(--an-shadow-pop);
}
.an-ocean{
  border-radius:20px;
  background:var(--an-ocean-bg);
  box-shadow:inset 0 0 0 1px var(--an-ocean-rim),var(--an-shadow);
}
.an-hatch{
  background:repeating-linear-gradient(-45deg,var(--an-hatch) 0 2px,transparent 2px 7px),var(--an-hatch-bg);
}
.an-hatch-fc{
  border:1.5px dashed color-mix(in srgb,var(--an-primary) 45%,transparent);
  background:repeating-linear-gradient(-45deg,color-mix(in srgb,var(--an-hatch) 55%,transparent) 0 2px,transparent 2px 7px);
}
.an-lens{
  background:linear-gradient(180deg,var(--an-primary-2),var(--an-primary) 45%,var(--an-primary-deep));
  box-shadow:inset 0 1px 0 rgba(255,255,255,0.35);
}
.an-lens.is-fc{
  background:repeating-linear-gradient(-45deg,rgba(255,255,255,0.22) 0 2px,transparent 2px 7px),linear-gradient(180deg,var(--an-primary-2),var(--an-primary));
}
.an-tip{
  background:#16161b;
  box-shadow:0 16px 40px rgba(0,0,0,0.82),inset 0 0 0 1px rgba(255,255,255,0.14);
}
.an-mesh i{
  position:absolute;
  border-radius:50%;
  filter:blur(75px);
  opacity:0.2;
}
.an-mesh i:nth-child(1){
  width:460px;height:460px;left:-120px;top:-180px;
  background:radial-gradient(closest-side,var(--an-primary),transparent);
  animation:an-drift-a 24s ease-in-out infinite alternate;
}
.an-mesh i:nth-child(2){
  width:520px;height:520px;right:-160px;bottom:-220px;
  background:radial-gradient(closest-side,var(--an-primary-2),transparent);
  animation:an-drift-b 30s ease-in-out infinite alternate;
}
@keyframes an-drift-a{to{transform:translate3d(48px,36px,0) scale(1.06)}}
@keyframes an-drift-b{to{transform:translate3d(-44px,-32px,0) scale(1.08)}}
.an-ping::after{
  content:'';
  position:absolute;
  inset:-4px;
  border-radius:50%;
  border:1.5px solid currentColor;
  opacity:0;
  animation:an-ping 2.2s cubic-bezier(.2,.6,.3,1) infinite;
}
@keyframes an-ping{0%{transform:scale(.4);opacity:.9}80%,100%{transform:scale(1.5);opacity:0}}
@media (prefers-reduced-motion:reduce){
  .an-mesh i,.an-ping::after{animation:none}
}
`;

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  kanbanCards,
  calendarData,
  sessions,
  modelNames,
  xp,
  level,
  xpIntoLevel,
  xpForNextLevel,
  xpProgressPercent,
  themePalette,
  themeMode = "dark",
  onNavigate,
}) => {
  const [rubric, setRubric] = useState<AnalyticsRubricId>("global");
  const [range, setRange] = useState<AnalyticsRangeId>("7d");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRow, setSelectedRow] = useState<AnalyticsRowItem | null>(null);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [syncTick, setSyncTick] = useState(0);
  const dashboardCaptureRef = useRef<HTMLDivElement>(null);
  const [exportTarget, setExportTarget] = useState<{
    doc: ExportableDocument;
    formats: FormatFileProps[];
  } | null>(null);

  useEffect(() => {
    const bump = () => setSyncTick((t) => t + 1);
    const events = [
      "xelup-flashcards-updated",
      "xelup-learning-updated",
      "xelup-subjects-updated",
      "xelup-annals-updated",
      "storage",
      "focus",
    ];
    for (const ev of events) window.addEventListener(ev, bump);
    return () => {
      for (const ev of events) window.removeEventListener(ev, bump);
    };
  }, []);

  const isLight = themeMode === "light";
  const isMonochrome = themePalette.id === "monochrome";
  const edgeCss = themePalette.edgeRgb.replace(/ /g, ",");
  const hotCss = themePalette.hotRgb.replace(/ /g, ",");
  const deepCss = themePalette.deepRgb.replace(/ /g, ",");

  const dynamicThemeVars = useMemo(() => {
    const primary = themePalette.hex;
    const primary2 = `rgb(${hotCss})`;
    const primaryDeep = `rgb(${deepCss})`;
    const pillOn = contrastOnHex(primary);

    const primaryText = isLight
      ? isMonochrome
        ? "#0f172a"
        : `color-mix(in srgb, ${primary} 76%, #0f172a)`
      : primary2;

    return {
      "--an-primary": primary,
      "--an-primary-2": primary2,
      "--an-primary-text": primaryText,
      "--an-primary-deep": primaryDeep,
      "--an-primary-soft": `rgba(${edgeCss}, ${isLight ? 0.14 : 0.16})`,
      "--an-gauge-text": isLight ? "#0f172a" : "#fbfaf8",
      "--an-gauge-warn": isLight ? "#c2410c" : "#fed7aa",
      "--an-gauge-crit": isLight ? "#b91c1c" : "#fca5a5",
      "--an-pill": primary,
      "--an-on-pill": pillOn,
      "--an-ocean-bg": isLight
        ? isMonochrome
          ? "linear-gradient(150deg, rgba(15,23,42,0.04), #ffffff)"
          : `radial-gradient(120% 110% at 100% 0%, rgba(${edgeCss}, 0.14), transparent 60%), linear-gradient(155deg, rgba(${edgeCss}, 0.08), #ffffff)`
        : isMonochrome
          ? "linear-gradient(150deg, rgba(255,255,255,0.09), rgba(14,14,17,0.96))"
          : `radial-gradient(120% 110% at 100% 0%, rgba(${edgeCss}, 0.2), transparent 60%), linear-gradient(155deg, rgba(${deepCss}, 0.24), rgba(14,14,17,0.96))`,
      "--an-ocean-rim": isLight
        ? isMonochrome
          ? "rgba(15,23,42,0.12)"
          : `rgba(${edgeCss}, 0.25)`
        : isMonochrome
          ? "rgba(255,255,255,0.16)"
          : `rgba(${edgeCss}, 0.28)`,
      "--an-c1": primary,
      "--an-c2": isMonochrome ? (isLight ? "#52525b" : "#a1a1aa") : isLight ? "#059669" : "#34d399",
      "--an-c3": isMonochrome ? (isLight ? "#71717a" : "#d4d4d8") : isLight ? "#0284c7" : "#38bdf8",
      "--an-c4": isMonochrome ? (isLight ? "#3f3f46" : "#71717a") : isLight ? "#d97706" : "#fbbf24",
      "--an-c5": isMonochrome ? (isLight ? "#a1a1aa" : "#52525b") : isLight ? "#7c3aed" : "#a78bfa",
      "--an-hatch": isMonochrome
        ? "rgba(148,163,184,0.22)"
        : `rgba(${edgeCss}, 0.26)`,
      "--an-hatch-bg": isMonochrome
        ? "rgba(148,163,184,0.06)"
        : `rgba(${edgeCss}, 0.06)`,
      "--an-heat-0": isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.05)",
      "--an-heat-1": isMonochrome
        ? "rgba(148,163,184,0.25)"
        : `rgba(${edgeCss}, 0.22)`,
      "--an-heat-2": isMonochrome
        ? "rgba(148,163,184,0.44)"
        : `rgba(${edgeCss}, 0.44)`,
      "--an-heat-3": isMonochrome
        ? "rgba(148,163,184,0.68)"
        : `rgba(${edgeCss}, 0.72)`,
      "--an-heat-4": primary,
    } as CSSProperties;
  }, [themePalette, isLight, isMonochrome, edgeCss, hotCss, deepCss]);

  const snap = useMemo(() => {
    void syncTick;
    return computeStudyAnalytics({
      kanbanCards,
      calendarData,
      sessions,
      xp,
      level,
      xpProgressPercent,
      modelNames,
      range,
    });
  }, [
    kanbanCards,
    calendarData,
    sessions,
    xp,
    level,
    xpProgressPercent,
    modelNames,
    range,
    syncTick,
  ]);

  const barData = useMemo(
    () => getRubricBarData(snap, rubric),
    [snap, rubric]
  );
  const donutData = useMemo(
    () => getRubricDonutData(snap, rubric),
    [snap, rubric]
  );
  const rows = useMemo(
    () => getRubricRows(snap, rubric, kanbanCards, sessions, modelNames),
    [snap, rubric, kanbanCards, sessions, modelNames]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.statusLabel.toLowerCase().includes(q)
    );
  }, [rows, searchQuery]);

  const rowSearchItems = useMemo<ExpandingSearchItem[]>(
    () =>
      rows.map((r) => ({
        id: r.id,
        label: r.title,
        description: r.subtitle,
        group: r.category,
        badge: r.statusLabel,
      })),
    [rows]
  );

  // Derived Spline curves for Schedule & Chat rubrics
  const scheduleSplinePoints = useMemo<SplinePoint[]>(() => {
    const counts = snap.schedule.slotsByDayOfWeek;
    const avg = counts.reduce((a, b) => a + b, 0) / 7;
    return WEEKDAY_LABELS.map((lbl, i) => ({
      label: lbl,
      shortLabel: lbl,
      primary: counts[i] ?? 0,
      baseline: Number(avg.toFixed(1)),
      meta: `${counts[i] ?? 0} créneau(x) · moy. ${avg.toFixed(1)}`,
    }));
  }, [snap.schedule.slotsByDayOfWeek]);

  const chatSplinePoints = useMemo<SplinePoint[]>(() => {
    const todayJs = new Date().getDay();
    return snap.chat.userMessagesLast7Days.map((userCount, idx) => {
      const offset = 6 - idx;
      const dIdx = (todayJs - offset + 7) % 7;
      const lbl = WEEKDAY_LABELS[(dIdx + 6) % 7];
      const aiCount = snap.chat.assistantMessagesLast7Days[idx] ?? 0;
      return {
        label: idx === 6 ? `${lbl} (Auj.)` : lbl,
        shortLabel: lbl,
        primary: userCount,
        baseline: aiCount,
        meta: `${userCount} question(s) · ${aiCount} réponse(s) IA`,
      };
    });
  }, [snap.chat.userMessagesLast7Days, snap.chat.assistantMessagesLast7Days]);

  const study7DayBars = useMemo(() => {
    const mins = snap.pomodoro.weekMinutes;
    const todayJs = new Date().getDay();
    return mins.map((value, idx) => {
      const offset = mins.length - 1 - idx;
      const dIdx = (todayJs - offset + 7) % 7;
      const lbl = WEEKDAY_LABELS[(dIdx + 6) % 7];
      return {
        label: idx === mins.length - 1 ? `${lbl} (Auj.)` : lbl,
        shortLabel: lbl,
        value,
        meta: `${value} min de focus`,
      };
    });
  }, [snap.pomodoro.weekMinutes]);

  const study7DayAvg = useMemo(() => {
    const mins = snap.pomodoro.weekMinutes;
    if (mins.length === 0) return 0;
    return Math.round(mins.reduce((a, b) => a + b, 0) / mins.length);
  }, [snap.pomodoro.weekMinutes]);

  const simpleSubjectBars = useMemo(() => {
    const minutesKnown = snap.subjects.items.some((s) =>
      kanbanCards.some(
        (c) => c.focusedMinutes && c.tag?.trim().toLowerCase() === s.name.trim().toLowerCase()
      )
    );
    const items = snap.subjects.items.map((s) => {
      const doneMinutes = kanbanCards
        .filter(
          (c) =>
            c.tag &&
            c.tag.trim().toLowerCase() === s.name.trim().toLowerCase()
        )
        .reduce((acc, c) => acc + (c.focusedMinutes ?? 0), 0);
      const resourceCount =
        s.coursesCount + s.exercisesCount + s.fichesCount + s.quizzesCount;
      // Jamais des minutes et des documents sur la même échelle.
      const score = minutesKnown ? doneMinutes : resourceCount;
      return {
        label: s.name,
        rawValue: score,
        valueLabel:
          minutesKnown
            ? `${doneMinutes} min`
            : `${resourceCount} ressource${resourceCount > 1 ? "s" : ""}`,
        colorHex: s.colorHex,
      };
    });
    const maxVal = Math.max(1, ...items.map((i) => i.rawValue));
    return items
      .sort((a, b) => b.rawValue - a.rawValue)
      .map((i) => ({
        label: i.label,
        value: i.rawValue,
        max: maxVal,
        valueLabel: i.valueLabel,
        colorHex: i.colorHex,
      }));
  }, [snap.subjects.items, kanbanCards]);

  // Simple, instantly readable KPI cards for the Global 7-day view
  const globalStripItems = useMemo<StatStripItem[]>(
    () => [
      {
        label: "Temps d'étude (7j)",
        value: snap.pomodoro.weekTotalMinutes,
        format: (n) => `${Math.round(n)} min`,
        subText: `Moy. ${study7DayAvg} min / jour`,
        onClick: () => onNavigate("tasks"),
      },
      {
        label: "Sessions focus",
        value: snap.pomodoro.todayRounds,
        format: numFmt,
        subText: "aujourd'hui",
        onClick: () => onNavigate("tasks"),
      },
      {
        label: "Cartes révisées",
        value: snap.flashcards.weekReviews.reduce((a, b) => a + b, 0),
        format: numFmt,
        subText: `${snap.flashcards.dueCount} à revoir`,
        onClick: () => onNavigate("flashcards"),
      },
      {
        label: "Tâches terminées",
        value: snap.tasks.done,
        format: (n) => `${Math.round(n)}/${snap.tasks.total}`,
        subText:
          snap.learning.bestQuizAvgPercent !== null
            ? `Quiz moy. ${snap.learning.bestQuizAvgPercent}%`
            : `${snap.tasks.backlog + snap.tasks.review} à faire`,
        progressRatio: snap.tasks.completionRate,
        onClick: () => onNavigate("tasks"),
      },
    ],
    [snap, study7DayAvg, onNavigate]
  );

  const subjectsStripItems = useMemo<StatStripItem[]>(
    () => [
      {
        label: "Couverture moyenne",
        value: snap.subjects.averageCoverage,
        format: (n) => `${Math.round(n)}%`,
        subText: snap.subjects.averageCoverage <= 25 ? "Sous le seuil" : snap.subjects.averageCoverage < 50 ? "À consolider" : "Équilibrée",
        progressRatio: snap.subjects.averageCoverage / 100,
        onClick: () => onNavigate("subjects"),
      },
      {
        label: "Matières actives",
        value: snap.subjects.totalSubjects,
        format: numFmt,
        subText: `${snap.subjects.domainCounts.length} domaine${snap.subjects.domainCounts.length > 1 ? "s" : ""}`,
        onClick: () => onNavigate("subjects"),
      },
      {
        label: "Chapitres classés",
        value: snap.subjects.totalChapters,
        format: numFmt,
        subText: "structurés par matière",
        onClick: () => onNavigate("subjects"),
      },
      {
        label: "Cours & Exercices",
        value: snap.subjects.totalCourses + snap.subjects.totalExercises,
        format: numFmt,
        subText: `${snap.subjects.totalCourses} cours · ${snap.subjects.totalExercises} exercice(s)`,
        onClick: () => onNavigate("subjects"),
      },
    ],
    [snap.subjects, onNavigate]
  );

  const tasksStripItems = useMemo<StatStripItem[]>(
    () => [
      {
        label: "Tâches totales",
        value: snap.tasks.total,
        format: numFmt,
        subText: `${snap.tasks.backlog} à faire · ${snap.tasks.progress} en cours`,
        onClick: () => onNavigate("tasks"),
      },
      {
        label: "Tâches terminées",
        value: snap.tasks.done,
        format: numFmt,
        subText: `${Math.round(snap.tasks.completionRate * 100)}% complétées`,
        deltaValue: snap.tasks.taskDeltaPoints,
        deltaSuffix: " pts",
        progressRatio: snap.tasks.completionRate,
        onClick: () => onNavigate("tasks"),
      },
      {
        label: "Focus Pomodoro (7j)",
        value: snap.pomodoro.weekTotalMinutes,
        format: (n) => `${Math.round(n)}m`,
        subText: `objectif ${snap.pomodoro.dailyGoal}m/j`,
        deltaValue: snap.pomodoro.focusTrendDelta,
        deltaSuffix: "%",
        progressRatio: Math.min(
          1,
          snap.pomodoro.weekTotalMinutes / (snap.pomodoro.dailyGoal * 7)
        ),
        onClick: () => onNavigate("tasks"),
      },
      {
        label: "Cycles aujourd'hui",
        value: snap.pomodoro.todayRounds,
        format: numFmt,
        subText: snap.pomodoro.activeTask || "Chronomètre prêt",
        onClick: () => onNavigate("tasks"),
      },
    ],
    [snap.tasks, snap.pomodoro, onNavigate]
  );

  const scheduleStripItems = useMemo<StatStripItem[]>(
    () => [
      {
        label: "Créneaux totaux",
        value: snap.schedule.totalSlots,
        format: numFmt,
        subText: "dans ton agenda",
        onClick: () => onNavigate("schedule"),
      },
      {
        label: "Prévu aujourd'hui",
        value: snap.schedule.todaySlots,
        format: numFmt,
        subText: "session(s) du jour",
        onClick: () => onNavigate("schedule"),
      },
      {
        label: "Séances à venir",
        value: snap.schedule.upcomingSlots,
        format: numFmt,
        subText: `${snap.schedule.pastSlots} passée(s)`,
        onClick: () => onNavigate("schedule"),
      },
      {
        label: "Focus hebdo",
        value: snap.pomodoro.weekTotalMinutes,
        format: (n) => `${Math.round(n)}m`,
        subText: "synchronisé au chrono",
        onClick: () => onNavigate("tasks"),
      },
    ],
    [snap.schedule, snap.pomodoro.weekTotalMinutes, onNavigate]
  );

  const chatStripItems = useMemo<StatStripItem[]>(
    () => [
      {
        label: "Conversations",
        value: snap.chat.totalSessions,
        format: numFmt,
        subText: `${snap.chat.activeSessions} active(s) · ${snap.chat.archivedSessions} arch.`,
        onClick: () => onNavigate("chat"),
      },
      {
        label: "Questions posées",
        value: snap.chat.userMessages,
        format: numFmt,
        subText: `${snap.chat.assistantMessages} réponse(s) IA`,
        onClick: () => onNavigate("chat"),
      },
      {
        label: "Pièces jointes",
        value: snap.chat.attachmentsCount,
        format: numFmt,
        subText: "documents et captures",
        onClick: () => onNavigate("chat"),
      },
      {
        label: "Automatisations",
        value: snap.chat.actionsTriggeredCount,
        format: numFmt,
        subText: "actions sur l'espace",
        onClick: () => onNavigate("chat"),
      },
    ],
    [snap.chat, onNavigate]
  );

  const flashcardWeeklySegments = useMemo(() => {
    const todayJs = new Date().getDay();
    return snap.flashcards.weekReviews.map((count, idx) => {
      const offset = snap.flashcards.weekReviews.length - 1 - idx;
      const dIdx = (todayJs - offset + 7) % 7;
      const lbl = WEEKDAY_LABELS[(dIdx + 6) % 7];
      return {
        label: idx === snap.flashcards.weekReviews.length - 1 ? `${lbl} (Auj.)` : lbl,
        ratio: Math.min(1, count / 15),
        minutes: count,
      };
    });
  }, [snap.flashcards.weekReviews]);

  const renderCollapsibleTable = (
    title: string,
    subtitle: string,
    defaultOpen = false
  ) => (
    <CollapsiblePane
      title={title}
      subtitle={subtitle}
      badge={filteredRows.length}
      defaultOpen={defaultOpen}
      className="col-span-12"
      headerRight={
        <ExpandingSearch
          items={rowSearchItems}
          value={searchQuery}
          onValueChange={setSearchQuery}
          onSelect={(item) => {
            const match = rows.find((r) => r.id === item.id);
            if (match) setSelectedRow(match);
          }}
          placeholder="Filtrer les éléments…"
          emptyText="Aucun élément correspondant"
          triggerLabel="Filtrer"
          collapsedWidth={102}
          expandedWidth={310}
          anchor="end"
          themeMode={themeMode}
          accentRgb={edgeCss}
          ariaLabel="Rechercher dans le tableau"
        />
      }
    >
      {filteredRows.length > 0 ? (
        <div className="no-scrollbar overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="an-muted bg-[var(--an-glass-2)] text-left text-[11.5px]">
                <th
                  scope="col"
                  className="border-b border-[var(--an-line)] py-2.5 pr-3 pl-5 font-semibold"
                >
                  Élément
                </th>
                <th
                  scope="col"
                  className="hidden border-b border-[var(--an-line)] px-3 py-2.5 font-semibold sm:table-cell"
                >
                  Catégorie
                </th>
                <th
                  scope="col"
                  className="border-b border-[var(--an-line)] px-3 py-2.5 font-semibold"
                >
                  Statut
                </th>
                <th
                  scope="col"
                  className="hidden border-b border-[var(--an-line)] px-3 py-2.5 font-semibold md:table-cell"
                >
                  Progression
                </th>
                <th
                  scope="col"
                  className="border-b border-[var(--an-line)] py-2.5 pr-5 pl-3 text-right font-semibold"
                >
                  Mesure
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, idx) => {
                const pct = Math.round(row.progressRatio * 100);
                const barFill =
                  pct <= 25 && row.progressRatio > 0
                    ? "#ef4444"
                    : pct < 50 && row.progressRatio > 0
                      ? "#f97316"
                      : "var(--an-primary)";

                return (
                  <motion.tr
                    key={row.id}
                    tabIndex={0}
                    onClick={() => setSelectedRow(row)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedRow(row);
                      }
                    }}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.3,
                      ease: CALM,
                      delay: Math.min(idx, 8) * 0.025,
                    }}
                    className="cursor-pointer border-b border-[var(--an-line)] transition-colors last:border-b-0 hover:bg-[var(--an-glass-2)] focus-visible:outline-offset-[-2px]"
                  >
                    <td className="py-2.5 pr-3 pl-5">
                      <div className="font-semibold text-[var(--an-text)]">
                        {row.title}
                      </div>
                      <div className="an-faint mt-0.5 max-w-[440px] truncate text-[12px]">
                        {row.subtitle}
                      </div>
                    </td>
                    <td className="an-muted hidden whitespace-nowrap px-3 py-2.5 sm:table-cell">
                      {row.category}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--an-text)]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor: STATUS_DOT_COLOR[row.statusTone],
                          }}
                          aria-hidden="true"
                        />
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="hidden w-[160px] px-3 py-2.5 md:table-cell">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--an-well)]">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: barFill,
                            }}
                          />
                        </div>
                        <span className="an-faint w-8 text-right font-mono text-[11px] tabular-nums">
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-5 pl-3 text-right font-mono font-semibold text-[var(--an-text)] tabular-nums">
                      {row.metricLabel}
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
          <div
            className="grid h-10 w-10 place-items-center rounded-2xl border border-[var(--an-line)] bg-[var(--an-glass-2)]"
            style={{ color: "var(--an-primary-text)" }}
          >
            {rubric === "flashcards" ? (
              <Layers size={18} aria-hidden="true" />
            ) : rubric === "schedule" ? (
              <CalendarClock size={18} aria-hidden="true" />
            ) : (
              <MessageSquare size={18} aria-hidden="true" />
            )}
          </div>
          <p className="text-[13.5px] font-semibold text-[var(--an-text)]">
            {searchQuery
              ? "Aucun résultat pour cette recherche"
              : "Aucune donnée enregistrée dans cette rubrique"}
          </p>
          <p className="an-faint max-w-md text-[12px]">
            {searchQuery
              ? "Essaie un autre mot-clé ou efface le filtre."
              : "Utilise cette section de l'espace de travail pour alimenter ces statistiques."}
          </p>
        </div>
      )}
    </CollapsiblePane>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="an-scope no-scrollbar relative flex h-full w-full flex-1 flex-col overflow-y-auto bg-[var(--an-bg)] text-[var(--an-text)]"
        style={dynamicThemeVars}
      >
        <style>{ANALYTICS_STYLE}</style>

        {/* Ambient Mesh adapting to Profile Theme Color */}
        <div
          className="an-mesh pointer-events-none fixed inset-0 z-0 overflow-hidden"
          aria-hidden="true"
        >
          <i />
          <i />
        </div>

        <div
          ref={dashboardCaptureRef}
          className="relative z-10 mx-auto flex w-full max-w-[1380px] flex-col gap-4 px-4 pt-16 pb-10 sm:px-7 md:pt-7"
        >
          {/* Header Row: Animated Title + Export + Live XP Odometer */}
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <RiseTitle key={rubric} text={RUBRIC_TITLES[rubric]} />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <ExpandOnHoverButton
                type="button"
                onClick={() => {
                  const exportRows = rows.map((r) => ({
                    Élément: r.title,
                    Sous_titre: r.subtitle,
                    Catégorie: r.category,
                    Statut: r.statusLabel,
                    Progression: `${Math.round(r.progressRatio * 100)}%`,
                    Mesure: r.metricLabel,
                  }));
                  const md = [
                    `# ${RUBRIC_TITLES[rubric]}`,
                    `Période : ${range}`,
                    "",
                    ...rows.map(
                      (r) =>
                        `- **${r.title}** (${r.category}) — ${r.statusLabel} · ${r.metricLabel}`
                    ),
                  ].join("\n");
                  const doc: ExportableDocument = {
                    title: RUBRIC_TITLES[rubric],
                    category: "Rapport Analytics",
                    content: md,
                    markdown: md,
                    rows: exportRows,
                    jsonPayload: {
                      rubric,
                      range,
                      xp,
                      level,
                      studyScore: snap.studyScore,
                      rows,
                    },
                    captureElement: dashboardCaptureRef.current,
                  };
                  setExportTarget({
                    doc,
                    formats: inferSmartFormatsForDocument(doc, "analytics"),
                  });
                }}
                className="h-9 min-w-9 rounded-full border border-[var(--an-line-2)] bg-[var(--an-glass)] px-2.5 text-xs font-semibold text-[var(--an-text)] hover:bg-[var(--an-glass-2)] hover:px-3.5"
                icon={<Download className="size-3.5" style={{ color: themePalette.hex }} />}
                label="Exporter"
              />

              <div
                className="inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold text-[var(--an-text)]"
                style={{
                  borderColor: `rgba(${edgeCss}, 0.28)`,
                  backgroundColor: `rgba(${edgeCss}, 0.1)`,
                }}
                title={`Niveau ${level} · ${xpIntoLevel}/${xpForNextLevel} XP`}
              >
                <span
                  className="an-ping relative h-2 w-2 rounded-full"
                  style={{ backgroundColor: themePalette.hex, color: themePalette.hex }}
                  aria-hidden="true"
                />
                <Odometer value={xp} />
                <span className="an-muted text-xs font-medium">
                  XP · Niv. {level}
                </span>
              </div>
            </div>
          </header>

          {/* Rubrics Navigation + Clean Range Control (No CSV Export) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PillTabs<AnalyticsRubricId>
              items={RUBRIC_TABS}
              value={rubric}
              onSelect={(next) => {
                setRubric(next);
                setSearchQuery("");
              }}
              label="Rubriques d'analytics"
            />

            <Segmented<AnalyticsRangeId>
              small
              tabs
              label="Période d'analyse"
              items={RANGE_OPTIONS}
              value={range}
              onChange={setRange}
            />
          </div>

          {/* Differentiated Rubric Views */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={rubric}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.16 } }}
              transition={{ duration: 0.32, ease: CALM }}
              className="grid grid-cols-12 gap-4"
            >
              {/* 1. VUE GLOBALE (Simplifiée & lisible sur 7 jours) */}
              {rubric === "global" && (
                <>
                  <StatDividerStrip items={globalStripItems} />

                  <Land
                    i={1}
                    className="an-pane col-span-12 p-5"
                    label="Temps d'étude sur 7 jours"
                  >
                    <LensBarChart
                      title="Temps d'étude sur 7 jours"
                      subtitle={`Total : ${snap.pomodoro.weekTotalMinutes} min · Moyenne : ${study7DayAvg} min/jour`}
                      unit="min"
                      bars={study7DayBars}
                      avgValue={study7DayAvg}
                    />
                  </Land>

                  <Land
                    i={2}
                    className="an-pane col-span-12 p-5 lg:col-span-7"
                    label="Temps et ressources par matière"
                  >
                    <HorizontalRankedBars
                      title="Travail par matière"
                      subtitle="Minutes de concentration liées à tes tâches, ou nombre de documents si tu n'as pas encore utilisé le minuteur"
                      items={simpleSubjectBars}
                    />
                  </Land>

                  <Land
                    i={3}
                    className="an-pane col-span-12 p-5 lg:col-span-5"
                    label={donutData.title}
                  >
                    <SplitDonut
                      title={donutData.title}
                      tip={donutData.tip}
                      total={donutData.total}
                      totalLabel={donutData.totalLabel}
                      parts={donutData.parts}
                      isEmpty={donutData.isEmpty}
                    />
                  </Land>

                  <div className="an-pane col-span-12 grid grid-cols-1 divide-y divide-[var(--an-line)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <button
                      type="button"
                      onClick={() => onNavigate("flashcards")}
                      className="cursor-pointer px-5 py-4 text-left transition-colors hover:bg-[var(--an-glass-2)]"
                    >
                      <span className="an-muted text-[12px] font-medium">
                        Quiz — Score moyen
                      </span>
                      <p className="mt-1 text-[24px] font-semibold text-[var(--an-text)] tabular-nums">
                        {snap.learning.bestQuizAvgPercent !== null
                          ? `${snap.learning.bestQuizAvgPercent}%`
                          : "—"}
                      </p>
                      <span className="an-faint text-[11.5px]">
                        {snap.learning.quizzesCount} quiz disponible
                        {snap.learning.quizzesCount > 1 ? "s" : ""}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate("flashcards")}
                      className="cursor-pointer px-5 py-4 text-left transition-colors hover:bg-[var(--an-glass-2)]"
                    >
                      <span className="an-muted text-[12px] font-medium">
                        Flashcards maîtrisées
                      </span>
                      <p className="mt-1 text-[24px] font-semibold text-[var(--an-text)] tabular-nums">
                        {snap.flashcards.masteredCount}/{snap.flashcards.cardsCount}
                      </p>
                      <span className="an-faint text-[11.5px]">
                        {snap.flashcards.reviewedToday} révisée
                        {snap.flashcards.reviewedToday > 1 ? "s" : ""} aujourd&apos;hui
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate("flashcards")}
                      className="cursor-pointer px-5 py-4 text-left transition-colors hover:bg-[var(--an-glass-2)]"
                    >
                      <span className="an-muted text-[12px] font-medium">
                        Fiches de révision
                      </span>
                      <p className="mt-1 text-[24px] font-semibold text-[var(--an-text)] tabular-nums">
                        {snap.learning.fichesCount}
                      </p>
                      <span className="an-faint text-[11.5px]">
                        {snap.flashcards.dueCount} carte
                        {snap.flashcards.dueCount > 1 ? "s" : ""} à revoir
                      </span>
                    </button>
                  </div>
                </>
              )}

              {/* 2. MATIÈRES & COURS (Simple & lisible sans classement composite complexe) */}
              {rubric === "subjects" && (
                <>
                  <StatDividerStrip items={subjectsStripItems} />

                  <Land
                    i={1}
                    className="an-pane col-span-12 p-5"
                    label="Temps et ressources par matière"
                  >
                    <HorizontalRankedBars
                      title="Répartition par matière"
                      subtitle="Basée sur tes minutes de focus et tes ressources de cours"
                      items={simpleSubjectBars}
                    />
                  </Land>

                  <Land
                    i={2}
                    className="an-pane col-span-12 p-5"
                    label={barData.title}
                  >
                    <LensBarChart
                      title={barData.title}
                      subtitle={barData.subtitle}
                      unit={barData.unit}
                      bars={barData.bars}
                      avgValue={barData.avgValue}
                    />
                  </Land>

                  {/* Subject Evolution Cards Grid with expandable chapters */}
                  <section
                    aria-label="Évolution détaillée par matière"
                    className="col-span-12 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3"
                  >
                    {snap.subjects.items.map((item, idx) => {
                      const isExpanded = Boolean(expandedSubjects[item.id]);
                      const isCritical = item.workScore <= 25;
                      const isWarn = item.workScore > 25 && item.workScore < 50;

                      return (
                        <Land
                          key={item.id}
                          i={idx % 6}
                          as="div"
                          className="an-pane flex flex-col justify-between gap-3.5 p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: item.colorHex }}
                                  aria-hidden="true"
                                />
                                <h3 className="truncate text-[14.5px] font-semibold text-[var(--an-text)]">
                                  {item.name}
                                </h3>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                <span className="an-faint text-[11px]">
                                  {item.group}
                                </span>
                                <MasteryStars count={item.masteryStars} />
                              </div>
                            </div>

                            <MiniRing
                              share={item.workScore / 100}
                              size={46}
                              delay={0.12 + idx * 0.04}
                            />
                          </div>

                          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--an-line)] bg-[var(--an-glass-2)] px-3 py-2 text-center">
                            <div>
                              <p className="an-faint text-[10.5px]">Chapitres</p>
                              <p className="mt-0.5 font-mono text-[13.5px] font-semibold text-[var(--an-text)] tabular-nums">
                                {item.chaptersCount}
                              </p>
                            </div>
                            <div className="border-x border-[var(--an-line)]">
                              <p className="an-faint text-[10.5px]">Cours · Exos</p>
                              <p className="mt-0.5 font-mono text-[13.5px] font-semibold text-[var(--an-text)] tabular-nums">
                                {item.coursesCount} · {item.exercisesCount}
                              </p>
                            </div>
                            <div>
                              <p className="an-faint text-[10.5px]">Tâches</p>
                              <p className="mt-0.5 font-mono text-[13.5px] font-semibold text-[var(--an-text)] tabular-nums">
                                {item.doneTasksCount}/{item.tasksCount}
                              </p>
                            </div>
                          </div>

                          {(item.fichesCount > 0 ||
                            item.quizzesCount > 0 ||
                            item.annalsCount > 0) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                              {item.fichesCount > 0 && (
                                <span className="rounded-md border border-[var(--an-line)] bg-[var(--an-glass-2)] px-2 py-0.5 font-medium text-[var(--an-muted)]">
                                  {item.fichesCount} fiche{item.fichesCount > 1 ? "s" : ""}
                                </span>
                              )}
                              {item.quizzesCount > 0 && (
                                <span className="rounded-md border border-[var(--an-line)] bg-[var(--an-glass-2)] px-2 py-0.5 font-medium text-[var(--an-muted)]">
                                  {item.quizzesCount} quiz
                                </span>
                              )}
                              {item.annalsCount > 0 && (
                                <span className="rounded-md border border-[var(--an-line)] bg-[var(--an-glass-2)] px-2 py-0.5 font-medium text-[var(--an-muted)]">
                                  {item.annalsCount} annale{item.annalsCount > 1 ? "s" : ""}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {(isCritical || isWarn) && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                    isCritical
                                      ? "bg-red-500/18 text-red-700 dark:text-red-400"
                                      : "bg-orange-500/18 text-orange-700 dark:text-orange-300"
                                  }`}
                                >
                                  {isCritical ? "À relancer" : "Sous 50 %"}
                                </span>
                              )}
                              {item.highPriorityCount > 0 && (
                                <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10.5px] font-medium text-red-700 dark:text-red-300">
                                  {item.highPriorityCount} urgente(s)
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSubjects((prev) => ({
                                  ...prev,
                                  [item.id]: !prev[item.id],
                                }))
                              }
                              aria-expanded={isExpanded}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--an-line-2)] bg-[var(--an-glass-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--an-muted)] transition-colors hover:bg-[var(--an-well)] hover:text-[var(--an-text)]"
                            >
                              <BookOpen size={11.5} aria-hidden="true" />
                              <span>
                                {isExpanded
                                  ? "Masquer chapitres"
                                  : `Voir chapitres (${item.chaptersCount})`}
                              </span>
                              <ChevronDown
                                size={12}
                                className={`transition-transform duration-200 ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.24, ease: CALM }}
                                className="overflow-hidden border-t border-[var(--an-line)] pt-2.5"
                              >
                                {item.chapters.length > 0 ? (
                                  <ul className="m-0 grid list-none gap-1.5 p-0">
                                    {item.chapters.map((ch) => (
                                      <li
                                        key={ch.id}
                                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--an-glass-2)] px-2.5 py-1.5 text-[11.5px]"
                                      >
                                        <span className="min-w-0 truncate text-[var(--an-text)]">
                                          <strong className="an-faint font-mono">
                                            Ch.{ch.number}
                                          </strong>{" "}
                                          {ch.title}
                                        </span>
                                        <span className="an-faint shrink-0 font-mono text-[11px] tabular-nums">
                                          {ch.coursesCount} cours · {ch.exercisesCount} exo{ch.exercisesCount > 1 ? "s" : ""}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="an-faint text-[11.5px]">
                                    Aucun chapitre ajouté pour cette matière.
                                  </p>
                                )}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </Land>
                      );
                    })}
                  </section>
                </>
              )}

              {/* 3. TÂCHES & CHRONO */}
              {rubric === "tasks" && (
                <>
                  <StatDividerStrip items={tasksStripItems} />

                  <Land
                    i={1}
                    className="an-pane col-span-12 p-5"
                    label="Flux du tableau Kanban"
                  >
                    <KanbanPipelineFlow
                      backlog={snap.tasks.backlog}
                      progress={snap.tasks.progress}
                      review={snap.tasks.review}
                      done={snap.tasks.done}
                      highPriority={snap.tasks.highPriority}
                      mediumPriority={snap.tasks.mediumPriority}
                      lowPriority={snap.tasks.lowPriority}
                    />
                  </Land>

                  <Land
                    i={2}
                    className="an-pane col-span-12 p-5"
                    label={barData.title}
                  >
                    <LensBarChart
                      title={barData.title}
                      subtitle={barData.subtitle}
                      unit={barData.unit}
                      bars={barData.bars}
                      avgValue={barData.avgValue}
                    />
                  </Land>

                  <Land
                    i={3}
                    className="an-pane col-span-12 p-5"
                    label="Régularité Pomodoro"
                  >
                    <UptimeStripMatrix
                      title="Régularité hebdomadaire Pomodoro"
                      subtitle={`Objectif ${snap.pomodoro.dailyGoal} min/jour · 4 paliers par journée`}
                      segments={snap.pomodoro.consistencySegments}
                    />
                  </Land>

                  {renderCollapsibleTable(
                    "Liste des tâches Kanban",
                    "Déplie pour filtrer tes tâches et consulter leurs étapes",
                    false
                  )}
                </>
              )}

              {/* 4. EMPLOI DU TEMPS */}
              {rubric === "schedule" && (
                <>
                  <StatDividerStrip items={scheduleStripItems} />

                  <Land
                    i={1}
                    className="an-pane col-span-12 p-5"
                    label="Charge hebdomadaire planifiée"
                  >
                    <DualSplineAreaChart
                      title="Répartition hebdomadaire des créneaux"
                      subtitle="Courbe réelle du lundi au dimanche vs moyenne quotidienne"
                      primaryLabel="Créneaux"
                      baselineLabel="Moyenne"
                      unit="créneaux"
                      points={scheduleSplinePoints}
                    />
                  </Land>

                  <Land
                    i={2}
                    className="an-pane col-span-12 p-5"
                    label={donutData.title}
                  >
                    <SplitDonut
                      title={donutData.title}
                      tip={donutData.tip}
                      total={donutData.total}
                      totalLabel={donutData.totalLabel}
                      parts={donutData.parts}
                      isEmpty={donutData.isEmpty}
                    />
                  </Land>

                  {renderCollapsibleTable(
                    "Chronologie des créneaux à venir",
                    "Séances programmées aujourd'hui et dans les prochains jours",
                    true
                  )}
                </>
              )}

              {/* 5. ESPACE D'APPRENTISSAGE (Flashcards, Fiches & Quizz) */}
              {rubric === "flashcards" && (
                <>
                  <Land
                    i={0}
                    className="an-pane col-span-12 flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5"
                    label="État de l'Espace d'apprentissage"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                        style={{
                          backgroundColor: `rgba(${edgeCss}, 0.14)`,
                          color: "var(--an-primary-text)",
                        }}
                      >
                        <Layers size={18} aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-[14px] font-semibold text-[var(--an-text)]">
                          Espace d&apos;apprentissage actif
                        </h2>
                        <p className="an-muted mt-0.5 text-[12.5px]">
                          {snap.flashcards.dueCount > 0
                            ? `${snap.flashcards.dueCount} carte(s) à revoir · `
                            : `${snap.flashcards.cardsCount} carte(s) à jour · `}
                          {snap.learning.fichesCount} fiche(s) de révision · {snap.learning.quizzesCount} quiz
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate("flashcards")}
                      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--an-pill)] px-4 text-xs font-semibold text-[var(--an-on-pill)] transition-opacity hover:opacity-90"
                    >
                      <Sparkles size={13} aria-hidden="true" />
                      <span>Ouvrir Espace d&apos;apprentissage</span>
                    </button>
                  </Land>

                  <div className="an-pane col-span-12 grid grid-cols-1 divide-y divide-[var(--an-line)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-5 py-4">
                      <span className="an-muted text-[12px] font-medium">
                        Flashcards
                      </span>
                      <p className="mt-1 text-[24px] font-semibold text-[var(--an-text)] tabular-nums">
                        <Count value={snap.flashcards.cardsCount} format={numFmt} />
                      </p>
                      <span className="an-faint text-[11.5px]">
                        {snap.flashcards.decksCount} paquet(s) · {snap.flashcards.masteredCount} maîtrisée(s)
                      </span>
                    </div>
                    <div className="px-5 py-4">
                      <span className="an-muted text-[12px] font-medium">
                        Fiches de révision
                      </span>
                      <p className="mt-1 text-[24px] font-semibold text-[var(--an-text)] tabular-nums">
                        <Count value={snap.learning.fichesCount} format={numFmt} />
                      </p>
                      <span className="an-faint text-[11.5px]">
                        {snap.learning.fichesSectionsCount} section(s) structurée(s)
                      </span>
                    </div>
                    <div className="px-5 py-4">
                      <span className="an-muted text-[12px] font-medium">
                        Quizz & Entraînement
                      </span>
                      <p className="mt-1 text-[24px] font-semibold text-[var(--an-text)] tabular-nums">
                        <Count value={snap.learning.quizzesCount} format={numFmt} />
                      </p>
                      <span className="an-faint text-[11.5px]">
                        {snap.learning.quizQuestionsCount} questions
                        {snap.learning.bestQuizAvgPercent !== null
                          ? ` · moy. ${snap.learning.bestQuizAvgPercent}%`
                          : ""}
                      </span>
                    </div>
                    <div className="px-5 py-4">
                      <span className="an-muted text-[12px] font-medium">
                        Taux de rétention
                      </span>
                      <p className="mt-1 text-[24px] font-semibold text-[var(--an-text)] tabular-nums">
                        {snap.flashcards.retentionRate === null
                          ? "—"
                          : `${Math.round(snap.flashcards.retentionRate * 100)}%`}
                      </p>
                      <span className="an-faint text-[11.5px]">
                        Série : {snap.flashcards.streakDays} jour(s) · {snap.flashcards.reviewedToday} rev. auj.
                      </span>
                    </div>
                  </div>

                  <Land
                    i={1}
                    className="an-pane col-span-12 p-5"
                    label={barData.title}
                  >
                    <LensBarChart
                      title={barData.title}
                      subtitle={barData.subtitle}
                      unit={barData.unit}
                      bars={barData.bars}
                      avgValue={barData.avgValue}
                    />
                  </Land>

                  <Land
                    i={2}
                    className="an-pane col-span-12 p-5"
                    label={donutData.title}
                  >
                    <SplitDonut
                      title={donutData.title}
                      tip={donutData.tip}
                      total={donutData.total}
                      totalLabel={donutData.totalLabel}
                      parts={donutData.parts}
                      isEmpty={donutData.isEmpty}
                    />
                  </Land>

                  <Land
                    i={3}
                    className="an-pane col-span-12 p-5"
                    label="Régularité Flashcards"
                  >
                    <UptimeStripMatrix
                      title="Activité de révision Flashcards (7 jours)"
                      subtitle="Objectif quotidien : 15 cartes révisées"
                      segments={flashcardWeeklySegments}
                    />
                  </Land>

                  {(snap.flashcards.decks.length > 0 ||
                    snap.learning.sheets.length > 0 ||
                    snap.learning.quizzes.length > 0) &&
                    renderCollapsibleTable(
                      "Ressources de l'espace d'apprentissage",
                      "Consulte tes paquets flashcards, fiches de révision et quizz enregistrés",
                      true
                    )}
                </>
              )}

              {/* 6. CHAT IA */}
              {rubric === "chat" && (
                <>
                  <StatDividerStrip items={chatStripItems} />

                  <Land
                    i={1}
                    className="an-pane col-span-12 p-5"
                    label="Volume d'échanges IA"
                  >
                    <DualSplineAreaChart
                      title="Volume d'échanges sur 7 jours"
                      subtitle="Questions posées face aux réponses générées"
                      primaryLabel="Questions"
                      baselineLabel="Réponses IA"
                      unit="msg"
                      points={chatSplinePoints}
                    />
                  </Land>

                  <Land
                    i={2}
                    className="an-pane col-span-12 p-5"
                    label="Automatisations déclenchées"
                  >
                    <AutomationPipelineCards
                      tasksCount={snap.chat.automationsByKind.tasks}
                      scheduleCount={snap.chat.automationsByKind.schedule}
                      timerCount={snap.chat.automationsByKind.timer}
                      flashcardsCount={snap.chat.automationsByKind.flashcards}
                    />
                  </Land>

                  {renderCollapsibleTable(
                    "Historique des conversations",
                    "Déplie pour consulter le détail par session et modèle utilisé",
                    false
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Slide-Over Detail Sheet */}
        <DetailSheet
          item={selectedRow}
          onClose={() => setSelectedRow(null)}
          onNavigate={(page) => onNavigate(page)}
        />

        <DocumentDownloadModal
          open={Boolean(exportTarget)}
          documentData={exportTarget?.doc ?? null}
          formats={exportTarget?.formats ?? []}
          accentHex={themePalette.hex}
          onClose={() => setExportTarget(null)}
        />
      </div>
    </MotionConfig>
  );
};
