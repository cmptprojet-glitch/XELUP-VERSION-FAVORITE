import { SHOW_EXAMPLES } from "../lib/examples.ts";
import {
  autoAnnotateQuizDeck,
  autoAnnotateRevisionSheet,
} from "../lib/autoAnnotate";

export type LearningExerciseType =
  | "qa"
  | "qcm"
  | "true_false"
  | "cloze"
  | "ordering"
  | "matching"
  | "code_formula"
  | "advanced_study";

export const ALL_LEARNING_EXERCISE_TYPES: LearningExerciseType[] = [
  "qa",
  "qcm",
  "true_false",
  "cloze",
  "ordering",
  "matching",
  "code_formula",
  "advanced_study",
];

export const LEARNING_EXERCISE_LABELS: Record<LearningExerciseType, string> = {
  qa: "Question / Réponse",
  qcm: "QCM",
  true_false: "Vrai / Faux",
  cloze: "Texte à trous",
  ordering: "Ordonnancement",
  matching: "Appariement",
  code_formula: "Code / Formule",
  advanced_study: "Analyse & Pièges",
};

export const LEARNING_EXERCISE_DESCRIPTIONS: Record<
  LearningExerciseType,
  string
> = {
  qa: "Réponse ouverte courte et explication",
  qcm: "4 choix avec une bonne réponse",
  true_false: "Affirmation à juger et justifier",
  cloze: "Compléter les termes clés entre {{...}}",
  ordering: "Remettre les étapes dans le bon ordre",
  matching: "Associer notions, formules ou auteurs",
  code_formula: "Formule ou extrait à analyser",
  advanced_study: "Cas d'examen avec indice et piège",
};

export function normalizeExerciseType(raw?: string): LearningExerciseType {
  switch (raw) {
    case "qcm":
    case "true_false":
    case "cloze":
    case "ordering":
    case "matching":
    case "code_formula":
    case "advanced_study":
    case "qa":
      return raw;
    case "short":
    default:
      return "qa";
  }
}

export interface RevisionSheetSection {
  id: string;
  heading: string;
  content: string;
}

export interface RevisionSheetRecallCue {
  question: string;
  answer: string;
}

export interface RevisionSheet {
  id: string;
  title: string;
  subject: string;
  chapter?: string;
  level?: string;
  academicTier?: "lycee" | "prepa" | "licence" | "grandes_ecoles";
  summary: string;
  schemaNote?: string;
  feynmanPrompt?: string;
  recallCues?: RevisionSheetRecallCue[];
  keyFormulas: string[];
  sections: RevisionSheetSection[];
  traps: string[];
  createdAt: number;
  updatedAt: number;
  isAiGenerated?: boolean;
}

export interface QuizQuestionItem {
  id: string;
  type: LearningExerciseType | "short";
  prompt: string;
  options?: string[];
  correctAnswer: string;
  correctIndex?: number;
  isTrue?: boolean;
  orderItems?: string[];
  pairs?: Array<{ left: string; right: string }>;
  codeOrFormula?: string;
  codeLanguage?: string;
  hint?: string;
  trap?: string;
  errorCategory?: string;
  methodNote?: string;
  explanation: string;
}

export interface QuizDeck {
  id: string;
  title: string;
  subject: string;
  chapter?: string;
  difficulty: "Fondamental" | "Intermédiaire" | "Avancé";
  durationMinutes: number;
  questions: QuizQuestionItem[];
  bestScorePercent?: number;
  attemptsCount: number;
  createdAt: number;
  updatedAt: number;
  isAiGenerated?: boolean;
}

export const REVISION_SHEETS_STORAGE_KEY = "atelier_noir_revision_sheets_v1";
export const QUIZZES_STORAGE_KEY = "atelier_noir_quizzes_v1";

const STRUCTURED_LEARNING_SEED_FLAG = "xelup_structured_learning_seed_v5";

