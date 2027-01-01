import { autoAnnotateFlashcardDeck } from "../lib/autoAnnotate";
import { SHOW_EXAMPLES } from "../lib/examples.ts";

export type FlashcardType =
  | "qa"
  | "qcm"
  | "true_false"
  | "ordering"
  | "matching"
  | "cloze"
  | "code_formula"
  | "advanced_study";

export type FlashcardDifficulty =
  | "Fondamental"
  | "Intermédiaire"
  | "Avancé"
  | "Élite";

export type FlashcardAlgorithm = "sm2" | "fsrs";

export type CourseCardColorClass =
  | "green"
  | "orange"
  | "red"
  | "blue"
  | "purple"
  | "yellow"
  | "cyan";

export type Sm2Rating = "again" | "hard" | "good" | "easy";

export interface FlashcardMatchPair {
  left: string;
  right: string;
}

export interface FlashcardItem {
  id: string;
  type: FlashcardType;
  front: string;
  back: string;
  // QCM
  options?: string[];
  correctIndex?: number;
  // Vrai / Faux
  isTrue?: boolean;
  // Ordre
  orderItems?: string[];
  // Association
  pairs?: FlashcardMatchPair[];
  // Code / Formule (KaTeX ou extrait de code)
  codeOrFormula?: string;
  codeLanguage?: string;
  // Étude avancée & Verso 3 paliers
  hint?: string;
  trap?: string;
  hintCue?: string;
  schemaSummary?: string;
  deepExplanation?: string;
  // SM-2 Spaced Repetition Metadata
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number;
  lastReviewedAt?: number;
  lastRating?: Sm2Rating;
  totalReviews: number;
  correctReviews: number;
  // FSRS Memory State (for AI-generated FSRS decks)
  fsrsStability?: number;
  fsrsDifficulty?: number;
  fsrsLapses?: number;
}

export interface FlashcardSourceLesson {
  subjectId?: string;
  subjectName: string;
  chapterId?: string;
  chapterTitle?: string;
  courseId?: string;
  courseTitle?: string;
  courseIds?: string[];
  excerpt?: string;
}

export interface FlashcardDeck {
  id: string;
  title?: string;
  subject: string;
  chapter?: string;
  description?: string;
  difficulty?: FlashcardDifficulty;
  algorithm?: FlashcardAlgorithm;
  colorClass?: CourseCardColorClass;
  hasCustomColor?: boolean;
  isPublicTemplate?: boolean;
  authorLabel?: string;
  sourceLesson?: FlashcardSourceLesson;
  cards: FlashcardItem[];
  createdAt: number;
  updatedAt?: number;
}

export interface FlashcardReviewLog {
  id: string;
  deckId: string;
  cardId: string;
  subject: string;
  reviewedAt: number;
  rating: Sm2Rating;
  correct: boolean;
}

export const FLASHCARDS_STORAGE_KEY = "atelier_noir_flashcards_v1";
export const FLASHCARD_REVIEWS_STORAGE_KEY = "xelup_flashcard_reviews_v1";

export const FLASHCARD_TYPE_LABELS: Record<FlashcardType, string> = {
  qa: "Q&A Classique",
  qcm: "QCM",
  true_false: "Vrai / Faux",
  cloze: "Texte à trous",
  ordering: "Mise en ordre",
  matching: "Association",
  code_formula: "Codes & formules",
  advanced_study: "Étude avancée",
};

export const SUBJECT_COLOR_CLASS_MAP: Record<string, CourseCardColorClass> = {
  Mathématiques: "blue",
  "Physique-Chimie": "purple",
  "SVT & Biologie": "green",
  Philosophie: "orange",
  "Littérature & Français": "red",
  "Histoire-Géographie": "yellow",
  "Langues vivantes": "cyan",
};

export type StudyDomain =
  | "Scientifique"
  | "Littéraire & Sciences Humaines"
  | "Langues"
  | "Méthodologie & Concours";

export const STUDY_DOMAINS: StudyDomain[] = [
  "Scientifique",
  "Littéraire & Sciences Humaines",
  "Langues",
  "Méthodologie & Concours",
];

export function inferStudyDomain(subject: string, chapter?: string): StudyDomain {
  const s = `${subject} ${chapter ?? ""}`.toLowerCase();
  if (
    s.includes("lang") ||
    s.includes("anglais") ||
    s.includes("espagnol") ||
    s.includes("allemand") ||
    s.includes("italien") ||
    s.includes("latin") ||
    s.includes("vocab")
  ) {
    return "Langues";
  }
  if (
    s.includes("concours") ||
    s.includes("méthod") ||
    s.includes("method") ||
    s.includes("khâgne") ||
    s.includes("prépa") ||
    s.includes("annale")
  ) {
    return "Méthodologie & Concours";
  }
  if (
    s.includes("philo") ||
    s.includes("litt") ||
    s.includes("fran") ||
    s.includes("hist") ||
    s.includes("géo") ||
    s.includes("ses") ||
    s.includes("éco") ||
    s.includes("droit")
  ) {
    return "Littéraire & Sciences Humaines";
  }
  return "Scientifique";
}

