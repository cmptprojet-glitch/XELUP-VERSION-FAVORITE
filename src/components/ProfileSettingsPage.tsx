"use client";

import { CloudAccountCard } from "../cloud/CloudStatus.tsx";
import { IS_CLOUD } from "../cloud/net.ts";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Highlighter,
  Image as ImageIcon,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Mic,
  Moon,
  Palette,
  Plug,
  Plus,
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
  UserPlus,
  Users,
  Volume2,
  Webhook,
} from "lucide-react";
import { PasswordStrength } from "./ui/password-strength";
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
import { AnimatedBeam, BeamCircle } from "./ui/animated-beam-integration";
import {
  GlowPricingBoard,
  type GlowComparisonGroup,
  type GlowPricingPlan,
} from "./pricing/GlowPricingBoard";
import {
  connectApiProvider,
  disconnectApiProvider,
  initDynamicModels,
  refreshDynamicModels,
  setProviderPreferredModel,
  useDynamicModels,
  type DiscoveryProviderId,
} from "../lib/dynamicModelsStore";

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

interface SecuritySession {
  id: string;
  device: string;
  location: string;
  lastActive: string;
  current?: boolean;
  icon: "laptop" | "phone";
}

interface LoginHistoryItem {
  id: string;
  date: string;
  device: string;
  location: string;
  status: "Succès" | "Vérifié" | "Déconnecté";
}

interface StoredSecurityState {
  twoFactorEnabled: boolean;
  twoFactorMethod: "authenticator" | "sms";
  lastPasswordUpdate: string;
  passwordDigest?: string;
  sessions: SecuritySession[];
  history: LoginHistoryItem[];
}

interface StoredNotificationsState {
  emailRevisionAlerts: boolean;
  emailWeeklyProgress: boolean;
  emailProductUpdates: boolean;
  digestFrequency: "instant" | "daily" | "weekly";
  dndEnabled: boolean;
  dndStart: string;
  dndEnd: string;
}

interface StoredBillingState {
  planId: "free" | "pro" | "team";
  cardHolder: string;
  cardBrand: string;
  cardLast4: string;
  cardExpiry: string;
}

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "Admin" | "Éditeur" | "Membre";
  status: "Actif" | "Invité";
}

interface IntegrationItem {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
}

type ConnectedProviderId = "google" | "microsoft" | "apple";

interface ConnectedAccountState {
  id: ConnectedProviderId;
  name: string;
  description: string;
  connected: boolean;
  accountEmail: string;
  connectedAt?: string;
}

type WorkspaceConnectorId =
  | "google-drive"
  | "google-docs"
  | "google-calendar"
  | "notion"
  | "mcp";

interface WorkspaceConnectorItem {
  id: WorkspaceConnectorId;
  name: string;
  description: string;
  connected: boolean;
}

type ApiProviderId =
  | "claude"
  | "openai"
  | "deepseek"
  | "mistral"
  | "gemini"
  | "mcp";

interface ApiConnectionItem {
  id: ApiProviderId;
  name: string;
  subtitle: string;
  placeholder: string;
  model: string;
  models: string[];
  apiKey: string;
  connected: boolean;
  gradientStart: string;
  gradientStop: string;
}

const SECURITY_STORAGE_KEY = "atelier_noir_security_prefs_v1";
const NOTIFS_STORAGE_KEY = "atelier_noir_notifications_prefs_v1";
const BILLING_STORAGE_KEY = "atelier_noir_billing_prefs_v1";
const TEAM_STORAGE_KEY = "atelier_noir_team_members_v1";
const INTEGRATIONS_STORAGE_KEY = "atelier_noir_integrations_prefs_v1";
const CONNECTED_ACCOUNTS_STORAGE_KEY = "atelier_noir_connected_accounts_v1";
const WORKSPACE_CONNECTORS_STORAGE_KEY = "atelier_noir_workspace_connectors_v1";
const API_CONNECTIONS_STORAGE_KEY = "atelier_noir_api_connections_v1";

const LOGIN_HISTORY_SAMPLE: LoginHistoryItem[] = [
  {
    id: "lh-1",
    date: "Aujourd'hui · 14:18",
    device: "Chrome · Desktop",
    location: "Paris, France",
    status: "Succès",
  },
  {
    id: "lh-2",
    date: "Hier · 20:42",
    device: "Safari · iPhone",
    location: "Paris, France",
    status: "Vérifié",
  },
  {
    id: "lh-3",
    date: "16 Déc · 09:05",
    device: "Chrome · Desktop",
    location: "Lyon, France",
    status: "Succès",
  },
];

const DEFAULT_SECURITY_STATE: StoredSecurityState = {
  twoFactorEnabled: false,
  twoFactorMethod: "authenticator",
  lastPasswordUpdate: "Modifié il y a 28 jours",
  sessions: [
    {
      id: "sess-current",
      device: "Navigateur actuel · Chrome",
      location: "Paris, France",
      lastActive: "Actif maintenant",
      current: true,
      icon: "laptop",
    },
    {
      id: "sess-mobile",
      device: "iPhone · Safari Mobile",
      location: "Lyon, France",
      lastActive: "Il y a 2 heures",
      icon: "phone",
    },
  ],
  history: LOGIN_HISTORY_SAMPLE,
};

const DEFAULT_NOTIFICATIONS_STATE: StoredNotificationsState = {
  emailRevisionAlerts: true,
  emailWeeklyProgress: true,
  emailProductUpdates: false,
  digestFrequency: "daily",
  dndEnabled: false,
  dndStart: "22:00",
  dndEnd: "07:30",
};

const DEFAULT_BILLING_STATE: StoredBillingState = {
  planId: "pro",
  cardHolder: "Mouhamadou Ndoye",
  cardBrand: "Visa",
  cardLast4: "4242",
  cardExpiry: "08/28",
};

const DEFAULT_TEAM_MEMBERS: TeamMember[] = [
  {
    id: "tm-1",
    name: "Mouhamadou Ndoye",
    email: "ndoyemouhamadou56@gmail.com",
    role: "Admin",
    status: "Actif",
  },
  {
    id: "tm-2",
    name: "Camille Laurent",
    email: "camille.laurent@etude.fr",
    role: "Éditeur",
    status: "Actif",
  },
];

const DEFAULT_CONNECTED_ACCOUNTS: ConnectedAccountState[] = [
  {
    id: "google",
    name: "Google",
    description:
      "Synchronisez Google Drive, Google Agenda et votre connexion rapide.",
    connected: true,
    accountEmail: "ndoyemouhamadou56@gmail.com",
    connectedAt: "Connecté",
  },
  {
    id: "microsoft",
    name: "Microsoft",
    description:
      "Connectez OneDrive, Outlook Calendar et votre compte Microsoft 365.",
    connected: false,
    accountEmail: "",
  },
  {
    id: "apple",
    name: "Apple",
    description:
      "Liez votre identifiant Apple pour iCloud et la connexion sécurisée.",
    connected: false,
    accountEmail: "",
  },
];

const DEFAULT_INTEGRATIONS: IntegrationItem[] = [
  {
    id: "pdf-ai",
    name: "Analyse PDF & Résumés IA",
    description:
      "Extraction structurée des cours PDF vers fiches, quiz et flashcards.",
    category: "IA & Documents",
    enabled: true,
  },
  {
    id: "voice-assistant",
    name: "Assistant Vocal & Micro",
    description:
      "Commandes vocales pour planifier un créneau, créer une tâche ou lancer un quiz.",
    category: "Voix",
    enabled: true,
  },
];

const DEFAULT_WORKSPACE_CONNECTORS: WorkspaceConnectorItem[] = [
  {
    id: "google-drive",
    name: "Google Drive",
    description: "Importez vos PDF, supports de cours et dossiers de révision.",
    connected: false,
  },
  {
    id: "google-docs",
    name: "Google Docs",
    description: "Synchronisez et transformez vos notes de cours en fiches.",
    connected: false,
  },
  {
    id: "google-calendar",
    name: "Google Agenda",
    description: "Synchronisation bidirectionnelle de vos créneaux d'étude.",
    connected: false,
  },
  {
    id: "notion",
    name: "Notion",
    description: "Reliez vos bases de connaissances et pages de chapitres.",
    connected: false,
  },
  {
    id: "mcp",
    name: "Connecteur MCP",
    description: "Exposez vos outils et ressources locales via Model Context Protocol.",
    connected: false,
  },
];

const DEFAULT_API_CONNECTIONS: ApiConnectionItem[] = [
  {
    id: "claude",
    name: "Claude · Anthropic",
    subtitle: "Découverte automatique des modèles depuis l'API Anthropic",
    placeholder: "sk-ant-api03-...",
    model: "",
    models: [],
    apiKey: "",
    connected: false,
    gradientStart: "#d97757",
    gradientStop: "#ffaa40",
  },
  {
    id: "openai",
    name: "OpenAI · ChatGPT",
    subtitle: "Découverte automatique des modèles depuis l'API OpenAI",
    placeholder: "sk-proj-...",
    model: "",
    models: [],
    apiKey: "",
    connected: false,
    gradientStart: "#10a37f",
    gradientStop: "#34d399",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    subtitle: "Découverte automatique des modèles depuis l'API DeepSeek",
    placeholder: "sk-deepseek-...",
    model: "",
    models: [],
    apiKey: "",
    connected: false,
    gradientStart: "#4d6bfe",
    gradientStop: "#60a5fa",
  },
  {
    id: "mistral",
    name: "Mistral AI",
    subtitle: "Découverte automatique des modèles depuis l'API Mistral",
    placeholder: "mis-...",
    model: "",
    models: [],
    apiKey: "",
    connected: false,
    gradientStart: "#ff7000",
    gradientStop: "#f59e0b",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    subtitle: "Découverte automatique depuis la configuration serveur",
    placeholder: "Configuré côté serveur",
    model: "",
    models: [],
    apiKey: "",
    connected: false,
    gradientStart: "#4285F4",
    gradientStop: "#9c40ff",
  },
  {
    id: "mcp",
    name: "MCP Endpoint",
    subtitle: "Serveur Model Context Protocol distant (HTTPS)",
    placeholder: "https://mcp.exemple.fr/sse",
    model: "",
    models: [],
    apiKey: "",
    connected: false,
    gradientStart: "#a855f7",
    gradientStop: "#38bdf8",
  },
];

const INVOICES_LIST = [
  { id: "INV-2026-12", date: "01 Déc 2026", amount: "9,00 €", status: "Payée" },
  { id: "INV-2026-11", date: "01 Nov 2026", amount: "9,00 €", status: "Payée" },
];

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

function getInitialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function ProviderLogo({ id }: { id: ConnectedProviderId }) {
  if (id === "google") {
    return (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
        />
      </svg>
    );
  }
  if (id === "microsoft") {
    return (
      <svg viewBox="0 0 23 23" className="size-5 shrink-0" aria-hidden="true">
        <path fill="#f25022" d="M1 1h10v10H1z" />
        <path fill="#00a4ef" d="M1 12h10v10H1z" />
        <path fill="#7fba00" d="M12 1h10v10H12z" />
        <path fill="#ffb900" d="M12 12h10v10H12z" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5 shrink-0 fill-[var(--foreground)]"
      aria-hidden="true"
    >
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

function WorkspaceLogo({ id }: { id: WorkspaceConnectorId }) {
  if (id === "google-drive") {
    return (
      <svg viewBox="0 0 87.3 78" className="size-5 shrink-0" aria-hidden="true">
        <path
          d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
          fill="#0066da"
        />
        <path
          d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
          fill="#00ac47"
        />
        <path
          d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
          fill="#ea4335"
        />
        <path
          d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
          fill="#00832d"
        />
        <path
          d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
          fill="#2684fc"
        />
        <path
          d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
          fill="#ffba00"
        />
      </svg>
    );
  }
  if (id === "google-docs") {
    return (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"
        />
        <path fill="#A1C2FA" d="M14.5 2v5.5H20L14.5 2z" />
        <path fill="#1967D2" d="M14.5 7.5 20 13V7.5h-5.5z" opacity="0.25" />
        <rect x="7" y="10.5" width="10" height="1.5" rx="0.75" fill="#ffffff" />
        <rect x="7" y="13.5" width="10" height="1.5" rx="0.75" fill="#ffffff" />
        <rect x="7" y="16.5" width="6.5" height="1.5" rx="0.75" fill="#ffffff" />
      </svg>
    );
  }
  if (id === "google-calendar") {
    return (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
        <path fill="#4285F4" d="M18 3H6a3 3 0 0 0-3 3v12h3.5V6.5H18V3z" />
        <path fill="#1967D2" d="M18 3v3.5h3V6a3 3 0 0 0-3-3z" />
        <path fill="#FBBC04" d="M3 18a3 3 0 0 0 3 3h12v-3.5H6.5V18H3z" />
        <path fill="#EA4335" d="M17.5 21H18l3-3v-.5h-3.5V21z" />
        <path fill="#34A853" d="M17.5 6.5V17.5H21V6.5h-3.5z" />
        <rect x="6.5" y="6.5" width="11" height="11" fill="#ffffff" />
        <text
          x="12"
          y="14.5"
          textAnchor="middle"
          fill="#1A73E8"
          fontSize="7.5"
          fontWeight="700"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          31
        </text>
      </svg>
    );
  }
  if (id === "notion") {
    return (
      <svg
        viewBox="0 0 24 24"
        className="size-5 shrink-0 fill-[var(--foreground)]"
        aria-hidden="true"
      >
        <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.98-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952l1.449.327s0 .84-1.168.84l-3.22.186c-.094-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.14c-.093-.514.28-.887.747-.933z" />
      </svg>
    );
  }
  return <Cpu className="size-5 shrink-0 text-purple-500" />;
}

function ApiProviderLogo({ id }: { id: ApiProviderId }) {
  if (id === "claude") {
    return (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
        <path
          fill="#d97757"
          d="M12 2.2 14.3 8.1l5.6-3-3 5.6 5.9 2.3-5.9 2.3 3 5.6-5.6-3-2.3 5.9-2.3-5.9-5.6 3 3-5.6L1.2 12l5.9-2.3-3-5.6 5.6 3z"
        />
      </svg>
    );
  }
  if (id === "openai") {
    return (
      <svg
        viewBox="0 0 24 24"
        className="size-5 shrink-0 fill-[#10a37f]"
        aria-hidden="true"
      >
        <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.896zm16.597 3.855-5.843-3.37 2.02-1.164a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.402-.684zm2.01-3.023-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365 2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
      </svg>
    );
  }
  if (id === "deepseek") {
    return (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="#4d6bfe" fillOpacity="0.16" />
        <path
          fill="#4d6bfe"
          d="M17.8 9.2c-.9 0-1.6.4-2.1 1-1.2-1.8-3.3-2.7-5.6-2.4-2.9.4-5.1 2.8-5.1 5.7 0 3.2 2.6 5.5 6 5.5 3.1 0 5.5-2.1 6-5.2.9-.3 1.8-1.2 2-2.6.1-1.1-.4-2-1.2-2zm-7.1 5.3a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4z"
        />
      </svg>
    );
  }
  if (id === "mistral") {
    return (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
        <path fill="#ffd800" d="M3 4h4v4H3zm14 0h4v4h-4z" />
        <path fill="#ffaf00" d="M3 8h8v4H3zm10 0h8v4h-8z" />
        <path fill="#ff8205" d="M3 12h18v4H3z" />
        <path fill="#fa500f" d="M3 16h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4z" />
      </svg>
    );
  }
  if (id === "gemini") {
    return (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id="gem-grad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4285f4" />
            <stop offset="50%" stopColor="#9b72cb" />
            <stop offset="100%" stopColor="#d96570" />
          </linearGradient>
        </defs>
        <path
          fill="url(#gem-grad)"
          d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z"
        />
      </svg>
    );
  }
  return <Cpu className="size-5 shrink-0 text-purple-500" />;
}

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
      { id: "assistant-voice", label: "Assistant vocal IA" },
      { id: "danger-zone", label: "Zone de danger" },
    ],
  },
  {
    id: "security",
    label: "Sécurité",
    icon: Lock,
    links: [
      { id: "credentials", label: "E-mail & mot de passe" },
      { id: "sessions", label: "Sessions & historique" },
    ],
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: Bell,
    links: [
      { id: "email-alerts", label: "Alertes e-mail" },
      { id: "push", label: "Notifications push" },
    ],
  },
  {
    id: "billing",
    label: "Facturation",
    icon: CreditCard,
    links: [
      { id: "plan", label: "Abonnement" },
      { id: "billing-usage", label: "Paiement, factures & limites" },
    ],
  },
  {
    id: "integrations",
    label: "Intégrations",
    icon: Plug,
    links: [
      { id: "connectors", label: "Comptes & connecteurs" },
      { id: "smart-modules", label: "Comptes & modules IA" },
    ],
  },
  { id: "permissions", label: "Autorisations", icon: ShieldCheck },
  { id: "team", label: "Équipe", icon: Users },
  { id: "api", label: "API", icon: Webhook },
  { id: "appearance", label: "Apparence & Thèmes", icon: Palette },
  { id: "annotations", label: "Annotations IA", icon: Highlighter },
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
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [accountDeletedNotice, setAccountDeletedNotice] = useState(false);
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

  // Security State
  const [security, setSecurity] = useState<StoredSecurityState>(() => {
    const loaded = safeLoadJson(SECURITY_STORAGE_KEY, DEFAULT_SECURITY_STATE);
    return {
      ...loaded,
      history:
        Array.isArray(loaded.history) && loaded.history.length > 0
          ? loaded.history
          : LOGIN_HISTORY_SAMPLE,
    };
  });
  const [securityEmailDraft, setSecurityEmailDraft] = useState<string>(
    () => profile.email
  );
  const [securityEmailNotice, setSecurityEmailNotice] = useState<string | null>(
    null
  );
  const [passwordFormOpen, setPasswordFormOpen] = useState(false);
  const [currentPasswordVerified, setCurrentPasswordVerified] =
    useState(false);
  const [loginHistoryExpanded, setLoginHistoryExpanded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  // Device Revocation Auth Challenge State (Password OR unique 6-digit code)
  const [pendingRevokeSession, setPendingRevokeSession] =
    useState<SecuritySession | null>(null);
  const [revokeAuthMethod, setRevokeAuthMethod] = useState<
    "password" | "authenticator" | "sms"
  >("password");
  const [revokeExpectedCode, setRevokeExpectedCode] = useState<string>("");
  const [revokeCodeInput, setRevokeCodeInput] = useState("");
  const [revokePasswordInput, setRevokePasswordInput] = useState("");
  const [showRevokePwd, setShowRevokePwd] = useState(false);
  const [revokeCodeError, setRevokeCodeError] = useState<string | null>(null);
  const [revokeSuccessNotice, setRevokeSuccessNotice] = useState<string | null>(
    null
  );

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

  // Billing State
  const [billing, setBilling] = useState<StoredBillingState>(() =>
    safeLoadJson(BILLING_STORAGE_KEY, DEFAULT_BILLING_STATE)
  );
  const [editingPayment, setEditingPayment] = useState(false);
  const [invoiceNotice, setInvoiceNotice] = useState<string | null>(null);

  // Team State
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() =>
    safeLoadJson(TEAM_STORAGE_KEY, DEFAULT_TEAM_MEMBERS)
  );
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamMember["role"]>("Membre");
  const [teamNotice, setTeamNotice] = useState<string | null>(null);

  // Integrations & Connected Accounts State
  const [connectedAccounts, setConnectedAccounts] = useState<
    ConnectedAccountState[]
  >(() =>
    safeLoadJson(CONNECTED_ACCOUNTS_STORAGE_KEY, DEFAULT_CONNECTED_ACCOUNTS)
  );
  const [editingProviderId, setEditingProviderId] =
    useState<ConnectedProviderId | null>(null);
  const [providerEmailDraft, setProviderEmailDraft] = useState("");
  const [integrations, setIntegrations] = useState<IntegrationItem[]>(() =>
    safeLoadJson(INTEGRATIONS_STORAGE_KEY, DEFAULT_INTEGRATIONS)
  );
  const [workspaceConnectors, setWorkspaceConnectors] = useState<
    WorkspaceConnectorItem[]
  >(() =>
    safeLoadJson(WORKSPACE_CONNECTORS_STORAGE_KEY, DEFAULT_WORKSPACE_CONNECTORS)
  );
  const dynamicModels = useDynamicModels();
  const [apiKeyDrafts, setApiKeyDrafts] = useState<Record<string, string>>({});
  const [showApiKeys, setShowApiKeys] = useState<Record<string, boolean>>({});
  const [connectingProviderId, setConnectingProviderId] =
    useState<ApiProviderId | null>(null);
  const [apiSavedNotice, setApiSavedNotice] = useState<string | null>(null);
  const [apiErrorNotice, setApiErrorNotice] = useState<string | null>(null);

  useEffect(() => {
    initDynamicModels();
  }, []);

  // Sanitize legacy localStorage API entry so no secret keys are kept in browser storage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(API_CONNECTIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const stripped = parsed.map((item) => ({
            id: item?.id,
            model: typeof item?.model === "string" ? item.model : "",
            apiKey: "",
          }));
          window.localStorage.setItem(
            API_CONNECTIONS_STORAGE_KEY,
            JSON.stringify(stripped)
          );
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const apiConnections = useMemo(() => {
    const providerMap = new Map(
      dynamicModels.providers.map((p) => [p.id, p])
    );
    return DEFAULT_API_CONNECTIONS.map((base) => {
      const live = providerMap.get(base.id as DiscoveryProviderId);
      const liveModels = live?.models ?? [];
      return {
        ...base,
        subtitle: live?.subtitle || base.subtitle,
        connected: Boolean(live?.connected),
        models: liveModels.map((m) => m.id),
        model: live?.preferredModel || liveModels[0]?.id || "",
        apiKey: "",
        modelLabels: new Map(liveModels.map((m) => [m.id, m.name])),
        error: live?.error ?? null,
      };
    });
  }, [dynamicModels]);

  // Refs for AnimatedBeam hubs (Intégrations & API)
  const integrationsContainerRef = useRef<HTMLDivElement>(null);
  const intCenterRef = useRef<HTMLDivElement>(null);
  const intDriveRef = useRef<HTMLDivElement>(null);
  const intDocsRef = useRef<HTMLDivElement>(null);
  const intCalendarRef = useRef<HTMLDivElement>(null);
  const intNotionRef = useRef<HTMLDivElement>(null);
  const intMicrosoftRef = useRef<HTMLDivElement>(null);
  const intAppleRef = useRef<HTMLDivElement>(null);

  const apiContainerRef = useRef<HTMLDivElement>(null);
  const apiCenterRef = useRef<HTMLDivElement>(null);
  const apiClaudeRef = useRef<HTMLDivElement>(null);
  const apiOpenAiRef = useRef<HTMLDivElement>(null);
  const apiDeepSeekRef = useRef<HTMLDivElement>(null);
  const apiMistralRef = useRef<HTMLDivElement>(null);
  const apiGeminiRef = useRef<HTMLDivElement>(null);
  const apiMcpRef = useRef<HTMLDivElement>(null);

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

  // Persist sub-configs automatically
  useEffect(() => {
    safeSaveJson(SECURITY_STORAGE_KEY, security);
  }, [security]);

  useEffect(() => {
    safeSaveJson(NOTIFS_STORAGE_KEY, notifications);
  }, [notifications]);

  useEffect(() => {
    safeSaveJson(BILLING_STORAGE_KEY, billing);
  }, [billing]);

  useEffect(() => {
    safeSaveJson(TEAM_STORAGE_KEY, teamMembers);
  }, [teamMembers]);

  useEffect(() => {
    safeSaveJson(CONNECTED_ACCOUNTS_STORAGE_KEY, connectedAccounts);
  }, [connectedAccounts]);

  useEffect(() => {
    safeSaveJson(INTEGRATIONS_STORAGE_KEY, integrations);
  }, [integrations]);

  useEffect(() => {
    safeSaveJson(WORKSPACE_CONNECTORS_STORAGE_KEY, workspaceConnectors);
  }, [workspaceConnectors]);

  // Usage stats computed safely from localStorage
  const usageStats = useMemo(() => {
    if (typeof window === "undefined") {
      return { decks: 3, tasks: 7, events: 4 };
    }
    const readCount = (key: string, fallback: number) => {
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.length : fallback;
      } catch {
        return fallback;
      }
    };
    return {
      decks: readCount("atelier_noir_flashcard_decks_v1", 3),
      tasks: readCount("atelier_noir_tasks_v1", 7),
      events: readCount("atelier_noir_calendar_events_v1", 4),
    };
  }, [activeTab]);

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

  const canSubmitNewPassword =
    newPassword.trim().length > 0 &&
    confirmPassword.length > 0 &&
    newPassword === confirmPassword;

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

  const handleConfirmDeleteAccount = () => {
    if (deleteConfirmText.trim().toUpperCase() !== "SUPPRIMER") return;
    if (typeof window !== "undefined") {
      try {
        const keysToClear: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && (k.startsWith("atelier_noir_") || k.startsWith("xelup_"))) {
            keysToClear.push(k);
          }
        }
        keysToClear.forEach((k) => window.localStorage.removeItem(k));
      } catch {
        // ignore storage errors
      }
    }
    setProfile(DEFAULT_PROFILE_IDENTITY);
    saveProfileIdentity(DEFAULT_PROFILE_IDENTITY);
    setSecurity(DEFAULT_SECURITY_STATE);
    setNotifications(DEFAULT_NOTIFICATIONS_STATE);
    setBilling(DEFAULT_BILLING_STATE);
    setTeamMembers(DEFAULT_TEAM_MEMBERS);
    setConnectedAccounts(DEFAULT_CONNECTED_ACCOUNTS);
    setIntegrations(DEFAULT_INTEGRATIONS);
    setWorkspaceConnectors(DEFAULT_WORKSPACE_CONNECTORS);
    setApiKeyDrafts({});
    setApiErrorNotice(null);
    setDeleteDialogOpen(false);
    setDeleteConfirmText("");
    setAccountDeletedNotice(true);
    window.dispatchEvent(new Event("xelup-delete-account"));
    window.setTimeout(() => setAccountDeletedNotice(false), 3500);
  };

  const hashSecretClientSide = async (value: string): Promise<string> => {
    if (
      typeof window !== "undefined" &&
      window.crypto &&
      window.crypto.subtle
    ) {
      const encoded = new TextEncoder().encode(`xelup-sec:${value}`);
      const buf = await window.crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    return `len:${value.length}:${value
      .split("")
      .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7)
      .toString(16)}`;
  };

  const generateDistinctVerificationCode = (previousCode: string): string => {
    const nextSixDigits = () => {
      if (
        typeof window !== "undefined" &&
        window.crypto &&
        window.crypto.getRandomValues
      ) {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        return String(100000 + (arr[0] % 900000));
      }
      return String(Math.floor(100000 + Math.random() * 900000));
    };
    let candidate = nextSixDigits();
    let guard = 0;
    while (candidate === previousCode && guard < 12) {
      candidate = nextSixDigits();
      guard += 1;
    }
    return candidate;
  };

  const handleVerifyCurrentPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword.trim()) {
      setPasswordFeedback({
        type: "error",
        text: "Saisissez votre mot de passe actuel.",
      });
      return;
    }
    if (security.passwordDigest) {
      const currentDigest = await hashSecretClientSide(currentPassword);
      if (currentDigest !== security.passwordDigest) {
        setPasswordFeedback({
          type: "error",
          text: "Le mot de passe actuel est incorrect.",
        });
        return;
      }
    }
    setPasswordFeedback(null);
    setCurrentPasswordVerified(true);
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPasswordVerified) {
      await handleVerifyCurrentPassword(e);
      return;
    }
    if (!newPassword.trim()) {
      setPasswordFeedback({
        type: "error",
        text: "Saisissez un nouveau mot de passe.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        text: "Les mots de passe ne correspondent pas.",
      });
      return;
    }
    const nextDigest = await hashSecretClientSide(newPassword);
    setSecurity((prev) => ({
      ...prev,
      lastPasswordUpdate: "Modifié à l'instant",
      passwordDigest: nextDigest,
    }));
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setCurrentPasswordVerified(false);
    setPasswordFormOpen(false);
    setPasswordFeedback({
      type: "ok",
      text: "Mot de passe mis à jour avec succès.",
    });
    window.setTimeout(() => setPasswordFeedback(null), 2600);
  };

  const handleSaveSecurityEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = securityEmailDraft.trim();
    if (!cleaned || !cleaned.includes("@")) {
      setSecurityEmailNotice("Saisissez une adresse e-mail valide.");
      return;
    }
    setProfile((prev) => {
      const next = { ...prev, email: cleaned };
      saveProfileIdentity(next);
      return next;
    });
    setSecurityEmailNotice("E-mail de sécurité mis à jour.");
    window.setTimeout(() => setSecurityEmailNotice(null), 2200);
  };

  const handleRequestRevokeSession = (sess: SecuritySession) => {
    const code = generateDistinctVerificationCode(revokeExpectedCode);
    setPendingRevokeSession(sess);
    setRevokeAuthMethod(
      security.twoFactorEnabled ? security.twoFactorMethod : "password"
    );
    setRevokeExpectedCode(code);
    setRevokeCodeInput("");
    setRevokePasswordInput("");
    setShowRevokePwd(false);
    setRevokeCodeError(null);
  };

  const handleSelectRevokeMethod = (
    method: "password" | "authenticator" | "sms"
  ) => {
    setRevokeAuthMethod(method);
    setRevokeCodeError(null);
    if (method === "authenticator" || method === "sms") {
      setRevokeExpectedCode((prev) => generateDistinctVerificationCode(prev));
      setRevokeCodeInput("");
    }
  };

  const handleRegenerateRevokeCode = () => {
    setRevokeExpectedCode((prev) => generateDistinctVerificationCode(prev));
    setRevokeCodeInput("");
    setRevokeCodeError(null);
  };

  const handleConfirmRevokeSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingRevokeSession) return;

    let methodLabel = "Mot de passe";
    if (revokeAuthMethod === "password") {
      if (!revokePasswordInput.trim()) {
        setRevokeCodeError("Saisissez votre mot de passe pour confirmer.");
        return;
      }
      if (security.passwordDigest) {
        const enteredDigest = await hashSecretClientSide(revokePasswordInput);
        if (enteredDigest !== security.passwordDigest) {
          setRevokeCodeError("Mot de passe incorrect.");
          return;
        }
      }
    } else {
      const entered = revokeCodeInput.trim();
      if (!/^\d{6}$/.test(entered)) {
        setRevokeCodeError("Saisissez un code à 6 chiffres.");
        return;
      }
      if (entered !== revokeExpectedCode) {
        setRevokeCodeError(
          "Code incorrect. Vérifiez le code unique généré ci-dessus."
        );
        return;
      }
      methodLabel = revokeAuthMethod === "sms" ? "SMS" : "Authenticator";
    }

    const revoked = pendingRevokeSession;
    setSecurity((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== revoked.id || s.current),
      history: [
        {
          id: `lh-${Date.now()}`,
          date: `À l'instant · Vérifié (${methodLabel})`,
          device: revoked.device,
          location: revoked.location,
          status: "Déconnecté",
        },
        ...(prev.history || LOGIN_HISTORY_SAMPLE),
      ],
    }));
    setPendingRevokeSession(null);
    setRevokeCodeInput("");
    setRevokePasswordInput("");
    setRevokeCodeError(null);
    setRevokeSuccessNotice(`${revoked.device} déconnecté avec succès.`);
    window.setTimeout(() => setRevokeSuccessNotice(null), 2600);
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

  const handleInviteMember = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes("@")) {
      setTeamNotice("Veuillez saisir une adresse e-mail valide.");
      return;
    }
    if (teamMembers.some((m) => m.email.toLowerCase() === cleaned)) {
      setTeamNotice("Ce membre fait déjà partie de votre équipe.");
      return;
    }
    const localName = cleaned.split("@")[0].replace(/[._-]+/g, " ");
    const formattedName = localName
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(" ");
    setTeamMembers((prev) => [
      ...prev,
      {
        id: `tm-${Date.now()}`,
        name: formattedName || "Nouveau membre",
        email: cleaned,
        role: inviteRole,
        status: "Invité",
      },
    ]);
    setInviteEmail("");
    setTeamNotice(`Invitation envoyée à ${cleaned}.`);
    window.setTimeout(() => setTeamNotice(null), 2400);
  };

  const handleToggleConnectedAccount = (providerId: ConnectedProviderId) => {
    const target = connectedAccounts.find((a) => a.id === providerId);
    if (!target) return;
    if (target.connected) {
      setConnectedAccounts((prev) =>
        prev.map((acc) =>
          acc.id === providerId
            ? { ...acc, connected: false, connectedAt: undefined }
            : acc
        )
      );
      if (editingProviderId === providerId) setEditingProviderId(null);
      return;
    }
    setEditingProviderId(providerId);
    setProviderEmailDraft(target.accountEmail || profile.email);
  };

  const handleConfirmConnectProvider = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProviderId) return;
    const email = providerEmailDraft.trim() || profile.email;
    setConnectedAccounts((prev) =>
      prev.map((acc) =>
        acc.id === editingProviderId
          ? {
              ...acc,
              connected: true,
              accountEmail: email,
              connectedAt: "Connecté",
            }
          : acc
      )
    );
    setEditingProviderId(null);
    setProviderEmailDraft("");
  };

  const handleResetAll = () => {
    setProfile(DEFAULT_PROFILE_IDENTITY);
    saveProfileIdentity(DEFAULT_PROFILE_IDENTITY);
    setSecurity(DEFAULT_SECURITY_STATE);
    setNotifications(DEFAULT_NOTIFICATIONS_STATE);
    setScheduleNotificationsEnabled(true);
    setPushEnabled(true);
    setBilling(DEFAULT_BILLING_STATE);
    setTeamMembers(DEFAULT_TEAM_MEMBERS);
    setConnectedAccounts(DEFAULT_CONNECTED_ACCOUNTS);
    setIntegrations(DEFAULT_INTEGRATIONS);
    setWorkspaceConnectors(DEFAULT_WORKSPACE_CONNECTORS);
    setApiKeyDrafts({});
    setApiErrorNotice(null);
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

  const handleSaveApiKey = async (id: ApiProviderId) => {
    const current = apiConnections.find((c) => c.id === id);
    if (!current || id === "gemini") return;
    const draft = (apiKeyDrafts[id] ?? "").trim();
    if (!draft) return;

    setConnectingProviderId(id);
    setApiErrorNotice(null);
    setApiSavedNotice(null);
    try {
      const { message } = await connectApiProvider({
        providerId: id,
        apiKey: draft,
        endpointUrl:
          id === "mcp" && /^https?:\/\//i.test(draft) ? draft : undefined,
        preferredModel: current.model || undefined,
      });
      setApiKeyDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setApiSavedNotice(
        message || `${current.name} connecté et modèles actualisés dans le Chat IA.`
      );
      window.setTimeout(() => setApiSavedNotice(null), 3500);
    } catch (err) {
      setApiErrorNotice(
        err instanceof Error ? err.message : "Connexion API impossible."
      );
    } finally {
      setConnectingProviderId(null);
    }
  };

  const handleDisconnectApiKey = async (id: ApiProviderId) => {
    if (id === "gemini") return;
    setConnectingProviderId(id);
    setApiErrorNotice(null);
    try {
      await disconnectApiProvider(id);
      setApiKeyDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setApiSavedNotice("Fournisseur déconnecté.");
      window.setTimeout(() => setApiSavedNotice(null), 2400);
    } catch (err) {
      setApiErrorNotice(
        err instanceof Error ? err.message : "Impossible de déconnecter ce fournisseur."
      );
    } finally {
      setConnectingProviderId(null);
    }
  };

  const handleRefreshGeminiDiscovery = async () => {
    setConnectingProviderId("gemini");
    setApiErrorNotice(null);
    try {
      const snap = await refreshDynamicModels(true);
      const count =
        snap.providers.find((p) => p.id === "gemini")?.models.length ?? 0;
      setApiSavedNotice(
        `Google Gemini actualisé (${count} modèle${count > 1 ? "s" : ""} disponible${count > 1 ? "s" : ""}).`
      );
      window.setTimeout(() => setApiSavedNotice(null), 3200);
    } catch (err) {
      setApiErrorNotice(
        err instanceof Error
          ? err.message
          : "Impossible d'actualiser les modèles Gemini."
      );
    } finally {
      setConnectingProviderId(null);
    }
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
          activeTab === "billing" ? "max-w-[1140px]" : "max-w-4xl"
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
                    <Label htmlFor="sl-first-name">Prénom (First name)</Label>
                    <Input
                      id="sl-first-name"
                      value={profile.firstName}
                      onChange={(e) =>
                        setProfile((p) => ({
                          ...p,
                          firstName: e.target.value,
                        }))
                      }
                      placeholder="Mouhamadou"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sl-last-name">Nom (Last name)</Label>
                    <Input
                      id="sl-last-name"
                      value={profile.lastName}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, lastName: e.target.value }))
                      }
                      placeholder="Ndoye"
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
                      placeholder="Mouhamadou Ndoye"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sl-role">Filière / Objectif</Label>
                    <Input
                      id="sl-role"
                      value={profile.role}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, role: e.target.value }))
                      }
                      placeholder="Terminale · Sciences"
                    />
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
                {/* Bulle Adresse e-mail intégrée dans Profil */}
                <div
                  id="settings-sub-email"
                  className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)]/80 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h5 className="text-xs font-semibold text-[var(--foreground)]">
                        Adresse e-mail
                      </h5>
                      <p className="text-[11px] text-[var(--foreground-muted)]">
                        Utilisée pour les alertes de révision, factures et
                        récupération du compte.
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-500">
                      <Check className="size-3" />
                      Vérifiée
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5 sm:max-w-md">
                    <Label htmlFor="sl-email">E-mail principal</Label>
                    <Input
                      id="sl-email"
                      type="email"
                      value={profile.email}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, email: e.target.value }))
                      }
                      placeholder="nom@exemple.com"
                    />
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

                  {/* Supprimer le compte */}
                  <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--foreground)]">
                          Supprimer le compte
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                          Supprime définitivement vos fiches, flashcards,
                          plannings et paramètres associés à{" "}
                          <span className="font-medium text-[var(--foreground)]">
                            {profile.email}
                          </span>
                          .
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteDialogOpen((v) => !v);
                          setDeleteConfirmText("");
                        }}
                        className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-500 transition-colors hover:bg-rose-500/20"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Supprimer</span>
                      </button>
                    </div>

                    {deleteDialogOpen && (
                      <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                        <p className="text-[11.5px] text-[var(--foreground-muted)]">
                          Tapez{" "}
                          <strong className="font-mono text-rose-500">
                            SUPPRIMER
                          </strong>{" "}
                          pour confirmer la suppression définitive de votre
                          compte :
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <Input
                            value={deleteConfirmText}
                            onChange={(e) => setDeleteConfirmText(e.target.value)}
                            placeholder="SUPPRIMER"
                            className="h-9 font-mono text-xs sm:max-w-[190px]"
                          />
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              disabled={
                                deleteConfirmText.trim().toUpperCase() !==
                                "SUPPRIMER"
                              }
                              onClick={handleConfirmDeleteAccount}
                              className="h-9 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-45"
                            >
                              Confirmer la suppression
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                setDeleteDialogOpen(false);
                                setDeleteConfirmText("");
                              }}
                              className="h-9 rounded-xl border-[var(--border-subtle)] px-3 text-xs"
                            >
                              Annuler
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {accountDeletedNotice && (
                      <div className="text-xs font-medium text-emerald-500">
                        Les données du compte ont été supprimées et
                        réinitialisées.
                      </div>
                    )}
                  </div>
                </div>
                </section>
              )}
            </>
          )}

          {/* TAB 2 : SÉCURITÉ (2 SOUS-RUBRIQUES) */}
          {activeTab === "security" && (
            <>
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Sécurité
                </h3>
              </div>

              {/* Sub 1: E-mail & Mot de passe (+ 2FA intégrée) */}
              {activeSubId !== "sessions" && (
                <section
                  id="settings-sub-credentials"
                  className={`space-y-4 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("credentials")}`}
                >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="size-4 text-[var(--foreground-muted)]" />
                    <div>
                      <h4 className="text-sm font-semibold text-[var(--foreground)]">
                        E-mail &amp; Mot de passe
                      </h4>
                      <p className="text-[11px] text-[var(--foreground-muted)]">
                        {security.lastPasswordUpdate}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Account Security Email */}
                <form
                  onSubmit={handleSaveSecurityEmail}
                  className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 sm:flex-row sm:items-end"
                >
                  <div className="flex flex-1 flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="sec-email">E-mail du compte</Label>
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-500">
                        <Check className="size-3" />
                        Vérifié
                      </span>
                    </div>
                    <Input
                      id="sec-email"
                      type="email"
                      value={securityEmailDraft}
                      onChange={(e) => setSecurityEmailDraft(e.target.value)}
                      placeholder="nom@exemple.com"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    className="h-9 shrink-0 rounded-xl border-[var(--border-strong)] px-3.5 text-xs font-semibold"
                  >
                    Mettre à jour l&apos;e-mail
                  </Button>
                </form>

                {securityEmailNotice && (
                  <div className="text-xs font-medium text-emerald-500">
                    {securityEmailNotice}
                  </div>
                )}

                {!passwordFormOpen ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      {passwordFeedback && (
                        <span
                          className={
                            passwordFeedback.type === "ok"
                              ? "font-medium text-emerald-500"
                              : "font-medium text-rose-500"
                          }
                        >
                          {passwordFeedback.text}
                        </span>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setPasswordFeedback(null);
                        setCurrentPassword("");
                        setNewPassword("");
                        setConfirmPassword("");
                        setCurrentPasswordVerified(false);
                        setPasswordFormOpen(true);
                      }}
                      className="rounded-xl border-[var(--border-strong)] text-xs font-semibold"
                    >
                      Mettre à jour le mot de passe
                    </Button>
                  </div>
                ) : !currentPasswordVerified ? (
                  <form
                    onSubmit={handleVerifyCurrentPassword}
                    className="space-y-3.5"
                  >
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="sec-curr-pwd">Mot de passe actuel</Label>
                      <div className="relative">
                        <Input
                          id="sec-curr-pwd"
                          type={showCurrentPwd ? "text" : "password"}
                          value={currentPassword}
                          autoComplete="current-password"
                          onChange={(e) => {
                            setCurrentPassword(e.target.value);
                            if (passwordFeedback) setPasswordFeedback(null);
                          }}
                          placeholder="Saisissez votre mot de passe actuel"
                          className="pr-9"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPwd((v) => !v)}
                          aria-label="Afficher ou masquer le mot de passe actuel"
                          className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                        >
                          {showCurrentPwd ? (
                            <EyeOff className="size-3.5" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        {passwordFeedback && (
                          <span
                            className={
                              passwordFeedback.type === "ok"
                                ? "font-medium text-emerald-500"
                                : "font-medium text-rose-500"
                            }
                          >
                            {passwordFeedback.text}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setPasswordFormOpen(false);
                            setCurrentPasswordVerified(false);
                            setCurrentPassword("");
                            setNewPassword("");
                            setConfirmPassword("");
                            setPasswordFeedback(null);
                          }}
                          className="rounded-xl border-[var(--border-subtle)] text-xs"
                        >
                          Annuler
                        </Button>
                        <Button
                          type="submit"
                          style={
                            currentPassword.trim().length > 0
                              ? {
                                  backgroundColor: themeColors.buttonBg,
                                  color: themeColors.buttonText,
                                }
                              : undefined
                          }
                          variant={
                            currentPassword.trim().length > 0
                              ? "default"
                              : "outline"
                          }
                          className="rounded-xl border-[var(--border-strong)] text-xs font-semibold"
                        >
                          Confirmer le mot de passe
                        </Button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleUpdatePassword} className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 font-medium text-emerald-600 dark:text-emerald-400">
                        <Check className="size-3.5 shrink-0" />
                        <span>Mot de passe actuel confirmé</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentPasswordVerified(false);
                          setNewPassword("");
                          setConfirmPassword("");
                          setPasswordFeedback(null);
                        }}
                        className="cursor-pointer text-[11px] font-medium text-[var(--foreground-muted)] underline-offset-2 hover:text-[var(--foreground)] hover:underline"
                      >
                        Modifier
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="sec-new-pwd">
                          Nouveau mot de passe
                        </Label>
                        <div className="relative">
                          <Input
                            id="sec-new-pwd"
                            type={showNewPwd ? "text" : "password"}
                            value={newPassword}
                            autoComplete="new-password"
                            spellCheck={false}
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              if (passwordFeedback) setPasswordFeedback(null);
                            }}
                            placeholder="Saisissez un nouveau mot de passe"
                            className="pr-9"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPwd((v) => !v)}
                            aria-label="Afficher ou masquer le nouveau mot de passe"
                            className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          >
                            {showNewPwd ? (
                              <EyeOff className="size-3.5" />
                            ) : (
                              <Eye className="size-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="sec-conf-pwd">Confirmer</Label>
                        <div className="relative">
                          <Input
                            id="sec-conf-pwd"
                            type={showConfirmPwd ? "text" : "password"}
                            value={confirmPassword}
                            autoComplete="new-password"
                            spellCheck={false}
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              if (passwordFeedback) setPasswordFeedback(null);
                            }}
                            placeholder="Confirmez le nouveau mot de passe"
                            className="pr-9"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPwd((v) => !v)}
                            aria-label="Afficher ou masquer la confirmation"
                            className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                          >
                            {showConfirmPwd ? (
                              <EyeOff className="size-3.5" />
                            ) : (
                              <Eye className="size-3.5" />
                            )}
                          </button>
                        </div>
                        {confirmPassword.length > 0 && (
                          <span
                            className={`text-[11px] font-medium ${
                              newPassword === confirmPassword
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-500"
                            }`}
                          >
                            {newPassword === confirmPassword
                              ? "Les mots de passe correspondent"
                              : "Les mots de passe ne correspondent pas"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5">
                      <PasswordStrength value={newPassword} showRules={false} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        {passwordFeedback && (
                          <span
                            className={
                              passwordFeedback.type === "ok"
                                ? "font-medium text-emerald-500"
                                : "font-medium text-rose-500"
                            }
                          >
                            {passwordFeedback.text}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setPasswordFormOpen(false);
                            setCurrentPasswordVerified(false);
                            setCurrentPassword("");
                            setNewPassword("");
                            setConfirmPassword("");
                            setPasswordFeedback(null);
                          }}
                          className="rounded-xl border-[var(--border-subtle)] text-xs"
                        >
                          Annuler
                        </Button>
                        <Button
                          type="submit"
                          style={
                            canSubmitNewPassword
                              ? {
                                  backgroundColor: themeColors.buttonBg,
                                  color: themeColors.buttonText,
                                }
                              : undefined
                          }
                          variant={canSubmitNewPassword ? "default" : "outline"}
                          className="rounded-xl border-[var(--border-strong)] text-xs font-semibold"
                        >
                          Mettre à jour le mot de passe
                        </Button>
                      </div>
                    </div>
                  </form>
                )}

                <Separator className="bg-[var(--border-subtle)]" />

                {/* Double authentification (2FA) intégrée */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[var(--foreground-muted)]" />
                      <div>
                        <div className="text-xs font-semibold text-[var(--foreground)]">
                          Double authentification (2FA)
                        </div>
                        <p className="text-[11px] text-[var(--foreground-muted)]">
                          Code requis pour les connexions et la déconnexion
                          d&apos;autres appareils.
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={security.twoFactorEnabled}
                      onCheckedChange={(checked) =>
                        setSecurity((prev) => ({
                          ...prev,
                          twoFactorEnabled: checked,
                        }))
                      }
                      accentColor={themeColors.accentHex}
                    />
                  </div>

                  {security.twoFactorEnabled && (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {(
                        [
                          {
                            id: "authenticator",
                            title: "Application d'authentification",
                            desc: "Code TOTP (Google Authenticator, 1Password)",
                          },
                          {
                            id: "sms",
                            title: "Vérification par SMS",
                            desc: "Code envoyé sur votre numéro vérifié",
                          },
                        ] as const
                      ).map((opt) => {
                        const active = security.twoFactorMethod === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setSecurity((prev) => ({
                                ...prev,
                                twoFactorEnabled: true,
                                twoFactorMethod: opt.id,
                              }))
                            }
                            style={
                              active
                                ? { borderColor: themeColors.accentHex }
                                : undefined
                            }
                            className="cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-left transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--foreground)]">
                              <span>{opt.title}</span>
                              {active && (
                                <Check
                                  className="size-3.5"
                                  style={{ color: themeColors.accentHex }}
                                />
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--foreground-muted)]">
                              {opt.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                </section>
              )}

              {/* Sub 2: Sessions actives & Historique de connexion fusionnés */}
              {activeSubId === "sessions" && (
                <section
                  id="settings-sub-sessions"
                  className={`space-y-4 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("sessions")}`}
                >
                <div>
                  <h4 className="text-sm font-semibold text-[var(--foreground)]">
                    Sessions actives &amp; Historique de connexion
                  </h4>
                  <p className="text-[11.5px] text-[var(--foreground-muted)]">
                    Appareils connectés et journal des connexions. Une
                    vérification par SMS ou application d&apos;authentification
                    est requise pour déconnecter un autre appareil.
                  </p>
                </div>

                {revokeSuccessNotice && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-500">
                    {revokeSuccessNotice}
                  </div>
                )}

                {/* Active Devices */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                    Appareils connectés
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]">
                    {security.sessions.map((sess) => {
                      const isVerifyingThis =
                        pendingRevokeSession?.id === sess.id;
                      return (
                        <div key={sess.id} className="space-y-3 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <div className="flex size-8 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--foreground-muted)]">
                                {sess.icon === "phone" ? (
                                  <Smartphone className="size-4" />
                                ) : (
                                  <Laptop className="size-4" />
                                )}
                              </div>
                              <div>
                                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                                  <span>{sess.device}</span>
                                  {sess.current && (
                                    <span
                                      className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                                      style={{
                                        backgroundColor: `${themeColors.accentHex}1c`,
                                        color: themeColors.accentHex,
                                      }}
                                    >
                                      Cet appareil
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[var(--foreground-muted)]">
                                  {sess.location} · {sess.lastActive}
                                </div>
                              </div>
                            </div>

                            {!sess.current && (
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                  isVerifyingThis
                                    ? setPendingRevokeSession(null)
                                    : handleRequestRevokeSession(sess)
                                }
                                className="h-7 rounded-lg border-[var(--border-subtle)] px-2.5 text-[11px] text-[var(--foreground-muted)] hover:text-rose-500"
                              >
                                {isVerifyingThis ? "Annuler" : "Déconnecter"}
                              </Button>
                            )}
                          </div>

                          {/* Auth Challenge before disconnecting another device */}
                          {isVerifyingThis && (
                            <form
                              onSubmit={handleConfirmRevokeSession}
                              className="space-y-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[var(--foreground)]">
                                  Authentification requise pour déconnecter cet
                                  appareil
                                </span>
                                {revokeAuthMethod !== "password" && (
                                  <div className="flex items-center gap-1.5">
                                    <span className="rounded-md bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--foreground)]">
                                      Code : {revokeExpectedCode}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={handleRegenerateRevokeCode}
                                      title="Générer un nouveau code unique"
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                                    >
                                      <RefreshCw className="size-3" />
                                      Nouveau code
                                    </button>
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectRevokeMethod("password")
                                  }
                                  style={
                                    revokeAuthMethod === "password"
                                      ? {
                                          borderColor: themeColors.accentHex,
                                          color: themeColors.accentHex,
                                        }
                                      : undefined
                                  }
                                  className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground-muted)]"
                                >
                                  Mot de passe
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectRevokeMethod("authenticator")
                                  }
                                  style={
                                    revokeAuthMethod === "authenticator"
                                      ? {
                                          borderColor: themeColors.accentHex,
                                          color: themeColors.accentHex,
                                        }
                                      : undefined
                                  }
                                  className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground-muted)]"
                                >
                                  Application d&apos;authentification
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectRevokeMethod("sms")
                                  }
                                  style={
                                    revokeAuthMethod === "sms"
                                      ? {
                                          borderColor: themeColors.accentHex,
                                          color: themeColors.accentHex,
                                        }
                                      : undefined
                                  }
                                  className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground-muted)]"
                                >
                                  Code par SMS
                                </button>
                              </div>

                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                {revokeAuthMethod === "password" ? (
                                  <div className="relative flex-1 sm:max-w-[220px]">
                                    <Input
                                      type={showRevokePwd ? "text" : "password"}
                                      value={revokePasswordInput}
                                      onChange={(e) => {
                                        setRevokePasswordInput(e.target.value);
                                        setRevokeCodeError(null);
                                      }}
                                      placeholder="Mot de passe du compte"
                                      className="h-8 pr-8 text-xs"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setShowRevokePwd((v) => !v)
                                      }
                                      aria-label="Afficher ou masquer le mot de passe"
                                      className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                                    >
                                      {showRevokePwd ? (
                                        <EyeOff className="size-3.5" />
                                      ) : (
                                        <Eye className="size-3.5" />
                                      )}
                                    </button>
                                  </div>
                                ) : (
                                  <Input
                                    value={revokeCodeInput}
                                    onChange={(e) => {
                                      setRevokeCodeInput(
                                        e.target.value
                                          .replace(/\D/g, "")
                                          .slice(0, 6)
                                      );
                                      setRevokeCodeError(null);
                                    }}
                                    placeholder="Code à 6 chiffres"
                                    className="h-8 font-mono text-xs sm:max-w-[160px]"
                                  />
                                )}
                                <Button
                                  type="submit"
                                  className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                                >
                                  Confirmer la déconnexion
                                </Button>
                              </div>
                              {revokeCodeError && (
                                <p className="text-[11px] font-medium text-rose-500">
                                  {revokeCodeError}
                                </p>
                              )}
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Connection History (2 visible by default, expandable downward) */}
                {(() => {
                  const allHistory = security.history || LOGIN_HISTORY_SAMPLE;
                  const visibleHistory = loginHistoryExpanded
                    ? allHistory
                    : allHistory.slice(0, 2);
                  return (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                        Historique des connexions récentes
                      </div>
                      <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]">
                        {visibleHistory.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                          >
                            <div>
                              <div className="font-medium text-[var(--foreground)]">
                                {entry.device}
                              </div>
                              <div className="text-[11px] text-[var(--foreground-muted)]">
                                {entry.date} · {entry.location}
                              </div>
                            </div>
                            <span
                              className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold ${
                                entry.status === "Déconnecté"
                                  ? "border-rose-500/25 bg-rose-500/10 text-rose-500"
                                  : "border-emerald-500/25 bg-emerald-500/10 text-emerald-500"
                              }`}
                            >
                              {entry.status}
                            </span>
                          </div>
                        ))}
                      </div>
                      {allHistory.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setLoginHistoryExpanded((prev) => !prev)
                          }
                          aria-expanded={loginHistoryExpanded}
                          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[11.5px] font-semibold text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                        >
                          <span>
                            {loginHistoryExpanded
                              ? "Réduire l'historique"
                              : `Voir tout l'historique (${allHistory.length - 2} de plus)`}
                          </span>
                          <ChevronDown
                            className={`size-3.5 transition-transform duration-200 ${
                              loginHistoryExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      )}
                    </div>
                  );
                })()}
                </section>
              )}
            </>
          )}

          {/* TAB 3 : NOTIFICATIONS */}
          {activeTab === "notifications" && (
            <>
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Notifications
                </h3>
              </div>

              {/* Sub: Alertes e-mail */}
              {activeSubId !== "push" && (
                <section
                  id="settings-sub-email-alerts"
                  className={`space-y-3 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("email-alerts")}`}
                >
                <div className="flex items-center gap-2">
                  <Mail className="size-4 text-[var(--foreground-muted)]" />
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--foreground)]">
                      Alertes e-mail
                    </h4>
                    <p className="text-[11.5px] text-[var(--foreground-muted)]">
                      Messages envoyés à {profile.email}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]">
                  <div className="flex items-center justify-between gap-4 p-3">
                    <div>
                      <div className="text-xs font-semibold text-[var(--foreground)]">
                        Rappels de révision &amp; examens
                      </div>
                      <div className="text-[11px] text-[var(--foreground-muted)]">
                        Rappel quotidien des échéances importantes du
                        calendrier.
                      </div>
                    </div>
                    <Switch
                      checked={notifications.emailRevisionAlerts}
                      onCheckedChange={(checked) =>
                        setNotifications((n) => ({
                          ...n,
                          emailRevisionAlerts: checked,
                        }))
                      }
                      accentColor={themeColors.accentHex}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4 p-3">
                    <div>
                      <div className="text-xs font-semibold text-[var(--foreground)]">
                        Bilan de progression XP
                      </div>
                      <div className="text-[11px] text-[var(--foreground-muted)]">
                        Récapitulatif de vos quiz, flashcards et heures
                        d&apos;étude.
                      </div>
                    </div>
                    <Switch
                      checked={notifications.emailWeeklyProgress}
                      onCheckedChange={(checked) =>
                        setNotifications((n) => ({
                          ...n,
                          emailWeeklyProgress: checked,
                        }))
                      }
                      accentColor={themeColors.accentHex}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4 p-3">
                    <div>
                      <div className="text-xs font-semibold text-[var(--foreground)]">
                        Nouveautés de l&apos;atelier
                      </div>
                      <div className="text-[11px] text-[var(--foreground-muted)]">
                        Astuces d&apos;apprentissage et mises à jour de
                        l&apos;assistant IA.
                      </div>
                    </div>
                    <Switch
                      checked={notifications.emailProductUpdates}
                      onCheckedChange={(checked) =>
                        setNotifications((n) => ({
                          ...n,
                          emailProductUpdates: checked,
                        }))
                      }
                      accentColor={themeColors.accentHex}
                    />
                  </div>
                </div>
                </section>
              )}

              {/* Notifications push, fréquence des résumés & Ne pas déranger fusionnés */}
              {activeSubId === "push" && (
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

                {/* Autorisations de l'appareil : Micro, Caméra, Notifications */}
                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-[var(--foreground)]">
                        Autorisations de l&apos;appareil
                      </h4>
                      <p className="text-[11px] text-[var(--foreground-muted)]">
                        Activez l&apos;accès pour la dictée vocale, le scan
                        caméra et les rappels.
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    {(
                      [
                        {
                          kind: "microphone" as const,
                          label: "Microphone",
                          desc: "Dictée vocale dans le chat, le tableau et les notes.",
                          icon: Mic,
                        },
                        {
                          kind: "camera" as const,
                          label: "Caméra",
                          desc: "Scanner vos cours manuscrits et exercices en direct.",
                          icon: Camera,
                        },
                        {
                          kind: "notifications" as const,
                          label: "Notifications",
                          desc: "Rappels de planning, échéances et fin de minuteur.",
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
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--foreground)]">
                              <Icon className="size-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                                <span>{label}</span>
                                <span
                                  className={`text-[11px] font-medium ${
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
                              <p className="truncate text-[11px] text-[var(--foreground-muted)]">
                                {desc}
                              </p>
                            </div>
                          </div>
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
                            className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                              state === "granted"
                                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                                : "bg-[var(--surface-subtle)] hover:bg-[var(--surface-elevated)]"
                            }`}
                          >
                            {isBusy ? (
                              <>
                                <Loader2 className="size-3 animate-spin" />
                                <span>Vérification…</span>
                              </>
                            ) : state === "granted" ? (
                              <>
                                <Check className="size-3" />
                                <span>Autorisé</span>
                              </>
                            ) : state === "denied" ? (
                              <span>Réessayer</span>
                            ) : (
                              <span>Autoriser</span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {permFeedback && (
                    <p className="text-[11px] font-medium text-[var(--foreground-muted)]">
                      {permFeedback}
                    </p>
                  )}
                </div>

                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  <h4 className="text-sm font-semibold text-[var(--foreground)]">
                    Fréquence des résumés
                  </h4>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          id: "instant",
                          label: "Instantané",
                          desc: "Dès qu'un créneau ou quiz est créé",
                        },
                        {
                          id: "daily",
                          label: "Quotidien",
                          desc: "Un condensé chaque matin à 08h00",
                        },
                        {
                          id: "weekly",
                          label: "Hebdomadaire",
                          desc: "Bilan complet chaque dimanche soir",
                        },
                      ] as const
                    ).map((opt) => {
                      const active = notifications.digestFrequency === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setNotifications((n) => ({
                              ...n,
                              digestFrequency: opt.id,
                            }))
                          }
                          style={
                            active
                              ? {
                                  borderColor: themeColors.accentHex,
                                  backgroundColor: `${themeColors.accentHex}12`,
                                }
                              : undefined
                          }
                          className="cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-left transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--foreground)]">
                            <span>{opt.label}</span>
                            {active && (
                              <Check
                                className="size-3.5"
                                style={{ color: themeColors.accentHex }}
                              />
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--foreground-muted)]">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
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

          {/* TAB 4 : FACTURATION / BILLING */}
          {activeTab === "billing" && (
            <>
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Facturation
                </h3>
              </div>

              {/* Sub: Abonnement (Glow style + SpotlightComparisonTable features) */}
              {activeSubId !== "billing-usage" && (
                <section
                  id="settings-sub-plan"
                  className={`space-y-3 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all sm:p-5 ${subCardHighlightClass("plan")}`}
                >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[var(--foreground)]">
                    Abonnement
                  </h4>
                  <span
                    className="rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: `${themeColors.accentHex}1c`,
                      color: themeColors.accentHex,
                    }}
                  >
                    Formule{" "}
                    {billing.planId === "free"
                      ? "Essentiel"
                      : billing.planId === "pro"
                        ? "Studio Pro"
                        : "Équipe"}
                  </span>
                </div>

                {(() => {
                  const glowPlans: GlowPricingPlan[] = [
                    {
                      id: "free",
                      name: "Essentiel",
                      monthly: 0,
                      note: "Pour démarrer sereinement",
                      cta: "Choisir Essentiel",
                      features: [
                        "Modèle IA : Gemini 3.5 Latest",
                        "Assistant vocal : 5 req / jour",
                        "Analyse & résumés PDF : Basique",
                        "Quizz & Flashcards inclus",
                        "1 membre d'étude",
                      ],
                    },
                    {
                      id: "pro",
                      name: "Studio Pro",
                      monthly: 9,
                      note: "Pour progresser chaque jour",
                      badge: "Recommandé",
                      featured: true,
                      cta: "Choisir Pro",
                      features: [
                        "Tous les modèles IA disponibles",
                        "Assistant vocal illimité",
                        "Analyse & résumés PDF complets",
                        "Quizz, Flashcards & Analytics complets",
                        "1 membre d'étude",
                      ],
                    },
                    {
                      id: "team",
                      name: "Équipe",
                      monthly: 19,
                      note: "Jusqu'à 5 membres d'étude",
                      cta: "Choisir Équipe",
                      features: [
                        "Tous les modèles IA disponibles",
                        "Assistant vocal illimité",
                        "Analyse & résumés PDF complets",
                        "Quizz, Flashcards & Analytics complets",
                        "Decks collaboratifs partagés",
                        "Jusqu'à 5 membres d'étude",
                      ],
                    },
                  ];

                  const comparisonGroups: GlowComparisonGroup[] = [
                    {
                      id: "workspace-ai",
                      label: "Espace & IA",
                      features: [
                        {
                          id: "ai-models",
                          label: "Modèles IA",
                          values: {
                            free: "Gemini 3.5",
                            pro: "Tous les modèles",
                            team: "Tous les modèles",
                          },
                        },
                        {
                          id: "voice-assistant",
                          label: "Assistant vocal",
                          values: {
                            free: "5 req / jour",
                            pro: "Illimité",
                            team: "Illimité",
                          },
                        },
                        {
                          id: "pdf-analysis",
                          label: "Analyse & résumés PDF",
                          values: {
                            free: "Basique",
                            pro: "Complets",
                            team: "Complets",
                          },
                        },
                        {
                          id: "history-sync",
                          label: "Historique & synchronisation",
                          values: {
                            free: true,
                            pro: true,
                            team: true,
                          },
                        },
                      ],
                    },
                    {
                      id: "learning-tools",
                      label: "Apprentissage",
                      features: [
                        {
                          id: "quiz-flashcards",
                          label: "Quizz & Flashcards",
                          values: {
                            free: true,
                            pro: true,
                            team: true,
                          },
                        },
                        {
                          id: "whiteboard",
                          label: "Tableau interactif IA",
                          values: {
                            free: "Standard",
                            pro: "Avancé",
                            team: "Avancé",
                          },
                        },
                        {
                          id: "analytics",
                          label: "Analytics & progression",
                          values: {
                            free: false,
                            pro: true,
                            team: true,
                          },
                        },
                        {
                          id: "export-sheets",
                          label: "Export fiches & tâches",
                          values: {
                            free: true,
                            pro: true,
                            team: true,
                          },
                        },
                      ],
                    },
                    {
                      id: "team-control",
                      label: "Équipe & Contrôle",
                      features: [
                        {
                          id: "members",
                          label: "Membres d'étude",
                          values: {
                            free: "1 membre",
                            pro: "1 membre",
                            team: "Jusqu'à 5",
                          },
                        },
                        {
                          id: "shared-decks",
                          label: "Decks collaboratifs partagés",
                          values: {
                            free: false,
                            pro: false,
                            team: true,
                          },
                        },
                        {
                          id: "security-2fa",
                          label: "Double authentification",
                          values: {
                            free: true,
                            pro: true,
                            team: true,
                          },
                        },
                      ],
                    },
                  ];

                  return (
                    <div className="rounded-[28px] bg-[#000000] p-4 sm:p-5">
                      <GlowPricingBoard
                        plans={glowPlans}
                        comparisonGroups={comparisonGroups}
                        selectedPlanId={billing.planId}
                        discount={0.2}
                        currency="€"
                        onChoosePlan={(plan) =>
                          setBilling((b) => ({
                            ...b,
                            planId: plan.id as StoredBillingState["planId"],
                          }))
                        }
                      />
                    </div>
                  );
                })()}
                </section>
              )}

              {/* Sub merged: Moyens de paiement + Factures + Utilisation & limites */}
              {activeSubId === "billing-usage" && (
                <div id="settings-sub-billing-usage" className="space-y-4">
                  {/* Sub: Moyens de paiement */}
                  <section
                    id="settings-sub-payment"
                    className={`space-y-3 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("payment")}`}
                  >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--foreground)]">
                      Moyens de paiement
                    </h4>
                    <p className="text-[11.5px] text-[var(--foreground-muted)]">
                      Carte enregistrée pour le renouvellement mensuel.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditingPayment((v) => !v)}
                    className="h-8 rounded-xl border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs"
                  >
                    {editingPayment ? "Fermer" : "Modifier"}
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--surface-subtle)]">
                      <CreditCard className="size-4 text-[var(--foreground)]" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--foreground)]">
                        {billing.cardBrand} •••• {billing.cardLast4}
                      </div>
                      <div className="text-[11px] text-[var(--foreground-muted)]">
                        {billing.cardHolder} · Expire {billing.cardExpiry}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-lg border border-[var(--border-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--foreground-muted)]">
                    Par défaut
                  </span>
                </div>

                {editingPayment && (
                  <div className="grid gap-3 pt-1 sm:grid-cols-3">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="bill-holder">Titulaire</Label>
                      <Input
                        id="bill-holder"
                        value={billing.cardHolder}
                        onChange={(e) =>
                          setBilling((b) => ({
                            ...b,
                            cardHolder: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="bill-last4">4 derniers chiffres</Label>
                      <Input
                        id="bill-last4"
                        maxLength={4}
                        value={billing.cardLast4}
                        onChange={(e) =>
                          setBilling((b) => ({
                            ...b,
                            cardLast4: e.target.value.replace(/\D/g, ""),
                          }))
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="bill-exp">Expiration (MM/AA)</Label>
                      <Input
                        id="bill-exp"
                        maxLength={5}
                        value={billing.cardExpiry}
                        onChange={(e) =>
                          setBilling((b) => ({
                            ...b,
                            cardExpiry: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* Sub: Factures */}
              <section
                id="settings-sub-invoices"
                className={`space-y-3 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("invoices")}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--foreground)]">
                      Factures
                    </h4>
                    <p className="text-[11.5px] text-[var(--foreground-muted)]">
                      Historique de facturation et justificatifs PDF.
                    </p>
                  </div>
                  {invoiceNotice && (
                    <span className="text-[11px] font-medium text-emerald-500">
                      {invoiceNotice}
                    </span>
                  )}
                </div>

                <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]">
                  {INVOICES_LIST.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileText className="size-4 text-[var(--foreground-muted)]" />
                        <div>
                          <div className="font-semibold text-[var(--foreground)]">
                            {inv.id}
                          </div>
                          <div className="text-[11px] text-[var(--foreground-muted)]">
                            {inv.date}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[var(--foreground)] tabular-nums">
                          {inv.amount}
                        </span>
                        <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-500">
                          {inv.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setInvoiceNotice(`Reçu ${inv.id} prêt.`);
                            window.setTimeout(() => setInvoiceNotice(null), 2000);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--foreground-muted)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
                        >
                          <Download className="size-3" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Sub: Utilisation & Limites */}
              <section
                id="settings-sub-usage"
                className={`space-y-3 rounded-2xl border bg-[var(--surface-subtle)]/65 p-4 transition-all ${subCardHighlightClass("usage")}`}
              >
                <div>
                  <h4 className="text-sm font-semibold text-[var(--foreground)]">
                    Utilisation &amp; Limites
                  </h4>
                  <p className="text-[11.5px] text-[var(--foreground-muted)]">
                    Suivi en direct de votre espace d&apos;apprentissage local.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: "Paquets & Quiz",
                      used: usageStats.decks,
                      limit: billing.planId === "free" ? 10 : 100,
                    },
                    {
                      label: "Tâches suivies",
                      used: usageStats.tasks,
                      limit: billing.planId === "free" ? 25 : 250,
                    },
                    {
                      label: "Créneaux planifiés",
                      used: usageStats.events,
                      limit: billing.planId === "free" ? 20 : 200,
                    },
                  ].map((item) => {
                    const pct = Math.min(
                      100,
                      Math.round((item.used / item.limit) * 100)
                    );
                    return (
                      <div
                        key={item.label}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--foreground)]">
                            {item.label}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--foreground-muted)] tabular-nums">
                            {item.used}/{item.limit}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(8, pct)}%`,
                              backgroundColor: themeColors.accentHex,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                  </section>
                </div>
              )}
            </>
          )}

          {/* TAB 5 : ÉQUIPE */}
          {activeTab === "team" && (
            <>
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Équipe &amp; Groupe d&apos;étude
                </h3>
              </div>

              <form
                onSubmit={handleInviteMember}
                className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/65 p-4 sm:flex-row sm:items-end"
              >
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="team-invite-email">Inviter par e-mail</Label>
                  <Input
                    id="team-invite-email"
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="camarade@ecole.fr"
                  />
                </div>
                <div className="flex flex-col gap-1.5 sm:w-36">
                  <Label htmlFor="team-invite-role">Rôle</Label>
                  <select
                    id="team-invite-role"
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as TeamMember["role"])
                    }
                    className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)] outline-none focus:border-[var(--border-strong)]"
                  >
                    <option value="Membre">Membre</option>
                    <option value="Éditeur">Éditeur</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
                <Button
                  type="submit"
                  style={{
                    backgroundColor: themeColors.buttonBg,
                    color: themeColors.buttonText,
                  }}
                  className="h-9 shrink-0 gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90"
                >
                  <UserPlus className="size-3.5" />
                  <span>Inviter</span>
                </Button>
              </form>

              {teamNotice && (
                <div className="text-xs font-medium text-emerald-500">
                  {teamNotice}
                </div>
              )}

              <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50">
                {teamMembers.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-black"
                        style={{ backgroundColor: `${themeColors.accentHex}30`, color: themeColors.accentHex }}
                      >
                        {getInitialsFromName(member.name)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                          <span>{member.name}</span>
                          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--foreground-muted)]">
                            {member.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--foreground-muted)]">
                          {member.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={member.role}
                        aria-label={`Rôle de ${member.name}`}
                        onChange={(e) =>
                          setTeamMembers((prev) =>
                            prev.map((m) =>
                              m.id === member.id
                                ? {
                                    ...m,
                                    role: e.target.value as TeamMember["role"],
                                  }
                                : m
                            )
                          )
                        }
                        className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-[11px] font-medium text-[var(--foreground)] outline-none"
                      >
                        <option value="Admin">Admin</option>
                        <option value="Éditeur">Éditeur</option>
                        <option value="Membre">Membre</option>
                      </select>
                      {member.id !== "tm-1" && (
                        <button
                          type="button"
                          onClick={() =>
                            setTeamMembers((prev) =>
                              prev.filter((m) => m.id !== member.id)
                            )
                          }
                          aria-label={`Retirer ${member.name}`}
                          className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground-muted)] transition-colors hover:border-rose-500/40 hover:text-rose-500"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* TAB 6 : INTÉGRATIONS (ANIMATED BEAM + COMPTES + CONNECTEURS) */}
          {activeTab === "integrations" && (
            <>
              <div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Intégrations &amp; Comptes connectés
                </h3>
              </div>

              {/* Sub 1: Hub visuel & Connecteurs d'espace de travail */}
              {activeSubId !== "smart-modules" && (
                <>
                  {/* AnimatedBeam Workspace Connections Hub */}
                  {(() => {
                const isDriveConn = Boolean(
                  workspaceConnectors.find((c) => c.id === "google-drive")
                    ?.connected
                );
                const isDocsConn = Boolean(
                  workspaceConnectors.find((c) => c.id === "google-docs")
                    ?.connected
                );
                const isCalConn = Boolean(
                  workspaceConnectors.find((c) => c.id === "google-calendar")
                    ?.connected
                );
                const isNotionConn = Boolean(
                  workspaceConnectors.find((c) => c.id === "notion")?.connected
                );
                const isMsConn = Boolean(
                  connectedAccounts.find((a) => a.id === "microsoft")?.connected
                );
                const isAppleConn = Boolean(
                  connectedAccounts.find((a) => a.id === "apple")?.connected
                );

                const allIntegrationsConnected =
                  isDriveConn &&
                  isDocsConn &&
                  isCalConn &&
                  isNotionConn &&
                  isMsConn &&
                  isAppleConn;

                return (
                  <div
                    ref={integrationsContainerRef}
                    className="relative flex min-h-[250px] w-full items-center justify-between overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/75 px-4 py-6 sm:px-8"
                  >
                    <div className="flex flex-col items-center gap-5">
                      <BeamCircle
                        ref={intDriveRef}
                        label="Drive"
                        connected={isDriveConn}
                        accentColor="#2684fc"
                      >
                        <WorkspaceLogo id="google-drive" />
                      </BeamCircle>
                      <BeamCircle
                        ref={intDocsRef}
                        label="Docs"
                        connected={isDocsConn}
                        accentColor="#4285f4"
                      >
                        <WorkspaceLogo id="google-docs" />
                      </BeamCircle>
                      <BeamCircle
                        ref={intCalendarRef}
                        label="Agenda"
                        connected={isCalConn}
                        accentColor="#1a73e8"
                      >
                        <WorkspaceLogo id="google-calendar" />
                      </BeamCircle>
                    </div>

                    <div className="z-10 flex flex-col items-center gap-1.5">
                      <div className="relative flex items-center justify-center">
                        {allIntegrationsConnected && (
                          <>
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -inset-3 animate-ping rounded-full opacity-30"
                              style={{
                                backgroundColor: themeColors.accentHex,
                                animationDuration: "2.4s",
                              }}
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -inset-2 rounded-full opacity-55 blur-md"
                              style={{
                                background: `radial-gradient(circle, ${themeColors.accentHex}, transparent 72%)`,
                              }}
                            />
                          </>
                        )}
                        <div
                          ref={intCenterRef}
                          style={{
                            borderColor: allIntegrationsConnected
                              ? themeColors.accentHex
                              : `${themeColors.accentHex}70`,
                            backgroundColor: allIntegrationsConnected
                              ? `${themeColors.accentHex}1f`
                              : undefined,
                            boxShadow: allIntegrationsConnected
                              ? `0 0 24px ${themeColors.accentHex}90, 0 0 48px ${themeColors.accentHex}55, inset 0 0 18px ${themeColors.accentHex}38`
                              : `0 0 28px ${themeColors.accentHex}28`,
                          }}
                          className="relative flex size-16 items-center justify-center rounded-full border-2 bg-[var(--surface)] shadow-md transition-all duration-500 sm:size-[72px]"
                        >
                          <Sparkles
                            className={`size-7 transition-transform duration-500 ${
                              allIntegrationsConnected ? "scale-110" : ""
                            }`}
                            style={{
                              color: themeColors.accentHex,
                              filter: allIntegrationsConnected
                                ? `drop-shadow(0 0 8px ${themeColors.accentHex})`
                                : undefined,
                            }}
                          />
                        </div>
                      </div>
                      <span
                        className="max-w-[110px] truncate text-center text-[11px] font-semibold text-[var(--foreground)] transition-all duration-500"
                        style={
                          allIntegrationsConnected
                            ? {
                                color: themeColors.accentHex,
                                textShadow: `0 0 10px ${themeColors.accentHex}66`,
                              }
                            : undefined
                        }
                      >
                        {profile.displayName || getProfileFullName(profile)}
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-5">
                      <BeamCircle
                        ref={intNotionRef}
                        label="Notion"
                        connected={isNotionConn}
                        accentColor={themeColors.accentHex}
                      >
                        <WorkspaceLogo id="notion" />
                      </BeamCircle>
                      <BeamCircle
                        ref={intMicrosoftRef}
                        label="Microsoft"
                        connected={isMsConn}
                        accentColor="#00a4ef"
                      >
                        <ProviderLogo id="microsoft" />
                      </BeamCircle>
                      <BeamCircle
                        ref={intAppleRef}
                        label="Apple"
                        connected={isAppleConn}
                        accentColor={themeColors.accentHex}
                      >
                        <ProviderLogo id="apple" />
                      </BeamCircle>
                    </div>

                    <AnimatedBeam
                      containerRef={integrationsContainerRef}
                      fromRef={intDriveRef}
                      toRef={intCenterRef}
                      curvature={-42}
                      connected={isDriveConn}
                      gradientStartColor="#00ac47"
                      gradientStopColor="#2684fc"
                    />
                    <AnimatedBeam
                      containerRef={integrationsContainerRef}
                      fromRef={intDocsRef}
                      toRef={intCenterRef}
                      curvature={0}
                      connected={isDocsConn}
                      gradientStartColor="#4285F4"
                      gradientStopColor="#9c40ff"
                    />
                    <AnimatedBeam
                      containerRef={integrationsContainerRef}
                      fromRef={intCalendarRef}
                      toRef={intCenterRef}
                      curvature={42}
                      connected={isCalConn}
                      gradientStartColor="#1a73e8"
                      gradientStopColor="#34d399"
                    />
                    <AnimatedBeam
                      containerRef={integrationsContainerRef}
                      fromRef={intNotionRef}
                      toRef={intCenterRef}
                      curvature={-42}
                      reverse
                      connected={isNotionConn}
                      gradientStartColor={themeColors.accentHex}
                      gradientStopColor="#9c40ff"
                    />
                    <AnimatedBeam
                      containerRef={integrationsContainerRef}
                      fromRef={intMicrosoftRef}
                      toRef={intCenterRef}
                      curvature={0}
                      reverse
                      connected={isMsConn}
                      gradientStartColor="#00a4ef"
                      gradientStopColor="#7fba00"
                    />
                    <AnimatedBeam
                      containerRef={integrationsContainerRef}
                      fromRef={intAppleRef}
                      toRef={intCenterRef}
                      curvature={42}
                      reverse
                      connected={isAppleConn}
                      gradientStartColor={themeColors.accentHex}
                      gradientStopColor="#38bdf8"
                    />
                  </div>
                );
              })()}

              {/* Workspace Connectors (Google Drive, Docs, Agenda, Notion, MCP) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--foreground)]">
                    Connecteurs d&apos;espace de travail
                  </span>
                  <span className="text-[11px] text-[var(--foreground-muted)]">
                    {workspaceConnectors.filter((c) => c.connected).length} /{" "}
                    {workspaceConnectors.length} connectés
                  </span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {workspaceConnectors.map((conn) => (
                    <div
                      key={conn.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/65 p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]">
                          <WorkspaceLogo id={conn.id} />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--foreground)]">
                            {conn.name}
                          </div>
                          <p className="line-clamp-1 text-[10.5px] text-[var(--foreground-muted)]">
                            {conn.description}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant={conn.connected ? "outline" : "default"}
                        onClick={() =>
                          setWorkspaceConnectors((prev) =>
                            prev.map((item) =>
                              item.id === conn.id
                                ? { ...item, connected: !item.connected }
                                : item
                            )
                          )
                        }
                        style={
                          !conn.connected
                            ? {
                                backgroundColor: themeColors.buttonBg,
                                color: themeColors.buttonText,
                              }
                            : undefined
                        }
                        className="h-8 shrink-0 rounded-xl px-3 text-[11px] font-semibold"
                      >
                        {conn.connected ? "Déconnecter" : "Connecter"}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

                  <Separator className="bg-[var(--border-subtle)]" />
                </>
              )}

              {/* Connected Accounts: Google, Microsoft, Apple (shared across both sub-views) */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[var(--foreground)]">
                  Comptes connectés
                </div>
                <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/65">
                  {connectedAccounts.map((acc) => {
                    const isEditingThis = editingProviderId === acc.id;
                    return (
                      <div key={acc.id} className="space-y-3 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] shadow-xs">
                              <ProviderLogo id={acc.id} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-[var(--foreground)]">
                                  {acc.name}
                                </span>
                                {acc.connected ? (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-500">
                                    <Check className="size-3" />
                                    Connecté
                                  </span>
                                ) : (
                                  <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--foreground-muted)]">
                                    Non connecté
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11.5px] text-[var(--foreground-muted)]">
                                {acc.connected && acc.accountEmail
                                  ? `Compte lié : ${acc.accountEmail}`
                                  : acc.description}
                              </p>
                            </div>
                          </div>

                          <Button
                            type="button"
                            variant={acc.connected ? "outline" : "default"}
                            onClick={() => handleToggleConnectedAccount(acc.id)}
                            style={
                              !acc.connected
                                ? {
                                    backgroundColor: themeColors.buttonBg,
                                    color: themeColors.buttonText,
                                  }
                                : undefined
                            }
                            className="h-9 shrink-0 rounded-xl px-3.5 text-xs font-semibold"
                          >
                            {acc.connected ? "Déconnecter" : "Connecter"}
                          </Button>
                        </div>

                        {isEditingThis && (
                          <form
                            onSubmit={handleConfirmConnectProvider}
                            className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-3 sm:flex-row sm:items-center"
                          >
                            <Input
                              type="email"
                              value={providerEmailDraft}
                              onChange={(e) =>
                                setProviderEmailDraft(e.target.value)
                              }
                              placeholder={`Adresse e-mail ${acc.name}`}
                              className="h-9 flex-1 text-xs"
                            />
                            <div className="flex items-center gap-2">
                              <Button
                                type="submit"
                                style={{
                                  backgroundColor: themeColors.buttonBg,
                                  color: themeColors.buttonText,
                                }}
                                className="h-9 rounded-xl px-3.5 text-xs font-semibold"
                              >
                                Confirmer
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEditingProviderId(null)}
                                className="h-9 rounded-xl px-3 text-xs"
                              >
                                Annuler
                              </Button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sub 2: Modules intelligents */}
              {activeSubId === "smart-modules" && (
                <>
                  <Separator className="bg-[var(--border-subtle)]" />

                  <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[var(--foreground)]">
                  Modules intelligents
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {integrations.map((item) => {
                    const IconComp =
                      item.id === "voice-assistant"
                        ? Mic
                        : item.id === "pdf-ai"
                          ? FileText
                          : item.id === "calendar-sync"
                            ? Bell
                            : Plus;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/65 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <div
                              className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]"
                              style={
                                item.enabled
                                  ? { color: themeColors.accentHex }
                                  : undefined
                              }
                            >
                              <IconComp className="size-4" />
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-[var(--foreground)]">
                                {item.name}
                              </div>
                              <span className="text-[10.5px] font-medium text-[var(--foreground-faint)]">
                                {item.category}
                              </span>
                            </div>
                          </div>
                          <Switch
                            checked={item.enabled}
                            onCheckedChange={(checked) =>
                              setIntegrations((prev) =>
                                prev.map((entry) =>
                                  entry.id === item.id
                                    ? { ...entry, enabled: checked }
                                    : entry
                                )
                              )
                            }
                            accentColor={themeColors.accentHex}
                          />
                        </div>

                        <p className="text-[11.5px] leading-relaxed text-[var(--foreground-muted)]">
                          {item.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* TAB 6B : API (CLAUDE CODE, OPENAI, DEEPSEEK, MISTRAL, GEMINI, MCP -> CHAT IA) */}
          {activeTab === "api" && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[var(--foreground)]">
                    Clés API &amp; Modèles IA
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                    Les modèles disponibles sont interrogés directement depuis chaque API connectée.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={dynamicModels.loading}
                    onClick={() => void refreshDynamicModels(true)}
                    className="h-8 rounded-lg border-[var(--border-subtle)] px-2.5 text-[11px] font-medium"
                  >
                    <RefreshCw
                      className={`mr-1.5 size-3.5 ${
                        dynamicModels.loading ? "animate-spin" : ""
                      }`}
                    />
                    Actualiser
                  </Button>
                  <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--foreground-muted)] tabular-nums">
                    {apiConnections.filter((c) => c.connected).length} /{" "}
                    {apiConnections.length} actifs
                  </span>
                </div>
              </div>

              {apiSavedNotice && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-500">
                  {apiSavedNotice}
                </div>
              )}

              {apiErrorNotice && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
                  {apiErrorNotice}
                </div>
              )}

              {/* AnimatedBeam API Hub -> Chat IA */}
              {(() => {
                const byId = new Map(apiConnections.map((c) => [c.id, c]));
                const claudeConn = Boolean(byId.get("claude")?.connected);
                const openaiConn = Boolean(byId.get("openai")?.connected);
                const deepseekConn = Boolean(byId.get("deepseek")?.connected);
                const mistralConn = Boolean(byId.get("mistral")?.connected);
                const geminiConn = Boolean(byId.get("gemini")?.connected);
                const mcpConn = Boolean(byId.get("mcp")?.connected);

                return (
                  <div
                    ref={apiContainerRef}
                    className="relative flex min-h-[260px] w-full items-center justify-between overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/75 px-4 py-6 sm:px-8"
                  >
                    <div className="flex flex-col items-center gap-5">
                      <BeamCircle
                        ref={apiClaudeRef}
                        label="Claude"
                        connected={claudeConn}
                        accentColor="#d97757"
                      >
                        <ApiProviderLogo id="claude" />
                      </BeamCircle>
                      <BeamCircle
                        ref={apiOpenAiRef}
                        label="ChatGPT"
                        connected={openaiConn}
                        accentColor="#10a37f"
                      >
                        <ApiProviderLogo id="openai" />
                      </BeamCircle>
                      <BeamCircle
                        ref={apiDeepSeekRef}
                        label="DeepSeek"
                        connected={deepseekConn}
                        accentColor="#4d6bfe"
                      >
                        <ApiProviderLogo id="deepseek" />
                      </BeamCircle>
                    </div>

                    <div className="z-10 flex flex-col items-center gap-1.5">
                      {(() => {
                        const allApisConnected =
                          claudeConn &&
                          openaiConn &&
                          deepseekConn &&
                          mistralConn &&
                          geminiConn &&
                          mcpConn;
                        return (
                          <>
                            <div className="relative flex items-center justify-center">
                              {allApisConnected && (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -inset-3 animate-ping rounded-full opacity-30"
                                    style={{
                                      backgroundColor: themeColors.accentHex,
                                      animationDuration: "2.4s",
                                    }}
                                  />
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -inset-2 rounded-full opacity-55 blur-md"
                                    style={{
                                      background: `radial-gradient(circle, ${themeColors.accentHex}, transparent 72%)`,
                                    }}
                                  />
                                </>
                              )}
                              <div
                                ref={apiCenterRef}
                                style={{
                                  borderColor: allApisConnected
                                    ? themeColors.accentHex
                                    : `${themeColors.accentHex}70`,
                                  backgroundColor: allApisConnected
                                    ? `${themeColors.accentHex}1f`
                                    : undefined,
                                  boxShadow: allApisConnected
                                    ? `0 0 24px ${themeColors.accentHex}90, 0 0 48px ${themeColors.accentHex}55, inset 0 0 18px ${themeColors.accentHex}38`
                                    : `0 0 28px ${themeColors.accentHex}28`,
                                }}
                                className="relative flex size-16 items-center justify-center rounded-full border-2 bg-[var(--surface)] shadow-md transition-all duration-500 sm:size-[72px]"
                              >
                                <MessageSquare
                                  className={`size-7 transition-transform duration-500 ${
                                    allApisConnected ? "scale-110" : ""
                                  }`}
                                  style={{
                                    color: themeColors.accentHex,
                                    filter: allApisConnected
                                      ? `drop-shadow(0 0 8px ${themeColors.accentHex})`
                                      : undefined,
                                  }}
                                />
                              </div>
                            </div>
                            <span
                              className="text-center text-[11px] font-semibold text-[var(--foreground)] transition-all duration-500"
                              style={
                                allApisConnected
                                  ? {
                                      color: themeColors.accentHex,
                                      textShadow: `0 0 10px ${themeColors.accentHex}66`,
                                    }
                                  : undefined
                              }
                            >
                              Chat IA
                            </span>
                          </>
                        );
                      })()}
                    </div>

                    <div className="flex flex-col items-center gap-5">
                      <BeamCircle
                        ref={apiMistralRef}
                        label="Mistral"
                        connected={mistralConn}
                        accentColor="#ff8205"
                      >
                        <ApiProviderLogo id="mistral" />
                      </BeamCircle>
                      <BeamCircle
                        ref={apiGeminiRef}
                        label="Gemini"
                        connected={geminiConn}
                        accentColor="#4285F4"
                      >
                        <ApiProviderLogo id="gemini" />
                      </BeamCircle>
                      <BeamCircle
                        ref={apiMcpRef}
                        label="MCP"
                        connected={mcpConn}
                        accentColor="#a855f7"
                      >
                        <ApiProviderLogo id="mcp" />
                      </BeamCircle>
                    </div>

                    <AnimatedBeam
                      containerRef={apiContainerRef}
                      fromRef={apiClaudeRef}
                      toRef={apiCenterRef}
                      curvature={-42}
                      connected={claudeConn}
                      gradientStartColor="#d97757"
                      gradientStopColor="#ffaa40"
                    />
                    <AnimatedBeam
                      containerRef={apiContainerRef}
                      fromRef={apiOpenAiRef}
                      toRef={apiCenterRef}
                      curvature={0}
                      connected={openaiConn}
                      gradientStartColor="#10a37f"
                      gradientStopColor="#34d399"
                    />
                    <AnimatedBeam
                      containerRef={apiContainerRef}
                      fromRef={apiDeepSeekRef}
                      toRef={apiCenterRef}
                      curvature={42}
                      connected={deepseekConn}
                      gradientStartColor="#4d6bfe"
                      gradientStopColor="#60a5fa"
                    />
                    <AnimatedBeam
                      containerRef={apiContainerRef}
                      fromRef={apiMistralRef}
                      toRef={apiCenterRef}
                      curvature={-42}
                      reverse
                      connected={mistralConn}
                      gradientStartColor="#ff7000"
                      gradientStopColor="#f59e0b"
                    />
                    <AnimatedBeam
                      containerRef={apiContainerRef}
                      fromRef={apiGeminiRef}
                      toRef={apiCenterRef}
                      curvature={0}
                      reverse
                      connected={geminiConn}
                      gradientStartColor="#4285F4"
                      gradientStopColor="#9c40ff"
                    />
                    <AnimatedBeam
                      containerRef={apiContainerRef}
                      fromRef={apiMcpRef}
                      toRef={apiCenterRef}
                      curvature={42}
                      reverse
                      connected={mcpConn}
                      gradientStartColor="#a855f7"
                      gradientStopColor="#38bdf8"
                    />
                  </div>
                );
              })()}

              {/* Interactive Live-Discovered API Provider Cards */}
              <div className="space-y-3">
                {apiConnections.map((conn) => {
                  const keyValue = apiKeyDrafts[conn.id] ?? "";
                  const isVisible = Boolean(showApiKeys[conn.id]);
                  const isBusy = connectingProviderId === conn.id;
                  const isServerGemini = conn.id === "gemini";

                  return (
                    <div
                      key={conn.id}
                      className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/65 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] shadow-xs">
                            <ApiProviderLogo id={conn.id} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[var(--foreground)]">
                                {conn.name}
                              </span>
                              {conn.connected ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-500">
                                  <Check className="size-3" />
                                  {isServerGemini
                                    ? `Connecté (serveur · ${conn.models.length} modèle${conn.models.length > 1 ? "s" : ""})`
                                    : `Connecté (${conn.models.length} modèle${conn.models.length > 1 ? "s" : ""})`}
                                </span>
                              ) : (
                                <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-rose-500">
                                  Non connecté
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-[var(--foreground-muted)]">
                              {conn.error || conn.subtitle}
                            </p>
                          </div>
                        </div>

                        {conn.models.length > 0 ? (
                          <select
                            value={conn.model}
                            aria-label={`Modèle ${conn.name}`}
                            onChange={(e) => {
                              const nextModel = e.target.value;
                              void setProviderPreferredModel(conn.id, nextModel);
                            }}
                            className="h-8 max-w-[230px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-[11px] font-medium text-[var(--foreground)] outline-none focus:border-[var(--border-strong)]"
                          >
                            {conn.models.map((m) => (
                              <option key={m} value={m}>
                                {conn.modelLabels.get(m) || m}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[10.5px] text-[var(--foreground-muted)]">
                            {isServerGemini && dynamicModels.loading
                              ? "Interrogation…"
                              : "Aucun modèle détecté"}
                          </span>
                        )}
                      </div>

                      {isServerGemini ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]/70 px-3 py-2">
                          <span className="text-[11.5px] text-[var(--foreground-muted)]">
                            Connexion gérée côté serveur via l&apos;environnement sécurisé.
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isBusy || dynamicModels.loading}
                            onClick={() => void handleRefreshGeminiDiscovery()}
                            className="h-8 rounded-lg border-[var(--border-subtle)] px-3 text-xs font-medium"
                          >
                            {isBusy ? (
                              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="mr-1.5 size-3.5" />
                            )}
                            Actualiser les modèles
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <div className="relative flex-1">
                            <Input
                              type={
                                conn.id === "mcp" || isVisible
                                  ? "text"
                                  : "password"
                              }
                              value={keyValue}
                              onChange={(e) =>
                                setApiKeyDrafts((prev) => ({
                                  ...prev,
                                  [conn.id]: e.target.value,
                                }))
                              }
                              placeholder={
                                conn.connected
                                  ? "Saisir une nouvelle clé pour mettre à jour…"
                                  : conn.placeholder
                              }
                              className="h-9 pr-9 font-mono text-xs"
                            />
                            {conn.id !== "mcp" && (
                              <button
                                type="button"
                                onClick={() =>
                                  setShowApiKeys((prev) => ({
                                    ...prev,
                                    [conn.id]: !isVisible,
                                  }))
                                }
                                aria-label={`Afficher la clé ${conn.name}`}
                                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                              >
                                {isVisible ? (
                                  <EyeOff className="size-3.5" />
                                ) : (
                                  <Eye className="size-3.5" />
                                )}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              disabled={!keyValue.trim() || isBusy}
                              onClick={() => void handleSaveApiKey(conn.id)}
                              style={
                                keyValue.trim() && !isBusy
                                  ? {
                                      backgroundColor: themeColors.buttonBg,
                                      color: themeColors.buttonText,
                                    }
                                  : undefined
                              }
                              className="h-9 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-45"
                            >
                              {isBusy && (
                                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                              )}
                              {conn.connected ? "Mettre à jour" : "Connecter"}
                            </Button>
                            {conn.connected && (
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => void handleDisconnectApiKey(conn.id)}
                                className="h-9 rounded-xl border-[var(--border-subtle)] px-3 text-xs text-rose-500 hover:bg-rose-500/10"
                              >
                                Déconnecter
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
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
