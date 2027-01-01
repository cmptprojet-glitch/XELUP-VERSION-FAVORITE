import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronsUpDown,
  FileText,
  History,
  ListTree,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ChatSession } from "../types/chat";
import { type PdfDiscussionThread } from "../types/pdfChatHistory";
import { type SidebarThemePalette } from "../types/sidebarTheme";
import { RailToc, type RailTocItem } from "./RailToc";

type HistoryFilter = "active" | "discussion";

interface SessionHistoryProps {
  sessions: ChatSession[];
  activeSessionId: string;
  modelNames: Record<string, string>;
  themePalette?: SidebarThemePalette;
  pdfDiscussions?: PdfDiscussionThread[];
  tocItems?: RailTocItem[];
  chatScrollRef?: React.RefObject<HTMLElement | null>;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onRenameSession: (id: string, newTitle: string) => void;
  onToggleArchive: (id: string) => void;
  onTogglePin: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onClearArchived: () => void;
  onOpenPdfDiscussion?: (thread: PdfDiscussionThread) => void;
  onDeletePdfDiscussion?: (id: string) => void;
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return date.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
  });
}

export const SessionHistory: React.FC<SessionHistoryProps> = ({
  sessions,
  activeSessionId,
  modelNames,
  themePalette,
  pdfDiscussions = [],
  tocItems = [],
  chatScrollRef,
  onSelectSession,
  onNewSession,
  onRenameSession,
  onToggleArchive,
  onTogglePin,
  onDeleteSession,
  onClearArchived,
  onOpenPdfDiscussion,
  onDeletePdfDiscussion,
}) => {
  const edgeCss = themePalette
    ? themePalette.edgeRgb.replace(/ /g, ",")
    : "255,138,76";
  const accentHex = themePalette?.hex ?? "#ff8a4c";

  const [open, setOpen] = useState(false);
  const [pdfHistoryOpen, setPdfHistoryOpen] = useState(false);
  const [filter, setFilter] = useState<HistoryFilter>("active");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const canCreateNewSession = (activeSession?.messages.length ?? 0) > 0;

  const activeCount = useMemo(
    () => sessions.filter((s) => !s.archived).length,
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions
      .filter((s) => {
        if (s.archived) return false;
        if (!q) return true;
        const inTitle = s.title.toLowerCase().includes(q);
        const inMessages = s.messages.some((m) =>
          m.text.toLowerCase().includes(q)
        );
        return inTitle || inMessages;
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) {
          return a.pinned ? -1 : 1;
        }
        return b.updatedAt - a.updatedAt;
      });
  }, [sessions, query]);

  useEffect(() => {
    if (!open && !pdfHistoryOpen) {
      setEditingId(null);
      setConfirmDeleteId(null);
      setSearchOpen(false);
      setQuery("");
      return;
    }

    function handlePointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (
        pdfHistoryOpen &&
        !rootRef.current?.contains(target) &&
        !drawerRef.current?.contains(target)
      ) {
        setPdfHistoryOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (editingId) {
          setEditingId(null);
        } else if (searchOpen) {
          setSearchOpen(false);
          setQuery("");
        } else {
          setOpen(false);
          setPdfHistoryOpen(false);
        }
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, pdfHistoryOpen, editingId, searchOpen]);

  useEffect(() => {
    if (open && searchOpen) {
      const id = window.setTimeout(() => {
        searchRef.current?.focus();
      }, 90);
      return () => window.clearTimeout(id);
    }
  }, [open, searchOpen]);

  function startRename(session: ChatSession, e: React.MouseEvent) {
    e.stopPropagation();
    setConfirmDeleteId(null);
    setEditingId(session.id);
    setEditTitle(session.title);
  }

  function commitRename(id: string) {
    const trimmed = editTitle.trim();
    if (trimmed) {
      onRenameSession(id, trimmed);
    }
    setEditingId(null);
  }

  const drawerPortal =
    typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {open && (
              <>
                {/* Dark blurred backdrop behind the drawer */}
                <motion.div
                  key="session-history-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  onClick={() => setOpen(false)}
                  aria-hidden="true"
                  className="fixed inset-0 z-40 bg-black/55 backdrop-blur-md"
                />

                {/* Floating rounded bubble right sidebar matching SafelightSidebar */}
                <motion.aside
                  ref={drawerRef}
                  key="session-history-drawer"
                  initial={{ x: "105%", opacity: 0.7 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: "105%", opacity: 0.7 }}
                  transition={{ type: "spring", stiffness: 360, damping: 36 }}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Barre latérale des discussions"
                  style={{
                    borderColor: `rgba(${edgeCss}, 0.2)`,
                  }}
                  className="fixed inset-y-4 right-4 z-50 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[28px] border bg-[var(--surface)]/95 text-[var(--foreground)] shadow-[0_40px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl"
                >
                  {/* Drawer Header: "Discussions" only + retractable search beside close X */}
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3.5">
                    {!searchOpen ? (
                      <h2 className="truncate text-[14px] font-semibold leading-tight text-[var(--foreground)]">
                        Discussions
                      </h2>
                    ) : (
                      <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3">
                        <Search
                          className="size-3.5 shrink-0"
                          style={{ color: accentHex }}
                        />
                        <input
                          ref={searchRef}
                          type="text"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Rechercher..."
                          aria-label="Rechercher une discussion"
                          className="min-w-0 flex-1 bg-transparent text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--foreground-muted)] focus:outline-none"
                        />
                        {query && (
                          <button
                            type="button"
                            onClick={() => {
                              setQuery("");
                              searchRef.current?.focus();
                            }}
                            aria-label="Effacer la recherche"
                            className="grid size-4 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex shrink-0 items-center gap-1.5">
                      {filter !== "discussion" && (
                        <button
                          type="button"
                          onClick={() => {
                            if (searchOpen) {
                              setSearchOpen(false);
                              setQuery("");
                            } else {
                              setSearchOpen(true);
                            }
                          }}
                          aria-label={
                            searchOpen
                              ? "Fermer la recherche"
                              : "Rechercher une discussion"
                          }
                          title={
                            searchOpen
                              ? "Fermer la recherche"
                              : "Rechercher une discussion"
                          }
                          className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors ${
                            searchOpen
                              ? "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--foreground)]"
                              : "border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--foreground-muted)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          <Search
                            className="size-3.5"
                            style={searchOpen ? { color: accentHex } : undefined}
                          />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label="Fermer la barre latérale"
                        className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--foreground-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  </div>

                  {/* Tabs: Actives / Discussion (no Archivées) */}
                  <div className="flex shrink-0 items-center gap-1 border-b border-[var(--border-subtle)] p-2">
                    {(
                      [
                        { id: "active", label: "Actives", count: activeCount },
                        {
                          id: "discussion",
                          label: "Discussion",
                          count: tocItems.length,
                        },
                      ] as const
                    ).map((tab) => {
                      const isTabActive = filter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setFilter(tab.id)}
                          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-[12px] font-medium whitespace-nowrap transition-colors ${
                            isTabActive
                              ? "bg-[var(--surface-elevated)] text-[var(--foreground)] shadow-sm ring-1 ring-[var(--border-subtle)]"
                              : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          {tab.id === "discussion" && (
                            <ListTree
                              className="size-3.5 shrink-0"
                              style={
                                isTabActive ? { color: accentHex } : undefined
                              }
                            />
                          )}
                          <span>{tab.label}</span>
                          <span className="font-mono text-[10.5px] opacity-65 tabular-nums">
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Drawer Body */}
                  <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto p-3">
                    {filter === "discussion" ? (
                      (activeSession?.messages.length ?? 0) === 0 &&
                      tocItems.length === 0 ? (
                        <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                          <ListTree
                            className="mb-2.5 size-7 opacity-40"
                            style={{ color: accentHex }}
                          />
                          <p className="text-[13px] font-medium text-[var(--foreground)]">
                            Aucun échange à parcourir
                          </p>
                          <p className="mt-1 text-[12px] text-[var(--foreground-muted)]">
                            Commencez une discussion pour naviguer entre les
                            questions et les réponses.
                          </p>
                        </div>
                      ) : activeSession && activeSession.messages.length > 0 ? (
                        <div className="rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/85 p-3.5 shadow-[0_18px_42px_-20px_rgba(0,0,0,0.42)] backdrop-blur-xl">
                          <div className="mb-3 flex items-center justify-between gap-2 px-1">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-[var(--foreground-muted)] uppercase">
                              <ListTree
                                className="size-3.5"
                                style={{ color: accentHex }}
                              />
                              Lecture du chat
                            </span>
                            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--foreground-muted)] tabular-nums">
                              {activeSession.messages.length}
                            </span>
                          </div>

                          <div className="space-y-2.5">
                            {activeSession.messages.map((msg) => {
                              const isUser = msg.role === "user";
                              const cleanSnippet = (msg.text || "")
                                .replace(/```[\s\S]*?```/g, " [code] ")
                                .replace(/[#*_`>~]+/g, "")
                                .replace(/\s+/g, " ")
                                .trim();
                              const preview =
                                cleanSnippet ||
                                (msg.attachments && msg.attachments.length > 0
                                  ? `${msg.attachments.length} pièce(s) jointe(s)`
                                  : msg.imageDataUrl
                                    ? "Image générée"
                                    : "Message vide");

                              return (
                                <div
                                  key={msg.id}
                                  className={`flex ${
                                    isUser ? "justify-end" : "justify-start"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const target = document.getElementById(
                                        `msg-${msg.id}`
                                      );
                                      if (target) {
                                        if (chatScrollRef?.current) {
                                          const cRect =
                                            chatScrollRef.current.getBoundingClientRect();
                                          const tRect =
                                            target.getBoundingClientRect();
                                          chatScrollRef.current.scrollTo({
                                            top:
                                              chatScrollRef.current.scrollTop +
                                              (tRect.top - cRect.top) -
                                              28,
                                            behavior: "smooth",
                                          });
                                        } else {
                                          target.scrollIntoView({
                                            behavior: "smooth",
                                            block: "start",
                                          });
                                        }
                                      }
                                      setOpen(false);
                                    }}
                                    style={
                                      isUser
                                        ? {
                                            borderColor: `rgba(${edgeCss}, 0.35)`,
                                            backgroundColor: `rgba(${edgeCss}, 0.14)`,
                                          }
                                        : undefined
                                    }
                                    className={`group max-w-[88%] cursor-pointer rounded-[20px] border px-3 py-2 text-left transition-all hover:scale-[1.01] ${
                                      isUser
                                        ? "rounded-br-[6px] text-[var(--foreground)]"
                                        : msg.pinned
                                          ? "rounded-bl-[6px] border-amber-400/45 bg-amber-400/12 text-[var(--foreground)]"
                                          : "rounded-bl-[6px] border-[var(--border-subtle)] bg-[var(--surface)]/95 text-[var(--foreground)] hover:border-[var(--border-strong)]"
                                    }`}
                                  >
                                    <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] font-semibold">
                                      <span
                                        style={
                                          isUser
                                            ? { color: accentHex }
                                            : undefined
                                        }
                                        className={
                                          isUser
                                            ? ""
                                            : "text-[var(--foreground-muted)]"
                                        }
                                      >
                                        {isUser ? "Vous" : "Assistant"}
                                      </span>
                                      {msg.pinned && (
                                        <Pin className="size-2.5 text-amber-400" />
                                      )}
                                    </div>
                                    <p className="line-clamp-3 text-[12px] leading-snug text-[var(--foreground)]/90">
                                      {preview}
                                    </p>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/80 p-4 shadow-[0_18px_42px_-20px_rgba(0,0,0,0.42)] backdrop-blur-xl">
                          <RailToc
                            items={tocItems}
                            containerRef={chatScrollRef}
                            offset={32}
                            title="Lecture du chat"
                            className="w-full max-w-none [&_button]:max-w-none"
                          />
                        </div>
                      )
                    ) : filteredSessions.length === 0 ? (
                      <div className="px-4 py-14 text-center text-[13px] text-[var(--foreground-muted)]">
                        {query
                          ? "Aucune discussion trouvée"
                          : "Aucune discussion active"}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {filteredSessions.map((session) => {
                          const isCurrent = session.id === activeSessionId;
                          const isEditing = editingId === session.id;
                          const isConfirmingDelete =
                            confirmDeleteId === session.id;
                          const modelLabel =
                            modelNames[session.modelId] ?? session.modelId;

                          return (
                            <div
                              key={session.id}
                              onClick={() => {
                                if (isEditing || isConfirmingDelete) return;
                                onSelectSession(session.id);
                                setOpen(false);
                              }}
                              className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                                isEditing || isConfirmingDelete
                                  ? "border-[var(--border-strong)] bg-[var(--surface-elevated)]"
                                  : isCurrent
                                    ? "cursor-pointer border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--foreground)]"
                                    : "cursor-pointer border-transparent text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                              }`}
                            >
                              {isEditing ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    commitRename(session.id);
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex flex-1 items-center gap-1.5"
                                >
                                  <input
                                    autoFocus
                                    value={editTitle}
                                    onChange={(e) =>
                                      setEditTitle(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Escape") {
                                        e.stopPropagation();
                                        setEditingId(null);
                                      }
                                    }}
                                    aria-label="Renommer la session"
                                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--foreground)] outline-none"
                                  />
                                  <button
                                    type="submit"
                                    aria-label="Valider le nom"
                                    className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--foreground)] text-[var(--background)]"
                                  >
                                    <Check className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    aria-label="Annuler"
                                    className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </form>
                              ) : isConfirmingDelete ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex flex-1 items-center justify-between gap-2 py-0.5"
                                >
                                  <span className="truncate text-xs text-rose-400">
                                    Supprimer cette session ?
                                  </span>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeleteSession(session.id);
                                        setConfirmDeleteId(null);
                                      }}
                                      className="cursor-pointer rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-400 hover:bg-rose-500/30"
                                    >
                                      Supprimer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="cursor-pointer rounded-lg px-2 py-1 text-[11px] text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                                    >
                                      Annuler
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      {session.pinned && (
                                        <Pin
                                          className="size-3 shrink-0"
                                          style={{ color: accentHex }}
                                        />
                                      )}
                                      <span className="truncate text-[13px] font-medium text-[var(--foreground)]">
                                        {session.title}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--foreground-muted)]">
                                      <span className="tabular-nums">
                                        {formatTimestamp(session.updatedAt)}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="tabular-nums">
                                        {session.messages.length} msg
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="truncate">
                                        {modelLabel}
                                      </span>
                                    </div>
                                  </div>

                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex shrink-0 items-center gap-0.5 opacity-80 transition-opacity group-hover:opacity-100"
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onTogglePin(session.id);
                                      }}
                                      title={
                                        session.pinned
                                          ? "Désépingler"
                                          : "Épingler"
                                      }
                                      aria-label={
                                        session.pinned
                                          ? "Désépingler"
                                          : "Épingler"
                                      }
                                      className={`flex size-6.5 cursor-pointer items-center justify-center rounded-md transition-colors ${
                                        session.pinned
                                          ? "text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                                          : "text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                                      }`}
                                    >
                                      <Pin className="size-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => startRename(session, e)}
                                      title="Renommer"
                                      aria-label="Renommer"
                                      className="flex size-6.5 cursor-pointer items-center justify-center rounded-md text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                                    >
                                      <Pencil className="size-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setConfirmDeleteId(session.id);
                                      }}
                                      title="Supprimer"
                                      aria-label="Supprimer"
                                      className="flex size-6.5 cursor-pointer items-center justify-center rounded-md text-[var(--foreground-muted)] transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                                    >
                                      <Trash2 className="size-3" />
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.aside>
              </>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div
      ref={rootRef}
      className="fixed top-4 right-4 z-30 flex items-center gap-2"
    >
      {/* Separate PDF Discussions History Bubble (independent from standard AI chat history) */}
      {pdfDiscussions.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setPdfHistoryOpen((prev) => !prev);
          }}
          aria-expanded={pdfHistoryOpen}
          aria-haspopup="dialog"
          title="Discussions PDF (historique séparé)"
          style={{
            borderColor: `rgba(${edgeCss}, ${pdfHistoryOpen ? "0.55" : "0.24"})`,
          }}
          className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border bg-[var(--surface-elevated)]/95 px-3 text-[12px] font-medium text-[var(--foreground)] shadow-lg backdrop-blur-md transition-colors hover:bg-[var(--surface-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
        >
          <FileText className="size-3.5 shrink-0" style={{ color: accentHex }} />
          <span className="hidden sm:inline">PDF</span>
          <span className="font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
            {pdfDiscussions.length}
          </span>
        </button>
      )}

      {/* Standalone New Session '+' button — always visible */}
      <button
        type="button"
        onClick={() => {
          onNewSession();
          setOpen(false);
          setPdfHistoryOpen(false);
        }}
        title="Nouvelle discussion"
        aria-label="Nouvelle discussion"
        style={{
          borderColor: `rgba(${edgeCss}, 0.24)`,
        }}
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border bg-[var(--surface-elevated)]/95 text-[var(--foreground)] shadow-lg backdrop-blur-md transition-colors hover:bg-[var(--surface-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
      >
        <Plus className="size-4" style={{ color: accentHex }} />
      </button>

      {/* Top-right History Bubble Trigger — opens the floating rounded sidebar */}
      <button
        type="button"
        onClick={() => {
          setPdfHistoryOpen(false);
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        style={{
          borderColor: `rgba(${edgeCss}, ${open ? "0.55" : "0.24"})`,
        }}
        className="flex h-9 max-w-[260px] cursor-pointer items-center gap-2 rounded-full border bg-[var(--surface-elevated)]/95 pr-2.5 pl-3 text-[13px] font-medium whitespace-nowrap text-[var(--foreground)] shadow-lg backdrop-blur-md transition-colors hover:bg-[var(--surface-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
      >
        <History className="size-3.5 shrink-0" style={{ color: accentHex }} />
        <span className="truncate">
          Historique<span className="hidden sm:inline"> des discussions</span>
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-[var(--foreground-muted)]" />
      </button>

      {/* Dedicated Separate PDF Discussions Popover */}
      <AnimatePresence>
        {pdfHistoryOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: "spring", duration: 0.28, bounce: 0.08 }}
            role="dialog"
            aria-label="Historique séparé des discussions PDF"
            className="absolute top-11 right-0 w-[340px] max-w-[calc(100vw-2rem)] origin-top-right rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
              <div>
                <div className="text-[13px] font-medium text-[var(--foreground)]">
                  Discussions PDF
                </div>
                <div className="text-[10px] text-[var(--foreground-muted)]">
                  Historique séparé du chat IA (3+ requêtes)
                </div>
              </div>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-0.5 font-mono text-[10px] text-[var(--foreground-muted)] tabular-nums">
                {pdfDiscussions.length}
              </span>
            </div>

            <div className="no-scrollbar max-h-[320px] space-y-1 overflow-y-auto p-1.5">
              {pdfDiscussions.map((thread) => {
                const preview =
                  thread.messages.find((m) => m.role === "assistant")?.text ||
                  thread.messages[0]?.text ||
                  "";
                return (
                  <div
                    key={thread.id}
                    onClick={() => {
                      setPdfHistoryOpen(false);
                      onOpenPdfDiscussion?.(thread);
                    }}
                    className="group flex cursor-pointer items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <FileText
                          className="size-3.5 shrink-0"
                          style={{ color: accentHex }}
                        />
                        <span className="truncate text-[12px] font-medium text-[var(--foreground)]">
                          {thread.fileName}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--foreground-muted)]">
                        <span className="tabular-nums">
                          {formatTimestamp(thread.updatedAt)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {thread.requestCount} req.
                        </span>
                        {thread.subjectName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">
                              {thread.subjectName}
                            </span>
                          </>
                        )}
                      </div>
                      {preview && (
                        <p className="mt-1 line-clamp-1 text-[11px] text-[var(--foreground-muted)]">
                          {preview.replace(/[#*$]/g, "")}
                        </p>
                      )}
                    </div>
                    {onDeletePdfDiscussion && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePdfDiscussion(thread.id);
                        }}
                        title="Supprimer"
                        aria-label="Supprimer cette discussion PDF"
                        className="mt-0.5 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--foreground-muted)] opacity-60 transition-opacity hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {drawerPortal}
    </div>
  );
};