export const DEFAULT_REVISION_SHEETS: RevisionSheet[] = [
  {
    id: "sheet-maths-suites",
    title: "Suites numériques & Raisonnement par récurrence",
    subject: "Mathématiques",
    chapter: "Chapitre 1 · Suites numériques et récurrence",
    level: "Terminale",
    summary:
      "Synthèse structurée : démontrer une propriété sur ℕ par récurrence, étudier la monotonie, transformer une suite arithmético-géométrique et conclure par convergence monotone ou encadrement.",
    keyFormulas: [
      "u_{n+1} = a u_n + b \\;(a \\neq 1) \\implies v_n = u_n - \\ell \\text{ géométrique de raison } a, \\quad \\ell = \\frac{b}{1-a}",
      "S_n = \\sum_{k=0}^{n} q^k = \\frac{1 - q^{n+1}}{1 - q} \\quad (q \\neq 1)",
      "\\forall n \\ge n_0,\\; v_n \\le u_n \\le w_n \\text{ et } \\lim v_n = \\lim w_n = \\ell \\implies \\lim u_n = \\ell",
    ],
    sections: [
      {
        id: "sec-m1-cue",
        heading: "1. Indices & Questions de rappel",
        content:
          "- **Quelles sont les 3 phases d'une récurrence ?** Initialisation au rang $n_0$, Hérédité à partir d'un entier $k$ fixé, et Conclusion sur tout $n \\ge n_0$.\n- **Comment étudier le sens de variation d'une suite ?** Signe de $u_{n+1} - u_n$ (universel), quotient $\\frac{u_{n+1}}{u_n}$ comparé à $1$ (si $u_n > 0$), ou monotonie de $f$ si $u_n = f(n)$.\n- **Quand une suite monotone converge-t-elle ?** Croissante et majorée $\\Rightarrow$ converge ; décroissante et minorée $\\Rightarrow$ converge.\n- **Comment linéariser $u_{n+1} = au_n + b$ ?** Résoudre le point fixe $\\ell = a\\ell + b$, puis poser $v_n = u_n - \\ell$.",
      },
      {
        id: "sec-m1-notes",
        heading: "2. Notes structurées & Démonstration détaillée",
        content:
          "### Raisonnement par récurrence\nPour prouver une proposition $P(n)$ dépendant d'un entier $n \\ge n_0$ :\n1. **Initialisation** : vérifier explicitement $P(n_0)$ par le calcul.\n2. **Hérédité** : *Soit $k \\ge n_0$ un entier fixé tel que $P(k)$ soit vraie* (hypothèse de récurrence). En déduire rigoureusement $P(k+1)$ à l'aide de la relation de récurrence ou d'une propriété algébrique.\n3. **Conclusion** : *Par principe de récurrence, $P(n)$ est vraie pour tout entier $n \\ge n_0$.*\n\n### Théorèmes de convergence et suites usuelles\n- **Convergence monotone** : Si $(u_n)$ est croissante et majorée par $M$, alors elle converge vers une limite finie $\\ell \\le M$ (mais $\\ell$ n'est pas forcément égale à $M$).\n- **Relation $u_{n+1} = f(u_n)$** : Si $(u_n)$ converge vers $\\ell$ et $f$ est **continue** sur l'intervalle stable, alors $\\ell$ vérifie l'équation du point fixe $f(\\ell) = \\ell$.\n- **Suite géométrique $u_n = u_0 q^n$** : converge vers $0$ si $|q| < 1$, constante si $q = 1$, diverge vers $+\\infty$ si $q > 1$ (pour $u_0 > 0$), oscille sans limite si $q \\le -1$.",
      },
      {
        id: "sec-m1-synth",
        heading: "3. Synthèse essentielle",
        content:
          "Une suite récurrente $u_{n+1} = f(u_n)$ s'analyse presque toujours en trois temps : encadrer/borner $(u_n)$ par récurrence, montrer sa monotonie (via $u_{n+1}-u_n$ ou la croissance de $f$), puis conclure par le théorème de convergence monotone et résoudre $f(\\ell) = \\ell$.",
      },
    ],
    traps: [
      "Ne jamais écrire « Supposons P(n) vraie pour tout n » dans l'hérédité : toujours fixer un entier k quelconque.",
      "Un majorant M assure une limite l <= M, jamais automatiquement l = M.",
      "Pour comparer u(n+1)/u(n) à 1, vérifier impérativement que tous les termes un sont strictement positifs.",
    ],
    createdAt: Date.now() - 86400000 * 4,
    updatedAt: Date.now() - 86400000,
  },
  {
    id: "sheet-maths-derivees",
    title: "Dérivation, Convexité & Limites de fonctions",
    subject: "Mathématiques",
    chapter: "Chapitre 2 · Dérivées, convexité et limites",
    level: "Terminale",
    summary:
      "Synthèse structurée : dérivation des fonctions composées, lien entre dérivée seconde et convexité, tangentes et levée des formes indéterminées.",
    keyFormulas: [
      "(v \\circ u)'(x) = u'(x) \\cdot v'(u(x)) \\qquad (e^{u})' = u' e^{u} \\qquad (\\ln u)' = \\frac{u'}{u}",
      "\\text{Tangente en } a : y = f'(a)(x - a) + f(a)",
      "f \\text{ convexe sur } I \\iff f''(x) \\ge 0 \\text{ sur } I \\iff \\mathcal{C}_f \\text{ au-dessus de ses tangentes}",
    ],
    sections: [
      {
        id: "sec-m2-cue",
        heading: "1. Indices & Questions de rappel",
        content:
          "- **Comment caractériser une fonction convexe deux fois dérivable ?** $f'$ est croissante sur $I$, c'est-à-dire $f''(x) \\ge 0$.\n- **Qu'est-ce qu'un point d'inflexion ?** Un point où la courbe traverse sa tangente, c'est-à-dire où $f''$ s'annule **en changeant de signe**.\n- **Quelles sont les 4 formes indéterminées ?** $\\infty - \\infty$, $0 \\times \\infty$, $\\frac{0}{0}$ et $\\frac{\\infty}{\\infty}$.\n- **Quel est le réflexe de croissance comparée ?** En $+\\infty$, l'exponentielle $e^x$ l'emporte toujours sur $x^n$, qui l'emporte sur $\\ln(x)$.",
      },
      {
        id: "sec-m2-notes",
        heading: "2. Notes structurées & Démonstration détaillée",
        content:
          "### Dérivation des composées & applications\n- **Puissance** : $(u^n)' = n u' u^{n-1}$ et $(\\sqrt{u})' = \\frac{u'}{2\\sqrt{u}}$ (pour $u > 0$).\n- **Exponentielle & Logarithme** : $(e^u)' = u' e^u$ et $(\\ln u)' = \\frac{u'}{u}$ (pour $u > 0$).\n- **Méthode tangente horizontale** : résoudre $f'(x) = 0$ pour localiser les extrema locaux.\n\n### Convexité & inégalités classiques\n- Si $f$ est convexe sur $I$, alors pour tout $x, a \\in I$, $f(x) \\ge f'(a)(x-a) + f(a)$. Par exemple, $e^x \\ge x + 1$ sur $\\mathbb{R}$ car $\\exp'' > 0$.\n- Inversement, si $f$ est concave ($f'' \\le 0$), la courbe est **sous** ses tangentes (ex. : $\\ln(x) \\le x - 1$ pour $x > 0$).\n\n### Levée d'indétermination & asymptotes\n- Factoriser par le terme prépondérant en $\\pm\\infty$, multiplier par l'expression conjuguée avec $\\sqrt{\\cdot}$, ou utiliser le taux d'accroissement en un point fini.",
      },
      {
        id: "sec-m2-synth",
        heading: "3. Synthèse essentielle",
        content:
          "L'étude complète d'une fonction suit l'enchaînement : domaine $\\rightarrow$ limites et asymptotes $\\rightarrow$ dérivée $f'$ et variations $\\rightarrow$ dérivée seconde $f''$, convexité et points d'inflexion.",
      },
    ],
    traps: [
      "f''(a) = 0 ne suffit pas pour avoir un point d'inflexion : f'' doit impérativement changer de signe en a.",
      "Avant de dériver ln(u), toujours vérifier le signe strict u(x) > 0 sur l'intervalle.",
    ],
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: "sheet-pc-titrage",
    title: "Titrage acido-basique & Équilibres chimiques",
    subject: "Physique-Chimie",
    chapter: "Chapitre 2 · Titrages et équilibres acido-basiques",
    level: "Terminale",
    summary:
      "Synthèse structurée : loi de Brønsted, relation d'Henderson-Hasselbalch, repérage de l'équivalence (tangentes, dérivée, conductimétrie) et bilan stœchiométrique exact.",
    keyFormulas: [
      "\\text{pH} = \\text{p}K_a + \\log\\left(\\frac{[\\text{A}^-]}{[\\text{AH}]}\\right) \\qquad K_a = \\frac{[\\text{A}^-][\\text{H}_3\\text{O}^+]}{[\\text{AH}]}",
      "\\text{Équivalence : } \\frac{n_{\\text{titré}}}{a} = \\frac{n_{\\text{titrant, eq}}}{b} \\implies C_A V_A = C_B V_{BE}",
      "\\text{Demi-équivalence (acide faible / base forte) : } V = \\frac{V_{BE}}{2} \\implies \\text{pH} = \\text{p}K_a",
    ],
    sections: [
      {
        id: "sec-pc1-cue",
        heading: "1. Indices & Questions de rappel",
        content:
          "- **Quelles qualités doit avoir une réaction support de titrage ?** Elle doit être **rapide**, **totale** ($K > 10^4$) et **unique** (sans réaction parasite).\n- **Que signifie l'équivalence ?** Les réactifs titré et titrant ont été introduits dans les **proportions stœchiométriques** : ils sont tous deux intégralement consommés et le réactif limitant change.\n- **Comment lire le $\\text{p}K_a$ sur une courbe $\\text{pH} = f(V)$ ?** À $V = V_{BE}/2$, l'acide et sa base conjuguée sont à concentrations égales donc $\\text{pH} = \\text{p}K_a$.\n- **Comment choisir un indicateur coloré ?** Sa **zone de virage** doit encadrer le $\\text{pH}_{eq}$.",
      },
      {
        id: "sec-pc1-notes",
        heading: "2. Notes structurées & Méthodes expérimentales",
        content:
          "### Diagramme de prédominance & couples acide/base\n- Selon Brønsted, un acide $\\text{AH}$ cède un proton $\\text{H}^+$, une base $\\text{A}^-$ capte un proton $\\text{H}^+$.\n- Si $\\text{pH} < \\text{p}K_a - 1$, la forme acide $\\text{AH}$ prédomine largement ; si $\\text{pH} > \\text{p}K_a + 1$, la base $\\text{A}^-$ prédomine.\n\n### Trois méthodes de repérage de $V_{BE}$\n1. **Méthode des tangentes parallèles** : tracer deux tangentes de même pente encadrant le saut de pH, leur perpendiculaire commune et la parallèle équidistante dont l'intersection avec la courbe donne $(V_{BE}, \\text{pH}_{eq})$.\n2. **Courbe dérivée $\\frac{\\mathrm{d}\\text{pH}}{\\mathrm{d}V}$** : $V_{BE}$ correspond à l'abscisse de l'extremum (pic) de la dérivée.\n3. **Titrage conductimétrique** : l'évolution linéaire de la conductivité $\\sigma = \\sum \\lambda_i [X_i]$ change de pente à $V_{BE}$ car les ions titulaires sont remplacés par les ions titrants (remplacer $\\text{H}_3\\text{O}^+$ par $\\text{Na}^+$ fait d'abord chuter $\\sigma$ car $\\lambda_{\\text{H}_3\\text{O}^+} \\gg \\lambda_{\\text{Na}^+}$).",
      },
      {
        id: "sec-pc1-synth",
        heading: "3. Synthèse essentielle",
        content:
          "Un titrage détermine une concentration inconnue grâce à une réaction totale et rapide : à $V = V_{BE}$, les quantités initiales sont liées par la stœchiométrie ($n_A/a = n_B/b$), sans oublier l'éventuel facteur de dilution initial.",
      },
    ],
    traps: [
      "Ne jamais oublier le facteur de dilution F = V_fiole / V_pipette si la solution commerciale a été diluée avant titrage.",
      "Attention aux volumes dans la dilution conductimétrique : l'eau ajoutée dans le bécher rend le volume total grand devant V versé afin d'obtenir des droites bien linéaires.",
      "Pour un polyacide ou une réaction non 1:1 (ex. H2SO4 + 2 HO-), ne pas oublier le coefficient stœchiométrique dans la relation d'équivalence.",
    ],
    createdAt: Date.now() - 86400000 * 4,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: "sheet-pc-newton",
    title: "Cinématique & Lois de Newton dans un champ uniforme",
    subject: "Physique-Chimie",
    chapter: "Chapitre 1 · Cinématique et lois de Newton",
    level: "Terminale",
    summary:
      "Synthèse structurée : vecteurs position, vitesse et accélération dans le repère de Cartésien et de Frenet, 2e loi de Newton et équation de trajectoire parabolique.",
    keyFormulas: [
      "\\sum \\vec{F}_{\\text{ext}} = m \\vec{a}_G \\qquad \\vec{a}_G = \\frac{\\mathrm{d}\\vec{v}_G}{\\mathrm{d}t} = \\frac{\\mathrm{d}^2\\overrightarrow{OG}}{\\mathrm{d}t^2}",
      "\\text{Chute libre (sans frottements) : } \\vec{a} = \\vec{g}, \\quad y(x) = -\\frac{g}{2 v_0^2 \\cos^2(\\alpha)} x^2 + \\tan(\\alpha) x + h",
      "\\text{Repère de Frenet (cercle rayon } R) : \\vec{a} = \\frac{\\mathrm{d}v}{\\mathrm{d}t}\\vec{u}_T + \\frac{v^2}{R}\\vec{u}_N",
    ],
    sections: [
      {
        id: "sec-pc2-cue",
        heading: "1. Indices & Questions de rappel",
        content:
          "- **Quels sont les 4 préalables obligatoires en mécanique ?** Préciser le **système**, le **référentiel** (supposé galiléen), le **repère** et réaliser le **bilan des forces**.\n- **Comment passe-t-on de $\\vec{a}(t)$ à $\\vec{v}(t)$ puis $\\overrightarrow{OG}(t)$ ?** Par primitives successives en identifiant les constantes grâce aux **conditions initiales** à $t = 0$.\n- **Comment trouver la portée et la flèche d'un tir ?** La flèche correspond à $v_y(t_S) = 0$ (sommet) et la portée à $y(x_P) = 0$ (impact au sol).",
      },
      {
        id: "sec-pc2-notes",
        heading: "2. Notes structurées & Démonstration de la trajectoire",
        content:
          "### Mouvement parabolique dans $\\vec{g}$ ou $\\vec{E}$ uniforme\nPour un projectile de masse $m$ lancé à $t=0$ depuis $(0, h)$ avec $\\vec{v}_0$ incliné d'un angle $\\alpha$ :\n- Seul le poids $\\vec{P} = m\\vec{g}$ agit $\\implies \\vec{a}(t) = \\vec{g}$ de coordonnées $(0, -g)$.\n- Intégration de la vitesse : $v_x(t) = v_0\\cos\\alpha$ (constante) et $v_y(t) = -gt + v_0\\sin\\alpha$.\n- Équations horaires : $x(t) = (v_0\\cos\\alpha)t$ et $y(t) = -\\frac{1}{2}gt^2 + (v_0\\sin\\alpha)t + h$.\n- En éliminant $t = \\frac{x}{v_0\\cos\\alpha}$, on obtient l'équation cartésienne d'une **parabole**.\n\n### Accélération dans un champ électrique uniforme $\\vec{E}$\nUne particule de charge $q$ subit la force $\\vec{F}_e = q\\vec{E}$ (poids généralement négligeable devant $qE$ pour un électron ou un ion).",
      },
      {
        id: "sec-pc2-synth",
        heading: "3. Synthèse essentielle",
        content:
          "En dynamique newtonienne, les forces déterminent l'accélération ($\\sum \\vec{F} = m\\vec{a}$), puis les intégrations successives fixées par les conditions initiales livrent la vitesse, les équations horaires et la trajectoire.",
      },
    ],
    traps: [
      "Ne pas oublier de projeter correctement les signes selon l'orientation choisie des axes Ox et Oy.",
      "Pour une particule chargée négativement (q < 0), la force qE est de sens opposé au champ électrique E.",
    ],
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: "sheet-philo-dialectique",
    title: "Méthode de la dissertation & Problématisation",
    subject: "Philosophie",
    chapter: "Chapitre 1 · Méthodologie des épreuves",
    level: "Terminale",
    summary:
      "Synthèse structurée : transformer un sujet en paradoxe fécond, structurer 3 axes dialectiques progressifs et mobiliser les repères conceptuels avec précision.",
    keyFormulas: [
      "Thèse I (évidence fondée / sens commun) → Antithèse II (objection / limite radicale) → Synthèse III (dépassement / condition de possibilité)",
      "Introduction = Amorce + Définition des termes + Paradoxe/Problématique + Annonce des 3 axes",
    ],
    sections: [
      {
        id: "sec-ph1-cue",
        heading: "1. Indices & Questions de rappel",
        content:
          "- **Qu'est-ce qu'une problématique ?** La mise en tension logique de deux réponses opposées mais chacune apparemment légitimes au sujet.\n- **Pourquoi la 3e partie n'est-elle pas un compromis mou ?** Elle ne dit jamais « oui et non », elle change de niveau d'analyse pour résoudre la contradiction entre I et II.\n- **Quels sont les repères les plus utiles ?** En fait / en droit ; absolu / relatif ; cause / fin ; légal / légitime ; expliquer / comprendre.",
      },
      {
        id: "sec-ph1-notes",
        heading: "2. Notes structurées & Architecture de copie",
        content:
          "### L'introduction en 4 temps rigoureux\n1. **Amorce** courte et ancrée dans une expérience humaine ou historique précise (bannir *« De tout temps les hommes… »*).\n2. **Analyse conceptuelle** : définir chaque terme du sujet, dégager ses sens multiples et poser une première réponse intuitive (thèse 1), puis la contredire par une objection forte (thèse 2).\n3. **Problématique** : formuler la question-problème issue de cette contradiction.\n4. **Annonce du plan** sans lourdeur mécanique.\n\n### Rédaction d'un paragraphe argumenté (Méthode A-E-E)\n- **Argument** : une idée unique annoncée clairement en ouverture.\n- **Explication conceptuelle** : montrer *pourquoi* cette idée tient logiquement en mobilisant un auteur ou un repère.\n- **Exemple analysé** : illustrer et relier au problème du sujet (ne jamais juxtaposer des citations sans les commenter).",
      },
      {
        id: "sec-ph1-synth",
        heading: "3. Synthèse essentielle",
        content:
          "Une bonne dissertation n'est ni un cours récité ni un catalogue d'auteurs : c'est une enquête progressive qui part d'une évidence, la met en crise et construit une réponse nuancée en clarifiant les concepts.",
      },
    ],
    traps: [
      "Éviter le simple catalogue de citations plaquées sans lien avec la question posée.",
      "Ne jamais répondre par « oui dans un certain sens, non dans un autre » : la 3e partie doit véritablement dépasser le dilemme.",
    ],
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 3,
  },
  {
    id: "sheet-philo-conscience",
    title: "La Conscience, l'Inconscient & le Sujet",
    subject: "Philosophie",
    chapter: "Chapitre 2 · La conscience, l'inconscient et le sujet",
    level: "Terminale",
    summary:
      "Synthèse structurée : du cogito cartésien à l'intentionnalité phénoménologique, critique freudienne de la maîtrise du Moi et liberté/responsabilité chez Sartre.",
    keyFormulas: [
      "Descartes : Cogito (« Je pense, donc je suis ») — transparence réflexive du sujet à lui-même",
      "Husserl / Sartre : « Toute conscience est conscience de quelque chose » (intentionnalité + néantisation)",
      "Freud (2e topique) : Ça (pulsions) ↔ Moi (principe de réalité) ↔ Surmoi (interdits moraux)",
    ],
    sections: [
      {
        id: "sec-ph2-cue",
        heading: "1. Indices & Questions de rappel",
        content:
          "- **Comment Descartes fonde-t-il la certitude du sujet ?** Par le doute méthodique : même si je doute de tout, je ne peux douter que je suis en train de douter.\n- **Quelle est la critique majeure de Nietzsche et Freud ?** La conscience n'est qu'une surface : « le Moi n'est pas maître dans sa propre maison ».\n- **Comment Sartre répond-il à l'hypothèse de l'inconscient ?** Par la notion de **mauvaise foi** : l'homme se ment à lui-même pour fuir l'angoisse de sa liberté absolue.",
      },
      {
        id: "sec-ph2-notes",
        heading: "2. Notes structurées & Repères d'auteurs",
        content:
          "### 1. Conscience immédiate vs conscience réflexive\n- **Conscience immédiate** : attention présente à un objet ou à une sensation.\n- **Conscience réflexive** : retour du sujet sur ses propres pensées et actes, fondement de l'identité personnelle (Locke) et de la responsabilité morale (Kant : *« ce qui élève infiniment l'homme au-dessus de toutes les créatures »*).\n\n### 2. L'hypothèse scientifique de l'inconscient (Freud)\n- Pour rendre compte de symptômes névrotiques, rêves et actes manqués, Freud postule un **inconscient psychique dynamique** gouverné par le refoulement.\n- **Objection épistémologique (Popper / Alain)** : l'inconscient est difficilement falsifiable et risque de déresponsabiliser le sujet s'il sert d'excuse.",
      },
      {
        id: "sec-ph2-synth",
        heading: "3. Synthèse essentielle",
        content:
          "Le sujet n'est ni un empire transparent (Descartes absolu) ni une marionnette totalement déterminée par ses pulsions : la conscience est une tâche critique de lucidité et d'émancipation par laquelle l'individu assume ses actes.",
      },
    ],
    traps: [
      "Ne pas confondre l'inconscient psychique (refoulement dynamique chez Freud) avec le simple non-conscient ou l'automatisme biologique.",
      "Chez Sartre, « l'existence précède l'essence » n'autorise pas n'importe quel caprice : chaque choix engage l'image de l'humanité entière.",
    ],
    createdAt: Date.now() - 86400000 * 4,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: "sheet-svt-proteines",
    title: "Expression génétique : Transcription & Traduction",
    subject: "SVT & Biologie",
    chapter: "Chapitre 1 · Expression du patrimoine génétique",
    level: "Terminale",
    summary:
      "Synthèse structurée : de la séquence nucléotidique d'ADN à la chaîne polypeptidique fonctionnelle via ARN polymérase, épissage alternatif et lecture ribosomique.",
    keyFormulas: [
      "\\text{ADN (noyau)} \\xrightarrow{\\text{ARN polymérase}} \\text{ARN pré-m} \\xrightarrow{\\text{Épissage}} \\text{ARNm} \\xrightarrow{\\text{Ribosome (cytoplasme)}} \\text{Polypeptide}",
      "\\text{Complémentarité transcription : } A \\leftrightarrow U, \\quad T \\leftrightarrow A, \\quad C \\leftrightarrow G, \\quad G \\leftrightarrow C",
    ],
    sections: [
      {
        id: "sec-svt1-cue",
        heading: "1. Indices & Questions de rappel",
        content:
          "- **Où ont lieu transcription et traduction chez les eucaryotes ?** Transcription et maturation dans le **noyau** ; traduction dans le **cytoplasme** (ribosomes).\n- **Comment un même gène peut-il produire plusieurs protéines ?** Grâce à l'**épissage alternatif**, qui conserve différentes combinaisons d'exons.\n- **Quelles sont les propriétés du code génétique ?** **Universel** (commun à presque tout le vivant), **redondant / dégénéré** (plusieurs codons pour un acide aminé) et **non ambigu** (1 codon = 1 seul acide aminé précis).",
      },
      {
        id: "sec-svt1-notes",
        heading: "2. Notes structurées & Étapes cellulaires",
        content:
          "### Étape 1 · La transcription (Noyau)\n- L'**ARN polymérase** ouvre localement la double hélice d'ADN et assemble des nucléotides libres complémentaires du **brin transcrit** (brin matrice), en incorporant l'uracile (U) face à l'adénine (A).\n- Le brin complémentaire (brin **codant** ou non transcrit) possède la même séquence que l'ARNm en remplaçant T par U.\n\n### Étape 2 · La maturation par épissage\n- L'ARN pré-messager contient des **introns** (non traduits) et des **exons** (séquences conservées).\n- L'excision des introns et l'aboutement des exons forment l'**ARNm mature** capable de quitter le noyau par les pores nucléaires.\n\n### Étape 3 · La traduction (Cytoplasme)\n- Le ribosome initie toujours la synthèse au codon **AUG** (méthionine), lit chaque **codon** (triplet) grâce aux ARNt complémentaires et s'arrête sur un **codon stop** (UAA, UAG, UGA).",
      },
      {
        id: "sec-svt1-synth",
        heading: "3. Synthèse essentielle",
        content:
          "L'information génétique passe du noyau au cytoplasme par l'ARNm : grâce au code génétique universel et à l'épissage alternatif, un répertoire limité de gènes engendre une grande diversité de protéines cellulaires.",
      },
    ],
    traps: [
      "L'uracile (U) remplace la thymine (T) uniquement dans l'ARN ; l'ADN conserve T.",
      "Ne jamais confondre brin transcrit (matrice complémentaire de l'ARNm) et brin non transcrit (même séquence que l'ARNm avec T au lieu de U).",
      "Les codons stop (UAA, UAG, UGA) ne codent pour aucun acide aminé : ils déclenchent la dissociation du ribosome.",
    ],
    createdAt: Date.now() - 86400000 * 6,
    updatedAt: Date.now() - 86400000 * 4,
  },
  {
    id: "sheet-svt-meiose",
    title: "Méiose, Brassages génétiques & Diversité",
    subject: "SVT & Biologie",
    chapter: "Chapitre 2 · Brassage génétique et méiose",
    level: "Terminale",
    summary:
      "Synthèse structurée : passage de la diploïdie à l'haploïdie en deux divisions, mécanismes du brassage intrachromosomique (crossing-over) et interchromosomique, et anomalies méiotiques.",
    keyFormulas: [
      "\\text{Méiose : } 1 \\text{ cellule } (2n) \\xrightarrow{\\text{Réplication + 2 divisions}} 4 \\text{ gamètes haploïdes } (n)",
      "\\text{Prophase I : crossing-over (gènes liés)} \\quad \\longrightarrow \\quad \\text{Anaphase I : séparation aléatoire (gènes indépendants)}",
    ],
    sections: [
      {
        id: "sec-svt2-cue",
        heading: "1. Indices & Questions de rappel",
        content:
          "- **Comment reconnaître des gènes liés sur un test-cross ?** Les phénotypes parentaux sont largement **majoritaires** ($> 50\\%$) et les recombinés minoritaires.\n- **Quel est le résultat d'un test-cross avec deux gènes indépendants ?** Quatre phénotypes **équiprobables** ($25\\%, 25\\%, 25\\%, 25\\%$).\n- **Quand a lieu le crossing-over ?** En **prophase I** de méiose, entre chromatides non sœurs de chromosomes homologues.",
      },
      {
        id: "sec-svt2-notes",
        heading: "2. Notes structurées & Analyses génétiques",
        content:
          "### Les deux brassages de la méiose\n- **Brassage intrachromosomique (Prophase I)** : échange réciproque de segments entre chromatides homologues (chiasma), produisant de nouvelles combinaisons d'allèles **sur un même chromosome** lorsque les gènes sont liés.\n- **Brassage interchromosomique (Anaphase I)** : migration indépendante et aléatoire des paires de chromosomes homologues vers les pôles ($2^n$ combinaisons possibles sans crossing-over ; chez l'humain $2^{23} \\approx 8{,}4 \\times 10^6$).\n\n### Fécondation & anomalies chromosomiques\n- La fécondation amplifie la diversité en réunissant aléatoirement deux gamètes haploïdes ($n + n \\rightarrow 2n$).\n- Une non-disjonction en Anaphase I ou II engendre des **aneuploïdies** (ex. trisomie 21) ou des duplications géniques sources d'innovation évolutive.",
      },
      {
        id: "sec-svt2-synth",
        heading: "3. Synthèse essentielle",
        content:
          "La méiose associe crossing-over (gènes liés) et disjonction aléatoire des paires homologues (gènes indépendants) pour produire une quasi-infinité de gamètes haploïdes génétiquement uniques avant la fécondation.",
      },
    ],
    traps: [
      "En prophase I, les échanges se font entre chromatides non sœurs des chromosomes homologues (jamais entre deux chromosomes non homologues, sinon c'est une translocation anormale).",
      "Lors d'un croisement test (test-cross), on croise toujours l'individu étudié avec un homozygote récessif pur afin de lire directement la composition des gamètes.",
    ],
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now() - 86400000 * 2,
  },
];

