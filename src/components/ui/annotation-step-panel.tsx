"use client";

import React from "react";
import { Check, Highlighter } from "lucide-react";
import { Mark, MarkerText, type MarkType } from "./kokonut-marker-text";
import {
  MARK_TYPE_META,
  MARKER_PRESETS,
  type MarkerPresetId,
} from "../../types/markerSettings";
import type { AnnotationDensity, AnnotationStepConfig } from "../../lib/autoAnnotate";

interface AnnotationStepPanelProps {
  value: AnnotationStepConfig;
  onChange: (next: AnnotationStepConfig) => void;
  accentHex: string;
  edgeCss: string;
  buttonBg: string;
  buttonText: string;
}

const MARK_TYPES: MarkType[] = [
  "highlight",
  "underline",
  "circle",
  "box",
  "strike",
];

const DENSITIES: Array<{ id: AnnotationDensity; label: string; hint: string }> = [
  { id: "minimal", label: "Légère", hint: "1–2 repères clés" },
  { id: "balanced", label: "Équilibrée", hint: "2–4 repères ciblés" },
  { id: "rich", label: "Détaillée", hint: "3–5 repères complets" },
];

const ROLE_HINTS: Record<MarkType, string> = {
  highlight: "Notions",
  underline: "Étapes",
  circle: "Mots décisifs",
  box: "Conclusions",
  strike: "Pièges",
};

export const AnnotationStepPanel: React.FC<AnnotationStepPanelProps> = ({
  value,
  onChange,
  accentHex,
  edgeCss,
  buttonBg,
  buttonText,
}) => {
  const applyPreset = (presetId: Exclude<MarkerPresetId, "custom">) => {
    const preset = MARKER_PRESETS[presetId];
    onChange({
      ...value,
      enabled: true,
      presetId,
      styles: { ...preset.config.enabledStyles },
      density: presetId === "minimal" ? "minimal" : value.density,
    });
  };

  const toggleStyle = (markType: MarkType) => {
    onChange({
      ...value,
      enabled: true,
      presetId: "custom",
      styles: {
        ...value.styles,
        [markType]: !value.styles[markType],
      },
    });
  };

  return (
    <div className="space-y-3">
      {/* Enable/Disable Row */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid size-7 shrink-0 place-items-center rounded-lg"
            style={{
              backgroundColor: `rgba(${edgeCss}, 0.14)`,
              color: accentHex,
            }}
          >
            <Highlighter className="size-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--foreground)]">
              Annotations pédagogiques automatiques
            </div>
            <div className="text-[10.5px] text-[var(--foreground-faint)]">
              Surligne notions, étapes, seuils critiques et pièges d&apos;examen
            </div>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={value.enabled}
          onClick={() => onChange({ ...value, enabled: !value.enabled })}
          style={
            value.enabled
              ? { backgroundColor: buttonBg, color: buttonText }
              : undefined
          }
          className={`shrink-0 cursor-pointer rounded-lg px-3 py-1 text-[11px] font-semibold transition-colors ${
            value.enabled
              ? ""
              : "border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground-muted)]"
          }`}
        >
          {value.enabled ? "Activées" : "Désactivées"}
        </button>
      </div>

      {value.enabled && (
        <>
          {/* Presets */}
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-[var(--foreground-muted)]">
              Profil d&apos;annotation
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(
                Object.keys(MARKER_PRESETS) as Array<
                  Exclude<MarkerPresetId, "custom">
                >
              ).map((presetId) => {
                const active = value.presetId === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => applyPreset(presetId)}
                    style={
                      active
                        ? {
                            borderColor: `rgba(${edgeCss}, 0.55)`,
                            backgroundColor: `rgba(${edgeCss}, 0.12)`,
                          }
                        : undefined
                    }
                    className={`cursor-pointer rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition-colors ${
                      active
                        ? "text-[var(--foreground)]"
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <span className="line-clamp-1">
                      {MARKER_PRESETS[presetId].label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Individual Mark Styles */}
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-[var(--foreground-muted)]">
              Styles actifs
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
              {MARK_TYPES.map((type) => {
                const meta = MARK_TYPE_META[type];
                const active = value.styles[type];
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => toggleStyle(type)}
                    style={
                      active
                        ? {
                            borderColor: `${meta.defaultColor}88`,
                            backgroundColor: `${meta.defaultColor}16`,
                          }
                        : undefined
                    }
                    className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                      active
                        ? "text-[var(--foreground)]"
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] opacity-65 hover:opacity-100"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.defaultColor }}
                        />
                        <span className="truncate">{meta.label}</span>
                      </span>
                      <span className="block truncate pl-3.5 text-[10px] text-[var(--foreground-faint)]">
                        {ROLE_HINTS[type]}
                      </span>
                    </span>
                    {active && (
                      <Check
                        className="size-3 shrink-0"
                        style={{ color: meta.defaultColor }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Density + Live Preview */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <div className="mb-1.5 text-[11px] font-medium text-[var(--foreground-muted)]">
                Densité
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {DENSITIES.map((d) => {
                  const active = value.density === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onChange({ ...value, density: d.id })}
                      style={
                        active
                          ? {
                              backgroundColor: buttonBg,
                              color: buttonText,
                              borderColor: buttonBg,
                            }
                          : undefined
                      }
                      title={d.hint}
                      className={`cursor-pointer rounded-xl border px-2 py-1.5 text-center text-[11px] font-semibold transition-colors ${
                        active
                          ? ""
                          : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--foreground)] sm:col-span-7">
              <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                Aperçu en direct
              </div>
              <MarkerText gap={90}>
                La{" "}
                {value.styles.highlight ? (
                  <Mark type="highlight">dérivée seconde</Mark>
                ) : (
                  "dérivée seconde"
                )}{" "}
                impose{" "}
                {value.styles.circle ? (
                  <Mark type="circle">f&apos;&apos;(x) ≥ 0</Mark>
                ) : (
                  "f''(x) ≥ 0"
                )}
                {" : "}
                {value.styles.box ? (
                  <Mark type="box">courbe convexe</Mark>
                ) : (
                  "courbe convexe"
                )}
                {value.styles.strike ? (
                  <>
                    {" "}
                    (éviter{" "}
                    <Mark type="strike">f&apos;(x) = 0 suffit</Mark>)
                  </>
                ) : null}
                .
              </MarkerText>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AnnotationStepPanel;
