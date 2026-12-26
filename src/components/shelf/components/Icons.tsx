// Inline line icons (stroke = currentColor), drawn for this piece.
import type { NavIcon } from "../content";

const line = { stroke: "currentColor", strokeWidth: 1.6 } as const;

export function NavGlyph({ icon }: { icon: NavIcon }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      {icon === "downloads" && <path d="M10 3v9m0 0l-3.5-3.5M10 12l3.5-3.5M4 15.5h12" {...line} strokeLinecap="round" strokeLinejoin="round" />}
      {icon === "projects" && (
        <path d="M3 6.5A2.5 2.5 0 015.5 4h2.8l1.6 1.6h4.6A2.5 2.5 0 0117 8.1v5.4a2.5 2.5 0 01-2.5 2.5h-9A2.5 2.5 0 013 13.5z" {...line} />
      )}
      {icon === "documents" && (
        <>
          <path d="M6 3h5.5L15 6.5V16a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z" {...line} strokeLinejoin="round" />
          <path d="M11 3v4h4" {...line} strokeLinejoin="round" />
        </>
      )}
      {icon === "desktop" && (
        <>
          <rect x="3" y="4" width="14" height="10" rx="2" {...line} />
          <path d="M7 17h6" {...line} strokeLinecap="round" />
        </>
      )}
      {icon === "applications" && (
        <>
          <rect x="3" y="3" width="6" height="6" rx="2" {...line} />
          <rect x="11" y="3" width="6" height="6" rx="2" {...line} />
          <rect x="3" y="11" width="6" height="6" rx="2" {...line} />
          <rect x="11" y="11" width="6" height="6" rx="2" {...line} />
        </>
      )}
    </svg>
  );
}

/** The brand mark: a folder in two blocks. */
export function MarkGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="1.5" y="4.5" width="13" height="9" rx="2.5" fill="var(--mark-ink)" fillOpacity=".85" />
      <rect x="1.5" y="2.5" width="6.5" height="4" rx="2" fill="var(--mark-ink)" fillOpacity=".85" />
    </svg>
  );
}

export function SearchGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11 11l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ChevronGlyph({ dir }: { dir: "back" | "forward" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d={dir === "back" ? "M10 3L5 8l5 5" : "M6 3l5 5-5 5"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GridGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="2" y="2" width="5" height="5" rx="1.5" fill="currentColor" />
      <rect x="9" y="2" width="5" height="5" rx="1.5" fill="currentColor" />
      <rect x="2" y="9" width="5" height="5" rx="1.5" fill="currentColor" />
      <rect x="9" y="9" width="5" height="5" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function ListGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M5 4h8M5 8h8M5 12h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="2.5" cy="4" r="1" fill="currentColor" />
      <circle cx="2.5" cy="8" r="1" fill="currentColor" />
      <circle cx="2.5" cy="12" r="1" fill="currentColor" />
    </svg>
  );
}

/** The pointer that walks the loop. */
export function CursorGlyph({ className }: { className: string }) {
  return (
    <svg className={className} data-part="cursor" width="32" height="32" viewBox="0 0 32 32">
      <path d="M5 3v21.5l5.7-5.4 3.9 8.6 3.7-1.6-3.9-8.4h7.6z" fill="var(--cursor-fill)" stroke="var(--cursor-edge)" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
