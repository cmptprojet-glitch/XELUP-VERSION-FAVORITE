"use client";

import { CloudAccountCard } from "../cloud/CloudStatus.tsx";
import { IS_CLOUD } from "../cloud/net.ts";
import { BillingPanel } from "../cloud/BillingPanel.tsx";
import { IntegrationsPanel } from "../cloud/IntegrationsPanel.tsx";
import { DeleteAccountPanel, SecurityPanel } from "../cloud/SecurityPanel.tsx";
import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Globe,
  Highlighter,
  Image as ImageIcon,
  Laptop,
  Loader2,
  Lock,
  Mic,
  Moon,
  Palette,
  Plug,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Trash2,
  UploadCloud,
  User,
  Volume2,
} from "lucide-react";
import {
  DEFAULT_MARKER_SETTINGS,
  MARKER_PRESETS,
  MARKER_ROLE_HIGHLIGHT_COLORS,
  MARKER_ROLE_META,
  MARK_TYPE_META,
  applyMarkerPreset,
  type MarkerPresetId,
  type MarkerRoleAction,
  type MarkerRoleKey,
  type MarkerSettingsConfig,
} from "../types/markerSettings";
import {
  getThemeActionColors,
  resolveSidebarTheme,
  SIDEBAR_THEME_PRESETS,
  type SidebarThemeConfig,
  type SidebarThemePresetId,
} from "../types/sidebarTheme";
import { type ColorThemeMode } from "../types/themeMode";
import {
  DEFAULT_PROFILE_IDENTITY,
  getProfileFullName,
  getProfileInitials,
  loadProfileIdentity,
  saveProfileIdentity,
  type StoredProfileIdentity,
} from "../lib/profileIdentity";
import {
  SCHEDULE_NOTIFS_PREF_EVENT,
  isScheduleNotificationsEnabled,
  setScheduleNotificationsEnabled,
} from "./ScheduleNotificationsHost";
import {
  ASSISTANT_VOICES,
  loadAssistantVoicePrefs,
  saveAssistantVoicePrefs,
  type AssistantVoiceId,
  type AssistantVoicePrefs,
} from "../lib/assistantVoiceStore";
import {
  orchestrateVoiceSpeak,
  unlockBaseSpeechSynthesis,
  type OrchestratedVoiceHandle,
} from "../lib/voiceOrchestrator";
import {
  getPermissionStateLabel,
  queryAllPermissions,
  requestPermission,
  sendLocalNotification,
  type DevicePermissionKind,
  type DevicePermissionsSnapshot,
  type DevicePermissionState,
} from "../lib/permissions";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Separator } from "./ui/separator";
import { Settings2, type Settings2NavItem } from "./ui/settings-2";
import { Switch } from "./ui/switch";
import { Mark, MarkerText, type MarkType } from "./ui/kokonut-marker-text";

interface ProfileSettingsPageProps {
  level: number;
  xp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  sidebarTheme: SidebarThemeConfig;
  onChangeSidebarTheme: (next: SidebarThemeConfig) => void;
  themeMode: ColorThemeMode;
  onChangeThemeMode: (mode: ColorThemeMode) => void;
  markerSettings: MarkerSettingsConfig;
  onChangeMarkerSettings: (next: MarkerSettingsConfig) => void;
}

type SettingsTabId =
  | "profile"
  | "security"
  | "notifications"
  | "permissions"
  | "billing"
  | "team"
  | "integrations"
  | "api"
  | "appearance"
  | "annotations";

interface StoredNotificationsState {
  dndEnabled: boolean;
  dndStart: string;
  dndEnd: string;
}
const NOTIFS_STORAGE_KEY = "atelier_noir_notifications_prefs_v1";

const DEFAULT_NOTIFICATIONS_STATE: StoredNotificationsState = {
  dndEnabled: false,
  dndStart: "22:00",
  dndEnd: "07:30",
};

function safeLoadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<T>;
    if (Array.isArray(fallback)) {
      return Array.isArray(parsed) ? (parsed as T) : fallback;
    }
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

function safeSaveJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

const STUDY_LEVELS = [
  "Seconde",
  "Première générale",
  "Première technologique",
  "Terminale générale",
  "Terminale technologique",
  "Bac professionnel",
  "BTS",
  "BUT",
  "Classe préparatoire",
  "Licence",
  "Master",
];

const PRESET_ORDER: Exclude<SidebarThemePresetId, "custom">[] = [
  "orange",
  "monochrome",
  "cobalt",
  "violet",
  "emerald",
];

const MARK_TYPE_ORDER: MarkType[] = [
  "highlight",
  "underline",
  "circle",
  "box",
  "strike",
];

const MARKER_PRESET_ORDER: Exclude<MarkerPresetId, "custom">[] = [
  "general",
  "step_by_step",
  "minimal",
  "review",
];

const ROLE_ORDER: MarkerRoleKey[] = [
  "definitions",
  "steps",
  "criticalTerms",
  "conclusions",
  "mistakes",
];

const ACTION_OPTIONS: Array<{ value: MarkerRoleAction; label: string }> = [
  { value: "underline", label: "Souligner" },
  { value: "highlight", label: "Surligner" },
  { value: "circle", label: "Entourer" },
  { value: "box", label: "Encadrer" },
  { value: "strike", label: "Barrer" },
  { value: "none", label: "Aucun" },
];

const SETTINGS_NAV: Settings2NavItem[] = [
  {
    id: "profile",
    label: "Compte",
    icon: User,
    links: [
      { id: "profil", label: "Profil" },
      { id: "language", label: "Langue & région" },
      { id: "assistant-voice", label: "Voix de l'assistant" },
      { id: "danger-zone", label: "Réinitialiser ou supprimer" },
    ],
  },
  ...(IS_CLOUD
    ? [
        { id: "security", label: "Sécurité", icon: Lock },
        { id: "integrations", label: "Services reliés", icon: Plug },
        { id: "billing", label: "Abonnement", icon: CreditCard },
      ]
    : []),
  { id: "notifications", label: "Rappels", icon: Bell },
  { id: "permissions", label: "Autorisations", icon: ShieldCheck },
  { id: "appearance", label: "Apparence", icon: Palette },
  { id: "annotations", label: "Surlignage des réponses", icon: Highlighter },
];

function useHorizontalSwipe(onPrev: () => void, onNext: () => void) {
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  const onPointerDown = (e: React.PointerEvent) => {
    if (
      e.target instanceof HTMLElement &&
      e.target.closest("input, textarea, label, select")
    ) {
      startRef.current = null;
      return;
    }
    startRef.current = { x: e.clientX, y: e.clientY };
    swipedRef.current = false;

    const handleWindowUp = (ev: PointerEvent) => {
      window.removeEventListener("pointerup", handleWindowUp);
      window.removeEventListener("pointercancel", handleWindowCancel);
      if (!startRef.current) return;
      const dx = ev.clientX - startRef.current.x;
      const dy = ev.clientY - startRef.current.y;
      startRef.current = null;
      if (Math.abs(dx) >= 22 && Math.abs(dx) > Math.abs(dy)) {
        swipedRef.current = true;
        if (dx < 0) onNext();
        else onPrev();
      }
    };
    const handleWindowCancel = () => {
      window.removeEventListener("pointerup", handleWindowUp);
      window.removeEventListener("pointercancel", handleWindowCancel);
      startRef.current = null;
    };
    window.addEventListener("pointerup", handleWindowUp);
    window.addEventListener("pointercancel", handleWindowCancel);
  };

  const onPointerUp = () => {
    // handled reliably by window pointerup
  };

  return {
    onPointerDown,
    onPointerUp,
    consumeSwiped: () => {
      const wasSwiped = swipedRef.current;
      swipedRef.current = false;
      return wasSwiped;
    },
  };
}

interface SwipeStyleButtonProps {
  value: MarkerRoleAction;
  markerStyles: MarkerSettingsConfig["styles"];
  onChange: (next: MarkerRoleAction) => void;
}

