// Every word on screen. The positions and timing live in src/components/shelf/lib.

export const BRAND = { name: "Shelf", version: "v4.2" };

export const SEARCH = { placeholder: "Search files", shortcut: "⌘K" };

export type NavIcon = "downloads" | "projects" | "documents" | "desktop" | "applications";

/** Pinned places. The cursor hovers Documents and Desktop; Projects is the open one. */
export const PINNED: { label: string; icon: NavIcon; count?: number; active?: boolean }[] = [
  { label: "Downloads", icon: "downloads", count: 24 },
  { label: "Projects", icon: "projects", count: 18, active: true },
  { label: "Documents", icon: "documents", count: 96 },
  { label: "Desktop", icon: "desktop", count: 7 },
  { label: "Applications", icon: "applications" },
];

export const SPACES: { label: string; dot: string; count: number }[] = [
  { label: "Studio", dot: "#6fe8c0", count: 42 },
  { label: "Clients", dot: "#f0a6bd", count: 13 },
  { label: "Shared", dot: "#9aa8ff", count: 9 },
  { label: "Archive", dot: "#8b9693", count: 120 },
];

export const STORAGE = { label: "Storage", used: "684 GB of 1 TB" };

export const TITLE = { name: "Projects", path: "Studio / Projects" };

export const TINT_LABEL = "Tint";

/** List-view column heads and their x in the content box. */
export const COLUMNS: { label: string; x: number }[] = [
  { label: "Name", x: 0 },
  { label: "Size", x: 760 },
  { label: "Modified", x: 980 },
  { label: "Kind", x: 1240 },
];

/** Section heads. Today's count rolls from 6 to 5 when the photo leaves it. */
export const SECTIONS: { title: string; count: number; rollTo?: number }[] = [
  { title: "Today", count: 6, rollTo: 5 },
  { title: "This week", count: 6 },
  { title: "Earlier", count: 14 },
];

export type Item = { n: string; sec: number; mod: string; c?: number; file?: boolean };

/** Six per section. Item 4 is the photo that gets dragged into item 0 (Brand Kit). */
export const ITEMS: Item[] = [
  { n: "Brand Kit", c: 12, sec: 0, mod: "Today, 09:41" },
  { n: "Launch Film", c: 31, sec: 0, mod: "Today, 09:12" },
  { n: "Interface", c: 58, sec: 0, mod: "Today, 08:50" },
  { n: "Type Specimens", c: 9, sec: 0, mod: "Today, 08:02" },
  { n: "Portrait 04.jpg", file: true, sec: 0, mod: "Today, 07:58" },
  { n: "Client Notes", c: 6, sec: 0, mod: "Today, 07:30" },
  { n: "Sound", c: 17, sec: 1, mod: "Thu, 18:20" },
  { n: "Renders", c: 204, sec: 1, mod: "Thu, 11:05" },
  { n: "Invoices", c: 48, sec: 1, mod: "Wed, 16:44" },
  { n: "Studio Ops", c: 22, sec: 1, mod: "Wed, 10:10" },
  { n: "Q1 Plans", c: 5, sec: 1, mod: "Tue, 15:32" },
  { n: "References", c: 73, sec: 1, mod: "Mon, 12:00" },
  { n: "Archive 2026", c: 310, sec: 2, mod: "Nov 28" },
  { n: "Fonts", c: 64, sec: 2, mod: "Nov 21" },
  { n: "Pitch Decks", c: 11, sec: 2, mod: "Nov 14" },
  { n: "Photo Shoot", c: 126, sec: 2, mod: "Nov 09" },
  { n: "Contracts", c: 19, sec: 2, mod: "Nov 02" },
  { n: "Icons", c: 88, sec: 2, mod: "Oct 27" },
];

/** The dragged photo and the folder it lands in. */
export const FILE = 4;
export const TARGET = 0;
export const FILE_META = "JPG · 4.2 MB";
export const KIND = { file: "JPEG image", folder: "Folder" };

export const PHOTO = "/images/portrait-04.jpg";
export const AVATAR = "/images/avatar.jpg";
