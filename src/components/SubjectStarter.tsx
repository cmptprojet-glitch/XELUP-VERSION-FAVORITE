import { useState } from "react";
import { Check } from "lucide-react";

export interface StarterSubject {
  name: string;
  group: string;
  hex: string;
}

const LYCEE: StarterSubject[] = [
  { name: "Mathématiques", group: "Sciences", hex: "#38bdf8" },
  { name: "Physique-Chimie", group: "Sciences", hex: "#fb923c" },
  { name: "SVT", group: "Sciences", hex: "#34d399" },
  { name: "NSI", group: "Informatique & Numérique", hex: "#22d3ee" },
  { name: "Français", group: "Lettres & Humanités", hex: "#f43f5e" },
  { name: "Philosophie", group: "Lettres & Humanités", hex: "#f59e0b" },
  { name: "Anglais", group: "Langues & Cultures", hex: "#a78bfa" },
  { name: "Espagnol", group: "Langues & Cultures", hex: "#ec4899" },
  { name: "Histoire-Géographie", group: "Lettres & Humanités", hex: "#84cc16" },
  { name: "SES", group: "Économie & Gestion", hex: "#6366f1" },
  { name: "HGGSP", group: "Lettres & Humanités", hex: "#eab308" },
];
const SUPERIEUR: StarterSubject[] = [
  { name: "Analyse", group: "Sciences", hex: "#38bdf8" },
  { name: "Algèbre", group: "Sciences", hex: "#6366f1" },
  { name: "Statistiques", group: "Sciences", hex: "#22d3ee" },
  { name: "Informatique", group: "Informatique & Numérique", hex: "#34d399" },
  { name: "Physique", group: "Sciences", hex: "#fb923c" },
  { name: "Biologie", group: "Sciences", hex: "#84cc16" },
  { name: "Droit", group: "Droit & Sciences Po", hex: "#f59e0b" },
  { name: "Économie", group: "Économie & Gestion", hex: "#eab308" },
  { name: "Gestion", group: "Économie & Gestion", hex: "#ec4899" },
  { name: "Psychologie", group: "Santé & Médecine", hex: "#a78bfa" },
  { name: "Anglais", group: "Langues & Cultures", hex: "#f43f5e" },
];

/** Première visite : on choisit ses matières en une fois au lieu de tomber sur une page vide. */
export function SubjectStarter({
  buttonBg,
  buttonText,
  onCreate,
}: {
  buttonBg: string;
  buttonText: string;
  onCreate: (subjects: StarterSubject[]) => void;
}) {
  const [level, setLevel] = useState<"lycee" | "superieur">("lycee");
  const [picked, setPicked] = useState<StarterSubject[]>([]);
  const toggle = (subject: StarterSubject) =>
    setPicked((prev) => (prev.includes(subject) ? prev.filter((s) => s !== subject) : [...prev, subject]));

  return (
    <section className="xelup-in mx-auto max-w-2xl py-8 sm:py-14">
      <h2 className="text-xl font-semibold tracking-tight text-[var(--foreground)]">Quelles matières suis-tu ?</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--foreground-muted)]">
        Chaque matière devient un dossier pour tes chapitres, tes cours et tes exercices. Tu pourras en changer plus tard.
      </p>
      <div role="group" aria-label="Niveau" className="mt-6 inline-flex rounded-xl border border-[var(--border-subtle)] p-1">
        {(["lycee", "superieur"] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={level === id}
            onClick={() => {
              setLevel(id);
              setPicked([]);
            }}
            className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              level === id
                ? "bg-[var(--surface-elevated)] text-[var(--foreground)]"
                : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
            }`}
          >
            {id === "lycee" ? "Lycée" : "Études supérieures"}
          </button>
        ))}
      </div>
      <ul className="mt-5 flex flex-wrap gap-2.5">
        {(level === "lycee" ? LYCEE : SUPERIEUR).map((subject) => {
          const on = picked.includes(subject);
          return (
            <li key={subject.name}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(subject)}
                style={on ? { borderColor: subject.hex, backgroundColor: `${subject.hex}1f` } : undefined}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 text-sm font-medium text-[var(--foreground)] transition-colors hover:border-[var(--border-strong)]"
              >
                {on ? (
                  <Check aria-hidden="true" className="size-4" style={{ color: subject.hex }} />
                ) : (
                  <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: subject.hex }} />
                )}
                {subject.name}
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        disabled={!picked.length}
        onClick={() => onCreate(picked)}
        style={{ backgroundColor: buttonBg, color: buttonText }}
        className="mt-7 min-h-11 cursor-pointer rounded-xl px-5 text-sm font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
      >
        {picked.length > 1 ? `Créer mes ${picked.length} matières` : "Créer mes matières"}
      </button>
    </section>
  );
}
