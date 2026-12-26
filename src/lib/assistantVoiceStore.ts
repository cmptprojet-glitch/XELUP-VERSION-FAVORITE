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

export const ASSISTANT_VOICE_STORAGE_KEY = "edulia_assistant_voice_prefs_v1";
export const ASSISTANT_VOICE_UPDATED_EVENT = "edulia-assistant-voice-updated";

export const ASSISTANT_VOICES: AssistantVoiceOption[] = [
  {
    id: "lyra",
    name: "Lyra",
    gender: "female",
    categoryLabel: "Féminine · Enthousiaste",
    description: "Voix lumineuse, courtoise et vivante, avec une intonation chaleureuse.",
    geminiVoice: "Zephyr",
    accentHex: "#38bdf8",
    sampleFr:
      "Ah, salut ! <breath> Moi c'est Lyra, ravie de travailler avec toi ! Dis-moi, on s'attaque à quoi aujourd'hui ?",
    sampleEn:
      "Oh hey! <breath> I'm Lyra, so glad to study with you! Tell me, what are we diving into today?",
    styleFr:
      "Parle en français dans un style oral relâché, courtois et franchement enthousiaste ! Voix féminine chaleureuse et lumineuse, débit légèrement rapide mais super limpide, hauteur tonale variée (jamais monotone), petites pauses naturelles pour respirer, et appuie avec des accents toniques marqués sur les mots-clés. Garde des intonations très humaines et spontanées, comme une amie tutrice brillante et ravie d'aider.",
    styleEn:
      "Speak in English with a relaxed, courteous, genuinely enthusiastic style! Warm bright female voice, slightly brisk yet crystal-clear pace, lively pitch variation (never flat or monotone), soft natural breathing pauses, and clear tonic emphasis on key words. Sound deeply human, warm, and encouraging.",
  },
  {
    id: "nysa",
    name: "Nysa",
    gender: "female",
    categoryLabel: "Féminine · Vive & Douce",
    description: "Timbre soyeux, posé et souriant, avec une énergie naturelle.",
    geminiVoice: "Kore",
    accentHex: "#a78bfa",
    sampleFr:
      "Coucou ! <breath> C'est Nysa. Installe-toi bien, on va rendre tout ça super clair ensemble, promis !",
    sampleEn:
      "Hey there! <breath> It's Nysa. Get comfy, we're going to make this super clear together!",
    styleFr:
      "Parle en français avec une voix féminine soyeuse, souriante, polie et enthousiaste, dans un registre oral détendu et bienveillant. Débit légèrement enjoué, intonation chantante et modulée avec de fines variations de hauteur tonale, pauses de respiration naturelles et accents toniques sur les notions importantes. Reste très humaine et fluide, zéro monotonie.",
    styleEn:
      "Speak in English with a silky, smiling, polite, and enthusiastic female voice in a relaxed conversational tone. Slightly brisk lively pace, varied melodic pitch and intonation, gentle breath pauses, and natural stress on key terms.",
  },
  {
    id: "orion",
    name: "Orion",
    gender: "male",
    categoryLabel: "Masculine · Chaleureuse",
    description: "Voix masculine douce, courtoise et motivante, très rassurante.",
    geminiVoice: "Charon",
    accentHex: "#10b981",
    sampleFr:
      "Eh bonjour ! <breath> Je suis Orion. Alors, prends confiance : on va décortiquer tout ça tranquillement et efficacement !",
    sampleEn:
      "Hey hello! <breath> I'm Orion. Don't worry at all — we'll break everything down smoothly and clearly!",
    styleFr:
      "Parle en français avec une voix masculine douce, chaleureuse, courtoise et pleine d'entrain mesuré. Style oral naturel et décontracté, débit légèrement dynamique, belle modulation de la hauteur tonale pour garder la conversation vivante, micro-pauses de respiration et accents toniques chaleureux sur les mots essentiels.",
    styleEn:
      "Speak in English with a gentle, warm, courteous, and gently enthusiastic male voice. Relaxed natural conversational delivery, slightly lively pace, rich pitch variation, soft breath pauses, and clear emphasis on key ideas.",
  },
  {
    id: "solan",
    name: "Solan",
    gender: "male",
    categoryLabel: "Masculine · Dynamique",
    description: "Voix masculine spontanée, souriante et rythmée.",
    geminiVoice: "Puck",
    accentHex: "#f59e0b",
    sampleFr:
      "Salut ! <breath> Moi c'est Solan. Franchement, on va bien avancer là ! Dis-moi ce qui te bloque et hop, on règle ça.",
    sampleEn:
      "Hey! <breath> I'm Solan. Honestly, we're gonna crush this! Tell me what's tricky and let's solve it together.",
    styleFr:
      "Parle en français avec une voix masculine dynamique, courtoise, complice et très enthousiaste, en style oral relâché et ultra-humain. Débit légèrement rapide et plein d'énergie, variations tonales expressives (zéro monotonie), respirations courtes et naturelles, accents toniques nets sur les mots-clés pour transmettre un vrai enthousiasme communicatif.",
    styleEn:
      "Speak in English with a dynamic, courteous, friendly, and truly enthusiastic male voice in a relaxed conversational style. Slightly brisk energetic pace, expressive pitch shifts, crisp breathing pauses, and vivid emphasis on key words.",
  },
  {
    id: "kael",
    name: "Kael",
    gender: "male",
    categoryLabel: "Masculine · Expressive",
    description: "Voix masculine grave, présente et courtoise, avec du relief.",
    geminiVoice: "Fenrir",
    accentHex: "#fb7185",
    sampleFr:
      "Bonjour à toi ! <breath> Je suis Kael. Écoute, on va droit au but, avec le sourire, pour que tu maîtrises ça à fond !",
    sampleEn:
      "Hey there! <breath> I'm Kael. Listen, we'll go straight to the point — and make sure you truly master it!",
    styleFr:
      "Parle en français avec une voix masculine grave, assurée, assez forte mais toujours courtoise, souriante et enthousiaste. Style oral naturel et décontracté, débit légèrement soutenu, hauteur tonale variée avec du relief et de la chaleur, respirations naturelles et accents toniques percutants sur les mots-clés importants.",
    styleEn:
      "Speak in English with a deep, strong, resonant yet warm, courteous, and enthusiastic male voice. Relaxed natural delivery, slightly brisk confident pace, rich pitch variation, natural breaths, and clear punchy stress on key words.",
  },
];

export const DEFAULT_ASSISTANT_VOICE_PREFS: AssistantVoicePrefs = {
  voiceId: "lyra",
  language: "auto",
  bargeIn: true,
  handsFree: true,
  spokenStyle: "concise",
  greetingOnActivate: true,
  speakingRate: 1.06,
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
        ? Math.min(1.25, Math.max(0.85, parsed.speakingRate))
        : 1.0;
    return {
      voiceId: isValidVoiceId(parsed.voiceId) ? parsed.voiceId : "lyra",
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
    voiceId: isValidVoiceId(next.voiceId) ? next.voiceId : "lyra",
    speakingRate: Math.min(1.25, Math.max(0.85, Number(next.speakingRate) || 1)),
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
