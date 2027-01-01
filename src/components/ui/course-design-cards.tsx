"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Download, Edit3, Eye, Trash2 } from "lucide-react";
import { type CourseCardColorClass } from "../../types/flashcards";
import { type SidebarThemePalette } from "../../types/sidebarTheme";
import { type ColorThemeMode } from "../../types/themeMode";
import { MarqueeText } from "./marquee-text";
import { getSubjectColor } from "../../lib/subjectColors";

export interface CourseCardData {
  id: string | number;
  colorClass: CourseCardColorClass;
  customAccentHex?: string;
  date: string;
  title: string;
  description: string;
  typesSummary?: string;
  cardCountLabel?: string;
  difficultyLabel?: string;
  chapterLabel?: string;
  progressLabel?: string;
  progressPercent: string;
  progressValue: string;
  hideProgress?: boolean;
  countdownText?: string;
  actionLabel?: string;
  isValidated?: boolean;
  precisionsHeading?: string;
  countMetaLabel?: string;
  difficultyMetaLabel?: string;
  formatsMetaLabel?: string;
  editActionLabel?: string;
  viewActionLabel?: string;
  menuAriaLabel?: string;
}

export interface CourseCardProps {
  data: CourseCardData;
  themeMode?: ColorThemeMode;
  themePalette?: SidebarThemePalette;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: () => void;
  onStartTraining?: () => void;
  secondaryActionLabel?: string;
  secondaryActionIcon?: React.ReactNode;
  onSecondaryAction?: () => void;
  onEdit?: () => void;
  onExport?: () => void;
  onDelete?: () => void;
  onCardClick?: () => void;
  compact?: boolean;
}

const EllipsisIcon: React.FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    className="size-6"
  >
    <path
      fillRule="evenodd"
      d="M10.5 6a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm0 6a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm0 6a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Z"
      clipRule="evenodd"
    />
  </svg>
);

const AddIcon: React.FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    className="size-4"
  >
    <path
      fillRule="evenodd"
      d="M12 3.75a.75.75 0 0 1 .75.75v6.75h6.75a.75.75 0 0 1 0 1.5h-6.75v6.75a.75.75 0 0 1-1.5 0v-6.75H4.5a.75.75 0 0 1 0-1.5h6.75V4.5a.75.75 0 0 1 .75-.75Z"
      clipRule="evenodd"
    />
  </svg>
);

const COLOR_STYLES: Record<
  CourseCardColorClass,
  {
    accent: string;
    darkGradient: string;
    lightGradient: string;
    darkRim: string;
    lightRim: string;
    trackDark: string;
    trackLight: string;
    pillHoverBg: string;
  }
