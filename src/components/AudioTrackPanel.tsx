"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Download,
  Loader2,
  Mic,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/requestGuard";
import {
  startVoiceRecording,
  type ActiveVoiceRecording,
} from "../lib/voiceInput";
import {
  ASSISTANT_VOICE_UPDATED_EVENT,
  detectSpokenLanguage,
  getActiveAssistantVoice,
  loadAssistantVoicePrefs,
} from "../lib/assistantVoiceStore";
import {
  orchestrateVoiceSpeak,
  type OrchestratedVoiceHandle,
} from "../lib/voiceOrchestrator";
import type { ColorThemeMode } from "../types/themeMode";

export interface AudioTrackPanelProps {
  text: string;
  title?: string;
  themeMode?: ColorThemeMode;
  accentHex?: string;
  onClose?: () => void;
  /** Optional callback when user speaks via the integrated microphone button */
  onMicTranscript?: (spokenText: string) => void;
  autoPlay?: boolean;
}

export const AudioTrackPanel: React.FC<AudioTrackPanelProps> = ({
  text,
  title = "Note audio",
  themeMode = "dark",
  accentHex = "#38bdf8",
  onClose,
  onMicTranscript,
  autoPlay = false,
}) => {
  const isLight = themeMode === "light";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState("note-audio.wav");
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [activeVoiceName, setActiveVoiceName] = useState(
    () => getActiveAssistantVoice().name
  );
  const recorderRef = useRef<ActiveVoiceRecording | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const backupHandleRef = useRef<OrchestratedVoiceHandle | null>(null);
  const [backupPlaying, setBackupPlaying] = useState(false);

  useEffect(() => {
    const syncVoice = () => setActiveVoiceName(getActiveAssistantVoice().name);
    window.addEventListener(ASSISTANT_VOICE_UPDATED_EVENT, syncVoice);
    return () =>
      window.removeEventListener(ASSISTANT_VOICE_UPDATED_EVENT, syncVoice);
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      recorderRef.current = null;
      backupHandleRef.current?.stop();
      backupHandleRef.current = null;
    };
  }, []);

  const handleGenerate = async () => {
    const clean = text.trim();
    if (!clean || loading) return;
    if (backupPlaying && backupHandleRef.current) {
      backupHandleRef.current.stop();
      backupHandleRef.current = null;
      setBackupPlaying(false);
      return;
    }
    setLoading(true);
    setError(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    try {
      const prefs = loadAssistantVoicePrefs();
      const voice = getActiveAssistantVoice();
      const lang = detectSpokenLanguage(clean, prefs.language);
      const res = await apiFetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: clean,
          voice: voice.geminiVoice,
          language: lang === "en" ? "en-US" : "fr-FR",
          style: lang === "en" ? voice.styleEn : voice.styleFr,
          title,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 || data?.code === "TTS_QUOTA_EXCEEDED" || data?.fallbackRecommended) {
          setLoading(false);
          setBackupPlaying(true);
          const handle = orchestrateVoiceSpeak({
            text: clean,
            preferStream: false,
            title,
            onEnd: () => setBackupPlaying(false),
            onError: () => setBackupPlaying(false),
          });
          backupHandleRef.current = handle;
          await handle.done;
          if (backupHandleRef.current === handle) {
            backupHandleRef.current = null;
          }
          setBackupPlaying(false);
          return;
        }
        throw new Error(
          data?.error || "Impossible de générer la piste audio."
        );
      }
      const binary = atob(String(data.audioBase64 || ""));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], {
        type: String(data.mimeType || "audio/wav"),
      });
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      setFileName(String(data.fileName || "note-audio.wav"));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erreur pendant la synthèse vocale."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleToggleMic = async () => {
    if (!onMicTranscript || transcribing) return;
    setError(null);
    if (recording) {
      const active = recorderRef.current;
      recorderRef.current = null;
      setRecording(false);
      if (!active) return;
      setTranscribing(true);
      try {
        const spoken = await active.stop();
        if (spoken) {
          onMicTranscript(spoken);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de comprendre l'enregistrement."
        );
      } finally {
        setTranscribing(false);
      }
      return;
    }

    try {
      const active = await startVoiceRecording();
      recorderRef.current = active;
      setRecording(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Accès au microphone refusé ou indisponible."
      );
    }
  };

  const handleDownload = () => {
    if (!audioUrl) return;
    const a = document.createElement("a");
    a.href = audioUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const cardCls = isLight
    ? "border-black/10 bg-white/95 text-slate-900 shadow-[0_12px_32px_-10px_rgba(15,23,42,0.18)] backdrop-blur-xl"
    : "border-white/14 bg-[#12151e]/94 text-white shadow-[0_16px_42px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl";
  const btnCls = isLight
    ? "border-black/12 bg-slate-50 text-slate-900 hover:bg-slate-100"
    : "border-white/15 bg-[#181c26] text-white hover:bg-[#202634]";
  const mutedCls = isLight ? "text-slate-500" : "text-white/60";

  return (
    <div className={`flex flex-col gap-2.5 rounded-2xl border p-3 ${cardCls}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Volume2 className="size-4 shrink-0" style={{ color: accentHex }} />
          <span className="text-xs font-bold">Écouter &amp; Parler</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              if (audioElRef.current) {
                audioElRef.current.pause();
                audioElRef.current.currentTime = 0;
              }
              if (backupHandleRef.current) {
                backupHandleRef.current.stop();
                backupHandleRef.current = null;
              }
              setBackupPlaying(false);
              recorderRef.current?.cancel();
              recorderRef.current = null;
              setRecording(false);
              onClose();
            }}
            aria-label="Fermer le lecteur audio"
            className={`flex size-6 cursor-pointer items-center justify-center rounded-full ${
              isLight ? "hover:bg-black/6" : "hover:bg-white/10"
            }`}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={loading || !text.trim()}
          onClick={() => void handleGenerate()}
          style={{ backgroundColor: accentHex }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Synthèse…
            </>
          ) : backupPlaying ? (
            <>
              <Square className="size-3 fill-current" />
              Arrêter
            </>
          ) : (
            <>
              <Volume2 className="size-3.5" />
              {audioUrl ? "Relire" : "Écouter"}
            </>
          )}
        </button>

        {onMicTranscript && (
          <button
            type="button"
            disabled={transcribing}
            onClick={() => void handleToggleMic()}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-[11.5px] font-semibold transition-colors disabled:opacity-50 ${
              recording
                ? "border-rose-500/50 bg-rose-500 text-white"
                : btnCls
            }`}
            title={
              recording
                ? "Arrêter et envoyer votre question vocale"
                : "Parler pour demander une explication à l'IA"
            }
          >
            {transcribing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : recording ? (
              <Square className="size-3 fill-current" />
            ) : (
              <Mic className="size-3.5" style={{ color: accentHex }} />
            )}
            <span>
              {transcribing
                ? "Écoute…"
                : recording
                  ? "Envoyer"
                  : "Parler"}
            </span>
          </button>
        )}

        <span className={`ml-auto text-[10.5px] ${mutedCls}`}>
          Voix {activeVoiceName}
        </span>
      </div>

      {error && <p className="text-[11px] text-rose-500">{error}</p>}

      {audioUrl && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <audio
            ref={audioElRef}
            src={audioUrl}
            controls
            autoPlay={autoPlay}
            onLoadedMetadata={() => {
              if (audioElRef.current) {
                audioElRef.current.playbackRate =
                  loadAssistantVoicePrefs().speakingRate || 1.0;
              }
            }}
            className="h-9 min-w-[200px] flex-1"
          />
          <button
            type="button"
            onClick={handleDownload}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${btnCls}`}
          >
            <Download className="size-3" />
            .WAV
          </button>
        </div>
      )}
    </div>
  );
};