export function estimateQuizDurationMinutes(
  questions: Pick<QuizQuestionItem, "type" | "prompt">[],
  difficulty: QuizDeck["difficulty"] = "Intermédiaire"
): number {
  if (!Array.isArray(questions) || questions.length === 0) return 1;
  let totalSeconds = 0;
  for (const q of questions) {
    const t = normalizeExerciseType(q?.type);
    const prompt = typeof q?.prompt === "string" ? q.prompt : "";
    const isComplex =
      prompt.length > 110 ||
      /\$\$|\\frac|\\int|\\sum|\\lim|\\sqrt/.test(prompt);
    switch (t) {
      case "true_false":
        totalSeconds += 20;
        break;
      case "qcm":
        totalSeconds += 35 + (isComplex ? 12 : 0);
        break;
      case "cloze":
        totalSeconds += 40 + (isComplex ? 12 : 0);
        break;
      case "ordering":
        totalSeconds += 50;
        break;
      case "matching":
        totalSeconds += 55;
        break;
      case "code_formula":
        totalSeconds += 55 + (isComplex ? 15 : 0);
        break;
      case "advanced_study":
        totalSeconds += 65 + (isComplex ? 15 : 0);
        break;
      case "qa":
      default:
        totalSeconds += 42 + (isComplex ? 15 : 0);
        break;
    }
  }
  const multiplier =
    difficulty === "Fondamental" ? 0.9 : difficulty === "Avancé" ? 1.2 : 1.0;
  return Math.max(1, Math.round((totalSeconds * multiplier) / 60));
}

