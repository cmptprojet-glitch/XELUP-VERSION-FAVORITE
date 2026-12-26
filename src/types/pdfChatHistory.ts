export interface PdfDiscussionMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  elapsed?: number;
  error?: boolean;
}

export interface PdfDiscussionThread {
  id: string;
  documentKey: string;
  fileName: string;
  subjectName?: string;
  chapterLabel?: string;
  messages: PdfDiscussionMessage[];
  requestCount: number;
  personalNotes?: string;
  createdAt: number;
  updatedAt: number;
}

export const PDF_DISCUSSIONS_STORAGE_KEY = "xelup_pdf_discussions_v1";
export const PDF_NOTES_STORAGE_KEY = "xelup_pdf_notes_v1";
export const PDF_HISTORY_MIN_REQUESTS = 3;
export const PDF_DISCUSSIONS_UPDATED_EVENT = "xelup-pdf-discussions-updated";

export function buildPdfDocumentKey(
  fileName: string,
  subjectName?: string,
  chapterLabel?: string
): string {
  const parts = [
    (fileName || "document.pdf").trim().toLowerCase(),
    (subjectName || "").trim().toLowerCase(),
    (chapterLabel || "").trim().toLowerCase(),
  ].filter(Boolean);
  return parts.join("::");
}

export function loadPdfDiscussions(): PdfDiscussionThread[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PDF_DISCUSSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as PdfDiscussionThread[])
      .filter(
        (t) =>
          t &&
          typeof t.id === "string" &&
          typeof t.fileName === "string" &&
          Array.isArray(t.messages) &&
          Number(t.requestCount) >= PDF_HISTORY_MIN_REQUESTS
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function savePdfDiscussions(threads: PdfDiscussionThread[]): void {
  if (typeof window === "undefined") return;
  try {
    const valid = threads
      .filter((t) => t.requestCount >= PDF_HISTORY_MIN_REQUESTS)
      .slice(0, 60);
    window.localStorage.setItem(
      PDF_DISCUSSIONS_STORAGE_KEY,
      JSON.stringify(valid)
    );
    window.dispatchEvent(new CustomEvent(PDF_DISCUSSIONS_UPDATED_EVENT));
  } catch {
    // ignore storage quota overflow
  }
}

export function upsertPdfDiscussion(
  thread: PdfDiscussionThread
): PdfDiscussionThread[] {
  const existing = loadPdfDiscussions();
  if (thread.requestCount < PDF_HISTORY_MIN_REQUESTS) {
    return existing;
  }
  const filtered = existing.filter((t) => t.id !== thread.id);
  const next = [thread, ...filtered].sort((a, b) => b.updatedAt - a.updatedAt);
  savePdfDiscussions(next);
  return next;
}

export function deletePdfDiscussion(id: string): PdfDiscussionThread[] {
  const existing = loadPdfDiscussions();
  const next = existing.filter((t) => t.id !== id);
  savePdfDiscussions(next);
  return next;
}

export function clearAllPdfDiscussions(): void {
  savePdfDiscussions([]);
}

export function loadPdfPersonalNote(documentKey: string): string {
  if (typeof window === "undefined" || !documentKey) return "";
  try {
    const raw = window.localStorage.getItem(PDF_NOTES_STORAGE_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as Record<string, string>;
    return typeof parsed?.[documentKey] === "string" ? parsed[documentKey] : "";
  } catch {
    return "";
  }
}

export function savePdfPersonalNote(documentKey: string, text: string): void {
  if (typeof window === "undefined" || !documentKey) return;
  try {
    const raw = window.localStorage.getItem(PDF_NOTES_STORAGE_KEY);
    const parsed: Record<string, string> = raw
      ? ((JSON.parse(raw) as Record<string, string>) ?? {})
      : {};
    if (!text.trim()) {
      delete parsed[documentKey];
    } else {
      parsed[documentKey] = text;
    }
    window.localStorage.setItem(PDF_NOTES_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore quota errors
  }
}
