"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

interface AccordionContextValue {
  openValues: string[];
  toggleItem: (value: string) => void;
}

const AccordionContext = React.createContext<AccordionContextValue>({
  openValues: [],
  toggleItem: () => {},
});

const AccordionItemContext = React.createContext<{
  value: string;
  isOpen: boolean;
}>({
  value: "",
  isOpen: false,
});

export interface AccordionProps {
  defaultValue?: string[];
  value?: string[];
  onValueChange?: (value: string[]) => void;
  multiple?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Accordion({
  defaultValue = [],
  value,
  onValueChange,
  multiple = false,
  className,
  children,
}: AccordionProps) {
  const [internalValue, setInternalValue] =
    React.useState<string[]>(defaultValue);

  const openValues = value !== undefined ? value : internalValue;

  const toggleItem = React.useCallback(
    (itemValue: string) => {
      const isCurrentlyOpen = openValues.includes(itemValue);
      let next: string[];
      if (multiple) {
        next = isCurrentlyOpen
          ? openValues.filter((v) => v !== itemValue)
          : [...openValues, itemValue];
      } else {
        next = isCurrentlyOpen ? [] : [itemValue];
      }
      if (value === undefined) {
        setInternalValue(next);
      }
      onValueChange?.(next);
    },
    [multiple, onValueChange, openValues, value]
  );

  return (
    <AccordionContext.Provider value={{ openValues, toggleItem }}>
      <div className={cn("flex w-full flex-col", className)}>{children}</div>
    </AccordionContext.Provider>
  );
}

export interface AccordionItemProps {
  value: string;
  className?: string;
  children: React.ReactNode;
}

export function AccordionItem({
  value,
  className,
  children,
}: AccordionItemProps) {
  const { openValues } = React.useContext(AccordionContext);
  const isOpen = openValues.includes(value);

  return (
    <AccordionItemContext.Provider value={{ value, isOpen }}>
      <div
        data-state={isOpen ? "open" : "closed"}
        className={cn("border-b border-[var(--border-subtle)]", className)}
      >
        {children}
      </div>
    </AccordionItemContext.Provider>
  );
}

export interface AccordionTriggerProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  className?: string;
  children: React.ReactNode;
  hideChevron?: boolean;
}

export function AccordionTrigger({
  className,
  children,
  onClick,
  hideChevron = false,
  ...props
}: AccordionTriggerProps) {
  const { toggleItem } = React.useContext(AccordionContext);
  const { value, isOpen } = React.useContext(AccordionItemContext);

  return (
    <button
      type="button"
      aria-expanded={isOpen}
      data-state={isOpen ? "open" : "closed"}
      onClick={(e) => {
        toggleItem(value);
        onClick?.(e);
      }}
      className={cn(
        "flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-medium transition-colors",
        className
      )}
      {...props}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      {!hideChevron && (
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-[var(--foreground-faint)] transition-transform duration-200",
            isOpen && "rotate-180"
          )}
        />
      )}
    </button>
  );
}

export interface AccordionContentProps {
  className?: string;
  children: React.ReactNode;
}

export function AccordionContent({
  className,
  children,
}: AccordionContentProps) {
  const { isOpen } = React.useContext(AccordionItemContext);

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className={cn("pb-1.5 pt-0.5", className)}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
