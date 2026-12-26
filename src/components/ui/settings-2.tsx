"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../../lib/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";
import { Card } from "./card";

export interface Settings2SubLink {
  id: string;
  label: string;
}

export interface Settings2NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  links?: Settings2SubLink[];
}

export interface Settings2Props {
  initials: string;
  avatarUrl?: string;
  workspaceTitle: string;
  workspaceSubtitle?: string;
  sidebarLabel?: string;
  navItems: Settings2NavItem[];
  activeId: string;
  activeSubId?: string;
  onSelect: (id: string) => void;
  onSelectSubItem?: (sectionId: string, subId: string) => void;
  sidebarFooter?: React.ReactNode;
  accentHex?: string;
  borderGlowCss?: string;
  cardShadow?: string;
  avatarBackground?: string;
  children: React.ReactNode;
  className?: string;
}

export function Settings2({
  initials,
  avatarUrl,
  workspaceTitle,
  workspaceSubtitle,
  sidebarLabel = "Paramètres",
  navItems,
  activeId,
  activeSubId,
  onSelect,
  onSelectSubItem,
  sidebarFooter,
  accentHex,
  borderGlowCss,
  cardShadow,
  avatarBackground,
  children,
  className,
}: Settings2Props) {
  const [openGroups, setOpenGroups] = React.useState<string[]>(() => [
    activeId,
  ]);

  React.useEffect(() => {
    setOpenGroups((prev) =>
      prev.includes(activeId) ? prev : [...prev, activeId]
    );
  }, [activeId]);

  const activeNav = navItems.find((item) => item.id === activeId);

  return (
    <Card
      style={{
        borderColor: borderGlowCss ? `rgba(${borderGlowCss}, 0.24)` : undefined,
        boxShadow: cardShadow,
      }}
      className={cn(
        "relative w-full overflow-hidden p-0 transition-[border-color,box-shadow] duration-300",
        className
      )}
    >
      <div className="flex min-h-[560px] flex-col sm:flex-row">
        {/* Desktop Sidebar with Accordion Navigation */}
        <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 p-3 sm:flex">
          <div className="space-y-4">
            {/* Sidebar Header */}
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <div
                className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-[#111]"
                style={{
                  background: avatarUrl
                    ? undefined
                    : avatarBackground || accentHex || "var(--foreground)",
                  color: avatarBackground ? "#111111" : "var(--background)",
                }}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={workspaceTitle}
                    className="size-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-[var(--foreground)]">
                  {workspaceTitle}
                </div>
                {workspaceSubtitle && (
                  <div className="truncate text-[11px] text-[var(--foreground-muted)] tabular-nums">
                    {workspaceSubtitle}
                  </div>
                )}
              </div>
            </div>

            {/* Sidebar Accordion Group */}
            <div className="space-y-1">
              <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                {sidebarLabel}
              </div>

              <nav aria-label={sidebarLabel}>
                <Accordion
                  multiple
                  value={openGroups}
                  onValueChange={setOpenGroups}
                  className="space-y-0.5"
                >
                  {navItems.map(({ id, label, icon: Icon, links }) => {
                    const isActive = id === activeId;
                    const hasLinks = Boolean(links && links.length > 0);

                    if (!hasLinks) {
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelect(id)}
                          aria-current={isActive ? "page" : undefined}
                          style={
                            isActive && accentHex
                              ? {
                                  backgroundColor: `${accentHex}1a`,
                                  color: accentHex,
                                }
                              : undefined
                          }
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors",
                            isActive
                              ? accentHex
                                ? "font-semibold"
                                : "bg-[var(--surface)] font-semibold text-[var(--foreground)] shadow-xs"
                              : "text-[var(--foreground-muted)] hover:bg-[var(--surface)]/70 hover:text-[var(--foreground)]"
                          )}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    }

                    return (
                      <AccordionItem
                        key={id}
                        value={id}
                        className="border-b-0"
                      >
                        <AccordionTrigger
                          onClick={() => onSelect(id)}
                          style={
                            isActive && accentHex
                              ? {
                                  backgroundColor: `${accentHex}1a`,
                                  color: accentHex,
                                }
                              : undefined
                          }
                          className={cn(
                            "rounded-xl px-2.5 py-2 text-xs",
                            isActive
                              ? accentHex
                                ? "font-semibold"
                                : "bg-[var(--surface)] font-semibold text-[var(--foreground)] shadow-xs"
                              : "text-[var(--foreground-muted)] hover:bg-[var(--surface)]/70 hover:text-[var(--foreground)]"
                          )}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="truncate">{label}</span>
                        </AccordionTrigger>
                        <AccordionContent className="pl-2">
                          <div className="ml-3 flex flex-col gap-0.5 border-l border-[var(--border-subtle)] pl-2.5 pt-0.5">
                            {links!.map((sub) => {
                              const isSubActive =
                                isActive && activeSubId === sub.id;
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => {
                                    onSelect(id);
                                    onSelectSubItem?.(id, sub.id);
                                  }}
                                  style={
                                    isSubActive && accentHex
                                      ? { color: accentHex }
                                      : undefined
                                  }
                                  className={cn(
                                    "w-full cursor-pointer rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors",
                                    isSubActive
                                      ? "bg-[var(--surface)]/80 font-semibold text-[var(--foreground)]"
                                      : "text-[var(--foreground-muted)] hover:bg-[var(--surface)]/55 hover:text-[var(--foreground)]"
                                  )}
                                >
                                  {sub.label}
                                </button>
                              );
                            })}
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    );
                  })}
                </Accordion>
              </nav>
            </div>
          </div>

          {sidebarFooter && (
            <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
              {sidebarFooter}
            </div>
          )}
        </aside>

        {/* Mobile Compact Header + Tabs + Sub-links */}
        <div className="flex flex-col gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 p-3 sm:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold"
                style={{
                  background: avatarUrl
                    ? undefined
                    : avatarBackground || accentHex || "var(--foreground)",
                  color: avatarBackground ? "#111111" : "var(--background)",
                }}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={workspaceTitle}
                    className="size-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[var(--foreground)]">
                  {workspaceTitle}
                </div>
                {workspaceSubtitle && (
                  <div className="truncate text-[10.5px] text-[var(--foreground-muted)] tabular-nums">
                    {workspaceSubtitle}
                  </div>
                )}
              </div>
            </div>
            {sidebarFooter}
          </div>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {navItems.map(({ id, label, icon: Icon }) => {
              const isActive = id === activeId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelect(id)}
                  style={
                    isActive && accentHex
                      ? {
                          backgroundColor: `${accentHex}1f`,
                          borderColor: `${accentHex}55`,
                          color: accentHex,
                        }
                      : undefined
                  }
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors",
                    isActive
                      ? accentHex
                        ? "font-semibold"
                        : "border-[var(--border-strong)] bg-[var(--surface)] font-semibold text-[var(--foreground)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface)]/50 text-[var(--foreground-muted)]"
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {activeNav?.links && activeNav.links.length > 0 && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-[var(--border-subtle)] pt-2">
              {activeNav.links.map((sub) => {
                const isSubActive = activeSubId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onSelectSubItem?.(activeNav.id, sub.id)}
                    style={
                      isSubActive && accentHex
                        ? {
                            borderColor: `${accentHex}66`,
                            color: accentHex,
                          }
                        : undefined
                    }
                    className={cn(
                      "shrink-0 cursor-pointer rounded-lg border px-2 py-1 text-[10.5px] font-medium whitespace-nowrap transition-colors",
                      isSubActive
                        ? "bg-[var(--surface)] font-semibold text-[var(--foreground)]"
                        : "border-[var(--border-subtle)] bg-[var(--surface)]/45 text-[var(--foreground-muted)]"
                    )}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Main Content Pane */}
        <main className="min-w-0 flex-1 overflow-y-auto p-5 sm:p-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeId}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-5"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </Card>
  );
}

export default Settings2;
