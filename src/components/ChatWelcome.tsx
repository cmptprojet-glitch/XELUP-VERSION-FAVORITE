import { BookOpenText, Compass, Mic, PenLine, Target, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";

export type LearnMode = "guide" | "explain";
const LEARN_MODE_KEY = "atelier_noir_learn_mode_v1";

export const loadLearnMode = (): LearnMode => {
  try {
    return localStorage.getItem(LEARN_MODE_KEY) === "explain" ? "explain" : "guide";
  } catch {
    return "guide";
  }
};
export const saveLearnMode = (mode: LearnMode) => {
  try {
    localStorage.setItem(LEARN_MODE_KEY, mode);
  } catch {
    // stockage indisponible : le choix vaut pour cette visite
  }
};

interface Path {
  icon: LucideIcon;
  title: string;
  text: string;
  mode: LearnMode;
  /** Début de message. L'élève complète, puis envoie. */
  start: string;
}

/** Cinq façons de travailler, dans l'ordre où l'on apprend : comprendre, s'exercer, restituer. */
const PATHS: Path[] = [
  {
    icon: BookOpenText,
    title: "Comprendre une notion",
    text: "Une explication simple, un exemple, puis une question pour vérifier.",
    mode: "explain",
    start: "Explique-moi simplement, avec un exemple, puis vérifie que j'ai compris : ",
  },
  {
    icon: Target,
    title: "Faire un exercice",
    text: "Des indices un par un. C'est toi qui trouves.",
    mode: "guide",
    start: "Aide-moi à faire cet exercice sans me donner la réponse. Énoncé : ",
  },
  {
    icon: PenLine,
    title: "Travailler ma copie",
    text: "Ce qui est réussi, ce qui manque, la prochaine étape.",
    mode: "guide",
    start: "Lis ma réponse comme un correcteur. Dis-moi ce qui est réussi, puis ce que je peux améliorer, sans la réécrire. Ma réponse : ",
  },
  {
    icon: Mic,
    title: "M'interroger",
    text: "Cinq questions, une à la fois, avec correction.",
    mode: "guide",
    start: "Interroge-moi avec 5 questions, une seule à la fois, de plus en plus difficiles, sur : ",
  },
];

export function ChatWelcome({
  firstName,
  dueCards,
  accentHex,
  onStart,
  onReview,
}: {
  firstName: string;
  dueCards: number;
  accentHex: string;
  onStart: (text: string, mode: LearnMode) => void;
  onReview: () => void;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center pb-10"
    >
      <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl">
        {firstName ? `${firstName}, on travaille quoi ?` : "On travaille quoi ?"}
      </h1>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--foreground-muted)]">
        Choisis une façon de faire, ou écris directement ta question.
      </p>
      <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
        {PATHS.map(({ icon: Icon, title, text, mode, start }) => (
          <li key={title}>
            <button
              type="button"
              onClick={() => onStart(start, mode)}
              className="flex h-full w-full cursor-pointer items-start gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-left transition-[border-color,background-color] duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
            >
              <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" style={{ color: accentHex }} />
              <span>
                <span className="block text-sm font-semibold text-[var(--foreground)]">{title}</span>
                <span className="mt-1 hidden text-sm leading-relaxed text-[var(--foreground-muted)] sm:block">{text}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {dueCards > 0 && (
        <button
          type="button"
          onClick={onReview}
          className="mt-4 self-start cursor-pointer rounded-lg py-2 text-sm font-medium underline-offset-4 hover:underline"
          style={{ color: accentHex }}
        >
          {dueCards === 1 ? "Une carte à revoir aujourd'hui" : `${dueCards} cartes à revoir aujourd'hui`}
        </button>
      )}
    </motion.section>
  );
}

/** Bascule entre l'aide par indices et l'explication complète. */
export function LearnModeToggle({
  mode,
  accentHex,
  onChange,
}: {
  mode: LearnMode;
  accentHex: string;
  onChange: (mode: LearnMode) => void;
}) {
  const guide = mode === "guide";
  return (
    <button
      type="button"
      onClick={() => onChange(guide ? "explain" : "guide")}
      title={
        guide
          ? "L'assistant donne des indices et te laisse trouver. Clique pour avoir l'explication complète."
          : "L'assistant explique tout. Clique pour être guidé par indices."
      }
      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--border-strong)]"
    >
      {guide ? (
        <Compass aria-hidden="true" className="size-3.5" style={{ color: accentHex }} />
      ) : (
        <BookOpenText aria-hidden="true" className="size-3.5" style={{ color: accentHex }} />
      )}
      {guide ? "Me guider" : "Tout expliquer"}
    </button>
  );
}