function SwipeStyleButton({
  value,
  markerStyles,
  onChange,
}: SwipeStyleButtonProps) {
  const [dir, setDir] = useState<1 | -1>(1);
  const currentIdx = Math.max(
    0,
    ACTION_OPTIONS.findIndex((o) => o.value === value)
  );
  const currentOpt = ACTION_OPTIONS[currentIdx] ?? ACTION_OPTIONS[0];
  const activeColor =
    currentOpt.value !== "none"
      ? markerStyles[currentOpt.value]?.color
      : undefined;

  const step = (delta: 1 | -1) => {
    setDir(delta);
    const nextIdx =
      (currentIdx + delta + ACTION_OPTIONS.length) % ACTION_OPTIONS.length;
    onChange(ACTION_OPTIONS[nextIdx].value);
  };

  const swipe = useHorizontalSwipe(
    () => step(-1),
    () => step(1)
  );

  return (
    <div
      onPointerDown={swipe.onPointerDown}
      onPointerUp={swipe.onPointerUp}
      style={
        activeColor
          ? {
              borderColor: `${activeColor}66`,
              boxShadow: `inset 0 -2px 0 ${activeColor}`,
            }
          : undefined
      }
      className="inline-flex shrink-0 touch-pan-y select-none items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5 shadow-xs transition-colors"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          step(-1);
        }}
        aria-label="Style précédent"
        className="flex size-7 cursor-pointer items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
      >
        <ChevronLeft className="size-3.5" />
      </button>

      <button
        type="button"
        onClick={() => {
          if (swipe.consumeSwiped()) return;
          step(1);
        }}
        title="Glissez ou cliquez pour changer de style"
        className="relative flex h-7 w-28 cursor-pointer items-center justify-center overflow-hidden rounded-lg px-2 text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-subtle)]/70"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={currentOpt.value}
            initial={{ opacity: 0, x: dir * 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -18 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {activeColor && (
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: activeColor }}
              />
            )}
            <span>{currentOpt.label}</span>
          </motion.span>
        </AnimatePresence>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          step(1);
        }}
        aria-label="Style suivant"
        className="flex size-7 cursor-pointer items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
      >
        <ChevronRight className="size-3.5" />
      </button>
    </div>
  );
}

