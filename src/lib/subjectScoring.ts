/**
 * Weighted subject scoring.
 *
 * Replaces the previous "first regex that matches wins" classification, which
 * mis-filed any chemistry board mentioning "fonction carbonyle" as maths
 * because the maths rule was tested first and ran over the whole body text.
 *
 * How it works:
 *  1. Multi-word expressions are matched first and removed from the text, so
 *     the ambiguous word they contain ("fonction" in "fonction carbonyle")
 *     can no longer be counted for another subject.
 *  2. Every remaining keyword adds points to its subject. Decisive terms
 *     ("titrage", "dérivée") weigh much more than ambiguous ones
 *     ("fonction", "calcul", "base"), which several subjects share.
 *  3. The title weighs more than the body, because the title states the
 *     topic while the body only passes through the vocabulary.
 *  4. One term can only score a limited number of times, so a word repeated
 *     in a long body cannot carry the whole decision.
 *  5. A subject is returned only if it passes a minimum score AND leads the
 *     runner-up clearly. Otherwise the caller keeps the stored subject, or
 *     leaves the board unfiled rather than showing a wrong subject.
 */

export const GENERIC_SUBJECT = "Général";

/** Title terms count this many times more than body terms. */
const TITLE_WEIGHT = 3;
/** Same term scores at most this many times per field. */
const MAX_OCCURRENCES = 3;
/** Below this score nothing is decided. */
const MIN_SCORE = 3;
/** The winner must lead the runner-up by at least this ratio. */
const MIN_LEAD_RATIO = 1.5;

const STRONG = 3;
const NORMAL = 2;
const WEAK = 0.5;

interface SubjectLexicon {
  subject: string;
  /** Multi-word expressions, matched and consumed before single words. */
  phrases?: Array<[RegExp, number]>;
  terms: Array<[RegExp, number]>;
}

/**
 * Ambiguous terms are deliberately WEAK: "fonction", "calcul", "analyse",
 * "base", "solution" and "réaction" all appear across several subjects.
 */