export const DEFAULT_QUIZZES: QuizDeck[] = [
  {
    id: "quiz-maths-analyse",
    title: "Suites, Dérivation & Convexité",
    subject: "Mathématiques",
    chapter: "Chapitres 1 & 2 · Analyse",
    difficulty: "Intermédiaire",
    durationMinutes: 5,
    attemptsCount: 1,
    bestScorePercent: 80,
    createdAt: Date.now() - 86400000 * 2,
    updatedAt: Date.now() - 86400000,
    questions: [
      {
        id: "q-m1",
        type: "qcm",
        prompt:
          "Si une suite $(u_n)$ est croissante et majorée par $5$, que peut-on affirmer avec certitude ?",
        options: [
          "Elle converge nécessairement vers $5$",
          "Elle converge vers une limite finie $\\ell \\le 5$",
          "Elle diverge vers $+\\infty$",
          "On ne peut rien conclure sans formule explicite",
        ],
        correctIndex: 1,
        correctAnswer: "Elle converge vers une limite finie $\\ell \\le 5$",
        explanation:
          "D'après le théorème de convergence monotone, toute suite croissante majorée converge vers une limite finie inférieure ou égale au majorant, pas forcément égale à celui-ci.",
      },
      {
        id: "q-m2",
        type: "true_false",
        prompt:
          "Si $f''(a) = 0$, alors le point d'abscisse $a$ est automatiquement un point d'inflexion de $\\mathcal{C}_f$.",
        options: ["Vrai", "Faux"],
        isTrue: false,
        correctAnswer: "Faux",
        explanation:
          "Il faut impérativement que $f''$ s'annule **en changeant de signe** en $a$ (ex. : $x^4$ a $f''(0)=0$ sans changer de signe ni de convexité).",
      },
      {
        id: "q-m3",
        type: "cloze",
        prompt:
          "Pour démontrer une propriété par récurrence, on vérifie d'abord l'{{initialisation}} au premier rang, puis on montre l'{{hérédité}} à partir d'un entier $k$ fixé.",
        correctAnswer: "initialisation · hérédité",
        explanation:
          "Une démonstration par récurrence rigoureuse comporte toujours initialisation, hérédité et conclusion explicite.",
      },
      {
        id: "q-m4",
        type: "ordering",
        prompt:
          "Remettez dans l'ordre les étapes pour étudier une suite $u_{n+1} = a u_n + b$ ($a \\neq 1$) :",
        orderItems: [
          "Résoudre l'équation du point fixe l = al + b",
          "Poser la suite auxiliaire vn = un - l et montrer qu'elle est géométrique",
          "Exprimer vn en fonction de n puis déduire un = l + v0 * a^n",
          "Conclure sur la limite de (un) selon la valeur de |a|",
        ],
        correctAnswer: "Point fixe → Suite auxiliaire → Formule explicite → Limite",
        explanation:
          "La translation par le point fixe transforme la relation affine en une simple suite géométrique.",
      },
      {
        id: "q-m5",
        type: "code_formula",
        prompt: "Quelle est la dérivée exacte de $g(x)$ ?",
        codeOrFormula: "g(x) = e^{3x - 1}",
        codeLanguage: "Math",
        correctAnswer: "3e^(3x-1)",
        explanation:
          "Dérivée d'une composée : $(e^{u})' = u' e^{u}$ avec $u(x) = 3x - 1$ donc $g'(x) = 3e^{3x - 1}$.",
      },
      {
        id: "q-m6",
        type: "advanced_study",
        prompt:
          "Soit $f(x) = x \\ln(x)$ sur $]0 ; +\\infty[$. Déterminer la dérivée seconde $f''(x)$ et la convexité de $f$.",
        hint: "Appliquer $(uv)' = u'v + uv'$ pour trouver $f'(x) = \\ln(x) + 1$.",
        trap: "Oublier que $\\ln(x)$ se dérive en $1/x$ lors du calcul de $f'(x)$.",
        correctAnswer: "f''(x) = 1/x > 0 donc f est convexe sur ]0 ; +∞[",
        explanation:
          "$f'(x) = \\ln(x) + 1$ puis $f''(x) = \\frac{1}{x} > 0$ sur $]0 ; +\\infty[$, donc $f$ est strictement convexe sur $]0 ; +\\infty[$.",
      },
    ],
  },
  {
    id: "quiz-pc-chimie",
    title: "Titrages, Chimie acido-basique & Mécanique",
    subject: "Physique-Chimie",
    chapter: "Chapitres 1 & 2 · Physique-Chimie",
    difficulty: "Intermédiaire",
    durationMinutes: 4,
    attemptsCount: 0,
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 2,
    questions: [
      {
        id: "q-pc1",
        type: "qcm",
        prompt:
          "Lors d'un titrage d'un acide faible $\\text{AH}$ par une base forte, que vaut le pH à la demi-équivalence ($V = V_{BE}/2$) ?",
        options: ["$7$", "$\\text{p}K_a$", "$14 - \\text{p}K_a$", "$0$"],
        correctIndex: 1,
        correctAnswer: "$\\text{p}K_a$",
        explanation:
          "À la demi-équivalence, $[\\text{AH}] = [\\text{A}^-]$, donc $\\text{pH} = \\text{p}K_a + \\log(1) = \\text{p}K_a$.",
      },
      {
        id: "q-pc2",
        type: "true_false",
        prompt:
          "Dans un titrage conductimétrique d'un acide fort par de la soude ($\\text{Na}^+ + \\text{HO}^-$), la conductivité augmente dès le début avant l'équivalence.",
        options: ["Vrai", "Faux"],
        isTrue: false,
        correctAnswer: "Faux",
        explanation:
          "Avant l'équivalence, les ions $\\text{H}_3\\text{O}^+$ très conducteurs ($\\lambda \\approx 35\\,\\text{mS}\\cdot\\text{m}^2\\cdot\\text{mol}^{-1}$) sont remplacés par des ions $\\text{Na}^+$ beaucoup moins conducteurs : la conductivité décroît jusqu'à $V_{BE}$.",
      },
      {
        id: "q-pc3",
        type: "matching",
        prompt: "Associez chaque grandeur ou méthode à sa définition exacte :",
        pairs: [
          { left: "Réaction support de titrage", right: "Rapide, totale et unique" },
          { left: "Équivalence", right: "Réactifs en proportions stœchiométriques" },
          { left: "Flèche d'un tir parabolique", right: "Sommet atteint lorsque vy(t) = 0" },
        ],
        correctAnswer: "3 associations exactes",
        explanation:
          "En chimie, l'équivalence marque le changement de réactif limitant ; en cinématique, la flèche correspond à l'annulation de la composante verticale de la vitesse.",
      },
      {
        id: "q-pc4",
        type: "advanced_study",
        prompt:
          "On prélève $V_A = 10\\,\\text{mL}$ d'une solution diluée $10$ fois d'acide fort, dosée par $C_B = 0{,}10\\,\\text{mol/L}$ avec $V_{BE} = 15\\,\\text{mL}$. Quelle était la concentration initiale de la solution mère ?",
        hint: "Calculez d'abord la concentration de la solution diluée avec CA·VA = CB·VBE, puis appliquez le facteur de dilution.",
        trap: "Oublier de multiplier par 10 à la fin pour remonter à la solution mère !",
        correctAnswer: "1,5 mol/L",
        explanation:
          "$C_{\\text{diluée}} = \\frac{0{,}10 \\times 15}{10} = 0{,}15\\,\\text{mol/L}$, donc $C_{\\text{mère}} = 10 \\times 0{,}15 = 1{,}5\\,\\text{mol/L}$.",
      },
      {
        id: "q-pc5",
        type: "qa",
        prompt:
          "Dans le repère de Frenet pour un mouvement circulaire uniforme de rayon $R$ à vitesse constante $v$, quelle est l'expression du vecteur accélération $\\vec{a}$ ?",
        correctAnswer: "a = (v^2 / R) uN",
        explanation:
          "Comme $v$ est constante, l'accélération tangentielle $\\frac{\\mathrm{d}v}{\\mathrm{d}t} = 0$ est nulle : il reste uniquement l'accélération normale centripète $\\frac{v^2}{R}\\vec{u}_N$.",
      },
    ],
  },
  {
    id: "quiz-svt-genetique",
    title: "Expression génétique, Méiose & Brassages",
    subject: "SVT & Biologie",
    chapter: "Chapitres 1 & 2 · Génétique",
    difficulty: "Intermédiaire",
    durationMinutes: 4,
    attemptsCount: 0,
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 1,
    questions: [
      {
        id: "q-s1",
        type: "qcm",
        prompt:
          "Quel mécanisme permet à un même gène eucaryote de coder plusieurs protéines différentes ?",
        options: [
          "La réplication semi-conservative",
          "L'épissage alternatif des introns et exons",
          "L'appariement de la thymine avec la cytosine",
          "Le crossing-over en métaphase II",
        ],
        correctIndex: 1,
        correctAnswer: "L'épissage alternatif des introns et exons",
        explanation:
          "En combinant différemment les exons conservés lors de l'épissage de l'ARN pré-messager, une même séquence d'ADN génère plusieurs ARNm matures.",
      },
      {
        id: "q-s2",
        type: "true_false",
        prompt:
          "Chez un hétérozygote pour deux gènes liés, le test-cross produit environ 25 % de chacun des quatre phénotypes.",
        options: ["Vrai", "Faux"],
        isTrue: false,
        correctAnswer: "Faux",
        explanation:
          "Une équiprobabilité $4 \\times 25\\%$ caractérise des **gènes indépendants**. Des gènes liés produisent des phénotypes parentaux largement majoritaires et des recombinés minoritaires issus du crossing-over.",
      },
      {
        id: "q-s3",
        type: "cloze",
        prompt:
          "Le brassage {{intrachromosomique}} a lieu en prophase I par crossing-over, tandis que le brassage {{interchromosomique}} résulte de la séparation aléatoire des chromosomes homologues en anaphase I.",
        correctAnswer: "intrachromosomique · interchromosomique",
        explanation:
          "Bien distinguer l'échange sur un même chromosome (prophase I) de la répartition des chromosomes entre pôles (anaphase I).",
      },
      {
        id: "q-s4",
        type: "qa",
        prompt:
          "Pourquoi le codon UAA sur l'ARNm provoque-t-il l'arrêt de la synthèse polypeptidique ?",
        correctAnswer: "UAA est un codon stop qui ne correspond à aucun acide aminé.",
        explanation:
          "Les codons stop (UAA, UAG, UGA) recrutent un facteur de terminaison qui libère le polypeptide et dissocie le ribosome.",
      },
    ],
  },
  {
    id: "quiz-philo-notions",
    title: "Méthodologie, Conscience & Inconscient",
    subject: "Philosophie",
    chapter: "Chapitres 1 & 2 · Philosophie",
    difficulty: "Fondamental",
    durationMinutes: 3,
    attemptsCount: 0,
    createdAt: Date.now() - 86400000 * 4,
    updatedAt: Date.now() - 86400000 * 3,
    questions: [
      {
        id: "q-ph1",
        type: "qcm",
        prompt:
          "Quelle distinction oppose ce qui est conforme à la loi positive d'un État et ce qui est conforme à la justice morale ?",
        options: [
          "Légal / Légitime",
          "En acte / En puissance",
          "Essence / Accident",
          "Expliquer / Comprendre",
        ],
        correctIndex: 0,
        correctAnswer: "Légal / Légitime",
        explanation:
          "Ce qui est légal est conforme aux lois écrites en vigueur ; ce qui est légitime est fondé en droit ou en justice morale.",
      },
      {
        id: "q-ph2",
        type: "true_false",
        prompt:
          "Chez Husserl et Sartre, la conscience est toujours « conscience de quelque chose » et ne peut exister repliée hors du monde.",
        options: ["Vrai", "Faux"],
        isTrue: true,
        correctAnswer: "Vrai",
        explanation:
          "C'est le principe d'intentionnalité de la conscience, qui critique la conception purement substantielle (res cogitans) de Descartes.",
      },
      {
        id: "q-ph3",
        type: "matching",
        prompt: "Associez chaque instance de la 2e topique freudienne à son rôle :",
        pairs: [
          { left: "Le Ça", right: "Pulsions inconscientes gouvernées par le principe de plaisir" },
          { left: "Le Surmoi", right: "Intériorisation des interdits moraux et parentaux" },
          { left: "Le Moi", right: "Arbitre confronté au principe de réalité" },
        ],
        correctAnswer: "3 associations exactes",
        explanation:
          "Freud montre que le Moi doit négocier entre les exigences du Ça, du Surmoi et du monde extérieur.",
      },
      {
        id: "q-ph4",
        type: "qa",
        prompt:
          "Selon Sartre, que signifie la formule « l'existence précède l'essence » et pourquoi remet-elle en cause l'excuse de l'inconscient ?",
        correctAnswer:
          "L'homme existe d'abord et se définit librement par ses choix ; invoquer l'inconscient pour fuir sa responsabilité relève de la mauvaise foi.",
        explanation:
          "Sans nature prédéfinie, le sujet est condamné à se choisir et ne peut se retrancher derrière un déterminisme caché.",
      },
    ],
  },
];

