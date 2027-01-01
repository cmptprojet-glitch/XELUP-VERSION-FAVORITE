"use client";

export type AssistantVoiceId = "lyra" | "nysa" | "orion" | "solan" | "kael";
export type AssistantVoiceLanguage = "auto" | "fr" | "en";
export type AssistantSpokenStyle = "concise" | "guided";
export type AssistantMicSensitivity = "low" | "medium" | "high";

export interface AssistantVoiceOption {
  id: AssistantVoiceId;
  name: string;
  gender: "female" | "male";
  categoryLabel: string;
  description: string;
  geminiVoice: "Zephyr" | "Kore" | "Charon" | "Puck" | "Fenrir";
  accentHex: string;
  sampleFr: string;
  sampleEn: string;
  styleFr: string;
  styleEn: string;
}

export interface AssistantVoicePrefs {
  voiceId: AssistantVoiceId;
  language: AssistantVoiceLanguage;
  bargeIn: boolean;
  handsFree: boolean;
  spokenStyle: AssistantSpokenStyle;
  greetingOnActivate: boolean;
  speakingRate: number;
  sensitivity: AssistantMicSensitivity;
}

export const ASSISTANT_VOICE_STORAGE_KEY = "edulia_assistant_voice_prefs_v2";
export const ASSISTANT_VOICE_UPDATED_EVENT = "edulia-assistant-voice-updated";

