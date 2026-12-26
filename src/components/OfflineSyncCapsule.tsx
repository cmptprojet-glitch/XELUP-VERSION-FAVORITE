"use client";

import React, { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Wifi, WifiOff } from "lucide-react";
import {
  getOfflineSyncSnapshot,
  subscribeOfflineSync,
  type OfflineSyncPhase,
} from "../lib/offlineSyncQueue";

const PHASE_LABELS: Record<OfflineSyncPhase, string> = {
  online: "En ligne",
  offline: "Hors connexion",
  "back-online": "De retour en ligne",
  "all-synced": "Tout synchronisé",
};

/**
 * Compact glass status capsule inspired by the attached offline-sync-checklist spec.
 * Appears automatically while offline or while flushing queued tasks/flashcards/XP back online.
 */
export const OfflineSyncCapsule: React.FC<{
  isLight?: boolean;
}> = ({ isLight = false }) => {
  const snap = useSyncExternalStore(
    subscribeOfflineSync,
    getOfflineSyncSnapshot,
    getOfflineSyncSnapshot
  );

  const visible =
    !snap.isOnline ||
    snap.waitingCount > 0 ||
    snap.phase === "back-online" ||
    snap.phase === "all-synced";

  const isSynced = snap.phase === "all-synced";
  const isRecovering = snap.phase === "back-online" || isSynced;
  const waitingDots = Math.min(5, snap.waitingCount);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="offline-sync-capsule"
          initial={{ opacity: 0, y: -14, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.94 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-4 left-1/2 z-[260] -translate-x-1/2"
        >
          <motion.div
            layout
            transition={{ duration: 0.32, ease: [0.4, 0, 0.2, 1] }}
            style={{
              backdropFilter: "blur(32px) saturate(150%)",
              WebkitBackdropFilter: "blur(32px) saturate(150%)",
              boxShadow: isLight
                ? "inset 0 0 0 1px rgba(18,20,26,0.12), inset 0 1px 0 rgba(255,255,255,0.65), 0 16px 36px -14px rgba(18,20,26,0.22)"
                : "inset 0 0 0 1.5px rgba(255,255,255,0.09), inset 0 1.5px 0 rgba(255,255,255,0.14), 0 18px 42px -16px rgba(0,0,0,0.85)",
              backgroundColor: isRecovering
                ? isLight
                  ? "rgba(226, 243, 255, 0.88)"
                  : "rgba(32, 74, 108, 0.52)"
                : isLight
                  ? "rgba(255, 255, 255, 0.88)"
                  : "rgba(12, 13, 15, 0.62)",
              color: isLight ? "#0b1929" : "#f1f7fc",
            }}
            className="flex h-11 items-center gap-2.5 overflow-hidden rounded-full px-4"
          >
            {/* Cross-fading Wi-Fi / Wi-Fi Off icon */}
            <span className="relative inline-flex size-4 shrink-0 items-center justify-center">
              <motion.span
                initial={false}
                animate={{ opacity: isRecovering ? 0 : 1, scale: isRecovering ? 0.7 : 1 }}
                transition={{ duration: 0.25 }}
                className="absolute inset-0 flex items-center justify-center"
              >
                <WifiOff className="size-4" />
              </motion.span>
              <motion.span
                initial={false}
                animate={{ opacity: isRecovering ? 1 : 0, scale: isRecovering ? 1 : 0.7 }}
                transition={{ duration: 0.25 }}
                className="absolute inset-0 flex items-center justify-center"
              >
                <Wifi className="size-4" />
              </motion.span>
            </span>

            {/* Vertical mask-roll status label */}
            <span className="relative inline-grid h-5 overflow-hidden text-[12.5px] leading-5 font-medium whitespace-nowrap">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={snap.phase}
                  initial={{ y: "110%", opacity: 0 }}
                  animate={{ y: "0%", opacity: 1 }}
                  exit={{ y: "-110%", opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.4, 0, 0.2, 1] }}
                >
                  {PHASE_LABELS[snap.phase]}
                </motion.span>
              </AnimatePresence>
            </span>

            {/* Pending XP indicator while offline */}
            {snap.pendingXp > 0 && !isSynced && (
              <span
                className="font-mono text-[11px] font-semibold tabular-nums opacity-80"
              >
                +{snap.pendingXp} XP
              </span>
            )}

            {/* Animated queue dots dropping into the capsule */}
            <AnimatePresence initial={false}>
              {waitingDots > 0 && (
                <motion.div
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: "auto", opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.26, ease: [0.4, 0, 0.2, 1] }}
                  className="flex items-center gap-1 overflow-hidden pl-0.5"
                >
                  {Array.from({ length: waitingDots }).map((_, idx) => (
                    <motion.span
                      key={idx}
                      initial={{ scale: 0.3, y: 12, opacity: 0 }}
                      animate={{
                        scale: 1,
                        y: 0,
                        opacity: 1,
                        backgroundColor: isRecovering
                          ? isLight
                            ? "#0284c7"
                            : "#e2f3ff"
                          : isLight
                            ? "#475569"
                            : "rgba(120, 146, 170, 0.9)",
                        color: isRecovering
                          ? isLight
                            ? "#ffffff"
                            : "#041422"
                          : "#ffffff",
                      }}
                      exit={{ scale: 0.4, y: 16, opacity: 0 }}
                      transition={{
                        duration: 0.32,
                        delay: idx * 0.04,
                        ease: [0.4, 0, 0.2, 1],
                      }}
                      className="grid size-5 shrink-0 place-items-center rounded-full"
                    >
                      <Check className="size-3 stroke-[2.8]" />
                    </motion.span>
                  ))}
                  {snap.waitingCount > 5 && (
                    <span className="pl-0.5 font-mono text-[10.5px] font-semibold tabular-nums opacity-75">
                      +{snap.waitingCount - 5}
                    </span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Inline vertical-roll sync badge for task rows ("En attente" -> "Synchronisé").
 */
export const OfflineRowSyncBadge: React.FC<{
  status: "waiting" | "synced" | null;
}> = ({ status }) => {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {status && (
        <motion.span
          key={status}
          initial={{ y: "90%", opacity: 0 }}
          animate={{ y: "0%", opacity: status === "synced" ? 0.92 : 0.62 }}
          exit={{ y: "-90%", opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
          className="shrink-0 text-[10.5px] font-medium whitespace-nowrap tabular-nums"
          style={{
            color:
              status === "synced" ? "#10b981" : "var(--foreground-muted)",
          }}
        >
          {status === "synced" ? "Synchronisé" : "En attente"}
        </motion.span>
      )}
    </AnimatePresence>
  );
};

export default OfflineSyncCapsule;