function mergeSeedItemsById<T extends { id: string }>(
  existing: T[],
  defaults: T[]
): T[] {
  const defaultsMap = new Map(defaults.map((item) => [item.id, item]));
  const existingIds = new Set(existing.map((item) => item.id));
  const merged = existing.map((item) => defaultsMap.get(item.id) ?? item);
  for (const def of defaults) {
    if (!existingIds.has(def.id)) {
      merged.push(def);
    }
  }
  return merged;
}

function scrubCornellFromSheet(sheet: RevisionSheet): RevisionSheet {
  const clean = (s: string) =>
    s
      .replace(/Synthèse\s+Cornell\s*:/gi, "Synthèse structurée :")
      .replace(/\s*\((?:Méthode\s+|Bas de page\s+)?Cornell\)/gi, "");
  return {
    ...sheet,
    title: clean(sheet.title),
    summary: clean(sheet.summary),
    sections: Array.isArray(sheet.sections)
      ? sheet.sections.map((sec) => ({
          ...sec,
          heading: clean(sec.heading),
          content: clean(sec.content),
        }))
      : [],
  };
}

export function loadRevisionSheets(): RevisionSheet[] {
  const annotatedDefaults = DEFAULT_REVISION_SHEETS.map((s) =>
    autoAnnotateRevisionSheet(s, true)
  );
  try {
    const raw = localStorage.getItem(REVISION_SHEETS_STORAGE_KEY);
    const alreadyMigrated = localStorage.getItem(STRUCTURED_LEARNING_SEED_FLAG) === "1";
    if (raw) {
      const parsed = JSON.parse(raw) as RevisionSheet[];
      if (Array.isArray(parsed)) {
        if (SHOW_EXAMPLES && !alreadyMigrated) {
          const upgraded = mergeSeedItemsById(parsed, annotatedDefaults).map(
            (s) => autoAnnotateRevisionSheet(scrubCornellFromSheet(s), true)
          );
          localStorage.setItem(
            REVISION_SHEETS_STORAGE_KEY,
            JSON.stringify(upgraded)
          );
          return upgraded;
        }
        return parsed.map(scrubCornellFromSheet);
      }
    }
  } catch {
    // ignore
  }
  return SHOW_EXAMPLES ? annotatedDefaults : [];
}