export const ASSISTANT_VOICES: AssistantVoiceOption[] = [
  {
    id: "lyra",
    name: "Lyra",
    gender: "female",
    categoryLabel: "Féminine · Grave & Chaleureuse",
    description: "Voix d'adulte posée, grave et bienveillante, à la fois chaleureuse et amicale.",
    geminiVoice: "Kore",
    accentHex: "#38bdf8",
    sampleFr:
      "Bonjour, je suis Lyra. Je suis ravie de travailler avec toi aujourd'hui. Dis-moi calmement ce que tu veux revoir ensemble.",
    sampleEn:
      "Hello, I'm Lyra. I'm glad to work with you today. Tell me what you'd like us to go through together.",
    styleFr:
      "Parle en français avec une voix de femme adulte mûre, au timbre grave et profond, posée, chaleureuse et sincèrement amicale. Jamais aiguë ni enfantine. Débit calme, naturel et fluide, excellente articulation, respiration douce, légère chaleur dans la voix et intonations bienveillantes de mentor de confiance.",
    styleEn:
      "Speak in English with a mature adult female voice in a warm, lower, grounded register. Friendly, reassuring, never high-pitched or childish. Calm, natural conversational pace, rich resonance, soft breathing pauses, and clear gentle stress on key words.",
  },
  {
    id: "nysa",
    name: "Nysa",
    gender: "female",
    categoryLabel: "Féminine · Profonde & Amicale",
    description: "Timbre adulte velouté, grave et rassurant, avec un ton simple et complice.",
    geminiVoice: "Zephyr",
    accentHex: "#a78bfa",
    sampleFr:
      "Salut, c'est Nysa. Prends ton temps, on va reprendre ça point par point, de manière claire et sereine.",
    sampleEn:
      "Hi there, it's Nysa. Take your time — we'll walk through everything step by step, clearly and calmly.",
    styleFr:
      "Parle en français avec une voix de femme adulte mûre, au registre grave et velouté, à la fois détendue, amicale et profondément rassurante. Jamais enfantine, jamais suraiguë ni chantante. Rythme mesuré et posé, chaleur humaine naturelle, pauses courtes et ton bienveillant d'accompagnante experte.",
    styleEn:
      "Speak in English with a mature, low-pitched, velvety adult female voice that feels warm, approachable, and calm. Never childish or overly bright. Steady relaxed pace, grounded chest resonance, natural pauses, and supportive friendly phrasing.",
  },
  {
    id: "orion",
    name: "Orion",
    gender: "male",
    categoryLabel: "Masculine · Grave & Posée",
    description: "Voix d'homme adulte profonde, calme et amicale, idéale pour comprendre sereinement.",
    geminiVoice: "Charon",
    accentHex: "#10b981",
    sampleFr:
      "Bonjour, je suis Orion. Installe-toi confortablement : on va éclaircir tout ça ensemble, sans précipitation.",
    sampleEn:
      "Hello, I'm Orion. Get comfortable — we'll clarify everything together at a steady, easy pace.",
    styleFr:
      "Parle en français avec une voix d'homme adulte mûre, grave, profonde et chaleureusement résonnante. Ton amical, bienveillant et respectueux, jamais enfantin ni précipité. Débit calme et maîtrisé, belle présence dans les graves, pauses respirées naturelles et intonations rassurantes.",
    styleEn:
      "Speak in English with a mature, deep, warm baritone male voice. Friendly, calm, respectful, and reassuring — never youthful or rushed. Measured conversational pace, strong lower resonance, natural breathing pauses, and clear gentle emphasis.",
  },
  {
    id: "solan",
    name: "Solan",
    gender: "male",
    categoryLabel: "Masculine · Chaleureuse & Mûre",
    description: "Voix d'homme adulte grave, naturelle et souriante, motivante sans en faire trop.",
    geminiVoice: "Puck",
    accentHex: "#f59e0b",
    sampleFr:
      "Salut, moi c'est Solan. On va avancer efficacement et dans une bonne ambiance. Dis-moi par quoi tu préfères commencer.",
    sampleEn:
      "Hey, I'm Solan. We'll make solid progress in a relaxed, friendly way. Tell me where you'd like to start.",
    styleFr:
      "Parle en français avec une voix d'homme adulte mûre, au timbre grave et chaleureux, à la fois amical, direct et engageant. Jamais enfantin, jamais excité ni aigu. Débit fluide et posé, présence rassurante, micro-pauses naturelles et ton de collègue attentif et encourageant.",
    styleEn:
      "Speak in English with a mature, lower-register adult male voice that is warm, approachable, and genuinely encouraging. Never childish or hyperactive. Grounded steady pace, rich natural tone, comfortable pauses, and authentic human warmth.",
  },
  {
    id: "kael",
    name: "Kael",
    gender: "male",
    categoryLabel: "Masculine · Très grave & Amicale",
    description: "Voix de baryton-basse profonde, stable et bienveillante, au timbre affirmé.",
    geminiVoice: "Fenrir",
    accentHex: "#fb7185",
    sampleFr:
      "Bonjour à toi, je suis Kael. On va aller à l'essentiel, calmement et avec le sourire, pour que tout devienne limpide.",
    sampleEn:
      "Hello, I'm Kael. We'll go straight to what matters, calmly and warmly, until everything clicks clearly.",
    styleFr:
      "Parle en français avec une voix d'homme adulte très grave, baryton-basse profonde et chaleureuse, posée, stable et résolument amicale. Jamais froide ni autoritaire, jamais enfantine ni pressée. Débit calme et posé, résonance grave très présente, respirations naturelles et bienveillance authentique.",
    styleEn:
      "Speak in English with a very deep, mature bass-baritone male voice that remains warm, calm, and friendly. Never harsh or childish. Unhurried steady pace, rich deep chest tone, natural breath pauses, and supportive, approachable delivery.",
  },
];

export const DEFAULT_ASSISTANT_VOICE_PREFS: AssistantVoicePrefs = {
  voiceId: "orion",
  language: "auto",
  bargeIn: true,
  handsFree: true,
  spokenStyle: "concise",
  greetingOnActivate: true,
  speakingRate: 0.98,
  sensitivity: "medium",
};

function isValidVoiceId(val: unknown): val is AssistantVoiceId {
  return (
    val === "lyra" ||
    val === "nysa" ||
    val === "orion" ||
    val === "solan" ||
    val === "kael"
  );
}

export function getAssistantVoiceById(
  id?: string | null
): AssistantVoiceOption {
  return (
    ASSISTANT_VOICES.find((v) => v.id === id) ?? ASSISTANT_VOICES[0]
  );
}