export const ProfileSettingsPage: React.FC<ProfileSettingsPageProps> = ({
  level,
  xp,
  xpIntoLevel,
  xpForNextLevel,
  sidebarTheme,
  onChangeSidebarTheme,
  themeMode,
  onChangeThemeMode,
  markerSettings,
  onChangeMarkerSettings,
}) => {
  const activePalette = resolveSidebarTheme(sidebarTheme);
  const themeColors = getThemeActionColors(activePalette, themeMode);
  const edgeCss = activePalette.edgeRgb.replace(/ /g, ",");
  const hotCss = activePalette.hotRgb.replace(/ /g, ",");
  const isLight = themeMode === "light";

  const [activeTab, setActiveTab] = useState<SettingsTabId>("profile");
  const [activeSubId, setActiveSubId] = useState<string>("profil");
  const [highlightedSubId, setHighlightedSubId] = useState<string | null>(null);

  const [profile, setProfile] = useState<StoredProfileIdentity>(() =>
    loadProfileIdentity()
  );
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetNotice, setResetNotice] = useState(false);
  const [previewRound, setPreviewRound] = useState(0);

  // Assistant Voice State
  const [voicePrefs, setVoicePrefs] = useState<AssistantVoicePrefs>(() =>
    loadAssistantVoicePrefs()
  );
  const [previewingVoiceId, setPreviewingVoiceId] =
    useState<AssistantVoiceId | null>(null);
  const [previewLoadingVoiceId, setPreviewLoadingVoiceId] =
    useState<AssistantVoiceId | null>(null);
  const [voicePreviewError, setVoicePreviewError] = useState<string | null>(
    null
  );
  const voicePreviewHandleRef = useRef<OrchestratedVoiceHandle | null>(null);
  const voicePreviewAbortRef = useRef<AbortController | null>(null);

  const stopVoicePreview = () => {
    voicePreviewAbortRef.current?.abort();
    voicePreviewAbortRef.current = null;
    if (voicePreviewHandleRef.current) {
      voicePreviewHandleRef.current.stop();
      voicePreviewHandleRef.current = null;
    }
    setPreviewLoadingVoiceId(null);
    setPreviewingVoiceId(null);
  };

  useEffect(() => {
    return () => {
      voicePreviewAbortRef.current?.abort();
      if (voicePreviewHandleRef.current) {
        voicePreviewHandleRef.current.stop();
        voicePreviewHandleRef.current = null;
      }
    };
  }, []);

  const handleUpdateVoicePrefs = (patch: Partial<AssistantVoicePrefs>) => {
    setVoicePrefs((prev) => {
      const next = saveAssistantVoicePrefs({ ...prev, ...patch });
      return next;
    });
  };

  const handlePreviewVoice = async (voiceId: AssistantVoiceId) => {
    unlockBaseSpeechSynthesis();
    if (
      previewingVoiceId === voiceId ||
      previewLoadingVoiceId === voiceId
    ) {
      stopVoicePreview();
      return;
    }
    stopVoicePreview();
    setVoicePreviewError(null);
    const option = ASSISTANT_VOICES.find((v) => v.id === voiceId);
    if (!option) return;

    const controller = new AbortController();
    voicePreviewAbortRef.current = controller;
    setPreviewLoadingVoiceId(voiceId);

    const previewLang = voicePrefs.language === "en" ? "en" : "fr";
    const sampleText =
      previewLang === "en" ? option.sampleEn : option.sampleFr;

    try {
      const handle = orchestrateVoiceSpeak({
        text: sampleText,
        voiceId,
        language: previewLang,
        signal: controller.signal,
        title: `preview-${voiceId}`,
        onStart: () => {
          if (!controller.signal.aborted) {
            setPreviewLoadingVoiceId(null);
            setPreviewingVoiceId(voiceId);
          }
        },
        onFallback: () => {
          if (!controller.signal.aborted) {
            setPreviewLoadingVoiceId(null);
            setPreviewingVoiceId(voiceId);
          }
        },
        onError: () => {
          if (!controller.signal.aborted) {
            setVoicePreviewError("Synthèse vocale temporairement indisponible.");
          }
        },
      });
      voicePreviewHandleRef.current = handle;
      await handle.done;
      if (voicePreviewHandleRef.current === handle) {
        voicePreviewHandleRef.current = null;
      }
      if (!controller.signal.aborted) {
        setPreviewLoadingVoiceId(null);
        setPreviewingVoiceId(null);
      }
    } catch {
      if (!controller.signal.aborted) {
        stopVoicePreview();
        setVoicePreviewError("Synthèse vocale temporairement indisponible.");
      }
    }
  };

  // Device Revocation Auth Challenge State (Password OR unique 6-digit code)
  // Notifications State (push synced with ScheduleNotificationsHost)
  const [notifications, setNotifications] = useState<StoredNotificationsState>(
    () => safeLoadJson(NOTIFS_STORAGE_KEY, DEFAULT_NOTIFICATIONS_STATE)
  );
  const [pushEnabled, setPushEnabled] = useState<boolean>(() =>
    isScheduleNotificationsEnabled()
  );
  const [pushPermissionStatus, setPushPermissionStatus] = useState<string>(
    () => {
      if (typeof window === "undefined" || !("Notification" in window)) {
        return "Non supporté par ce navigateur";
      }
      if (Notification.permission === "granted") return "Autorisées";
      if (Notification.permission === "denied") return "Bloquées";
      return "En attente d'autorisation";
    }
  );
  const [devicePermissions, setDevicePermissions] =
    useState<DevicePermissionsSnapshot>({
      microphone: "prompt",
      camera: "prompt",
      notifications:
        typeof window !== "undefined" && "Notification" in window
          ? Notification.permission === "granted"
            ? "granted"
            : Notification.permission === "denied"
              ? "denied"
              : "prompt"
          : "unsupported",
    });
  const [requestingPerm, setRequestingPerm] =
    useState<DevicePermissionKind | null>(null);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void queryAllPermissions().then((snapshot) => {
      if (!cancelled) {
        setDevicePermissions(snapshot);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Team State

  // Carousel indices + slide directions
  const [themeSlideIdx, setThemeSlideIdx] = useState<number>(() => {
    if (sidebarTheme.presetId === "custom") return PRESET_ORDER.length;
    const found = PRESET_ORDER.indexOf(sidebarTheme.presetId);
    return found >= 0 ? found : 0;
  });
  const [themeSlideDir, setThemeSlideDir] = useState<1 | -1>(1);

  const [explanationSlideIdx, setExplanationSlideIdx] = useState<number>(() => {
    if (markerSettings.presetId === "custom") return 0;
    const found = MARKER_PRESET_ORDER.indexOf(markerSettings.presetId);
    return found >= 0 ? found : 0;
  });
  const [explanationSlideDir, setExplanationSlideDir] = useState<1 | -1>(1);

  const [markerStyleIdx, setMarkerStyleIdx] = useState(0);
  const [markerStyleDir, setMarkerStyleDir] = useState<1 | -1>(1);

  // Sync schedule notifications preference across components
  useEffect(() => {
    const syncPref = () => setPushEnabled(isScheduleNotificationsEnabled());
    window.addEventListener(SCHEDULE_NOTIFS_PREF_EVENT, syncPref);
    return () => window.removeEventListener(SCHEDULE_NOTIFS_PREF_EVENT, syncPref);
  }, []);

  useEffect(() => {
    safeSaveJson(NOTIFS_STORAGE_KEY, notifications);
  }, [notifications]);

  const handleSelectSection = (id: string) => {
    const tabId = id as SettingsTabId;
    setActiveTab(tabId);
    const nav = SETTINGS_NAV.find((item) => item.id === tabId);
    if (nav?.links && nav.links.length > 0) {
      if (tabId !== activeTab || !nav.links.some((l) => l.id === activeSubId)) {
        setActiveSubId(nav.links[0].id);
      }
    } else {
      setActiveSubId("");
    }
  };

  const handleSelectSubItem = (sectionId: string, subId: string) => {
    setActiveTab(sectionId as SettingsTabId);
    setActiveSubId(subId);
    setHighlightedSubId(subId);
    window.setTimeout(() => {
      setHighlightedSubId((curr) => (curr === subId ? null : curr));
    }, 900);
  };

  const subCardHighlightClass = (subId: string) =>
    highlightedSubId === subId
      ? "ring-2 ring-[var(--border-strong)] border-[var(--border-strong)]"
      : "border-[var(--border-subtle)]";

  const handleSaveProfile = () => {
    const first =
      profile.firstName.trim() || DEFAULT_PROFILE_IDENTITY.firstName;
    const last = profile.lastName.trim() || DEFAULT_PROFILE_IDENTITY.lastName;
    const clean: StoredProfileIdentity = {
      firstName: first,
      lastName: last,
      displayName: profile.displayName.trim() || `${first} ${last}`.trim(),
      avatarUrl: profile.avatarUrl,
      email: profile.email.trim() || DEFAULT_PROFILE_IDENTITY.email,
      role: profile.role.trim() || DEFAULT_PROFILE_IDENTITY.role,
      language: profile.language || DEFAULT_PROFILE_IDENTITY.language,
      timezone: profile.timezone || DEFAULT_PROFILE_IDENTITY.timezone,
      showOnlineStatus: profile.showOnlineStatus,
    };
    setProfile(clean);
    saveProfileIdentity(clean);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAvatarNotice("Sélectionnez un fichier image (PNG, JPG, WebP).");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) return;
      const img = new Image();
      img.onload = () => {
        const size = 240;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const compressed = canvas.toDataURL("image/jpeg", 0.85);
        setProfile((prev) => {
          const next = { ...prev, avatarUrl: compressed };
          saveProfileIdentity(next);
          return next;
        });
        setAvatarNotice("Avatar mis à jour.");
        window.setTimeout(() => setAvatarNotice(null), 2000);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setProfile((prev) => {
      const next = { ...prev, avatarUrl: "" };
      saveProfileIdentity(next);
      return next;
    });
    setAvatarNotice("Avatar supprimé.");
    window.setTimeout(() => setAvatarNotice(null), 1800);
  };

  const handleTogglePushNotifications = async (checked: boolean) => {
    setPushEnabled(checked);
    setScheduleNotificationsEnabled(checked);
    if (checked) {
      const result = await requestPermission("notifications");
      setDevicePermissions((prev) => ({
        ...prev,
        notifications: result.state,
      }));
      setPushPermissionStatus(
        result.state === "granted"
          ? "Autorisées"
          : result.state === "denied"
            ? "Bloquées"
            : result.state === "unsupported"
              ? "Non supporté par ce navigateur"
              : "En attente d'autorisation"
      );
    }
  };

  const handleRequestDevicePermission = async (kind: DevicePermissionKind) => {
    setRequestingPerm(kind);
    setPermFeedback(null);
    const result = await requestPermission(kind);
    setRequestingPerm(null);
    setDevicePermissions((prev) => ({ ...prev, [kind]: result.state }));
    if (kind === "notifications") {
      setPushPermissionStatus(
        result.state === "granted"
          ? "Autorisées"
          : result.state === "denied"
            ? "Bloquées"
            : result.state === "unsupported"
              ? "Non supporté par ce navigateur"
              : "En attente d'autorisation"
      );
      if (result.state === "granted") {
        setPushEnabled(true);
        setScheduleNotificationsEnabled(true);
        sendLocalNotification("Notifications activées", {
          body: "Vous recevrez vos rappels de révision et de minuteurs.",
          tag: "xelup-perm-test",
        });
      }
    }
    if (result.error) {
      setPermFeedback(result.error);
    } else if (result.state === "granted") {
      const label =
        kind === "microphone"
          ? "Microphone"
          : kind === "camera"
            ? "Caméra"
            : "Notifications";
      setPermFeedback(`${label} autorisé avec succès.`);
      window.setTimeout(() => setPermFeedback(null), 2600);
    }
  };

  const handleResetAll = () => {
    setNotifications(DEFAULT_NOTIFICATIONS_STATE);
    setScheduleNotificationsEnabled(true);
    setPushEnabled(true);
    onChangeSidebarTheme({
      presetId: "orange",
      customHex: "#ff8a4c",
    });
    setThemeSlideIdx(0);
    onChangeThemeMode("dark");
    onChangeMarkerSettings(DEFAULT_MARKER_SETTINGS);
    setExplanationSlideIdx(0);
    setMarkerStyleIdx(0);
    setPreviewRound((r) => r + 1);
    setResetDialogOpen(false);
    setResetNotice(true);
    window.setTimeout(() => setResetNotice(false), 2600);
  };

  const totalThemeSlides = PRESET_ORDER.length + 1;
  const goToThemeSlide = (nextIdx: number, dir?: 1 | -1) => {
    const normalized =
      ((nextIdx % totalThemeSlides) + totalThemeSlides) % totalThemeSlides;
    setThemeSlideDir(dir ?? (normalized >= themeSlideIdx ? 1 : -1));
    setThemeSlideIdx(normalized);
    if (normalized < PRESET_ORDER.length) {
      onChangeSidebarTheme({
        ...sidebarTheme,
        presetId: PRESET_ORDER[normalized],
      });
    } else {
      onChangeSidebarTheme({
        ...sidebarTheme,
        presetId: "custom",
      });
    }
  };

  const themeSwipe = useHorizontalSwipe(
    () => goToThemeSlide(themeSlideIdx - 1, -1),
    () => goToThemeSlide(themeSlideIdx + 1, 1)
  );

  const goToExplanationSlide = (nextIdx: number, dir?: 1 | -1) => {
    const total = MARKER_PRESET_ORDER.length;
    const normalized = ((nextIdx % total) + total) % total;
    setExplanationSlideDir(
      dir ?? (normalized >= explanationSlideIdx ? 1 : -1)
    );
    setExplanationSlideIdx(normalized);
    const pid = MARKER_PRESET_ORDER[normalized];
    onChangeMarkerSettings(applyMarkerPreset(markerSettings, pid));
    setPreviewRound((r) => r + 1);
  };

  const explanationSwipe = useHorizontalSwipe(
    () => goToExplanationSlide(explanationSlideIdx - 1, -1),
    () => goToExplanationSlide(explanationSlideIdx + 1, 1)
  );

  const goToMarkerStyleSlide = (nextIdx: number, dir?: 1 | -1) => {
    const total = MARK_TYPE_ORDER.length;
    const normalized = ((nextIdx % total) + total) % total;
    setMarkerStyleDir(dir ?? (normalized >= markerStyleIdx ? 1 : -1));
    setMarkerStyleIdx(normalized);
  };

  const markerStyleSwipe = useHorizontalSwipe(
    () => goToMarkerStyleSlide(markerStyleIdx - 1, -1),
    () => goToMarkerStyleSlide(markerStyleIdx + 1, 1)
  );

  const handleToggleMasterMarkers = (checked: boolean) => {
    onChangeMarkerSettings({
      ...markerSettings,
      enabled: checked,
    });
    setPreviewRound((r) => r + 1);
  };

  const handleToggleMarkStyle = (type: MarkType, checked: boolean) => {
    onChangeMarkerSettings({
      ...markerSettings,
      presetId: "custom",
      styles: {
        ...markerSettings.styles,
        [type]: {
          ...markerSettings.styles[type],
          enabled: checked,
        },
      },
    });
    setPreviewRound((r) => r + 1);
  };

  const handleChangeMarkColor = (type: MarkType, color: string) => {
    onChangeMarkerSettings({
      ...markerSettings,
      styles: {
        ...markerSettings.styles,
        [type]: {
          ...markerSettings.styles[type],
          color,
        },
      },
    });
  };

  const handleChangeRoleAction = (
    roleKey: MarkerRoleKey,
    action: MarkerRoleAction
  ) => {
    const nextStyles = { ...markerSettings.styles };
    if (action !== "none" && !nextStyles[action].enabled) {
      nextStyles[action] = { ...nextStyles[action], enabled: true };
    }
    onChangeMarkerSettings({
      ...markerSettings,
      presetId: "custom",
      styles: nextStyles,
      roles: {
        ...markerSettings.roles,
        [roleKey]: action,
      },
    });
    setPreviewRound((r) => r + 1);
  };

  const renderPreviewSegment = (roleKey: MarkerRoleKey, text: string) => {
    const action = markerSettings.roles[roleKey];
    if (
      !markerSettings.enabled ||
      action === "none" ||
      !markerSettings.styles[action]?.enabled
    ) {
      return <span className="font-medium">{text}</span>;
    }
    const roleColor =
      MARKER_ROLE_HIGHLIGHT_COLORS[roleKey] ??
      markerSettings.styles[action].color;
    const fillColor =
      action === "box" || action === "underline" || action === "circle"
        ? roleColor
        : undefined;
    return (
      <Mark type={action} color={roleColor} fillColor={fillColor}>
        {text}
      </Mark>
    );
  };

  const activeMarkType = MARK_TYPE_ORDER[markerStyleIdx] ?? "highlight";
  const activeMarkMeta = MARK_TYPE_META[activeMarkType];
  const activeMarkOpt = markerSettings.styles[activeMarkType];

  const activeExplanationId =
    MARKER_PRESET_ORDER[explanationSlideIdx] ?? "general";
  const activeExplanationPreset = MARKER_PRESETS[activeExplanationId];

  const avatarGradient =
    sidebarTheme.presetId === "orange"
      ? "#ffd9c2"
      : `linear-gradient(150deg, rgba(${hotCss}, 0.95), rgba(${edgeCss}, 0.72))`;

  return (
    <div className="relative h-full min-h-0 w-full flex-1 overflow-y-auto bg-[var(--background)] px-4 py-6 sm:px-8 sm:py-8">
      <div
        className={`mx-auto w-full transition-[max-width] duration-300 ${
          "max-w-4xl"
        }`}
      >
        <Settings2
          initials={getProfileInitials(profile)}
          avatarUrl={profile.avatarUrl}
          workspaceTitle={getProfileFullName(profile)}
          workspaceSubtitle={`Niveau ${level} · ${xp} XP`}
          sidebarLabel="Paramètres"
          navItems={SETTINGS_NAV}
          activeId={activeTab}
          activeSubId={activeSubId}
          onSelect={handleSelectSection}
          onSelectSubItem={handleSelectSubItem}
          accentHex={themeColors.accentHex}
          borderGlowCss={edgeCss}
          cardShadow={
            isLight
              ? "0 20px 50px rgba(18, 20, 26, 0.08)"
              : `0 24px 60px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(${hotCss}, 0.12)`
          }
          avatarBackground={avatarGradient}
        >
          {/* TAB 1 : COMPTE / PROFIL */}
          {activeTab === "profile" && (
            <>
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Compte &amp; Profil
                </h3>
              </div>
              {IS_CLOUD && <CloudAccountCard />}

              {/* Sub: Profil & Avatar (incl. Adresse e-mail) */}
              {(activeSubId === "profil" ||
                !["language", "assistant-voice", "danger-zone"].includes(
                  activeSubId
                )) && (
                <>
                  <section
                    id="settings-sub-profil"
                    className={`space-y-5 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("profil")}`}
                  >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--foreground)]">
                      Profil
                    </h4>
                    <p className="text-[11.5px] text-[var(--foreground-muted)]">
                      Avatar, nom d&apos;affichage et identité personnelle.
                    </p>
                  </div>
                  <span
                    className="shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                    style={{
                      backgroundColor: `${themeColors.accentHex}1c`,
                      color: themeColors.accentHex,
                    }}
                  >
                    Niveau {level} · {xp} XP
                  </span>
                </div>

                {/* Your Avatar + Display Name Preview */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--foreground)]">
                      Votre avatar
                    </span>
                    {avatarNotice && (
                      <span className="text-[11px] font-medium text-emerald-500">
                        {avatarNotice}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground-muted)]">
                      {profile.avatarUrl ? (
                        <img
                          src={profile.avatarUrl}
                          alt={getProfileFullName(profile)}
                          className="size-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="size-6 opacity-80" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div>
                        <div className="truncate text-sm font-semibold text-[var(--foreground)]">
                          {profile.displayName || getProfileFullName(profile)}
                        </div>
                        <div className="truncate text-[11.5px] text-[var(--foreground-muted)]">
                          {profile.role || "Étudiant"}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarUpload}
                          className="hidden"
                          aria-label="Importer un avatar"
                        />

                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                        >
                          <UploadCloud className="size-3.5" />
                          <span>Importer un avatar</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleRemoveAvatar}
                          disabled={!profile.avatarUrl}
                          title="Supprimer l'avatar"
                          aria-label="Supprimer l'avatar"
                          className="inline-flex size-9 cursor-pointer items-center justify-center rounded-xl text-rose-500/80 transition-colors hover:bg-rose-500/10 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <Separator className="bg-[var(--border-subtle)]" />

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sl-first-name">Prénom</Label>
                    <Input
                      id="sl-first-name"
                      value={profile.firstName}
                      onChange={(e) =>
                        setProfile((p) => ({
                          ...p,
                          firstName: e.target.value,
                        }))
                      }
                      placeholder="Ton prénom"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sl-last-name">Nom</Label>
                    <Input
                      id="sl-last-name"
                      value={profile.lastName}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, lastName: e.target.value }))
                      }
                      placeholder="Ton nom"
                    />
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sl-display-name">
                      Nom d&apos;affichage
                    </Label>
                    <Input
                      id="sl-display-name"
                      value={profile.displayName}
                      onChange={(e) =>
                        setProfile((p) => ({
                          ...p,
                          displayName: e.target.value,
                        }))
                      }
                      placeholder="Ton nom affiché"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sl-role">Niveau d&apos;études</Label>
                    <Input
                      id="sl-role"
                      value={profile.role}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, role: e.target.value }))
                      }
                      list="sl-levels"
                      placeholder="Terminale, spécialité maths"
                    />
                    <datalist id="sl-levels">
                      {STUDY_LEVELS.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                    <span className="text-xs text-[var(--foreground-muted)]">
                      L&apos;assistant adapte ses explications à ce niveau.
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pt-1">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold text-[var(--foreground)]">
                      Afficher le statut actif
                    </span>
                    <span className="text-[11px] text-[var(--foreground-muted)]">
                      Indique votre disponibilité pendant vos sessions de
                      révision.
                    </span>
                  </div>
                  <Switch
                    checked={profile.showOnlineStatus}
                    onCheckedChange={(checked) =>
                      setProfile((p) => ({ ...p, showOnlineStatus: checked }))
                    }
                    accentColor={themeColors.accentHex}
                  />
                </div>
              </section>

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      onClick={handleSaveProfile}
                      style={{
                        backgroundColor: themeColors.buttonBg,
                        color: themeColors.buttonText,
                      }}
                      className="gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90"
                    >
                      {savedNotice ? (
                        <>
                          <Check className="size-3.5" />
                          <span>Enregistré</span>
                        </>
                      ) : (
                        <span>Enregistrer les modifications</span>
                      )}
                    </Button>
                  </div>
                </>
              )}

              {/* Sub: Langue & Région */}
              {activeSubId === "language" && (
                <>
                  <section
                    id="settings-sub-language"
                    className={`space-y-3 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("language")}`}
                  >
                <div className="flex items-center gap-2">
                  <Globe className="size-4 text-[var(--foreground-muted)]" />
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--foreground)]">
                      Langue &amp; Région
                    </h4>
                    <p className="text-[11.5px] text-[var(--foreground-muted)]">
                      Format des dates, créneaux horaires et langue des réponses
                      IA.
                    </p>
                  </div>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sl-lang">Langue</Label>
                    <select
                      id="sl-lang"
                      value={profile.language}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, language: e.target.value }))
                      }
                      className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)] outline-none focus:border-[var(--border-strong)]"
                    >
                      <option value="Français (FR)">Français (FR)</option>
                      <option value="English (US)">English (US)</option>
                      <option value="Español (ES)">Español (ES)</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sl-tz">Fuseau horaire</Label>
                    <select
                      id="sl-tz"
                      value={profile.timezone}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, timezone: e.target.value }))
                      }
                      className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)] outline-none focus:border-[var(--border-strong)]"
                    >
                      <option value="Europe/Paris (UTC+1)">
                        Europe/Paris (UTC+1)
                      </option>
                      <option value="Africa/Dakar (UTC+0)">
                        Africa/Dakar (UTC+0)
                      </option>
                      <option value="America/Montreal (UTC-5)">
                        America/Montreal (UTC-5)
                      </option>
                    </select>
                  </div>
                </div>
              </section>

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      onClick={handleSaveProfile}
                      style={{
                        backgroundColor: themeColors.buttonBg,
                        color: themeColors.buttonText,
                      }}
                      className="gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90"
                    >
                      {savedNotice ? (
                        <>
                          <Check className="size-3.5" />
                          <span>Enregistré</span>
                        </>
                      ) : (
                        <span>Enregistrer les modifications</span>
                      )}
                    </Button>
                  </div>
                </>
              )}

              {/* Sub: Voix & Assistant IA */}
              {activeSubId === "assistant-voice" && (
                <section
                  id="settings-sub-assistant-voice"
                  className={`space-y-5 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("assistant-voice")}`}
                >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--foreground)]">
                      <Volume2
                        className="size-4"
                        style={{ color: themeColors.accentHex }}
                      />
                      <h4>Voix &amp; Assistant IA</h4>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[var(--foreground-muted)]">
                      Choisissez la voix utilisée partout dans l&apos;application
                      (chat vocal, lecture à voix haute, notes audio, tableau et
                      explications) et réglez le comportement de discussion en
                      direct.
                    </p>
                  </div>
                  <span
                    className="shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: `${themeColors.accentHex}1c`,
                      color: themeColors.accentHex,
                    }}
                  >
                    {ASSISTANT_VOICES.find((v) => v.id === voicePrefs.voiceId)
                      ?.name ?? "Lyra"}
                  </span>
                </div>

                {/* 5 distinctive named realistic voices */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--foreground)]">
                    Voix de l&apos;assistant
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {ASSISTANT_VOICES.map((voice) => {
                      const isSelected = voicePrefs.voiceId === voice.id;
                      const isPlaying = previewingVoiceId === voice.id;
                      const isLoading = previewLoadingVoiceId === voice.id;
                      return (
                        <div
                          key={voice.id}
                          className={`group flex flex-col justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                            isSelected
                              ? "border-[var(--border-strong)] bg-[var(--surface)] shadow-sm"
                              : "border-[var(--border-subtle)] bg-[var(--surface)]/55 hover:border-[var(--border-strong)] hover:bg-[var(--surface)]"
                          }`}
                          style={
                            isSelected
                              ? {
                                  borderColor: voice.accentHex,
                                  boxShadow: `0 0 0 1px ${voice.accentHex}33`,
                                }
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateVoicePrefs({ voiceId: voice.id })
                            }
                            className="w-full cursor-pointer space-y-1.5 text-left focus:outline-none"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className="size-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: voice.accentHex }}
                                />
                                <span className="text-[13px] font-semibold text-[var(--foreground)]">
                                  {voice.name}
                                </span>
                              </div>
                              {isSelected && (
                                <span
                                  className="inline-flex size-5 items-center justify-center rounded-full text-white"
                                  style={{ backgroundColor: voice.accentHex }}
                                >
                                  <Check className="size-3" />
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] font-medium text-[var(--foreground-faint)]">
                              {voice.categoryLabel}
                            </div>
                            <p className="text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                              {voice.description}
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handlePreviewVoice(voice.id)}
                            className={`inline-flex h-8 w-fit cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-[11px] font-semibold transition-colors ${
                              isPlaying || isLoading
                                ? "border-transparent text-white"
                                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground)] hover:border-[var(--border-strong)]"
                            }`}
                            style={
                              isPlaying || isLoading
                                ? { backgroundColor: voice.accentHex }
                                : undefined
                            }
                          >
                            {isLoading ? (
                              <>
                                <Loader2 className="size-3 animate-spin" />
                                <span>Chargement…</span>
                              </>
                            ) : isPlaying ? (
                              <>
                                <Square className="size-3 fill-current" />
                                <span>Arrêter</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="size-3.5" />
                                <span>Écouter</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {voicePreviewError && (
                    <p className="text-[11px] font-medium text-rose-500">
                      {voicePreviewError}
                    </p>
                  )}
                </div>

                <Separator className="bg-[var(--border-subtle)]" />

                {/* Conversational AI Assistant Parameters */}
                <div className="grid gap-3 md:grid-cols-2">
                  {/* Barge-in / Interruption */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--foreground)]">
                        Interruption automatique
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[var(--foreground-muted)]">
                        L&apos;assistant s&apos;arrête de parler dès que vous
                        intervenez (français ou anglais).
                      </p>
                    </div>
                    <Switch
                      checked={voicePrefs.bargeIn}
                      onCheckedChange={(checked) =>
                        handleUpdateVoicePrefs({ bargeIn: checked })
                      }
                      aria-label="Activer l'interruption automatique"
                    />
                  </div>

                  {/* Hands-free continuous listening */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--foreground)]">
                        Écoute continue mains libres
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[var(--foreground-muted)]">
                        Réouvre automatiquement le micro après chaque réponse
                        vocale.
                      </p>
                    </div>
                    <Switch
                      checked={voicePrefs.handsFree}
                      onCheckedChange={(checked) =>
                        handleUpdateVoicePrefs({ handsFree: checked })
                      }
                      aria-label="Activer l'écoute continue mains libres"
                    />
                  </div>

                  {/* Greeting on Orb activation */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--foreground)]">
                        Accueil vocal depuis l&apos;orbe
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[var(--foreground-muted)]">
                        Dit bonjour à l&apos;ouverture de la discussion vocale.
                      </p>
                    </div>
                    <Switch
                      checked={voicePrefs.greetingOnActivate}
                      onCheckedChange={(checked) =>
                        handleUpdateVoicePrefs({ greetingOnActivate: checked })
                      }
                      aria-label="Activer l'accueil vocal"
                    />
                  </div>

                  {/* Speaking rate slider */}
                  <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--foreground)]">
                        Vitesse de parole
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[var(--foreground-muted)] tabular-nums">
                        {voicePrefs.speakingRate.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.85}
                      max={1.25}
                      step={0.05}
                      value={voicePrefs.speakingRate}
                      onChange={(e) =>
                        handleUpdateVoicePrefs({
                          speakingRate: Number(e.target.value),
                        })
                      }
                      aria-label="Vitesse de parole"
                      className="h-1.5 w-full cursor-pointer accent-current"
                      style={{ color: themeColors.accentHex }}
                    />
                    <div className="flex justify-between text-[10px] text-[var(--foreground-faint)]">
                      <span>0.85×</span>
                      <span>1.0×</span>
                      <span>1.25×</span>
                    </div>
                  </div>

                  {/* Language */}
                  <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-3">
                    <div className="text-xs font-semibold text-[var(--foreground)]">
                      Langue parlée &amp; détection
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "auto", label: "Auto" },
                          { id: "fr", label: "Français" },
                          { id: "en", label: "English" },
                        ] as const
                      ).map((opt) => {
                        const active = voicePrefs.language === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              handleUpdateVoicePrefs({ language: opt.id })
                            }
                            className={`h-8 cursor-pointer rounded-xl border text-[11px] font-semibold transition-colors ${
                              active
                                ? "border-transparent text-white"
                                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                            }`}
                            style={
                              active
                                ? {
                                    backgroundColor: themeColors.buttonBg,
                                    color: themeColors.buttonText,
                                  }
                                : undefined
                            }
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Spoken style */}
                  <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-3">
                    <div className="text-xs font-semibold text-[var(--foreground)]">
                      Style des réponses orales
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: "concise", label: "Résumé naturel" },
                          { id: "guided", label: "Explication guidée" },
                        ] as const
                      ).map((opt) => {
                        const active = voicePrefs.spokenStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              handleUpdateVoicePrefs({ spokenStyle: opt.id })
                            }
                            className={`h-8 cursor-pointer rounded-xl border text-[11px] font-semibold transition-colors ${
                              active
                                ? "border-transparent text-white"
                                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                            }`}
                            style={
                              active
                                ? {
                                    backgroundColor: themeColors.buttonBg,
                                    color: themeColors.buttonText,
                                  }
                                : undefined
                            }
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mic sensitivity */}
                  <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-3 md:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                        <Mic
                          className="size-3.5"
                          style={{ color: themeColors.accentHex }}
                        />
                        <span>Sensibilité de détection vocale</span>
                      </div>
                      <span className="text-[10.5px] text-[var(--foreground-faint)]">
                        Pour éviter les interruptions dues au bruit ambiant
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "low", label: "Faible (bruit ambiant)" },
                          { id: "medium", label: "Équilibrée" },
                          { id: "high", label: "Élevée (pièce calme)" },
                        ] as const
                      ).map((opt) => {
                        const active = voicePrefs.sensitivity === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              handleUpdateVoicePrefs({ sensitivity: opt.id })
                            }
                            className={`h-8 cursor-pointer rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                              active
                                ? "border-transparent text-white"
                                : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                            }`}
                            style={
                              active
                                ? {
                                    backgroundColor: themeColors.buttonBg,
                                    color: themeColors.buttonText,
                                  }
                                : undefined
                            }
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                </section>
              )}

              {/* Sub: Danger Zone */}
              {activeSubId === "danger-zone" && (
                <section
                  id="settings-sub-danger-zone"
                  className={`grid gap-4 rounded-2xl border p-4 transition-all lg:grid-cols-[220px_1fr] lg:items-start ${subCardHighlightClass("danger-zone")} border-rose-500/25 bg-rose-500/[0.03]`}
                >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--foreground)]">
                    <AlertTriangle className="size-4 text-rose-500" />
                    <h4>Zone de danger</h4>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-[var(--foreground-muted)]">
                    Supprimez votre compte de façon permanente. Cette action
                    effacera toutes vos données locales et ne peut pas être
                    annulée.
                  </p>
                </div>

                <div className="space-y-3">
                  {/* Réinitialiser les paramètres (déplacé ici par sécurité) */}
                  <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--foreground)]">
                          Réinitialiser les paramètres
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                          Restaure le profil, les thèmes, la sécurité, les
                          intégrations et les annotations par défaut.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setResetDialogOpen((v) => !v)}
                        className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/10 px-3.5 text-xs font-semibold text-amber-500 transition-colors hover:bg-amber-500/20"
                      >
                        <RotateCcw className="size-3.5" />
                        <span>Réinitialiser</span>
                      </button>
                    </div>

                    {resetDialogOpen && (
                      <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="reset-warning-title"
                        onClick={() => setResetDialogOpen(false)}
                        className="fixed inset-0 z-[260] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
                      >
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="w-full max-w-md space-y-4 rounded-2xl border border-amber-500/45 bg-[var(--surface)] p-5 shadow-2xl"
                        >
                          <div className="flex items-start gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-500">
                              <AlertTriangle className="size-5" />
                            </span>
                            <div className="min-w-0">
                              <h4
                                id="reset-warning-title"
                                className="text-sm font-semibold text-[var(--foreground)]"
                              >
                                Attention : réinitialiser tous les paramètres ?
                              </h4>
                              <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
                                Cette action va restaurer votre profil, vos
                                thèmes, la sécurité, les notifications, les
                                intégrations, les clés API et les annotations à
                                leurs valeurs par défaut.
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setResetDialogOpen(false)}
                              className="h-9 rounded-xl border-[var(--border-subtle)] px-3.5 text-xs"
                            >
                              Annuler
                            </Button>
                            <Button
                              type="button"
                              onClick={handleResetAll}
                              className="h-9 gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              <AlertTriangle className="size-3.5" />
                              Oui, réinitialiser
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {resetNotice && (
                      <div className="text-xs font-medium text-emerald-500">
                        Tous les paramètres ont été réinitialisés par défaut.
                      </div>
                    )}
                  </div>

                  {IS_CLOUD && <DeleteAccountPanel />}
                </div>
                </section>
              )}
            </>
          )}

          {activeTab === "security" && (
            <div className="space-y-5">
              <h3 className="text-base font-semibold text-[var(--foreground)]">Sécurité</h3>
              <SecurityPanel />
            </div>
          )}

          {/* TAB 3 : NOTIFICATIONS */}
          {activeTab === "notifications" && (
            <>
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Notifications
                </h3>
              </div>

              {/* Notifications push, fréquence des résumés & Ne pas déranger fusionnés */}
              {(
                <section
                  id="settings-sub-push"
                  className={`space-y-4 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("push")}`}
                >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <h4 className="text-sm font-semibold text-[var(--foreground)]">
                      Notifications push &amp; rappels en direct
                    </h4>
                    <Switch
                      checked={pushEnabled}
                      onCheckedChange={handleTogglePushNotifications}
                      accentColor={themeColors.accentHex}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[11px] text-[var(--foreground-muted)]">
                    <span>
                      Autorisation navigateur :{" "}
                      <strong
                        className={`font-semibold ${
                          pushPermissionStatus === "Bloquées"
                            ? "text-rose-600 dark:text-rose-400"
                            : pushPermissionStatus === "Autorisées"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-[var(--foreground)]"
                        }`}
                      >
                        {pushPermissionStatus}
                      </strong>
                    </span>
                    {typeof window !== "undefined" &&
                      "Notification" in window &&
                      Notification.permission === "default" && (
                        <button
                          type="button"
                          onClick={() => handleTogglePushNotifications(true)}
                          style={{ color: themeColors.accentHex }}
                          className="cursor-pointer font-semibold hover:underline"
                        >
                          Autoriser maintenant
                        </button>
                      )}
                  </div>
                </div>

                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-sm font-semibold text-[var(--foreground)]">
                        Ne pas déranger
                      </h4>
                      <p className="text-[11.5px] text-[var(--foreground-muted)]">
                        Met en pause les alertes visuelles et sonores pendant
                        vos heures de repos.
                      </p>
                    </div>
                    <Switch
                      checked={notifications.dndEnabled}
                      onCheckedChange={(checked) =>
                        setNotifications((n) => ({
                          ...n,
                          dndEnabled: checked,
                        }))
                      }
                      accentColor={themeColors.accentHex}
                    />
                  </div>

                  {notifications.dndEnabled && (
                    <div className="grid gap-3 pt-1 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="dnd-start">Début</Label>
                        <Input
                          id="dnd-start"
                          type="time"
                          value={notifications.dndStart}
                          onChange={(e) =>
                            setNotifications((n) => ({
                              ...n,
                              dndStart: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="dnd-end">Fin</Label>
                        <Input
                          id="dnd-end"
                          type="time"
                          value={notifications.dndEnd}
                          onChange={(e) =>
                            setNotifications((n) => ({
                              ...n,
                              dndEnd: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>
                </section>
              )}
            </>
          )}

          {/* TAB 3B : AUTORISATIONS APPAREIL (MICRO, CAMÉRA, NOTIFICATIONS) */}
          {activeTab === "permissions" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[var(--foreground)]">
                    Autorisations de l&apos;appareil
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                    Gérez l&apos;accès au microphone, à la caméra et aux
                    notifications sur ordinateur, téléphone et tablette.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void queryAllPermissions().then((snapshot) => {
                      setDevicePermissions(snapshot);
                      setPermFeedback("Statuts actualisés.");
                      window.setTimeout(() => setPermFeedback(null), 2000);
                    });
                  }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-[11.5px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <RefreshCw className="size-3.5" />
                  <span>Actualiser</span>
                </button>
              </div>

              <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/65 p-4">
                <div className="grid gap-2.5">
                  {(
                    [
                      {
                        kind: "microphone" as const,
                        label: "Microphone",
                        desc: "Dictée vocale dans le chat, le tableau et vos notes.",
                        icon: Mic,
                      },
                      {
                        kind: "camera" as const,
                        label: "Caméra",
                        desc: "Scanner vos cours manuscrits et corriger vos exercices en direct.",
                        icon: Camera,
                      },
                      {
                        kind: "notifications" as const,
                        label: "Notifications",
                        desc: "Rappels de révision, échéances et fin de chronomètre d'exercice.",
                        icon: Bell,
                      },
                    ] as const
                  ).map(({ kind, label, desc, icon: Icon }) => {
                    const state: DevicePermissionState =
                      devicePermissions[kind];
                    const isBusy = requestingPerm === kind;
                    const stateLabel = getPermissionStateLabel(state);
                    return (
                      <div
                        key={kind}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3.5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--foreground)]">
                            <Icon className="size-4.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--foreground)]">
                              <span>{label}</span>
                              <span
                                className={`text-xs font-medium ${
                                  state === "granted"
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : state === "denied"
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-[var(--foreground-muted)]"
                                }`}
                              >
                                · {stateLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                              {desc}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {kind === "notifications" && state === "granted" && (
                            <button
                              type="button"
                              onClick={() => {
                                const sent = sendLocalNotification(
                                  "Test de notification",
                                  {
                                    body: "Les notifications fonctionnent correctement sur cet appareil.",
                                    tag: "xelup-perm-manual-test",
                                  }
                                );
                                setPermFeedback(
                                  sent
                                    ? "Notification de test envoyée."
                                    : "Impossible d'envoyer la notification de test."
                                );
                                window.setTimeout(
                                  () => setPermFeedback(null),
                                  2600
                                );
                              }}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-[11.5px] font-medium text-[var(--foreground)] hover:bg-[var(--surface-elevated)]"
                            >
                              <span>Tester</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy || state === "unsupported"}
                            onClick={() => handleRequestDevicePermission(kind)}
                            style={
                              state === "granted"
                                ? undefined
                                : {
                                    borderColor: `${themeColors.accentHex}66`,
                                    color: themeColors.accentHex,
                                  }
                            }
                            className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                              state === "granted"
                                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                                : "bg-[var(--surface-subtle)] hover:bg-[var(--surface-elevated)]"
                            }`}
                          >
                            {isBusy ? (
                              <>
                                <Loader2 className="size-3.5 animate-spin" />
                                <span>Vérification…</span>
                              </>
                            ) : state === "granted" ? (
                              <>
                                <Check className="size-3.5" />
                                <span>Autorisé</span>
                              </>
                            ) : state === "denied" ? (
                              <span>Réessayer</span>
                            ) : (
                              <span>Autoriser</span>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {permFeedback && (
                  <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--foreground)]">
                    {permFeedback}
                  </p>
                )}
              </section>

              <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/65 p-4">
                <h4 className="text-sm font-semibold text-[var(--foreground)]">
                  Comment réactiver un accès bloqué
                </h4>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                      <Laptop className="size-3.5 text-[var(--foreground-muted)]" />
                      <span>Ordinateur</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                      Cliquez sur le cadenas ou l&apos;icône de réglages à
                      gauche de la barre d&apos;adresse (Chrome, Edge, Safari),
                      passez Micro, Caméra et Notifications sur « Autoriser »,
                      puis rechargez la page.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                      <Smartphone className="size-3.5 text-[var(--foreground-muted)]" />
                      <span>iPhone &amp; iPad</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                      Ouvrez Réglages &gt; Safari (ou Apps &gt; Safari) &gt;
                      Appareil photo et Microphone, choisissez « Demander » ou
                      « Autoriser », puis revenez appuyer sur Actualiser.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                      <Smartphone className="size-3.5 text-[var(--foreground-muted)]" />
                      <span>Android</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                      Touchez l&apos;icône de cadenas dans Chrome &gt;
                      Autorisations, activez Microphone, Caméra et
                      Notifications, puis actualisez l&apos;onglet.
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}

          {activeTab === "billing" && (
            <div className="space-y-5">
              <h3 className="text-base font-semibold text-[var(--foreground)]">Abonnement</h3>
              <BillingPanel />
            </div>
          )}

          {activeTab === "integrations" && (
            <div className="space-y-5">
              <h3 className="text-base font-semibold text-[var(--foreground)]">Services reliés</h3>
              <IntegrationsPanel />
            </div>
          )}

          {/* TAB 7 : APPARENCE & THÈMES FUSIONNÉS */}
          {activeTab === "appearance" && (
            <>
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Apparence &amp; Thèmes
                </h3>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <div>
                  <div className="text-sm font-medium text-[var(--foreground)]">
                    Ambiance de l&apos;interface
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                    {isLight
                      ? "Mode Clair activé pour une lecture lumineuse."
                      : "Mode Sombre activé pour réduire la fatigue visuelle."}
                  </p>
                </div>

                <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1">
                  <button
                    type="button"
                    onClick={() => onChangeThemeMode("light")}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isLight
                        ? "bg-[#12141a] text-white"
                        : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <Sun className="size-3.5" />
                    <span>Mode Clair</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeThemeMode("dark")}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      !isLight
                        ? "bg-white text-[#12141a]"
                        : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <Moon className="size-3.5" />
                    <span>Mode Sombre</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onChangeThemeMode("light")}
                  className={`flex cursor-pointer flex-col gap-2.5 rounded-2xl border p-4 text-left transition-all ${
                    isLight
                      ? "border-[var(--border-strong)] bg-[#ffffff] text-[#12141a] shadow-sm"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] opacity-75 hover:opacity-100"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      <Sun className="size-3.5" />
                      Mode Clair
                    </span>
                    {isLight && (
                      <Check
                        className="size-3.5"
                        style={{ color: themeColors.accentHex }}
                      />
                    )}
                  </div>
                  <div className="flex gap-1.5 rounded-xl border border-black/10 bg-[#f6f7f9] p-2.5">
                    <span className="h-2 w-10 rounded-full bg-[#12141a]/80" />
                    <span
                      className="h-2 w-6 rounded-full"
                      style={{ backgroundColor: themeColors.accentHex }}
                    />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeThemeMode("dark")}
                  className={`flex cursor-pointer flex-col gap-2.5 rounded-2xl border p-4 text-left transition-all ${
                    !isLight
                      ? "border-[var(--border-strong)] bg-[#14151a] text-white shadow-sm"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] opacity-75 hover:opacity-100"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      <Moon className="size-3.5" />
                      Mode Sombre
                    </span>
                    {!isLight && (
                      <Check
                        className="size-3.5"
                        style={{ color: themeColors.accentHex }}
                      />
                    )}
                  </div>
                  <div className="flex gap-1.5 rounded-xl border border-white/10 bg-[#0d0e12] p-2.5">
                    <span className="h-2 w-10 rounded-full bg-white/80" />
                    <span
                      className="h-2 w-6 rounded-full"
                      style={{ backgroundColor: themeColors.accentHex }}
                    />
                  </div>
                </button>
              </div>

              <Separator className="bg-[var(--border-subtle)]" />

              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--foreground)]">
                    Thèmes &amp; Couleurs
                  </h4>
                  <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                    Faites glisser vers la gauche ou la droite pour choisir le
                    thème et la teinte d&apos;accentuation.
                  </p>
                </div>
                <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--foreground-muted)] tabular-nums">
                  {themeSlideIdx + 1} / {totalThemeSlides}
                </span>
              </div>

              <div
                onPointerDown={themeSwipe.onPointerDown}
                onPointerUp={themeSwipe.onPointerUp}
                className="relative touch-pan-y select-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => goToThemeSlide(themeSlideIdx - 1, -1)}
                    aria-label="Thème précédent"
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    <ChevronLeft className="size-4" />
                  </button>

                  <span className="text-[11px] font-medium text-[var(--foreground-muted)]">
                    Glissez gauche / droite
                  </span>

                  <button
                    type="button"
                    onClick={() => goToThemeSlide(themeSlideIdx + 1, 1)}
                    aria-label="Thème suivant"
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>

                <div className="overflow-hidden">
                  <AnimatePresence mode="wait" initial={false}>
                    {themeSlideIdx < PRESET_ORDER.length ? (
                      (() => {
                        const pid = PRESET_ORDER[themeSlideIdx];
                        const preset = SIDEBAR_THEME_PRESETS[pid];
                        const isSelected = sidebarTheme.presetId === pid;
                        const presetEdge = preset.edgeRgb.replace(/ /g, ",");
                        return (
                          <motion.div
                            key={pid}
                            initial={{
                              opacity: 0,
                              x: themeSlideDir * 28,
                              scale: 0.985,
                            }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{
                              opacity: 0,
                              x: themeSlideDir * -28,
                              scale: 0.985,
                            }}
                            transition={{
                              duration: 0.2,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            style={{
                              borderColor: `rgba(${presetEdge}, 0.55)`,
                              background: isLight
                                ? `linear-gradient(180deg, rgba(${presetEdge}, 0.14), rgba(18,20,26,0.02))`
                                : `linear-gradient(180deg, rgba(${presetEdge}, 0.12), rgba(255,255,255,0.04))`,
                            }}
                            className="flex flex-col gap-3 rounded-2xl border p-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <span
                                  className="mt-0.5 size-7 shrink-0 rounded-full border border-black/15 dark:border-white/20"
                                  style={{
                                    background:
                                      pid === "orange"
                                        ? "linear-gradient(135deg, #ffd696, #ff8a4c)"
                                        : preset.hex,
                                    boxShadow: `0 0 16px rgba(${presetEdge}, 0.5)`,
                                  }}
                                />
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-[var(--foreground)]">
                                      {preset.label}
                                    </span>
                                    {preset.isGlowAnimated && (
                                      <Sparkles
                                        className={`size-3.5 ${
                                          isLight
                                            ? "text-[#ea580c]"
                                            : "text-[#ffd696]"
                                        }`}
                                      />
                                    )}
                                  </div>
                                  <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
                                    {preset.description}
                                  </p>
                                </div>
                              </div>

                              {isSelected && (
                                <span
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold text-black"
                                  style={{ backgroundColor: preset.hex }}
                                >
                                  <Check className="size-3" />
                                  Actif
                                </span>
                              )}
                            </div>
                          </motion.div>
                        );
                      })()
                    ) : (
                      <motion.div
                        key="custom-color-slide"
                        initial={{
                          opacity: 0,
                          x: themeSlideDir * 28,
                          scale: 0.985,
                        }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{
                          opacity: 0,
                          x: themeSlideDir * -28,
                          scale: 0.985,
                        }}
                        transition={{
                          duration: 0.2,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="flex flex-col gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <label
                              htmlFor="sidebar-custom-color"
                              className="relative mt-0.5 size-7 shrink-0 cursor-pointer overflow-hidden rounded-full border border-black/20 dark:border-white/25"
                              style={{ backgroundColor: sidebarTheme.customHex }}
                              title="Choisir une couleur personnalisée"
                            >
                              <input
                                id="sidebar-custom-color"
                                type="color"
                                value={sidebarTheme.customHex}
                                onChange={(e) =>
                                  onChangeSidebarTheme({
                                    presetId: "custom",
                                    customHex: e.target.value,
                                  })
                                }
                                className="absolute inset-0 cursor-pointer opacity-0"
                              />
                            </label>
                            <div>
                              <span className="text-sm font-semibold text-[var(--foreground)]">
                                Couleur personnalisée
                              </span>
                              <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                                Choisissez n&apos;importe quelle teinte
                                hexadécimale.
                              </p>
                            </div>
                          </div>
                          {sidebarTheme.presetId === "custom" && (
                            <span
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold text-black"
                              style={{ backgroundColor: activePalette.hex }}
                            >
                              <Check className="size-3" />
                              Actif
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <Input
                            type="text"
                            value={sidebarTheme.customHex}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (/^#[0-9a-fA-F]{0,6}$/.test(val)) {
                                onChangeSidebarTheme({
                                  presetId: "custom",
                                  customHex: val,
                                });
                              }
                            }}
                            aria-label="Code couleur hexadécimal"
                            className="w-32 font-mono text-xs"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              onChangeSidebarTheme({
                                ...sidebarTheme,
                                presetId: "custom",
                              })
                            }
                            className="rounded-xl border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--foreground)]"
                          >
                            Appliquer
                          </Button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="mt-3 flex items-center justify-center gap-1.5">
                  {Array.from({ length: totalThemeSlides }).map((_, idx) => {
                    const active = idx === themeSlideIdx;
                    const dotColor =
                      idx < PRESET_ORDER.length
                        ? SIDEBAR_THEME_PRESETS[PRESET_ORDER[idx]].hex
                        : sidebarTheme.customHex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          goToThemeSlide(idx, idx >= themeSlideIdx ? 1 : -1)
                        }
                        aria-label={`Choisir le thème ${idx + 1}`}
                        style={{
                          backgroundColor: active ? dotColor : undefined,
                        }}
                        className={`h-2 cursor-pointer rounded-full transition-all ${
                          active
                            ? "w-6"
                            : "w-2 bg-[var(--border-strong)] opacity-60 hover:opacity-100"
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* TAB 9 : ANNOTATIONS PÉDAGOGIQUES DU CHAT IA */}
          {activeTab === "annotations" && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[var(--foreground)]">
                    Annotations pédagogiques du chat IA
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[var(--foreground-muted)]">
                    {markerSettings.enabled ? "Activé" : "Désactivé"}
                  </span>
                  <Switch
                    checked={markerSettings.enabled}
                    onCheckedChange={handleToggleMasterMarkers}
                    accentColor={themeColors.accentHex}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--foreground-muted)]">
                    Aperçu en direct dans les explications
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewRound((r) => r + 1)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--foreground)]"
                  >
                    <RotateCcw className="size-3" />
                    <span>Rejouer</span>
                  </button>
                </div>
                <MarkerText
                  key={`preview-${previewRound}-${markerSettings.enabled}-${JSON.stringify(
                    markerSettings.roles
                  )}-${JSON.stringify(markerSettings.styles)}`}
                  show
                  gap={110}
                  className="text-xs leading-7 text-[var(--foreground)] sm:text-[13px]"
                >
                  <p>
                    Pour résoudre{" "}
                    {renderPreviewSegment(
                      "definitions",
                      "l'équation du second degré"
                    )}
                    , commencez par{" "}
                    {renderPreviewSegment("steps", "calculer le discriminant Δ")}
                    . Vérifiez bien le{" "}
                    {renderPreviewSegment("criticalTerms", "signe négatif")}{" "}
                    avant d&apos;écrire les racines, évitez{" "}
                    {renderPreviewSegment("mistakes", "(a+b)² = a²+b²")} et
                    retenez {renderPreviewSegment("conclusions", "x = 4")}.
                  </p>
                </MarkerText>
              </div>

              {/* 1. Explications Base Preset — Swipeable Carousel */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--foreground)]">
                    Explications (mode d&apos;annotation)
                  </span>
                  <span className="font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                    {markerSettings.presetId === "custom"
                      ? "Personnalisé"
                      : `${explanationSlideIdx + 1} / ${MARKER_PRESET_ORDER.length}`}
                  </span>
                </div>

                <div
                  onPointerDown={explanationSwipe.onPointerDown}
                  onPointerUp={explanationSwipe.onPointerUp}
                  className="flex touch-pan-y select-none items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                >
                  <button
                    type="button"
                    onClick={() =>
                      goToExplanationSlide(explanationSlideIdx - 1, -1)
                    }
                    aria-label="Mode d'explication précédent"
                    className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--border-strong)]"
                  >
                    <ChevronLeft className="size-4" />
                  </button>

                  <div className="min-w-0 flex-1 overflow-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={activeExplanationId}
                        initial={{ opacity: 0, x: explanationSlideDir * 24 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: explanationSlideDir * -24 }}
                        transition={{
                          duration: 0.18,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="px-1"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--foreground)]">
                            {activeExplanationPreset.label}
                          </span>
                          {markerSettings.presetId === activeExplanationId && (
                            <span
                              className="inline-flex size-4 items-center justify-center rounded-full text-black"
                              style={{ backgroundColor: activePalette.hex }}
                            >
                              <Check className="size-2.5" />
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                          {activeExplanationPreset.description}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      goToExplanationSlide(explanationSlideIdx + 1, 1)
                    }
                    aria-label="Mode d'explication suivant"
                    className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--border-strong)]"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              </div>

              {/* 2. Styles et couleurs des marqueurs — Swipeable Carousel */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--foreground)]">
                    Styles et couleurs des marqueurs
                  </span>
                  <span className="font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                    {markerStyleIdx + 1} / {MARK_TYPE_ORDER.length}
                  </span>
                </div>

                <div
                  onPointerDown={markerStyleSwipe.onPointerDown}
                  onPointerUp={markerStyleSwipe.onPointerUp}
                  className="touch-pan-y select-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        goToMarkerStyleSlide(markerStyleIdx - 1, -1)
                      }
                      aria-label="Marqueur précédent"
                      className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--border-strong)]"
                    >
                      <ChevronLeft className="size-4" />
                    </button>

                    <div className="min-w-0 flex-1 overflow-hidden">
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={activeMarkType}
                          initial={{ opacity: 0, x: markerStyleDir * 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: markerStyleDir * -24 }}
                          transition={{
                            duration: 0.18,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-semibold text-[var(--foreground)]">
                                <Mark
                                  type={activeMarkType}
                                  color={activeMarkOpt.color}
                                >
                                  {activeMarkMeta.label}
                                </Mark>
                              </div>
                              <p className="mt-1 text-[11px] leading-snug text-[var(--foreground-muted)]">
                                {activeMarkMeta.shortDesc}
                              </p>
                            </div>
                            <Switch
                              checked={activeMarkOpt.enabled}
                              onCheckedChange={(checked) =>
                                handleToggleMarkStyle(activeMarkType, checked)
                              }
                              accentColor={activeMarkOpt.color}
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {activeMarkMeta.swatches.map((hex) => {
                                const isColorActive =
                                  activeMarkOpt.color.toLowerCase() ===
                                  hex.toLowerCase();
                                return (
                                  <button
                                    key={hex}
                                    type="button"
                                    onClick={() =>
                                      handleChangeMarkColor(activeMarkType, hex)
                                    }
                                    aria-label={`${activeMarkMeta.label} couleur ${hex}`}
                                    style={{ backgroundColor: hex }}
                                    className={`size-5 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                                      isColorActive
                                        ? "ring-2 ring-[var(--foreground)] ring-offset-1 ring-offset-[var(--surface)]"
                                        : "border-black/15 dark:border-white/20"
                                    }`}
                                  />
                                );
                              })}
                              <label
                                className="relative flex size-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-[var(--border-strong)]"
                                style={{ backgroundColor: activeMarkOpt.color }}
                                title="Couleur personnalisée"
                              >
                                <input
                                  type="color"
                                  value={activeMarkOpt.color}
                                  onChange={(e) =>
                                    handleChangeMarkColor(
                                      activeMarkType,
                                      e.target.value
                                    )
                                  }
                                  aria-label={`Couleur personnalisée pour ${activeMarkMeta.label}`}
                                  className="absolute inset-0 cursor-pointer opacity-0"
                                />
                              </label>
                            </div>
                            <span className="font-mono text-[10px] uppercase text-[var(--foreground-muted)]">
                              {activeMarkOpt.color}
                            </span>
                          </div>
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        goToMarkerStyleSlide(markerStyleIdx + 1, 1)
                      }
                      aria-label="Marqueur suivant"
                      className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--border-strong)]"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-center gap-1.5">
                    {MARK_TYPE_ORDER.map((t, idx) => {
                      const active = idx === markerStyleIdx;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            goToMarkerStyleSlide(
                              idx,
                              idx >= markerStyleIdx ? 1 : -1
                            )
                          }
                          aria-label={MARK_TYPE_META[t].label}
                          style={{
                            backgroundColor: active
                              ? markerSettings.styles[t].color
                              : undefined,
                          }}
                          className={`h-1.5 cursor-pointer rounded-full transition-all ${
                            active
                              ? "w-5"
                              : "w-1.5 bg-[var(--border-strong)] opacity-60 hover:opacity-100"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Style appliqué selon le type d'information — Single Swipe Button per Row */}
              <div className="space-y-2">
                <div>
                  <span className="text-xs font-semibold text-[var(--foreground)]">
                    Style appliqué selon le type d&apos;information
                  </span>
                  <p className="mt-0.5 text-[11px] text-[var(--foreground-muted)]">
                    Glissez vers la gauche ou cliquez le bouton pour alterner
                    entre Souligner, Surligner, Entourer, Encadrer, Barrer ou
                    Aucun.
                  </p>
                </div>

                <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                  {ROLE_ORDER.map((roleKey) => {
                    const roleMeta = MARKER_ROLE_META[roleKey];
                    const selectedAction = markerSettings.roles[roleKey];
                    return (
                      <div
                        key={roleKey}
                        className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--foreground)]">
                            {roleMeta.label}
                          </div>
                          <div className="text-[11px] text-[var(--foreground-muted)]">
                            {roleMeta.description}
                          </div>
                        </div>

                        <SwipeStyleButton
                          value={selectedAction}
                          markerStyles={markerSettings.styles}
                          onChange={(nextAction) =>
                            handleChangeRoleAction(roleKey, nextAction)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </Settings2>
      </div>
    </div>
  );
};

export default ProfileSettingsPage;