> = {
  green: {
    accent: "#2fb48c",
    darkGradient:
      "radial-gradient(ellipse at right top, rgba(22, 107, 84, 0.9) 0%, #151419 48%, #151419 100%)",
    lightGradient:
      "radial-gradient(ellipse at right top, rgba(47, 180, 140, 0.18) 0%, #ffffff 55%, #ffffff 100%)",
    darkRim: "rgba(47, 180, 140, 0.36)",
    lightRim: "rgba(22, 107, 84, 0.3)",
    trackDark: "#363636",
    trackLight: "rgba(47, 180, 140, 0.16)",
    pillHoverBg: "rgba(47, 180, 140, 0.18)",
  },
  orange: {
    accent: "#f59e0b",
    darkGradient:
      "radial-gradient(ellipse at right top, rgba(245, 158, 11, 0.5) 0%, #151419 48%, #151419 100%)",
    lightGradient:
      "radial-gradient(ellipse at right top, rgba(245, 158, 11, 0.18) 0%, #ffffff 55%, #ffffff 100%)",
    darkRim: "rgba(245, 158, 11, 0.38)",
    lightRim: "rgba(180, 83, 9, 0.3)",
    trackDark: "#363636",
    trackLight: "rgba(245, 158, 11, 0.18)",
    pillHoverBg: "rgba(245, 158, 11, 0.18)",
  },
  red: {
    accent: "#fb7185",
    darkGradient:
      "radial-gradient(ellipse at right top, rgba(159, 18, 57, 0.85) 0%, #151419 48%, #151419 100%)",
    lightGradient:
      "radial-gradient(ellipse at right top, rgba(251, 113, 133, 0.18) 0%, #ffffff 55%, #ffffff 100%)",
    darkRim: "rgba(251, 113, 133, 0.36)",
    lightRim: "rgba(190, 18, 60, 0.3)",
    trackDark: "#363636",
    trackLight: "rgba(251, 113, 133, 0.16)",
    pillHoverBg: "rgba(251, 113, 133, 0.18)",
  },
  blue: {
    accent: "#38bdf8",
    darkGradient:
      "radial-gradient(ellipse at right top, rgba(3, 105, 161, 0.88) 0%, #151419 48%, #151419 100%)",
    lightGradient:
      "radial-gradient(ellipse at right top, rgba(56, 189, 248, 0.18) 0%, #ffffff 55%, #ffffff 100%)",
    darkRim: "rgba(56, 189, 248, 0.36)",
    lightRim: "rgba(3, 105, 161, 0.3)",
    trackDark: "#363636",
    trackLight: "rgba(56, 189, 248, 0.16)",
    pillHoverBg: "rgba(56, 189, 248, 0.18)",
  },
  purple: {
    accent: "#a78bfa",
    darkGradient:
      "radial-gradient(ellipse at right top, rgba(139, 92, 246, 0.62) 0%, #151419 48%, #151419 100%)",
    lightGradient:
      "radial-gradient(ellipse at right top, rgba(139, 92, 246, 0.18) 0%, #ffffff 55%, #ffffff 100%)",
    darkRim: "rgba(139, 92, 246, 0.38)",
    lightRim: "rgba(109, 40, 217, 0.3)",
    trackDark: "#363636",
    trackLight: "rgba(139, 92, 246, 0.16)",
    pillHoverBg: "rgba(139, 92, 246, 0.18)",
  },
  yellow: {
    accent: "#eab308",
    darkGradient:
      "radial-gradient(ellipse at right top, rgba(234, 179, 8, 0.48) 0%, #151419 48%, #151419 100%)",
    lightGradient:
      "radial-gradient(ellipse at right top, rgba(234, 179, 8, 0.18) 0%, #ffffff 55%, #ffffff 100%)",
    darkRim: "rgba(234, 179, 8, 0.36)",
    lightRim: "rgba(161, 98, 7, 0.3)",
    trackDark: "#363636",
    trackLight: "rgba(234, 179, 8, 0.18)",
    pillHoverBg: "rgba(234, 179, 8, 0.18)",
  },
  cyan: {
    accent: "#22d3ee",
    darkGradient:
      "radial-gradient(ellipse at right top, rgba(6, 182, 212, 0.52) 0%, #151419 48%, #151419 100%)",
    lightGradient:
      "radial-gradient(ellipse at right top, rgba(6, 182, 212, 0.18) 0%, #ffffff 55%, #ffffff 100%)",
    darkRim: "rgba(34, 211, 238, 0.36)",
    lightRim: "rgba(14, 116, 144, 0.3)",
    trackDark: "#363636",
    trackLight: "rgba(6, 182, 212, 0.16)",
    pillHoverBg: "rgba(6, 182, 212, 0.18)",
  },
};

