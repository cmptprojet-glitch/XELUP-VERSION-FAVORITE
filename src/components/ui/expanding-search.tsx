"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Search, X } from "lucide-react";
import { type ColorThemeMode } from "../../types/themeMode";

export interface ExpandingSearchItem {
  id: string;
  label: string;
  description?: string;
  group?: string;
  keywords?: string[];
  badge?: string;
  icon?: React.ReactNode;
}

export interface ExpandingSearchProps {
  items?: ExpandingSearchItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onSelect?: (item: ExpandingSearchItem) => void;
  placeholder?: string;
  emptyText?: string;
  suggestions?: ExpandingSearchItem[];
  suggestionsLabel?: string;
  maxResults?: number;
  expandedWidth?: number;
  collapsedWidth?: number;
  anchor?: "start" | "center" | "end";
  icon?: React.ReactNode;
  triggerLabel?: string;
  shortcutHint?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  themeMode?: ColorThemeMode;
  accentRgb?: string;
  className?: string;
  ariaLabel?: string;
}

export function ExpandingSearch({
  items = [],
  value,
  defaultValue = "",
  onValueChange,
  onSelect,
  placeholder = "Rechercher…",
  emptyText = "Aucun résultat",
  suggestions = [],
  suggestionsLabel = "Suggestions",
  maxResults = 6,
  expandedWidth = 360,
  collapsedWidth = 40,
  anchor = "end",
  icon,
  triggerLabel,
  shortcutHint,
  inputRef: externalInputRef,
  themeMode = "dark",
  accentRgb = "255, 138, 76",
  className = "",
  ariaLabel = "Rechercher",
}: ExpandingSearchProps) {
  const reduced = useReducedMotion();
  const uid = useId();
  const listboxId = `${uid}-listbox`;
  const isLight = themeMode === "light";

  const [internalValue, setInternalValue] = useState(defaultValue);
  const query = value !== undefined ? value : internalValue;
  const setQuery = useCallback(
    (next: string) => {
      if (value === undefined) setInternalValue(next);
      onValueChange?.(next);
    },
    [value, onValueChange]
  );

  const [expanded, setExpanded] = useState(() => Boolean(query.trim()));
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [clampedWidth, setClampedWidth] = useState<number>(expandedWidth);

  const rootRef = useRef<HTMLDivElement>(null);
  const localInputRef = useRef<HTMLInputElement>(null);
  const resolvedInputRef = externalInputRef ?? localInputRef;

  // Keep expanded if controlled value becomes non-empty
  useEffect(() => {
    if (query.trim().length > 0 && !expanded) {
      setExpanded(true);
    }
  }, [query, expanded]);

  // Clamp expanded width safely inside viewport/parent container via ResizeObserver
  useEffect(() => {
    const computeMaxWidth = () => {
      const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
      const rootEl = rootRef.current;
      let available = Math.max(220, vw - 32);
      if (rootEl) {
        const rect = rootEl.getBoundingClientRect();
        if (anchor === "end") {
          available = Math.max(220, Math.min(vw - 24, rect.right - 16));
        } else if (anchor === "start") {
          available = Math.max(220, Math.min(vw - 24, vw - rect.left - 16));
        }
      }
      setClampedWidth(Math.min(expandedWidth, available));
    };

    computeMaxWidth();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", computeMaxWidth);
      return () => window.removeEventListener("resize", computeMaxWidth);
    }
    const ro = new ResizeObserver(computeMaxWidth);
    if (rootRef.current?.parentElement) {
      ro.observe(rootRef.current.parentElement);
    }
    window.addEventListener("resize", computeMaxWidth);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", computeMaxWidth);
    };
  }, [expandedWidth, anchor]);

  const trimmedQuery = query.trim().toLowerCase();

  const visibleItems = useMemo(() => {
    if (!trimmedQuery) {
      return suggestions.slice(0, maxResults);
    }
    const tokens = trimmedQuery.split(/\s+/).filter(Boolean);
    return items
      .filter((item) => {
        const haystack = [
          item.label,
          item.description ?? "",
          item.group ?? "",
          ...(item.keywords ?? []),
        ]
          .join(" ")
          .toLowerCase();
        return tokens.every((tk) => haystack.includes(tk));
      })
      .slice(0, maxResults);
  }, [trimmedQuery, items, suggestions, maxResults]);

  const groupedSections = useMemo(() => {
    const map = new Map<string, Array<{ item: ExpandingSearchItem; flatIndex: number }>>();
    visibleItems.forEach((item, idx) => {
      const groupName = !trimmedQuery
        ? item.group || suggestionsLabel
        : item.group || "Résultats";
      const list = map.get(groupName) ?? [];
      list.push({ item, flatIndex: idx });
      map.set(groupName, list);
    });
    return Array.from(map.entries());
  }, [visibleItems, trimmedQuery, suggestionsLabel]);

  const showDropdown =
    expanded && (visibleItems.length > 0 || trimmedQuery.length > 0);

  useEffect(() => {
    setActiveIdx(visibleItems.length > 0 ? 0 : -1);
  }, [trimmedQuery, expanded, visibleItems.length]);

  const openAndFocus = useCallback(() => {
    setExpanded(true);
    window.requestAnimationFrame(() => {
      resolvedInputRef.current?.focus();
    });
  }, [resolvedInputRef]);

  const collapse = useCallback(
    (clear = false) => {
      if (clear) setQuery("");
      setExpanded(false);
      setActiveIdx(-1);
    },
    [setQuery]
  );

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        if (!query.trim()) {
          setExpanded(false);
        } else {
          // Keep query text visible if filtering, just close dropdown focus
          setActiveIdx(-1);
        }
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [expanded, query]);

  const handleSelectItem = useCallback(
    (item: ExpandingSearchItem) => {
      onSelect?.(item);
      setActiveIdx(-1);
      if (onSelect) {
        // Keep input clean or let parent handle navigation; collapse dropdown smoothly
        resolvedInputRef.current?.blur();
      }
    },
    [onSelect, resolvedInputRef]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (visibleItems.length === 0) return;
      setActiveIdx((prev) => (prev + 1) % visibleItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (visibleItems.length === 0) return;
      setActiveIdx((prev) =>
        prev <= 0 ? visibleItems.length - 1 : prev - 1
      );
    } else if (e.key === "Enter") {
      if (activeIdx >= 0 && visibleItems[activeIdx]) {
        e.preventDefault();
        handleSelectItem(visibleItems[activeIdx]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      collapse(true);
    }
  };

  const activeOptionId =
    showDropdown && activeIdx >= 0 && visibleItems[activeIdx]
      ? `${uid}-opt-${visibleItems[activeIdx].id}`
      : undefined;

  const dropdownAlignClass =
    anchor === "start"
      ? "left-0"
      : anchor === "center"
        ? "left-1/2 -translate-x-1/2"
        : "right-0";

  const resolvedCollapsedWidth = triggerLabel
    ? Math.max(collapsedWidth, 118)
    : collapsedWidth;

  return (
    <div
      ref={rootRef}
      className={`relative inline-flex items-center ${className}`}
    >
      <motion.div
        initial={false}
        animate={{
          width: expanded ? clampedWidth : resolvedCollapsedWidth,
        }}
        transition={
          reduced
            ? { duration: 0 }
            : { type: "spring", stiffness: 420, damping: 32, mass: 0.7 }
        }
        style={{
          borderColor: expanded
            ? `rgba(${accentRgb}, 0.45)`
            : undefined,
          boxShadow: expanded
            ? isLight
              ? `0 8px 24px -10px rgba(18,20,26,0.16), 0 0 0 1px rgba(${accentRgb}, 0.14)`
              : `0 12px 32px -12px rgba(0,0,0,0.8), 0 0 0 1px rgba(${accentRgb}, 0.16)`
            : undefined,
        }}
        className={`relative flex h-9 items-center overflow-hidden rounded-[12px] border transition-colors ${
          isLight
            ? "border-black/10 bg-white text-[#12141a]"
            : "border-white/[0.1] bg-[var(--surface)] text-white"
        }`}
      >
        {!expanded ? (
          <button
            type="button"
            data-expanding-search-trigger="true"
            onClick={openAndFocus}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openAndFocus();
              }
            }}
            aria-label={ariaLabel}
            aria-expanded={false}
            className={`flex h-full w-full cursor-pointer items-center justify-center gap-1.5 px-2.5 text-xs font-medium transition-colors focus-visible:outline-none ${
              isLight
                ? "text-[#12141a]/75 hover:bg-black/[0.04] hover:text-[#12141a]"
                : "text-white/75 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            <span className="shrink-0">
              {icon ?? <Search className="size-3.5" />}
            </span>
            {triggerLabel && (
              <span className="truncate">{triggerLabel}</span>
            )}
            {shortcutHint && (
              <kbd
                className={`ml-0.5 hidden rounded px-1 py-0.5 font-mono text-[10px] sm:inline-block ${
                  isLight
                    ? "bg-black/[0.06] text-[#525866]"
                    : "bg-white/[0.08] text-white/55"
                }`}
              >
                {shortcutHint}
              </kbd>
            )}
          </button>
        ) : (
          <div className="flex h-full w-full items-center gap-2 px-3">
            <span
              className="shrink-0"
              style={{ color: `rgb(${accentRgb})` }}
            >
              {icon ?? <Search className="size-3.5" />}
            </span>
            <input
              ref={resolvedInputRef}
              type="text"
              role="combobox"
              aria-label={ariaLabel}
              aria-expanded={showDropdown}
              aria-controls={showDropdown ? listboxId : undefined}
              aria-activedescendant={activeOptionId}
              aria-autocomplete="list"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setExpanded(true)}
              onKeyDown={handleInputKeyDown}
              placeholder={placeholder}
              className={`min-w-0 flex-1 bg-transparent text-xs focus:outline-none ${
                isLight
                  ? "text-[#12141a] placeholder:text-[#767d8c]"
                  : "text-white placeholder:text-white/40"
              }`}
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  resolvedInputRef.current?.focus();
                }}
                aria-label="Effacer la recherche"
                className={`flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isLight
                    ? "text-[#525866] hover:bg-black/[0.07] hover:text-[#12141a]"
                    : "text-white/55 hover:bg-white/[0.1] hover:text-white"
                }`}
              >
                <X className="size-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => collapse(false)}
                aria-label="Réduire la recherche"
                className={`flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isLight
                    ? "text-[#525866] hover:bg-black/[0.07] hover:text-[#12141a]"
                    : "text-white/55 hover:bg-white/[0.1] hover:text-white"
                }`}
              >
                <X className="size-3" />
              </button>
            )}
          </div>
        )}
      </motion.div>

      {/* Screen-reader live result announcement */}
      <span className="sr-only" aria-live="polite">
        {expanded
          ? `${visibleItems.length} résultat${visibleItems.length > 1 ? "s" : ""}`
          : ""}
      </span>

      {/* Floating Combobox Listbox Results */}
      {showDropdown && (items.length > 0 || suggestions.length > 0) && (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.14 }}
          style={{ width: clampedWidth }}
          className={`absolute top-full z-50 mt-1.5 overflow-hidden rounded-2xl border p-1.5 shadow-2xl backdrop-blur-md ${dropdownAlignClass} ${
            isLight
              ? "border-black/12 bg-white/98 text-[#12141a]"
              : "border-white/12 bg-[#141418]/98 text-white"
          }`}
        >
          <div
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="no-scrollbar max-h-72 overflow-y-auto"
          >
            {visibleItems.length === 0 ? (
              <div
                className={`px-3 py-4 text-center text-xs ${
                  isLight ? "text-[#525866]" : "text-white/50"
                }`}
              >
                {emptyText}
              </div>
            ) : (
              groupedSections.map(([groupTitle, entries]) => (
                <div
                  key={groupTitle}
                  role="group"
                  aria-label={groupTitle}
                  className="py-1"
                >
                  <div
                    className={`px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider ${
                      isLight ? "text-[#767d8c]" : "text-white/40"
                    }`}
                  >
                    {groupTitle}
                  </div>
                  {entries.map(({ item, flatIndex }) => {
                    const isActive = flatIndex === activeIdx;
                    return (
                      <button
                        key={item.id}
                        id={`${uid}-opt-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIdx(flatIndex)}
                        onClick={() => handleSelectItem(item)}
                        style={
                          isActive
                            ? { backgroundColor: `rgba(${accentRgb}, 0.14)` }
                            : undefined
                        }
                        className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                          isActive
                            ? isLight
                              ? "text-[#12141a]"
                              : "text-white"
                            : isLight
                              ? "text-[#12141a]/85 hover:bg-black/[0.04]"
                              : "text-white/85 hover:bg-white/[0.06]"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {item.icon && (
                            <span
                              className="shrink-0 opacity-80"
                              style={
                                isActive
                                  ? { color: `rgb(${accentRgb})` }
                                  : undefined
                              }
                            >
                              {item.icon}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              {item.label}
                            </div>
                            {item.description && (
                              <div
                                className={`truncate text-[10.5px] ${
                                  isLight ? "text-[#525866]" : "text-white/50"
                                }`}
                              >
                                {item.description}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.badge && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                                isLight
                                  ? "bg-black/[0.05] text-[#525866]"
                                  : "bg-white/[0.07] text-white/60"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                          {onSelect && (
                            <ArrowUpRight className="size-3 opacity-45" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}

export default ExpandingSearch;
