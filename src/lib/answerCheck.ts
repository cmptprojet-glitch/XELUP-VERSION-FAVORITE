import {
  addDependencies,
  cosDependencies,
  create,
  divideDependencies,
  eDependencies,
  expDependencies,
  logDependencies,
  multiplyDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  sinDependencies,
  sqrtDependencies,
  subtractDependencies,
  tanDependencies,
  unaryMinusDependencies,
} from "mathjs";

/** Correction d'une réponse libre, sans IA.
 *  « unsure » : la réponse ressemble à celle attendue, c'est à l'élève de trancher. */
export type Verdict = "right" | "wrong" | "unsure";

// Seulement les opérations utiles : mathjs complet pèse dix fois plus.
const math = create({
  addDependencies,
  cosDependencies,
  divideDependencies,
  eDependencies,
  expDependencies,
  logDependencies,
  multiplyDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  sinDependencies,
  sqrtDependencies,
  subtractDependencies,
  tanDependencies,
  unaryMinusDependencies,
});

const SUPERSCRIPTS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[$`*«»"'’.,;:!?()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Écrit une formule française ou LaTeX simple dans la forme lue par mathjs. */
function toFormula(text: string): string {
  return text
    .replace(/[$`\s\u202f\u00a0]/g, "")
    .replace(/\\left|\\right|\\,|\\;|\\displaystyle/g, "")
    .replace(/\\sqrt\{([^{}]*)\}/g, "sqrt($1)")
    .replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, "(($1)/($2))")
    .replace(/√\(?([\w.]+)\)?/g, "sqrt($1)")
    .replace(/\\(cdot|times)|[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–]/g, "-")
    .replace(/\\pi|π/g, "pi")
    .replace(/\\(ln|log|exp|cos|sin|tan)/g, "$1")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (s) => `^${[...s].map((c) => SUPERSCRIPTS.indexOf(c)).join("")}`)
    .replace(/\^\{([^{}]*)\}/g, "^($1)")
    .replace(/\bln\(/g, "log(")
    .replace(/^[a-zA-Z](\([a-z]\)|'\([a-z]\))?=/, "");
}

const SYMBOLS = ["x", "y", "t", "n", "a", "b", "c", "k"];

/** Valeurs d'une formule en quelques points, ou null si ce n'est pas une formule. */
function sample(text: string): number[] | null {
  const formula = toFormula(text);
  if (!formula || formula.length > 120 || !/^[\w+\-*/^().]+$/.test(formula)) return null;
  // Un mot seul (« photosynthèse ») n'est pas une formule.
  if (/[a-z]{2,}/i.test(formula.replace(/sqrt|log|exp|cos|sin|tan|pi/g, ""))) return null;
  try {
    const node = math.parse(formula);
    return [0.7, 1.9, 3.3].map((base) => {
      const scope = Object.fromEntries(SYMBOLS.map((name, i) => [name, base + i * 0.37]));
      const value: unknown = node.evaluate(scope);
      if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("non numérique");
      return value;
    });
  } catch {
    return null;
  }
}

const decimals = (text: string) => /^-?\d+[.,](\d+)$/.exec(text.trim())?.[1].length ?? 0;

export function checkAnswer(given: string, expected: string): Verdict {
  const a = plain(given);
  const b = plain(expected);
  if (!a || !b) return "wrong";
  const left = sample(given);
  const right = sample(expected);
  if (left && right) {
    const same = left.every((v, i) => Math.abs(v - right[i]) <= 1e-9 * Math.max(1, Math.abs(right[i])));
    if (same) return "right";
    // Même valeur, mais arrondie autrement : à l'élève de voir si l'arrondi est permis.
    const digits = Math.min(decimals(given), decimals(expected)) || Math.max(decimals(given), decimals(expected));
    const close = digits > 0 && left.every((v, i) => Math.abs(v - right[i]) <= 0.51 * 10 ** -digits);
    return close ? "unsure" : "wrong";
  }
  if (a === b) return "right";
  const words = (s: string) => new Set(s.split(" ").filter((w) => w.length > 3 || /\d/.test(w)));
  const wanted = words(b);
  const found = words(a);
  if (!wanted.size) return "wrong";
  // « ne … pas » change tout : on ne valide jamais une phrase de sens opposé.
  const negative = (s: string) => /\b(ne|n|non|pas|jamais|aucun|aucune|sans)\b/.test(s);
  const shared = [...wanted].filter((w) => found.has(w)).length / wanted.size;
  return shared >= 0.5 && negative(a) === negative(b) ? "unsure" : "wrong";
}
