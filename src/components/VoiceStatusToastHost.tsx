"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Volume2, X } from "lucide-react";
import {
  VOICE_NOTICE_EVENT,
  type VoiceNoticePayload,
} from "../lib/voiceOrchestrator";
import type { ColorThemeMode } from "../types/themeMode";

interface VoiceStatusToastHostProps {
  themeMode?: ColorThemeMode;
  accentHex?: string;
}

export const VoiceStatusToastHost: React.FC<VoiceStatusToastHostProps> = ({
  themeMode = "dark",
  accentHex = "#38bdf8",
}) => {
  const isLight = themeMode === "light";
  const [notice, setNotice] = useState<VoiceNoticePayload | null>(null);

  useEffect(() => {
    let dismissTimer: number | null = null;
    const handleNotice = (e: Event) => {
      const detail = (e as CustomEvent<VoiceNoticePayload>).detail;
      if (!detail) return;
      setNotice(detail);
      if (dismissTimer) window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => {
        setNotice((cur) => (cur?.id === detail.id ? null : cur));
      }, 6200);
    };
    window.addEventListener(VOICE_NOTICE_EVENT, handleNotice);
    return () => {
      window.removeEventListener(VOICE_NOTICE_EVENT, handleNotice);
      if (dismissTimer) window.clearTimeout(dismissTimer);
    };
  }, []);

  const isError = notice?.kind === "error";

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-4 left-1/2 z-[150] flex w-full max-w-md -translate-x-1/2 justify-center px-3"
    >
      <AnimatePresence>
        {notice && (
          <motion.div
            key={notice.id}
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            className={`pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-xl backdrop-blur-xl ${
              isLight
                ? "border-black/10 bg-white/95 text-slate-900"
                : "border-white/14 bg-[#121621]/94 text-white"
            }`}
            style={{
              borderColor: isError ? "rgba(244,63,94,0.45)" : `${accentHex}4d`,
            }}
          >
            <div
              className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full"
              style={{
                backgroundColor: isError
                  ? "rgba(244,63,94,0.16)"
                  : `${accentHex}24`,
                color: isError ? "#f43f5e" : accentHex,
              }}
            >
              {isError ? (
                <AlertTriangle className="size-3.5" />
              ) : (
                <Volume2 className="size-3.5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold leading-snug">
                {notice.title}
              </div>
              <p
                className={`mt-0.5 text-[11px] leading-relaxed ${
                  isLight ? "text-slate-600" : "text-white/70"
                }`}
              >
                {notice.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Fermer la notification vocale"
              className={`mt-0.5 inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity ${
                isLight
                  ? "text-slate-500 hover:bg-black/6 hover:text-slate-900"
                  : "text-white/55 hover:bg-white/10 hover:text-white"
              }`}
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default VoiceStatusToastHost;