export function inferCourseCardColor(subject: string): CourseCardColorClass {
  if (SUBJECT_COLOR_CLASS_MAP[subject]) {
    return SUBJECT_COLOR_CLASS_MAP[subject];
  }
  const lower = subject.toLowerCase();
  if (lower.includes("math") || lower.includes("info")) return "blue";
  if (lower.includes("phys") || lower.includes("chim")) return "purple";
  if (lower.includes("svt") || lower.includes("bio")) return "green";
  if (lower.includes("philo")) return "orange";
  if (lower.includes("litt") || lower.includes("fran")) return "red";
  if (lower.includes("hist") || lower.includes("géo") || lower.includes("geo"))
    return "yellow";
  if (
    lower.includes("lang") ||
    lower.includes("angl") ||
    lower.includes("espa") ||
    lower.includes("allem")
  ) {
    return "cyan";
  }
  return "orange";
}

export function paletteHexToCardColorClass(hex: string): CourseCardColorClass {
  const clean = hex.trim().replace(/^#/, "").toLowerCase();
  if (clean === "8b5cf6" || clean === "a78bfa" || clean === "4c1d95") return "purple";
  if (clean === "38bdf8" || clean === "0369a1" || clean === "7dd3fc") return "blue";
  if (clean === "2fb48c" || clean === "166b54" || clean === "4dd1a7") return "green";
  if (clean === "fb7185" || clean === "9f1239" || clean === "fda4af") return "red";
  if (clean === "eab308" || clean === "854d0e" || clean === "facc15") return "yellow";
  if (clean === "06b6d4" || clean === "22d3ee" || clean === "155e75") return "cyan";
  if (!/^[0-9a-f]{6}$/.test(clean)) return "orange";

  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 0.08) return "blue";
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = Math.round(h * 60);
  if (h < 0) h += 360;

  if (h >= 335 || h < 18) return "red";
  if (h < 42) return "orange";
  if (h < 68) return "yellow";
  if (h < 165) return "green";
  if (h < 198) return "cyan";
  if (h < 252) return "blue";
  return "purple";
}

export const COURSE_CARD_ACCENT_HEX: Record<
  CourseCardColorClass,
  { dark: string; light: string }
> = {
  blue: { dark: "#38bdf8", light: "#0369a1" },
  purple: { dark: "#a78bfa", light: "#6d28d9" },
  green: { dark: "#2fb48c", light: "#15803d" },
  orange: { dark: "#f59e0b", light: "#b45309" },
  red: { dark: "#fb7185", light: "#be123c" },
  yellow: { dark: "#eab308", light: "#a16207" },
  cyan: { dark: "#22d3ee", light: "#0e7490" },
};

export interface SubjectColorMatchInput {
  name: string;
  palette: { b1: string; b2: string; f2?: string; accent?: string };
}

export function findMatchingSubjectColor(
  subject: string,
  storedSubjects: SubjectColorMatchInput[]
): SubjectColorMatchInput | undefined {
  const norm = subject.trim().toLowerCase();
  if (!norm) return undefined;
  return storedSubjects.find(
    (s) =>
      s.name.toLowerCase() === norm ||
      s.name.toLowerCase().includes(norm) ||
      norm.includes(s.name.toLowerCase())
  );
}

export function resolveCardColorClassFromSubjects(
  subject: string,
  storedSubjects: SubjectColorMatchInput[]
): CourseCardColorClass {
  const matched = findMatchingSubjectColor(subject, storedSubjects);
  if (matched) {
    return paletteHexToCardColorClass(matched.palette.b1);
  }
  return inferCourseCardColor(subject);
}

export function resolveSubjectAccentHex(
  subject: string,
  isLight: boolean,
  storedSubjects: SubjectColorMatchInput[],
  fallbackColorClass?: CourseCardColorClass
): string {
  const matched = findMatchingSubjectColor(subject, storedSubjects);
  if (matched) {
    return isLight ? matched.palette.b2 : matched.palette.b1;
  }
  const cls = fallbackColorClass ?? inferCourseCardColor(subject);
  return isLight ? COURSE_CARD_ACCENT_HEX[cls].light : COURSE_CARD_ACCENT_HEX[cls].dark;
}

const DAY_MS = 86_400_000;

