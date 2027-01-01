/**
 * Dictée du navigateur (le système d'origine de XELUP) : aucune IA de XELUP n'intervient.
 * Chrome, Edge et Safari la proposent ; Firefox non.
 */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type RecognitionClass = (new () => Recognition) & {
  available?: (options: { langs: string[]; processLocally: boolean }) => Promise<string>;
};

const recognitionClass = (): RecognitionClass | undefined => {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as Record<string, RecognitionClass | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const hasBrowserSpeech = () => Boolean(recognitionClass());

/** Sur téléphone, le micro ne sert qu'à une chose à la fois : la dictée doit l'avoir pour elle seule. */
export const speechNeedsWholeMic = () =>
  hasBrowserSpeech() &&
  (/Android|iPhone|iPad/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/** Flux silencieux : garde le reste de l'enregistrement en marche sans occuper le micro. */
export function silentStream(): MediaStream {
  return new AudioContext().createMediaStreamDestination().stream;
}

const MIC_ERRORS: Record<string, string> = {
  "not-allowed": "Accès au micro refusé. Autorise le micro dans les réglages du navigateur.",
  "service-not-allowed": "La dictée est désactivée sur cet appareil. Active-la dans ses réglages.",
  "audio-capture": "Aucun micro détecté sur cet appareil.",
  network: "La dictée a besoin d'internet sur ce navigateur.",
};

export interface BrowserDictation {
  /** Arrête et renvoie le texte complet. */
  stop: () => Promise<string>;
  cancel: () => void;
}

/** Démarre la dictée. Elle se relance seule après un silence, jusqu'à l'arrêt demandé. */
export async function startBrowserDictation(opts: {
  lang: "fr-FR" | "en-US";
  onText?: (text: string) => void;
  onError?: (message: string) => void;
}): Promise<BrowserDictation> {
  const Recognizer = recognitionClass();
  if (!Recognizer) throw new Error("La dictée n'est pas disponible sur ce navigateur.");
  const rec = new Recognizer();
  rec.lang = opts.lang;
  rec.continuous = true;
  rec.interimResults = true;
  // Quand le navigateur sait tout faire sur l'appareil, la voix n'en sort pas.
  const local = await Recognizer.available?.({ langs: [opts.lang], processLocally: true }).catch(() => "");
  if (local === "available") rec.processLocally = true;

  let done = "";
  let current = "";
  let stopping = false;
  let failure = "";
  let finish: (() => void) | null = null;
  const text = () => `${done} ${current}`.replace(/\s+/g, " ").trim();

  rec.onresult = (ev) => {
    current = Array.from(ev.results, (r) => r[0]?.transcript ?? "").join(" ");
    opts.onText?.(text());
  };
  rec.onerror = ({ error }) => {
    if (!MIC_ERRORS[error]) return;
    failure = MIC_ERRORS[error];
    opts.onError?.(failure);
  };
  rec.onend = () => {
    done = text();
    current = "";
    if (stopping || failure) finish?.();
    else {
      setTimeout(() => {
        if (stopping) return;
        try {
          rec.start();
        } catch {
          // Déjà relancée par le navigateur.
        }
      }, 140);
    }
  };
  rec.start();

  return {
    cancel: () => {
      stopping = true;
      rec.onresult = null;
      rec.stop();
    },
    stop: () =>
      new Promise((resolve, reject) => {
        stopping = true;
        const end = () => (text() || !failure ? resolve(text()) : reject(new Error(failure)));
        finish = end;
        // Certains navigateurs n'annoncent pas la fin : on n'attend pas plus d'une seconde et demie.
        setTimeout(end, failure ? 0 : 1500);
        rec.stop();
      }),
  };
}