function hexToRgbTuple(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export const CourseDesignCard: React.FC<CourseCardProps> = ({
  data,
  themeMode = "dark",
  themePalette,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
  onStartTraining,
  secondaryActionLabel,
  secondaryActionIcon,
  onSecondaryAction,
  onEdit,
  onExport,
  onDelete,
  onCardClick,
  compact = false,
}) => {
  const {
    colorClass,
    customAccentHex,
    date,
    title,
    description,
    typesSummary,
    cardCountLabel,
    difficultyLabel,
    chapterLabel,
    progressLabel = "Progression",
    progressPercent,
    progressValue,
    hideProgress = false,
    countdownText,
    actionLabel = "S'entraîner",
    isValidated,
    precisionsHeading = "Précisions du paquet",
    countMetaLabel = "Cartes",
    difficultyMetaLabel = "Difficulté",
    formatsMetaLabel = "Formats inclus",
    editActionLabel = "Modifier le deck",
    viewActionLabel = "Voir les cartes",
    menuAriaLabel = "Précisions et options",
  } = data;

  const isLight = themeMode === "light";
  const isMono = themePalette?.id === "monochrome";
  const inferredSubjectToken = getSubjectColor(description || title);
  const subjectAccentHex = customAccentHex || (isLight ? inferredSubjectToken.lightHex : inferredSubjectToken.hex);
  const subjectRgb: [number, number, number] =
    hexToRgbTuple(customAccentHex || inferredSubjectToken.hex) ?? [56, 189, 248];
  const customRgb = !isMono && customAccentHex ? hexToRgbTuple(customAccentHex) : null;
  const palette = isMono
    ? {
        accent: subjectAccentHex,
        darkGradient: `radial-gradient(ellipse at right top, rgba(${subjectRgb[0]}, ${subjectRgb[1]}, ${subjectRgb[2]}, 0.14) 0%, #0d0d0f 52%, #0a0a0c 100%)`,
        lightGradient: `radial-gradient(ellipse at right top, rgba(${subjectRgb[0]}, ${subjectRgb[1]}, ${subjectRgb[2]}, 0.10) 0%, #ffffff 55%, #ffffff 100%)`,
        darkRim: `rgba(${subjectRgb[0]}, ${subjectRgb[1]}, ${subjectRgb[2]}, 0.28)`,
        lightRim: `rgba(${subjectRgb[0]}, ${subjectRgb[1]}, ${subjectRgb[2]}, 0.24)`,
        trackDark: "#27272a",
        trackLight: "rgba(18, 20, 26, 0.1)",
        pillHoverBg: `rgba(${subjectRgb[0]}, ${subjectRgb[1]}, ${subjectRgb[2]}, 0.12)`,
      }
    : customRgb
      ? {
          accent: customAccentHex!,
          darkGradient: `radial-gradient(ellipse at right top, rgba(${customRgb[0]}, ${customRgb[1]}, ${customRgb[2]}, 0.56) 0%, #151419 48%, #151419 100%)`,
          lightGradient: `radial-gradient(ellipse at right top, rgba(${customRgb[0]}, ${customRgb[1]}, ${customRgb[2]}, 0.18) 0%, #ffffff 55%, #ffffff 100%)`,
          darkRim: `rgba(${customRgb[0]}, ${customRgb[1]}, ${customRgb[2]}, 0.36)`,
          lightRim: `rgba(${customRgb[0]}, ${customRgb[1]}, ${customRgb[2]}, 0.3)`,
          trackDark: "#363636",
          trackLight: `rgba(${customRgb[0]}, ${customRgb[1]}, ${customRgb[2]}, 0.16)`,
          pillHoverBg: `rgba(${customRgb[0]}, ${customRgb[1]}, ${customRgb[2]}, 0.18)`,
        }
      : (COLOR_STYLES[colorClass] ?? COLOR_STYLES.orange);
  const plusIconColor = "#ffffff";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const hasPrecisions = Boolean(
    typesSummary || cardCountLabel || difficultyLabel || chapterLabel
  );

  const effectiveCardClick = selectionMode ? onToggleSelect : onCardClick;

  return (
    <div
      onClick={effectiveCardClick}
      role={effectiveCardClick ? "button" : undefined}
      tabIndex={effectiveCardClick ? 0 : undefined}
      onKeyDown={
        effectiveCardClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                effectiveCardClick();
              }
            }
          : undefined
      }
      style={{
        background: isLight ? palette.lightGradient : palette.darkGradient,
        borderColor:
          selectionMode && isSelected
            ? palette.accent
            : isLight
              ? palette.lightRim
              : palette.darkRim,
        boxShadow:
          selectionMode && isSelected
            ? `0 0 0 2px ${palette.accent}55, ${
                isLight
                  ? "0 12px 32px -16px rgba(18, 20, 26, 0.16)"
                  : "0 1px 12px rgba(0, 0, 0, 0.35), 0 18px 36px -20px rgba(0, 0, 0, 0.75)"
              }`
            : isLight
              ? "0 12px 32px -16px rgba(18, 20, 26, 0.16)"
              : "0 1px 12px rgba(0, 0, 0, 0.35), 0 18px 36px -20px rgba(0, 0, 0, 0.75)",
      }}
      className={`card ${colorClass} relative flex w-full flex-col justify-between overflow-hidden border transition-transform duration-200 hover:-translate-y-0.5 ${
        compact ? "h-full min-h-0 rounded-[20px]" : "h-[282px] rounded-[24px]"
      } ${
        effectiveCardClick ? "cursor-pointer" : ""
      } ${isLight ? "text-[#12141a]" : "text-white"}`}
    >
      {/* Card Header */}
      <div
        className={`card-header flex min-w-0 shrink-0 items-center justify-between gap-2 ${
          compact ? "px-3.5 pt-3 pb-1" : "px-5 pt-4.5 pb-1.5"
        }`}
      >
        <div
          className={`date min-w-0 truncate font-normal ${
            compact ? "text-[11px]" : "text-[14px]"
          } ${
            isLight ? "text-[#5c6370]" : "text-[#d0cfd6]"
          }`}
        >
          {date}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {selectionMode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect?.();
              }}
              aria-pressed={isSelected}
              aria-label={
                isSelected
                  ? `Désélectionner ${title}`
                  : `Sélectionner ${title}`
              }
              style={{
                borderColor: isSelected
                  ? palette.accent
                  : isLight
                    ? "rgba(18, 20, 26, 0.3)"
                    : "rgba(255, 255, 255, 0.45)",
                backgroundColor: isSelected ? palette.accent : "transparent",
                color:
                  isSelected && isMono && !isLight
                    ? "#111216"
                    : isSelected
                      ? "#ffffff"
                      : "transparent",
              }}
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-all hover:scale-105"
            >
              {isSelected && <Check className="size-3.5 stroke-[2.75]" />}
            </button>
          )}

          {!selectionMode &&
            (hasPrecisions || onDelete || onEdit || onExport || onCardClick) && (
              <div
                ref={menuRef}
                className="relative"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label={menuAriaLabel}
                  aria-expanded={menuOpen}
                  className={`flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? "text-[#12141a]/75 hover:bg-black/6 hover:text-[#12141a] focus-visible:ring-black/20"
                      : "text-white/85 hover:bg-white/10 hover:text-white focus-visible:ring-white/30"
                  }`}
                >
                  <EllipsisIcon />
                </button>

            {menuOpen && (
              <div
                className={`absolute top-9 right-0 z-30 w-60 rounded-2xl border p-2 shadow-2xl backdrop-blur-md ${
                  isLight
                    ? "border-black/12 bg-white text-[#12141a]"
                    : "border-white/15 bg-[#1b1b20] text-white"
                }`}
              >
                {hasPrecisions && (
                  <div
                    className={`mb-1.5 space-y-1.5 rounded-xl px-2.5 py-2 text-[11px] ${
                      isLight ? "bg-black/[0.035]" : "bg-white/[0.04]"
                    }`}
                  >
                    <div
                      className="text-[10px] font-semibold uppercase tracking-wide"
                      style={{ color: palette.accent }}
                    >
                      {precisionsHeading}
                    </div>
                    {cardCountLabel && (
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={
                            isLight ? "text-[#5c6370]" : "text-white/60"
                          }
                        >
                          {countMetaLabel}
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {cardCountLabel}
                        </span>
                      </div>
                    )}
                    {difficultyLabel && (
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={
                            isLight ? "text-[#5c6370]" : "text-white/60"
                          }
                        >
                          {difficultyMetaLabel}
                        </span>
                        <span className="font-semibold">{difficultyLabel}</span>
                      </div>
                    )}
                    {chapterLabel && (
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={
                            isLight ? "text-[#5c6370]" : "text-white/60"
                          }
                        >
                          Chapitre
                        </span>
                        <span className="truncate font-medium">
                          {chapterLabel}
                        </span>
                      </div>
                    )}
                    {typesSummary && (
                      <div className="pt-0.5">
                        <span
                          className={`block ${
                            isLight ? "text-[#5c6370]" : "text-white/60"
                          }`}
                        >
                          {formatsMetaLabel}
                        </span>
                        <span className="mt-0.5 block font-medium leading-snug">
                          {typesSummary}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {onCardClick && !onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onCardClick();
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                      isLight ? "hover:bg-black/5" : "hover:bg-white/[0.07]"
                    }`}
                  >
                    <Eye className="size-3.5 opacity-75" />
                    <span>{viewActionLabel}</span>
                  </button>
                )}

                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit();
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                      isLight ? "hover:bg-black/5" : "hover:bg-white/[0.07]"
                    }`}
                  >
                    <Edit3 className="size-3.5 opacity-75" />
                    <span>{editActionLabel}</span>
                  </button>
                )}

                {onExport && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onExport();
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                      isLight ? "hover:bg-black/5" : "hover:bg-white/[0.07]"
                    }`}
                  >
                    <Download className="size-3.5 opacity-75" />
                    <span>Télécharger / Exporter</span>
                  </button>
                )}

                {onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-500 transition-colors hover:bg-rose-500/12"
                  >
                    <Trash2 className="size-3.5 text-rose-500" />
                    <span>Supprimer</span>
                  </button>
                )}
              </div>
            )}
              </div>
            )}
        </div>
      </div>

      {/* Card Body */}
      <div
        className={`card-body flex min-h-0 w-full min-w-0 flex-1 flex-col items-center justify-center overflow-hidden text-center ${
          compact ? "px-3.5 py-1.5" : "px-4 py-2.5"
        }`}
      >
        <h3
          className={`w-full min-w-0 font-semibold tracking-tight ${
            compact
              ? "text-[13px] leading-snug"
              : "text-[16.5px] leading-snug"
          } ${
            isLight ? "text-[#12141a]" : "text-white"
          }`}
        >
          <MarqueeText align="center" text={title} />
        </h3>
        <div
          className={`w-full min-w-0 font-semibold ${
            compact
              ? "mt-0.5 text-[11px]"
              : "mt-1 text-[12.5px]"
          }`}
          style={{ color: palette.accent }}
        >
          <MarqueeText align="center" text={description} />
        </div>

        {!hideProgress && (
          <div className={`progress w-full min-w-0 text-left ${compact ? "mt-2" : "mt-4"}`}>
            <div className="flex min-w-0 items-center justify-between gap-2">
              <span
                className={`block min-w-0 truncate font-semibold ${
                  compact ? "text-[10.5px]" : "text-[13px]"
                } ${
                  isLight ? "text-[#12141a]" : "text-white"
                }`}
              >
                {progressLabel}
              </span>
              {compact && (
                <span
                  className={`block shrink-0 whitespace-nowrap text-[10.5px] font-medium tabular-nums ${
                    isLight ? "text-[#12141a]" : "text-white"
                  }`}
                >
                  {progressValue}
                </span>
              )}
            </div>
            <div
              className={`progress-bar w-full overflow-hidden rounded-full ${
                compact ? "mt-1 h-[4px]" : "mt-2 h-[5px]"
              }`}
              style={{
                backgroundColor: isLight ? palette.trackLight : palette.trackDark,
              }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: progressPercent,
                  backgroundColor: palette.accent,
                }}
              />
            </div>
            {!compact && (
              <span
                className={`mt-1.5 block text-right text-[13px] font-medium tabular-nums ${
                  isLight ? "text-[#12141a]" : "text-white"
                }`}
              >
                {progressValue}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Card Footer */}
      <div
        className={`card-footer flex shrink-0 items-center justify-between gap-2 border-t ${
          compact ? "px-3.5 py-2" : "px-5 py-3"
        }`}
        style={{
          borderColor: isLight ? "rgba(18, 20, 26, 0.08)" : "#28272d",
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onStartTraining) onStartTraining();
            else if (onCardClick) onCardClick();
          }}
          style={{
            backgroundColor: isLight
              ? `rgba(${subjectRgb[0]}, ${subjectRgb[1]}, ${subjectRgb[2]}, 0.12)`
              : `rgba(${subjectRgb[0]}, ${subjectRgb[1]}, ${subjectRgb[2]}, 0.16)`,
            color: isLight ? "#12141a" : "#ffffff",
            borderColor: `rgba(${subjectRgb[0]}, ${subjectRgb[1]}, ${subjectRgb[2]}, ${isLight ? 0.3 : 0.38})`,
          }}
          className={`btn-add inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap transition-transform duration-150 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25 ${
            compact ? "h-7 px-2.5 text-[11px]" : "h-8 px-3 text-[11.5px]"
          }`}
        >
          {isValidated ? (
            <CheckCircle2
              className="size-3.5 shrink-0"
              style={{ color: palette.accent }}
            />
          ) : (
            <span
              className={`flex items-center justify-center rounded-full ${
                compact ? "size-4" : "size-5"
              }`}
              style={{ backgroundColor: palette.accent, color: plusIconColor }}
            >
              <AddIcon />
            </span>
          )}
          <span>{actionLabel}</span>
        </button>

        {onSecondaryAction && secondaryActionLabel ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSecondaryAction();
            }}
            style={{
              backgroundColor: isLight ? palette.pillHoverBg : "#222127",
              color: isLight ? "#12141a" : "#e4e4e7",
            }}
            className="btn-countdown inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-medium whitespace-nowrap transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
          >
            {secondaryActionIcon && (
              <span className="shrink-0" style={{ color: palette.accent }}>
                {secondaryActionIcon}
              </span>
            )}
            <span>{secondaryActionLabel}</span>
          </button>
        ) : countdownText ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onStartTraining) onStartTraining();
              else if (onCardClick) onCardClick();
            }}
            style={{
              backgroundColor: isLight ? palette.pillHoverBg : "#222127",
              color: isLight ? "#12141a" : "#d4d4d8",
            }}
            className="btn-countdown inline-flex h-9 shrink-0 cursor-pointer items-center rounded-full px-4 text-xs font-medium whitespace-nowrap tabular-nums transition-opacity hover:opacity-85"
          >
            {countdownText}
          </button>
        ) : null}
      </div>
    </div>
  );
};

export default CourseDesignCard;
