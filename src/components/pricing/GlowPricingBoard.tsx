"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

export interface GlowPricingPlan {
  id: string;
  name: string;
  monthly: number;
  note: string;
  features: string[];
  cta: string;
  featured?: boolean;
  badge?: string;
}

export interface GlowComparisonFeature {
  id: string;
  label: string;
  values: Record<string, boolean | string | number>;
}

export interface GlowComparisonGroup {
  id: string;
  label: string;
  features: GlowComparisonFeature[];
}

const prefersReduced = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const POOL = "0123456789";

function RollingDigits({
  value,
  step = 36,
  spins = 6,
  className = "",
}: {
  value: string;
  step?: number;
  spins?: number;
  className?: string;
}) {
  const [text, setText] = useState(() =>
    prefersReduced() ? value : value.replace(/\d/g, "0")
  );

  useEffect(() => {
    if (prefersReduced()) {
      setText(value);
      return;
    }
    let i = 0;
    const chars = [...value];
    const id = window.setInterval(() => {
      i += 1;
      setText(
        chars
          .map((c, k) =>
            !/\d/.test(c) || i >= spins + k ? c : POOL[(k * 7 + i * 3) % 10]
          )
          .join("")
      );
      if (i >= spins + chars.length) {
        window.clearInterval(id);
      }
    }, step);
    return () => window.clearInterval(id);
  }, [value, step, spins]);

  return (
    <span className={`pb-num ${className}`} aria-label={value}>
      <span aria-hidden="true">{text}</span>
    </span>
  );
}

function PeriodSegmented({
  value,
  onChange,
  discount,
}: {
  value: "monthly" | "yearly";
  onChange: (next: "monthly" | "yearly") => void;
  discount: number;
}) {
  const options: Array<{
    id: "monthly" | "yearly";
    label: string;
    note?: string;
  }> = [
    { id: "monthly", label: "Mensuel" },
    {
      id: "yearly",
      label: "Annuel",
      note: `−${Math.round(discount * 100)} %`,
    },
  ];

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const idx = options.findIndex((o) => o.id === value);
    const next =
      options[
        (idx + (e.key === "ArrowRight" ? 1 : -1) + options.length) %
          options.length
      ];
    onChange(next.id);
    const btn = e.currentTarget.querySelector<HTMLButtonElement>(
      `[data-id="${next.id}"]`
    );
    btn?.focus();
  };

  return (
    <div
      className="seg"
      role="radiogroup"
      aria-label="Période de facturation"
      onKeyDown={onKeyDown}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          data-id={o.id}
          aria-checked={o.id === value}
          tabIndex={o.id === value ? 0 : -1}
          className="pb-label-s"
          onClick={() => onChange(o.id)}
        >
          {o.label}
          {o.note && <span className="seg__note">{o.note}</span>}
        </button>
      ))}
    </div>
  );
}

function MarkIcon({ included }: { included: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-3 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {included ? <path d="m3.5 8.2 2.8 2.8L12.5 4.8" /> : <path d="M5 8h6" />}
    </svg>
  );
}

function isFeatureShared(
  feature: GlowComparisonFeature,
  plans: GlowPricingPlan[]
): boolean {
  if (plans.length <= 1) return false;
  const baseVal = feature.values[plans[0]!.id];
  return plans.every((plan) => Object.is(feature.values[plan.id], baseVal));
}

export interface GlowPricingBoardProps {
  plans: GlowPricingPlan[];
  comparisonGroups?: GlowComparisonGroup[];
  selectedPlanId: string;
  spotlightPlanId?: string;
  onSpotlightPlanChange?: (planId: string) => void;
  differencesOnly?: boolean;
  defaultDifferencesOnly?: boolean;
  onDifferencesOnlyChange?: (value: boolean) => void;
  onChoosePlan: (plan: GlowPricingPlan, period: "monthly" | "yearly") => void;
  discount?: number;
  currency?: string;
}