export function saveRevisionSheets(sheets: RevisionSheet[]) {
  try {
    const serialized = JSON.stringify(sheets);
    if (localStorage.getItem(REVISION_SHEETS_STORAGE_KEY) === serialized) return;
    localStorage.setItem(REVISION_SHEETS_STORAGE_KEY, serialized);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xelup-learning-updated"));
    }
  } catch {
    // ignore
  }
}

export function loadQuizzes(): QuizDeck[] {
  const annotatedDefaults = DEFAULT_QUIZZES.map((q) =>
    autoAnnotateQuizDeck(q, true)
  );
  try {
    const raw = localStorage.getItem(QUIZZES_STORAGE_KEY);
    const alreadyMigrated = localStorage.getItem(STRUCTURED_LEARNING_SEED_FLAG) === "1";
    if (raw) {
      const parsed = JSON.parse(raw) as QuizDeck[];
      if (Array.isArray(parsed)) {
        const source = alreadyMigrated || !SHOW_EXAMPLES
          ? parsed
          : mergeSeedItemsById(parsed, annotatedDefaults).map((q) =>
              autoAnnotateQuizDeck(q, true)
            );
        if (!alreadyMigrated) {
          localStorage.setItem(QUIZZES_STORAGE_KEY, JSON.stringify(source));
          localStorage.setItem(STRUCTURED_LEARNING_SEED_FLAG, "1");
        }
        return source.map((q) => ({
          ...q,
          durationMinutes: estimateQuizDurationMinutes(
            Array.isArray(q.questions) ? q.questions : [],
            q.difficulty
          ),
        }));
      }
    } else {
      localStorage.setItem(STRUCTURED_LEARNING_SEED_FLAG, "1");
    }
  } catch {
    // ignore
  }
  return SHOW_EXAMPLES ? annotatedDefaults : [];
}

export function saveQuizzes(quizzes: QuizDeck[]) {
  try {
    const serialized = JSON.stringify(quizzes);
    if (localStorage.getItem(QUIZZES_STORAGE_KEY) === serialized) return;
    localStorage.setItem(QUIZZES_STORAGE_KEY, serialized);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xelup-learning-updated"));
    }
  } catch {
    // ignore
  }
}