export function loadAssistantVoicePrefs(): AssistantVoicePrefs {
  if (typeof window === "undefined") return DEFAULT_ASSISTANT_VOICE_PREFS;
  try {
    const raw = window.localStorage.getItem(ASSISTANT_VOICE_STORAGE_KEY);
    if (!raw) return DEFAULT_ASSISTANT_VOICE_PREFS;
    const parsed = JSON.parse(raw) as Partial<AssistantVoicePrefs>;
    const speakingRate =
      typeof parsed.speakingRate === "number" &&
      Number.isFinite(parsed.speakingRate)
        ? Math.min(1.2, Math.max(0.82, parsed.speakingRate))
        : 0.98;
    return {
      voiceId: isValidVoiceId(parsed.voiceId) ? parsed.voiceId : "orion",
      language:
        parsed.language === "fr" ||
        parsed.language === "en" ||
        parsed.language === "auto"
          ? parsed.language
          : "auto",
      bargeIn:
        typeof parsed.bargeIn === "boolean" ? parsed.bargeIn : true,
      handsFree:
        typeof parsed.handsFree === "boolean" ? parsed.handsFree : true,
      spokenStyle:
        parsed.spokenStyle === "guided" || parsed.spokenStyle === "concise"
          ? parsed.spokenStyle
          : "concise",
      greetingOnActivate:
        typeof parsed.greetingOnActivate === "boolean"
          ? parsed.greetingOnActivate
          : true,
      speakingRate,
      sensitivity:
        parsed.sensitivity === "low" ||
        parsed.sensitivity === "medium" ||
        parsed.sensitivity === "high"
          ? parsed.sensitivity
          : "medium",
    };
  } catch {
    return DEFAULT_ASSISTANT_VOICE_PREFS;
  }
}

export function saveAssistantVoicePrefs(
  next: AssistantVoicePrefs
): AssistantVoicePrefs {
  const sanitized: AssistantVoicePrefs = {
    ...DEFAULT_ASSISTANT_VOICE_PREFS,
    ...next,
    voiceId: isValidVoiceId(next.voiceId) ? next.voiceId : "orion",
    speakingRate: Math.min(1.2, Math.max(0.82, Number(next.speakingRate) || 0.98)),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        ASSISTANT_VOICE_STORAGE_KEY,
        JSON.stringify(sanitized)
      );
      window.dispatchEvent(
        new CustomEvent(ASSISTANT_VOICE_UPDATED_EVENT, { detail: sanitized })
      );
    } catch {
      // ignore storage quota errors
    }
  }
  return sanitized;
}

export function getActiveAssistantVoice(): AssistantVoiceOption {
  const prefs = loadAssistantVoicePrefs();
  return getAssistantVoiceById(prefs.voiceId);
}

/** Detect whether text is primarily English or French for natural TTS language selection. */
export function detectSpokenLanguage(
  text: string,
  preferred: AssistantVoiceLanguage = "auto"
): "fr" | "en" {
  if (preferred === "fr" || preferred === "en") return preferred;
  const sample = (text || "").toLowerCase();
  if (!sample.trim()) return "fr";
  const frenchMarkers = [
    /\b(le|la|les|des|une|est|dans|pour|avec|vous|nous|que|qui|pas|sur|mais|très|bien|voici|comment|pourquoi|alors|donc)\b/g,
    /[àâäéèêëîïôöùûüçœ]/g,
  ];
  const englishMarkers = [
    /\b(the|and|is|are|for|with|you|your|this|that|what|how|why|here|can|will|from|about|please|hello|hey|sure)\b/g,
  ];
  let frScore = 0;
  let enScore = 0;
  for (const re of frenchMarkers) {
    frScore += (sample.match(re) || []).length;
  }
  for (const re of englishMarkers) {
    enScore += (sample.match(re) || []).length;
  }
  return enScore > frScore + 1 ? "en" : "fr";
}

export function getBargeInRmsThreshold(
  sensitivity: AssistantMicSensitivity
): number {
  switch (sensitivity) {
    case "low":
      return 0.095;
    case "high":
      return 0.04;
    default:
      return 0.062;
  }
}