export const GlowPricingBoard: React.FC<GlowPricingBoardProps> = ({
  plans,
  comparisonGroups,
  selectedPlanId,
  spotlightPlanId,
  onSpotlightPlanChange,
  differencesOnly,
  defaultDifferencesOnly = false,
  onDifferencesOnlyChange,
  onChoosePlan,
  discount = 0.2,
  currency = "€",
}) => {
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const [localSpotlightId, setLocalSpotlightId] = useState<string>(
    () => selectedPlanId || plans.find((p) => p.featured)?.id || plans[0]?.id || ""
  );
  const [localDifferences, setLocalDifferences] = useState<boolean>(
    defaultDifferencesOnly
  );
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedPlanId) {
      setLocalSpotlightId(selectedPlanId);
    }
  }, [selectedPlanId]);

  const activeSpotlightId = plans.some(
    (p) => p.id === (spotlightPlanId ?? localSpotlightId)
  )
    ? (spotlightPlanId ?? localSpotlightId)
    : (plans[0]?.id ?? "");

  const onlyDifferences = differencesOnly ?? localDifferences;

  const setSpotlight = (id: string) => {
    if (spotlightPlanId === undefined) setLocalSpotlightId(id);
    onSpotlightPlanChange?.(id);
  };

  const toggleDifferences = () => {
    const next = !onlyDifferences;
    if (differencesOnly === undefined) setLocalDifferences(next);
    onDifferencesOnlyChange?.(next);
  };

  const priceOf = (p: GlowPricingPlan) =>
    period === "yearly" ? Math.round(p.monthly * (1 - discount)) : p.monthly;

  const { totalFeatures, sharedFeatures } = useMemo(() => {
    if (!comparisonGroups || comparisonGroups.length === 0) {
      return { totalFeatures: 0, sharedFeatures: 0 };
    }
    let total = 0;
    let shared = 0;
    for (const group of comparisonGroups) {
      total += group.features.length;
      shared += group.features.filter((f) => isFeatureShared(f, plans)).length;
    }
    return { totalFeatures: total, sharedFeatures: shared };
  }, [comparisonGroups, plans]);

  // Spotlight reveal animation on unique features of the focused card (subtle Glow flare)
  useEffect(() => {
    if (prefersReduced() || !rootRef.current) return;
    let live = true;
    const animations: Animation[] = [];
    queueMicrotask(() => {
      if (!live || !rootRef.current) return;
      const focusedItems = rootRef.current.querySelectorAll<HTMLElement>(
        `[data-plan-card="${activeSpotlightId}"] [data-unique-row="true"]`
      );
      focusedItems.forEach((el, idx) => {
        if (typeof el.animate === "function") {
          animations.push(
            el.animate(
              [
                { opacity: 0.45, transform: "translateY(3px)" },
                { opacity: 1, transform: "translateY(0)" },
              ],
              {
                duration: 280,
                delay: idx * 36,
                fill: "backwards",
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              }
            )
          );
        }
        const flare = el.querySelector<HTMLElement>("[data-unique-flare]");
        if (flare && typeof flare.animate === "function") {
          animations.push(
            flare.animate(
              [
                { opacity: 0, transform: "scaleX(0.4)" },
                { opacity: 0.9, offset: 0.4 },
                { opacity: 0, transform: "scaleX(1)" },
              ],
              { duration: 600, delay: idx * 36, easing: "ease-out" }
            )
          );
        }
      });
    });
    return () => {
      live = false;
      animations.forEach((a) => a.cancel());
    };
  }, [activeSpotlightId, onlyDifferences]);

  const hasComparison = Boolean(comparisonGroups && comparisonGroups.length > 0);
  const visibleFeatureCount = onlyDifferences
    ? Math.max(0, totalFeatures - sharedFeatures)
    : totalFeatures;

  return (
    <div
      ref={rootRef}
      className="pb"
      data-component="pricing-board"
      data-period={period}
      data-spotlight-plan={activeSpotlightId}
      data-differences={onlyDifferences ? "true" : "false"}
    >
      <div className="pb__bar pb__bar--split">
        {hasComparison ? (
          <div className="pb__compare-controls">
            <span className="pb__count pb-label-s" aria-live="polite" aria-atomic="true">
              {visibleFeatureCount} / {totalFeatures} critères
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={onlyDifferences}
              onClick={toggleDifferences}
              className="pb__switch pb-label-s"
            >
              <span>Différences uniquement</span>
              <span
                aria-hidden="true"
                className={`pb__switch-track ${onlyDifferences ? "is-on" : ""}`}
              >
                <span className="pb__switch-thumb" />
              </span>
            </button>
          </div>
        ) : (
          <span />
        )}

        <PeriodSegmented
          value={period}
          onChange={setPeriod}
          discount={discount}
        />
      </div>

      <ul className="pb__plans">
        {plans.map((p, pi) => {
          const isSelected = p.id === selectedPlanId;
          const isSpotlight = p.id === activeSpotlightId;
          const displayPrice = priceOf(p);

          return (
            <li
              key={p.id}
              data-plan-card={p.id}
              className="pb__plan pb__plan--tall"
              style={{ "--k": pi } as React.CSSProperties}
              data-featured={p.featured ? "" : undefined}
              data-spotlight={isSpotlight ? "" : undefined}
              data-dimmed={!isSpotlight ? "" : undefined}
              data-active={isSelected ? "" : undefined}
              onClick={() => setSpotlight(p.id)}
            >
              <header className="pb__head">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSpotlight(p.id);
                  }}
                  aria-pressed={isSpotlight}
                  className="pb__title-btn"
                >
                  <h3 className="pb-title-s">{p.name}</h3>
                </button>
                {(p.badge || isSelected) && (
                  <span className="pb__tag pb-label-s">
                    <i
                      aria-hidden="true"
                      style={
                        isSelected
                          ? {
                              background: "#6EE7A8",
                              boxShadow: "0 0 10px rgba(110,231,168,.95)",
                            }
                          : undefined
                      }
                    />
                    {isSelected ? "Active" : p.badge}
                  </span>
                )}
              </header>

              <p className="pb__price">
                <RollingDigits
                  className="pb-display-m"
                  value={`${displayPrice} ${currency}`}
                  step={36}
                />
                <span className="pb-label-s">/ mois</span>
              </p>

              <p className="pb__note pb-label-s" key={`${p.id}-${period}`}>
                {p.monthly === 0
                  ? p.note
                  : period === "yearly"
                    ? `facturé ${(displayPrice * 12).toLocaleString("fr-FR")} ${currency} / an`
                    : p.note}
              </p>

              {hasComparison && comparisonGroups ? (
                <div className="pb__groups" aria-label={`Fonctionnalités ${p.name}`}>
                  {comparisonGroups.map((group) => {
                    const hiddenCount = group.features.filter((feat) =>
                      isFeatureShared(feat, plans)
                    ).length;
                    const visibleInGroup = group.features.filter(
                      (feat) => !(onlyDifferences && isFeatureShared(feat, plans))
                    );

                    return (
                      <div key={group.id} className="pb__group">
                        <div className="pb__group-head">
                          <span className="pb__group-label">{group.label}</span>
                          {onlyDifferences && hiddenCount > 0 && (
                            <span className="pb__group-hidden">
                              {hiddenCount} masqué{hiddenCount > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>

                        <ul className="pb__compare-list">
                          {group.features.map((feat) => {
                            const shared = isFeatureShared(feat, plans);
                            const isHidden = onlyDifferences && shared;
                            const value = feat.values[p.id];
                            const isUnique =
                              !shared &&
                              value !== undefined &&
                              value !== false &&
                              plans.filter((other) =>
                                Object.is(feat.values[other.id], value)
                              ).length === 1;

                            return (
                              <li
                                key={feat.id}
                                data-unique-row={isUnique ? "true" : "false"}
                                data-hidden={isHidden ? "true" : "false"}
                                aria-hidden={isHidden || undefined}
                                className={`pb__compare-item ${
                                  isHidden ? "is-collapsed" : ""
                                } ${isUnique && isSpotlight ? "is-unique" : ""}`}
                              >
                                <div className="pb__compare-inner">
                                  {isUnique && isSpotlight && (
                                    <span
                                      aria-hidden="true"
                                      data-unique-flare
                                      className="pb__unique-flare"
                                    />
                                  )}
                                  <span
                                    className={`pb__compare-mark ${
                                      value === false ? "is-off" : "is-on"
                                    }`}
                                  >
                                    <MarkIcon included={value !== false} />
                                  </span>
                                  <div className="pb__compare-copy">
                                    <span className="pb__compare-name">
                                      {feat.label}
                                    </span>
                                    {typeof value !== "boolean" && (
                                      <span className="pb__compare-val">
                                        {value ?? "—"}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                          {visibleInGroup.length === 0 && (
                            <li className="pb__compare-empty">
                              Identique sur les 3 formules
                            </li>
                          )}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <ul className="pb__list" key={`l-${p.id}-${period}`}>
                  {p.features.map((feat, fi) => (
                    <li
                      key={feat}
                      style={{ "--i": fi + pi } as React.CSSProperties}
                    >
                      <i aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSpotlight(p.id);
                  onChoosePlan(p, period);
                }}
                className={`pb-btn ${
                  p.featured || isSpotlight ? "pb-btn-signal" : "pb-btn-ink"
                } pb__cta`}
                aria-pressed={isSelected}
              >
                {isSelected ? "Formule active" : p.cta}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