export function normalizeFlashcardItem(
  raw: Partial<FlashcardItem> & { front?: string; back?: string },
  idx = 0
): FlashcardItem {
  const validTypes: FlashcardType[] = [
    "qa",
    "qcm",
    "true_false",
    "ordering",
    "matching",
    "cloze",
    "code_formula",
    "advanced_study",
  ];
  const type: FlashcardType =
    raw.type && validTypes.includes(raw.type) ? raw.type : "qa";

  return {
    id:
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id
        : `fc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    front: typeof raw.front === "string" ? raw.front : "",
    back: typeof raw.back === "string" ? raw.back : "",
    options: Array.isArray(raw.options) ? raw.options.map(String) : undefined,
    correctIndex:
      typeof raw.correctIndex === "number" ? raw.correctIndex : undefined,
    isTrue: typeof raw.isTrue === "boolean" ? raw.isTrue : undefined,
    orderItems: Array.isArray(raw.orderItems)
      ? raw.orderItems.map(String)
      : undefined,
    pairs: Array.isArray(raw.pairs)
      ? raw.pairs.map((p) => ({
          left: String(p?.left ?? ""),
          right: String(p?.right ?? ""),
        }))
      : undefined,
    codeOrFormula:
      typeof raw.codeOrFormula === "string" ? raw.codeOrFormula : undefined,
    codeLanguage:
      typeof raw.codeLanguage === "string" ? raw.codeLanguage : undefined,
    hint: typeof raw.hint === "string" ? raw.hint : undefined,
    trap: typeof raw.trap === "string" ? raw.trap : undefined,
    repetitions:
      typeof raw.repetitions === "number" && raw.repetitions >= 0
        ? raw.repetitions
        : 0,
    intervalDays:
      typeof raw.intervalDays === "number" && raw.intervalDays >= 0
        ? raw.intervalDays
        : 0,
    easeFactor:
      typeof raw.easeFactor === "number" && raw.easeFactor >= 1.3
        ? raw.easeFactor
        : 2.5,
    nextReviewAt:
      typeof raw.nextReviewAt === "number" ? raw.nextReviewAt : 0,
    lastReviewedAt:
      typeof raw.lastReviewedAt === "number" ? raw.lastReviewedAt : undefined,
    lastRating: raw.lastRating,
    totalReviews:
      typeof raw.totalReviews === "number" && raw.totalReviews >= 0
        ? raw.totalReviews
        : 0,
    correctReviews:
      typeof raw.correctReviews === "number" && raw.correctReviews >= 0
        ? raw.correctReviews
        : 0,
    fsrsStability:
      typeof raw.fsrsStability === "number" && raw.fsrsStability > 0
        ? raw.fsrsStability
        : undefined,
    fsrsDifficulty:
      typeof raw.fsrsDifficulty === "number" && raw.fsrsDifficulty >= 1
        ? raw.fsrsDifficulty
        : undefined,
    fsrsLapses:
      typeof raw.fsrsLapses === "number" && raw.fsrsLapses >= 0
        ? raw.fsrsLapses
        : undefined,
  };
}

export function normalizeFlashcardDeck(
  raw: Partial<FlashcardDeck>,
  idx = 0
): FlashcardDeck {
  const cardsRaw = Array.isArray(raw.cards) ? raw.cards : [];
  const subject =
    typeof raw.subject === "string" && raw.subject.trim()
      ? raw.subject.trim()
      : "Général";
  const validDiffs: FlashcardDifficulty[] = [
    "Fondamental",
    "Intermédiaire",
    "Avancé",
    "Élite",
  ];
  const validColors: CourseCardColorClass[] = [
    "green",
    "orange",
    "red",
    "blue",
    "purple",
    "yellow",
    "cyan",
  ];
  const difficulty =
    raw.difficulty && validDiffs.includes(raw.difficulty)
      ? raw.difficulty
      : "Intermédiaire";
  const algorithm: FlashcardAlgorithm =
    raw.algorithm === "fsrs" ? "fsrs" : "sm2";
  const hasCustomColor = Boolean(raw.hasCustomColor);
  const colorClass =
    hasCustomColor && raw.colorClass && validColors.includes(raw.colorClass)
      ? raw.colorClass
      : inferCourseCardColor(subject);

  return {
    id:
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id
        : `deck-${Date.now()}-${idx}`,
    title: typeof raw.title === "string" ? raw.title : undefined,
    subject,
    chapter:
      typeof raw.chapter === "string" && raw.chapter.trim()
        ? raw.chapter.trim()
        : undefined,
    description:
      typeof raw.description === "string" ? raw.description : undefined,
    difficulty,
    algorithm,
    colorClass,
    hasCustomColor,
    isPublicTemplate: Boolean(raw.isPublicTemplate),
    authorLabel:
      typeof raw.authorLabel === "string" ? raw.authorLabel : undefined,
    sourceLesson:
      raw.sourceLesson && typeof raw.sourceLesson === "object"
        ? {
            subjectId:
              typeof raw.sourceLesson.subjectId === "string"
                ? raw.sourceLesson.subjectId
                : undefined,
            subjectName:
              typeof raw.sourceLesson.subjectName === "string" &&
              raw.sourceLesson.subjectName.trim()
                ? raw.sourceLesson.subjectName.trim()
                : subject,
            chapterId:
              typeof raw.sourceLesson.chapterId === "string"
                ? raw.sourceLesson.chapterId
                : undefined,
            chapterTitle:
              typeof raw.sourceLesson.chapterTitle === "string"
                ? raw.sourceLesson.chapterTitle
                : undefined,
            courseId:
              typeof raw.sourceLesson.courseId === "string"
                ? raw.sourceLesson.courseId
                : undefined,
            courseTitle:
              typeof raw.sourceLesson.courseTitle === "string"
                ? raw.sourceLesson.courseTitle
                : undefined,
            courseIds: Array.isArray(raw.sourceLesson.courseIds)
              ? raw.sourceLesson.courseIds.filter(
                  (id): id is string => typeof id === "string"
                )
              : undefined,
            excerpt:
              typeof raw.sourceLesson.excerpt === "string"
                ? raw.sourceLesson.excerpt
                : undefined,
          }
        : undefined,
    cards: cardsRaw
      .map((c, cIdx) => normalizeFlashcardItem(c, cIdx))
      .filter((c) => c.front.trim().length > 0),
    createdAt:
      typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
    updatedAt:
      typeof raw.updatedAt === "number" ? raw.updatedAt : undefined,
  };
}

/**
 * SM-2 Spaced Repetition Algorithm (used for manual decks)
 */
export function computeSm2Schedule(
  card: FlashcardItem,
  rating: Sm2Rating,
  now = Date.now()
): FlashcardItem {
  const qualityMap: Record<Sm2Rating, number> = {
    again: 1,
    hard: 3,
    good: 4,
    easy: 5,
  };
  const q = qualityMap[rating];
  let repetitions = card.repetitions;
  let intervalDays = card.intervalDays;
  let easeFactor = card.easeFactor || 2.5;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = rating === "easy" ? 4 : rating === "hard" ? 1 : 1;
    } else if (repetitions === 1) {
      intervalDays = rating === "easy" ? 8 : rating === "hard" ? 4 : 6;
    } else {
      const multiplier =
        rating === "hard" ? 0.8 : rating === "easy" ? 1.3 : 1;
      intervalDays = Math.max(
        1,
        Math.round(intervalDays * easeFactor * multiplier)
      );
    }
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  );

  const nextReviewAt =
    rating === "again" ? now + 10 * 60 * 1000 : now + intervalDays * DAY_MS;

  return {
    ...card,
    repetitions,
    intervalDays,
    easeFactor: Number(easeFactor.toFixed(2)),
    nextReviewAt,
    lastReviewedAt: now,
    lastRating: rating,
    totalReviews: card.totalReviews + 1,
    correctReviews: card.correctReviews + (q >= 3 ? 1 : 0),
  };
}

export function previewSm2IntervalLabel(
  card: FlashcardItem,
  rating: Sm2Rating
): string {
  if (rating === "again") return "10 min";
  const simulated = computeSm2Schedule(card, rating);
  if (simulated.intervalDays <= 1) return "1 j";
  return `${simulated.intervalDays} j`;
}

/**
 * FSRS-style Free Spaced Repetition Scheduler (used for AI-generated decks)
 * Models memory Stability (S) and Difficulty (D) to optimize target 90% retrievability.
 */
export function computeFsrsSchedule(
  card: FlashcardItem,
  rating: Sm2Rating,
  now = Date.now()
): FlashcardItem {
  const gradeMap: Record<Sm2Rating, number> = {
    again: 1,
    hard: 2,
    good: 3,
    easy: 4,
  };
  const g = gradeMap[rating];
  const initialS: Record<Sm2Rating, number> = {
    again: 0.4,
    hard: 1.2,
    good: 3.2,
    easy: 6.5,
  };
  const initialD: Record<Sm2Rating, number> = {
    again: 7.2,
    hard: 6.0,
    good: 5.0,
    easy: 3.4,
  };

  let S = card.fsrsStability ?? 0;
  let D = card.fsrsDifficulty ?? 5.0;
  let lapses = card.fsrsLapses ?? 0;
  let repetitions = card.repetitions;

  if (S <= 0 || card.totalReviews === 0) {
    S = initialS[rating];
    D = initialD[rating];
    repetitions = g === 1 ? 0 : 1;
    if (g === 1) lapses += 1;
  } else {
    const elapsedDays = card.lastReviewedAt
      ? Math.max(0.1, (now - card.lastReviewedAt) / DAY_MS)
      : Math.max(1, card.intervalDays);
    // Power forgetting curve retrievability R(t, S) = (1 + t / (9 * S))^-1
    const retrievability = Math.pow(1 + elapsedDays / (9 * S), -1);

    // Mean-reverting difficulty update
    const nextDRaw = D - 0.55 * (g - 3);
    D = Math.min(10, Math.max(1, 0.9 * nextDRaw + 0.1 * 5.0));

    if (g === 1) {
      lapses += 1;
      repetitions = 0;
      S = Math.max(0.3, Number((S * 0.35 * Math.pow(D, -0.15)).toFixed(2)));
    } else {
      const hardPenalty = g === 2 ? 0.82 : 1;
      const easyBonus = g === 4 ? 1.38 : 1;
      const gain =
        Math.exp(0.62) *
        (11 - D) *
        Math.pow(S, -0.18) *
        (Math.exp((1 - retrievability) * 1.45) - 1 + 0.32) *
        hardPenalty *
        easyBonus;
      S = Math.min(365, Math.max(1, Number((S * (1 + gain * 0.28)).toFixed(2))));
      repetitions += 1;
    }
  }

  // Optimal interval for target retention R = 0.9: I = 9 * S * (1/0.9 - 1) = S
  const intervalDays =
    rating === "again" ? 0 : Math.max(1, Math.min(365, Math.round(S)));

  const nextReviewAt =
    rating === "again" ? now + 8 * 60 * 1000 : now + intervalDays * DAY_MS;

  return {
    ...card,
    repetitions,
    intervalDays,
    easeFactor: Number((3.1 - (D - 1) * 0.18).toFixed(2)),
    fsrsStability: Number(S.toFixed(2)),
    fsrsDifficulty: Number(D.toFixed(2)),
    fsrsLapses: lapses,
    nextReviewAt,
    lastReviewedAt: now,
    lastRating: rating,
    totalReviews: card.totalReviews + 1,
    correctReviews: card.correctReviews + (g >= 2 ? 1 : 0),
  };
}

export function previewFsrsIntervalLabel(
  card: FlashcardItem,
  rating: Sm2Rating
): string {
  if (rating === "again") return "8 min";
  const simulated = computeFsrsSchedule(card, rating);
  if (simulated.intervalDays <= 1) return "1 j";
  return `${simulated.intervalDays} j`;
}

export function computeCardSchedule(
  card: FlashcardItem,
  rating: Sm2Rating,
  algorithm: FlashcardAlgorithm = "sm2",
  now = Date.now()
): FlashcardItem {
  return algorithm === "fsrs"
    ? computeFsrsSchedule(card, rating, now)
    : computeSm2Schedule(card, rating, now);
}

export function previewCardIntervalLabel(
  card: FlashcardItem,
  rating: Sm2Rating,
  algorithm: FlashcardAlgorithm = "sm2"
): string {
  return algorithm === "fsrs"
    ? previewFsrsIntervalLabel(card, rating)
    : previewSm2IntervalLabel(card, rating);
}

/** Acquise : retrouvée au moins trois fois, et la prochaine révision est dans trois semaines ou plus. */
export function isCardMastered(card: FlashcardItem): boolean {
  return card.repetitions >= 3 && card.intervalDays >= 21 && card.lastRating !== "again";
}

export function isCardDue(card: FlashcardItem, now = Date.now()): boolean {
  return card.nextReviewAt === 0 || card.nextReviewAt <= now;
}

const STRUCTURED_FLASHCARDS_SEED_FLAG = "xelup_structured_fc_seed_v5";

const STARTER_DECKS: FlashcardDeck[] = [
  {
    id: "starter-maths-suites",
    title: "Suites & Raisonnement par récurrence",
    subject: "Mathématiques",
    chapter: "Chapitre 1 · Suites numériques et récurrence",
    description:
      "Récurrence, convergence monotone, suites arithmético-géométriques et sommes usuelles.",
    difficulty: "Avancé",
    algorithm: "sm2",
    colorClass: "blue",
    createdAt: Date.now() - 86_400_000 * 3,
    cards: [
      normalizeFlashcardItem(
        {
          id: "st-m-1",
          type: "qa",
          front:
            "Quelles sont les trois étapes obligatoires d'une démonstration par récurrence sur $n \\ge n_0$ ?",
          back: "1. **Initialisation** : vérifier $P(n_0)$ au premier rang.\n2. **Hérédité** : fixer un entier $k \\ge n_0$, supposer $P(k)$ vraie, et démontrer $P(k+1)$.\n3. **Conclusion** : énoncer explicitement que $P(n)$ est vraie pour tout $n \\ge n_0$.",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "st-m-2",
          type: "qa",
          front:
            "Que permet d'affirmer le théorème de convergence monotone pour une suite $(u_n)$ croissante et majorée par $M$ ?",
          back: "$(u_n)$ converge vers une limite finie $\\ell$ vérifiant $\\ell \\le M$ (sans nécessairement valoir $M$).",
        },
        1
      ),
      normalizeFlashcardItem(
        {
          id: "st-m-3",
          type: "qa",
          front:
            "Quelle est la formule de la somme des $n+1$ premiers termes d'une suite géométrique de raison $q \\neq 1$ ?",
          back: "$$S_n = u_0 \\times \\frac{1 - q^{n+1}}{1 - q}$$",
        },
        2
      ),
      normalizeFlashcardItem(
        {
          id: "st-m-4",
          type: "qa",
          front:
            "Comment exprime-t-on le terme général d'une suite arithmético-géométrique $u_{n+1} = a u_n + b$ ($a \\neq 1$) grâce à son point fixe $\\ell$ ?",
          back: "Avec $\\ell = \\frac{b}{1-a}$, la suite $v_n = u_n - \\ell$ est géométrique de raison $a$, donc :\n$$u_n = \\ell + a^n (u_0 - \\ell)$$",
        },
        3
      ),
      normalizeFlashcardItem(
        {
          id: "st-m-5",
          type: "qa",
          front:
            "Si $u_{n+1} = f(u_n)$ et $(u_n)$ converge vers $\\ell$, quelle hypothèse sur $f$ justifie l'égalité $f(\\ell) = \\ell$ ?",
          back: "La **continuité** de la fonction $f$ au point $\\ell$.",
        },
        4
      ),
    ],
  },
  {
    id: "starter-maths-derivees",
    title: "Dérivation, Convexité & Limites",
    subject: "Mathématiques",
    chapter: "Chapitre 2 · Dérivées, convexité et limites",
    description:
      "Dérivées composées, critère de convexité via f'', points d'inflexion et croissances comparées.",
    difficulty: "Intermédiaire",
    algorithm: "sm2",
    colorClass: "blue",
    createdAt: Date.now() - 86_400_000 * 2,
    cards: [
      normalizeFlashcardItem(
        {
          id: "st-md-1",
          type: "qa",
          front:
            "Quelle caractérisation relie la dérivée seconde $f''$ à la convexité d'une fonction deux fois dérivable ?",
          back: "$f$ est **convexe** sur $I$ si et seulement si $f''(x) \\ge 0$ sur $I$ (la courbe est au-dessus de toutes ses tangentes).",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "st-md-2",
          type: "qa",
          front:
            "Quelle condition exacte définit un point d'inflexion en $x = a$ ?",
          back: "$f''(a) = 0$ **et** $f''$ change de signe de part et d'autre de $a$ (la courbe traverse sa tangente).",
        },
        1
      ),
      normalizeFlashcardItem(
        {
          id: "st-md-3",
          type: "qa",
          front:
            "Quelles sont les dérivées composées de $\\ln(u)$ et $e^u$ (avec $u > 0$ pour $\\ln$) ?",
          back: "$$(\\ln u)' = \\frac{u'}{u} \\qquad \\text{et} \\qquad (e^u)' = u' e^u$$",
        },
        2
      ),
    ],
  },
  {
    id: "starter-physique-acides",
    title: "Titrages & Équilibres Acido-Basiques",
    subject: "Physique-Chimie",
    chapter: "Chapitre 2 · Titrages et équilibres acido-basiques",
    description:
      "Critères de titrage, pKa, demi-équivalence, conductimétrie et méthode des tangentes.",
    difficulty: "Intermédiaire",
    algorithm: "sm2",
    colorClass: "purple",
    createdAt: Date.now() - 86_400_000 * 2,
    cards: [
      normalizeFlashcardItem(
        {
          id: "st-p-1",
          type: "qa",
          front:
            "Quelle relation relie $\\text{pH}$ et $\\text{p}K_a$ à la demi-équivalence d'un titrage d'un acide faible par une base forte ?",
          back: "À $V = V_{BE}/2$, $[\\text{AH}] = [\\text{A}^-]$, donc $\\text{pH} = \\text{p}K_a + \\log(1) = \\text{p}K_a$.",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "st-p-2",
          type: "qa",
          front:
            "Quelles sont les 3 qualités exigées pour une réaction support de titrage ?",
          back: "Elle doit être **rapide**, **totale** ($K > 10^4$) et **unique** (aucune réaction secondaire parasite).",
        },
        1
      ),
      normalizeFlashcardItem(
        {
          id: "st-p-3",
          type: "qa",
          front:
            "Quelle est la relation d'Henderson-Hasselbalch reliant $\\text{pH}$, $\\text{p}K_a$ et les concentrations d'un couple $\\text{AH}/\\text{A}^-$ ?",
          back: "$$\\text{pH} = \\text{p}K_a + \\log\\left(\\frac{[\\text{A}^-]}{[\\text{AH}]}\\right)$$",
        },
        2
      ),
      normalizeFlashcardItem(
        {
          id: "st-p-4",
          type: "qa",
          front:
            "Pourquoi la conductivité diminue-t-elle avant l'équivalence lorsqu'on titre un acide fort par $\\text{Na}^+ + \\text{HO}^-$ ?",
          back: "Parce que les ions $\\text{H}_3\\text{O}^+$ (très conducteurs) consommés sont remplacés par des ions $\\text{Na}^+$ nettement moins conducteurs ($\\lambda_{\\text{Na}^+} < \\lambda_{\\text{H}_3\\text{O}^+}$).",
        },
        3
      ),
    ],
  },
  {
    id: "starter-physique-newton",
    title: "Cinématique & Lois de Newton",
    subject: "Physique-Chimie",
    chapter: "Chapitre 1 · Cinématique et lois de Newton",
    description:
      "2e loi de Newton, trajectoire parabolique, portée, flèche et repère de Frenet.",
    difficulty: "Intermédiaire",
    algorithm: "sm2",
    colorClass: "purple",
    createdAt: Date.now() - 86_400_000 * 3,
    cards: [
      normalizeFlashcardItem(
        {
          id: "st-pn-1",
          type: "qa",
          front:
            "Quels sont les 4 éléments indispensables au préambule de toute étude mécanique ?",
          back: "1. **Système** étudié · 2. **Référentiel** (supposé galiléen) · 3. **Repère** choisi · 4. **Bilan des forces** extérieures.",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "st-pn-2",
          type: "qa",
          front:
            "Comment exprime-t-on l'accélération $\\vec{a}$ dans le repère de Frenet pour un mouvement circulaire de rayon $R$ ?",
          back: "$$\\vec{a} = \\frac{\\mathrm{d}v}{\\mathrm{d}t}\\vec{u}_T + \\frac{v^2}{R}\\vec{u}_N$$",
        },
        1
      ),
      normalizeFlashcardItem(
        {
          id: "st-pn-3",
          type: "qa",
          front:
            "À quelle condition cinématique un projectile atteint-il sa flèche (sommet de trajectoire) ?",
          back: "Lorsque sa composante verticale de vitesse s'annule : **$v_y(t_S) = 0$**.",
        },
        2
      ),
    ],
  },
  {
    id: "starter-svt-genetique",
    title: "Expression génétique & Méiose",
    subject: "SVT & Biologie",
    chapter: "Chapitres 1 & 2 · Génétique",
    description:
      "Transcription, épissage alternatif, traduction ribosomique et brassages méiotiques.",
    difficulty: "Intermédiaire",
    algorithm: "sm2",
    colorClass: "green",
    createdAt: Date.now() - 86_400_000 * 3,
    cards: [
      normalizeFlashcardItem(
        {
          id: "st-sg-1",
          type: "qa",
          front:
            "Quelles sont les 3 grandes propriétés du code génétique ?",
          back: "**Universel** (presque tout le vivant), **redondant/dégénéré** (plusieurs codons pour un acide aminé) et **non ambigu** (1 codon ne code jamais deux acides aminés différents).",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "st-sg-2",
          type: "qa",
          front:
            "Quelle différence oppose brassage intrachromosomique et brassage interchromosomique ?",
          back: "L'**intrachromosomique** (prophase I, *crossing-over*) recombine des gènes **liés** sur un même chromosome ; l'**interchromosomique** (anaphase I) répartit aléatoirement les chromosomes homologues (**gènes indépendants**).",
        },
        1
      ),
      normalizeFlashcardItem(
        {
          id: "st-sg-3",
          type: "qa",
          front:
            "Quel rapport de phénotypes observe-t-on dans un test-cross pour deux gènes indépendants vs liés ?",
          back: "- **Gènes indépendants** : 4 phénotypes équiprobables ($25\\% - 25\\% - 25\\% - 25\\%$).\n- **Gènes liés** : phénotypes parentaux majoritaires ($> 50\\%$) et recombinés minoritaires.",
        },
        2
      ),
    ],
  },
  {
    id: "starter-svt-metabolisme",
    title: "Métabolisme cellulaire & Production d'ATP",
    subject: "SVT & Biologie",
    chapter: "Énergie cellulaire et mitochondrie",
    description:
      "Glycolyse, cycle de Krebs, phosphorylation oxydative et bilan énergétique cellulaire.",
    difficulty: "Intermédiaire",
    algorithm: "sm2",
    colorClass: "green",
    createdAt: Date.now() - 86_400_000 * 4,
    cards: [
      normalizeFlashcardItem(
        {
          id: "st-s-1",
          type: "qa",
          front:
            "Où se déroule la glycolyse et quel est son bilan principal pour une molécule de glucose ?",
          back: "Dans le **cytoplasme** : elle convertit 1 glucose en **2 pyruvates**, avec un gain net de **2 ATP** et **2 NADH,H+** (sans besoin d'O₂).",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "st-s-2",
          type: "qa",
          front:
            "Pourquoi le découplage de la chaîne respiratoire produit-il de la chaleur plutôt que de l'ATP ?",
          back: "Les protons $\\text{H}^+$ retournent dans la matrice mitochondriale sans passer par l'ATP synthase : l'énergie du gradient électrochimique est dissipée en chaleur.",
        },
        1
      ),
    ],
  },
  {
    id: "starter-philo-conscience",
    title: "Conscience, Inconscient & Méthode",
    subject: "Philosophie",
    chapter: "Chapitres 1 & 2 · Philosophie",
    description:
      "Problématisation dialectique, cogito cartésien, intentionnalité et 2e topique freudienne.",
    difficulty: "Fondamental",
    algorithm: "sm2",
    colorClass: "orange",
    createdAt: Date.now() - 86_400_000 * 5,
    cards: [
      normalizeFlashcardItem(
        {
          id: "st-ph-1",
          type: "qa",
          front:
            "Quelle différence majeure oppose le cogito cartésien à l'intentionnalité chez Husserl et Sartre ?",
          back: "Chez **Descartes**, la conscience est une substance pensante autonome (*res cogitans*). Chez **Husserl / Sartre**, « toute conscience est conscience de quelque chose » : elle est ouverture et visée vers le monde.",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "st-ph-2",
          type: "qa",
          front:
            "Dans la seconde topique de Freud, quel rôle distingue le Ça, le Moi et le Surmoi ?",
          back: "Le **Ça** regroupe les pulsions inconscientes, le **Surmoi** incarne les interdits moraux intériorisés, et le **Moi** arbitre entre les exigences du Ça, du Surmoi et du réel.",
        },
        1
      ),
      normalizeFlashcardItem(
        {
          id: "st-ph-3",
          type: "qa",
          front:
            "Que désigne la « mauvaise foi » chez Jean-Paul Sartre ?",
          back: "Le mensonge à soi-même par lequel l'être humain invoque un déterminisme (ou l'inconscient) pour fuir l'angoisse de sa liberté et de sa responsabilité.",
        },
        2
      ),
      normalizeFlashcardItem(
        {
          id: "st-ph-4",
          type: "qa",
          front:
            "Quelle structure garantit une 3e partie dialectique réussie en dissertation ?",
          back: "Ne jamais juxtaposer « oui et non », mais **dépasser** le paradoxe entre I et II en changeant de niveau d'analyse (ex. : conditions de possibilité).",
        },
        3
      ),
    ],
  },
];

const RAW_PUBLIC_COMMUNITY_DECKS: FlashcardDeck[] = [
  {
    id: "pub-svt-genetique",
    title: "Expression génétique & Transcription",
    subject: "SVT & Biologie",
    chapter: "Expression du patrimoine génétique",
    description:
      "Code génétique, épissage alternatif et rôles des ARN.",
    difficulty: "Intermédiaire",
    algorithm: "sm2",
    colorClass: "green",
    isPublicTemplate: true,
    authorLabel: "Top 5% SVT",
    createdAt: Date.now() - 86_400_000 * 6,
    cards: [
      normalizeFlashcardItem(
        {
          id: "pub-s-1",
          type: "qa",
          front:
            "Quel mécanisme transforme l'ARN pré-messager en ARNm mature dans le noyau eucaryote ?",
          back: "L'**épissage** : il retire les **introns** (séquences non codantes) et relie les **exons** entre eux.",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "pub-s-2",
          type: "qa",
          front:
            "Quel codon initie systématiquement la traduction chez les eucaryotes et quel acide aminé désigne-t-il ?",
          back: "Le codon initiateur est **AUG** (sur l'ARNm) et il code pour la **méthionine**.",
        },
        1
      ),
      normalizeFlashcardItem(
        {
          id: "pub-s-3",
          type: "qa",
          front:
            "Lequel des deux brins d'ADN a la même séquence (à U près) que l'ARNm synthétisé ?",
          back: "C'est le **brin non transcrit** (brin codant) ; le brin transcrit sert de matrice complémentaire à l'ARN polymérase.",
        },
        2
      ),
    ],
  },
  {
    id: "pub-philo-notions",
    title: "Distinctions conceptuelles — Bac & Khâgne",
    subject: "Philosophie",
    chapter: "Méthodologie des épreuves",
    description:
      "Couples notionnels incontournables pour problématiser efficacement en dissertation.",
    difficulty: "Avancé",
    algorithm: "sm2",
    colorClass: "orange",
    isPublicTemplate: true,
    authorLabel: "Prépas L",
    createdAt: Date.now() - 86_400_000 * 5,
    cards: [
      normalizeFlashcardItem(
        {
          id: "pub-ph-1",
          type: "qa",
          front:
            "Comment distinguer « légal » et « légitime » en introduction de dissertation ?",
          back: "Ce qui est **légal** est conforme aux lois écrites en vigueur ; ce qui est **légitime** est conforme à la justice morale ou aux principes rationnels du droit.",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "pub-ph-2",
          type: "qa",
          front:
            "Quelle différence majeure oppose le cogito cartésien à la conscience intentionnelle de Husserl et Sartre ?",
          back: "Pour **Descartes**, la conscience est une substance pensante repliée sur elle-même (*res cogitans*). Pour **Husserl / Sartre**, « toute conscience est conscience de quelque chose » : elle est ouverture et visée vers le monde.",
        },
        1
      ),
    ],
  },
  {
    id: "pub-maths-proba",
    title: "Probabilités conditionnelles & Loi binomiale",
    subject: "Mathématiques",
    chapter: "Probabilités & loi binomiale",
    description:
      "Indépendance, formule des probabilités totales, espérance et variance.",
    difficulty: "Intermédiaire",
    algorithm: "sm2",
    colorClass: "blue",
    isPublicTemplate: true,
    authorLabel: "Spé Maths",
    createdAt: Date.now() - 86_400_000 * 4,
    cards: [
      normalizeFlashcardItem(
        {
          id: "pub-mp-1",
          type: "qa",
          front:
            "Quelles sont l'espérance et la variance d'une variable aléatoire $X$ suivant la loi binomiale $\\mathcal{B}(n, p)$ ?",
          back: "$$E(X) = np \\qquad \\text{et} \\qquad V(X) = np(1 - p)$$",
        },
        0
      ),
      normalizeFlashcardItem(
        {
          id: "pub-mp-2",
          type: "qa",
          front:
            "Deux événements $A$ et $B$ incompatibles (disjoints) de probabilités non nulles peuvent-ils être indépendants ?",
          back: "**Non** : si $A \\cap B = \\emptyset$, alors $P(A \\cap B) = 0 \\neq P(A)P(B)$ dès que $P(A) > 0$ et $P(B) > 0$.",
        },
        1
      ),
    ],
  },
];

export const PUBLIC_COMMUNITY_DECKS: FlashcardDeck[] =
  RAW_PUBLIC_COMMUNITY_DECKS.map((d) => autoAnnotateFlashcardDeck(d, true));

const ANNOTATED_STARTER_DECKS: FlashcardDeck[] = STARTER_DECKS.map((d) =>
  autoAnnotateFlashcardDeck(d, true)
);

function scrubCornellFromDeck(deck: FlashcardDeck): FlashcardDeck {
  const clean = (s?: string) =>
    s
      ? s
          .replace(/\s*\((?:Méthode\s+)?Cornell\)/gi, "")
          .replace(/\s*&\s*Méthode\s+Cornell/gi, " & Méthode")
          .replace(/\bCornell\b/gi, "")
          .replace(/\s{2,}/g, " ")
          .trim()
      : s;
  return {
    ...deck,
    title: clean(deck.title),
    description: clean(deck.description),
  };
}

export function loadFlashcardDecks(): FlashcardDeck[] {
  try {
    const raw = localStorage.getItem(FLASHCARDS_STORAGE_KEY);
    const alreadyMigrated =
      localStorage.getItem(STRUCTURED_FLASHCARDS_SEED_FLAG) === "1";
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        if (SHOW_EXAMPLES && !alreadyMigrated) {
          const starterMap = new Map(
            ANNOTATED_STARTER_DECKS.map((d) => [d.id, d])
          );
          const existingIds = new Set(
            parsed.map((d: Partial<FlashcardDeck>) => String(d?.id ?? ""))
          );
          const upgraded = parsed.map((d: Partial<FlashcardDeck>, idx: number) => {
            const def = starterMap.get(String(d?.id ?? ""));
            if (def) return def;
            return autoAnnotateFlashcardDeck(
              scrubCornellFromDeck(normalizeFlashcardDeck(d, idx)),
              true
            );
          });
          for (const def of ANNOTATED_STARTER_DECKS) {
            if (!existingIds.has(def.id)) {
              upgraded.push(def);
            }
          }
          localStorage.setItem(FLASHCARDS_STORAGE_KEY, JSON.stringify(upgraded));
          localStorage.setItem(STRUCTURED_FLASHCARDS_SEED_FLAG, "1");
          return upgraded;
        }
        return parsed.map((d, idx) =>
          scrubCornellFromDeck(normalizeFlashcardDeck(d, idx))
        );
      }
    } else {
      localStorage.setItem(STRUCTURED_FLASHCARDS_SEED_FLAG, "1");
    }
  } catch {
    // ignore storage errors
  }
  return SHOW_EXAMPLES ? ANNOTATED_STARTER_DECKS : [];
}

export function saveFlashcardDecks(
  decks: FlashcardDeck[],
  options?: { silent?: boolean }
): void {
  try {
    const serialized = JSON.stringify(decks);
    const prev = localStorage.getItem(FLASHCARDS_STORAGE_KEY);
    if (prev === serialized) return;
    localStorage.setItem(FLASHCARDS_STORAGE_KEY, serialized);
    if (!options?.silent && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xelup-flashcards-updated"));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadFlashcardReviews(): FlashcardReviewLog[] {
  try {
    const raw = localStorage.getItem(FLASHCARD_REVIEWS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as FlashcardReviewLog[];
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function recordFlashcardReview(
  entry: Omit<FlashcardReviewLog, "id">
): FlashcardReviewLog[] {
  const existing = loadFlashcardReviews();
  const next: FlashcardReviewLog[] = [
    {
      ...entry,
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    },
    ...existing,
  ].slice(0, 500);
  try {
    localStorage.setItem(FLASHCARD_REVIEWS_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xelup-flashcards-updated"));
    }
  } catch {
    // ignore
  }
  return next;
}