const LEXICONS: SubjectLexicon[] = [
  {
    subject: "Mathématiques",
    terms: [
      [/d[ée]riv[ée]e?s?\b/g, STRONG],
      [/primitives?\b/g, STRONG],
      [/int[ée]grale?s?\b/g, STRONG],
      [/logarithmes?\b|exponentielles?\b/g, STRONG],
      [/th[ée]or[èe]me\s+de\s+(pythagore|thal[èe]s)/g, STRONG],
      [/trigonom[ée]tri\w*/g, STRONG],
      [/alg[èe]bre\b|polyn[ôo]mes?\b|matrices?\b/g, STRONG],
      [/r[ée]currence\b|suites?\s+num[ée]riques?\b/g, STRONG],
      [/probabilit[ée]s?\b|[ée]cart[- ]type\b/g, NORMAL],
      [/g[ée]om[ée]tri\w*|vecteurs?\b|triangles?\b/g, NORMAL],
      [/sinus\b|cosinus\b|tangente\b/g, NORMAL],
      [/[ée]quations?\b|in[ée]quations?\b/g, WEAK],
      [/fonctions?\b|calculs?\b|analyse\b|statistiques?\b/g, WEAK],
    ],
  },
  {
    subject: "Chimie",
    phrases: [
      [/fonctions?\s+(carbonyle|alcool|ac\w*|amine|ester|ether|[ée]ther)/g, STRONG],
      [/groupes?\s+fonctionnels?/g, STRONG],
      [/[ée]quations?\s+(de\s+r[ée]action|bilan|chimiques?)/g, STRONG],
      [/solutions?\s+aqueuses?/g, STRONG],
      [/couples?\s+acide[- ]bases?/g, STRONG],
      [/r[ée]actions?\s+(chimiques?|acido[- ]basiques?|d['’]oxydor[ée]duction)/g, STRONG],
      [/calculs?\s+de\s+(concentration|quantit[ée]\s+de\s+mati[èe]re|ph)/g, NORMAL],
    ],
    terms: [
      [/titrages?\b|[ée]quivalence\b/g, STRONG],
      [/smiles\b|mol[ée]cul\w*/g, STRONG],
      [/acido[- ]basiques?\b|oxydor[ée]duction\b/g, STRONG],
      [/semi[- ]d[ée]velopp[ée]es?\b|topologiques?\b/g, STRONG],
      [/alcanes?\b|alc[èe]nes?\b|alcools?\b|esters?\b|ald[ée]hydes?\b|c[ée]tones?\b/g, STRONG],
      [/chimie\b|chimiques?\b/g, STRONG],
      [/st[oœ]chiom[ée]tri\w*|enthalpi\w*|mol[ée]cul\w*/g, STRONG],
      [/atomes?\b|ions?\b|liaisons?\s+covalentes?\b/g, NORMAL],
      [/concentrations?\b|\bph\b|moles?\b/g, NORMAL],
      [/acides?\b|bases?\b|solutions?\b|r[ée]actions?\b/g, WEAK],
    ],
  },
  {
    subject: "Physique",
    phrases: [
      [/lois?\s+de\s+newton/g, STRONG],
      [/circuits?\s+[ée]lectriques?/g, STRONG],
      [/chute\s+libre|mouvements?\s+rectilignes?/g, STRONG],
    ],
    terms: [
      [/physiques?\b|m[ée]caniqu\w*|cin[ée]matiqu\w*/g, STRONG],
      [/optiqu\w*|lentilles?\b|r[ée]fraction\b/g, STRONG],
      [/[ée]lectriqu\w*|tensions?\b|intensit[ée]s?\b|r[ée]sistances?\b/g, STRONG],
      [/thermodynamiqu\w*|quantiqu\w*|radioactivit[ée]\b/g, STRONG],
      [/ondes?\b|fr[ée]quences?\b|longueurs?\s+d['’]onde\b/g, NORMAL],
      [/forces?\b|vitesses?\b|acc[ée]l[ée]rations?\b|[ée]nergies?\b/g, NORMAL],
    ],
  },
  {
    subject: "SVT",
    terms: [
      [/\bsvt\b|biologi\w*|g[ée]ologi\w*/g, STRONG],
      [/\badn\b|\barn\b|g[ée]n[ée]tiqu\w*|mitose\b|m[ée]iose\b/g, STRONG],
      [/cellules?\b|immunit\w*|neurones?\b|enzymes?\b/g, NORMAL],
      [/[ée]cosyst[èe]mes?\b|photosynth[èe]se\b/g, NORMAL],
    ],
  },
  {
    subject: "Philosophie",
    terms: [
      [/philosophi\w*/g, STRONG],
      [/kant\b|platon\b|aristote\b|descartes\b|nietzsche\b|spinoza\b/g, STRONG],
      [/conscience\b|libert[ée]\b|morale\b|v[ée]rit[ée]\b|autrui\b/g, NORMAL],
    ],
  },
  {
    subject: "Histoire-Géographie",
    phrases: [[/histoire[- ]g[ée]o\w*/g, STRONG]],
    terms: [
      [/histoire\b|historiqu\w*/g, NORMAL],
      [/g[ée]ographi\w*|mondialisation\b|territoires?\b|climats?\b/g, NORMAL],
      [/guerres?\b|r[ée]volutions?\b|empires?\b|si[èe]cles?\b/g, NORMAL],
    ],
  },
  {
    subject: "Français",
    phrases: [[/commentaires?\s+compos[ée]s?/g, STRONG]],
    terms: [
      [/litt[ée]rat\w*|po[ée]sie\b|th[éeèe][âa]tre\b|romans?\b/g, STRONG],
      [/moli[èe]re\b|hugo\b|baudelaire\b|rimbaud\b|zola\b/g, STRONG],
      [/fran[çc]ais\b|dissertations?\b|figures?\s+de\s+style\b/g, NORMAL],
    ],
  },
  {
    subject: "Anglais",
    terms: [
      [/anglais\b|english\b/g, STRONG],
      [/shakespeare\b|vocabulaire\s+anglais\b/g, NORMAL],
    ],
  },
  {
    subject: "NSI",
    terms: [
      [/\bnsi\b|algorithm\w*|programmation\b/g, STRONG],
      [/python\b|javascript\b|\bsql\b|r[ée]cursivit[ée]\b/g, STRONG],
      [/variables?\b|boucles?\b|tableaux\s+de\s+donn[ée]es\b/g, WEAK],
    ],
  },
  {
    subject: "SES",
    terms: [
      [/\bses\b|[ée]conomi\w*|sociologi\w*/g, STRONG],
      [/march[ée]s?\b|ch[ôo]mage\b|inflation\b|croissance\b/g, NORMAL],
    ],
  },
];

/** Subjects this module can decide on, for callers that normalise a stored value. */
export const SCORABLE_SUBJECTS = LEXICONS.map((l) => l.subject);

function normalise(raw: string): string {
  return ` ${(raw || "").toLowerCase().replace(/\s+/g, " ")} `;
}

function countMatches(haystack: string, pattern: RegExp): number {
  pattern.lastIndex = 0;
  const found = haystack.match(pattern);
  return found ? Math.min(found.length, MAX_OCCURRENCES) : 0;
}

/**
 * Removes every phrase of every lexicon from the text, returning the cleaned
 * text plus the points each phrase earned. Phrases are consumed so that the
 * ambiguous words inside them stop feeding a competing subject.
 */
function consumePhrases(text: string): {
  rest: string;
  points: Map<string, number>;
} {
  const points = new Map<string, number>();
  let rest = text;
  for (const lexicon of LEXICONS) {
    for (const [pattern, weight] of lexicon.phrases ?? []) {
      const hits = countMatches(rest, pattern);
      if (hits > 0) {
        points.set(
          lexicon.subject,
          (points.get(lexicon.subject) ?? 0) + hits * weight
        );
        pattern.lastIndex = 0;
        rest = rest.replace(pattern, " ");
      }
    }
  }
  return { rest, points };
}

function scoreField(text: string, multiplier: number): Map<string, number> {
  const scores = new Map<string, number>();
  if (!text.trim()) return scores;

  const { rest, points } = consumePhrases(normalise(text));
  for (const [subject, value] of points) {
    scores.set(subject, (scores.get(subject) ?? 0) + value * multiplier);
  }

  for (const lexicon of LEXICONS) {
    let subjectScore = 0;
    for (const [pattern, weight] of lexicon.terms) {
      subjectScore += countMatches(rest, pattern) * weight;
    }
    if (subjectScore > 0) {
      scores.set(
        lexicon.subject,
        (scores.get(lexicon.subject) ?? 0) + subjectScore * multiplier
      );
    }
  }
  return scores;
}

export interface SubjectScore {
  subject: string;
  score: number;
}

/** Ranked subjects, best first. Exposed so the result can be inspected or logged. */
export function rankSubjects(title: string, body = ""): SubjectScore[] {
  const totals = new Map<string, number>();
  for (const [subject, value] of scoreField(title, TITLE_WEIGHT)) {
    totals.set(subject, (totals.get(subject) ?? 0) + value);
  }
  for (const [subject, value] of scoreField(body, 1)) {
    totals.set(subject, (totals.get(subject) ?? 0) + value);
  }
  return [...totals]
    .map(([subject, score]) => ({ subject, score: Math.round(score * 100) / 100 }))
    .sort((a, b) => b.score - a.score);
}

/**
 * The decided subject, or null when the text is too thin or too ambiguous.
 * Callers treat null as "keep what is stored / leave unfiled".
 */
export function decideSubject(title: string, body = ""): string | null {
  const ranked = rankSubjects(title, body);
  const best = ranked[0];
  if (!best || best.score < MIN_SCORE) return null;
  const runnerUp = ranked[1];
  if (runnerUp && best.score < runnerUp.score * MIN_LEAD_RATIO) return null;
  return best.subject;
}
