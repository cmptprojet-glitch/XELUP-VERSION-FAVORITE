import { type FolderColorPalette } from "../components/shelf/ShelfFolderIcon";
import { autoAnnotatePedagogicalContent } from "./autoAnnotate";
import { SHOW_EXAMPLES } from "./examples.ts";

export interface CourseFile {
  id: string;
  name: string;
  fileName?: string;
  fileExtension?: string;
  mimeType?: string;
  size: string;
  updated: string;
  summary: string;
  dataUrl?: string;
  isCustom?: boolean;
}

export interface SubjectChapter {
  id: string;
  number: number;
  title: string;
  updated: string;
  files: CourseFile[];
  exercises?: CourseFile[];
  pinned?: boolean;
  createdAt?: number;
}

export interface SubjectFolder {
  id: string;
  name: string;
  group: string;
  description: string;
  palette: FolderColorPalette;
  chapters: SubjectChapter[];
  isCustom?: boolean;
}

export interface SubjectsTrashItem {
  id: string;
  kind: "subject" | "chapter" | "file";
  targetKind?: "course" | "exercise";
  subjectId: string;
  subjectName: string;
  chapterId?: string;
  chapterTitle?: string;
  deletedAt: number;
  data: SubjectFolder | SubjectChapter | CourseFile;
}

export const PRIMARY_SUBJECT_DOMAINS = [
  "Sciences",
  "Lettres & Humanités",
  "Langues & Cultures",
];

export const EXTENDED_SUBJECT_DOMAINS = [
  "Économie & Gestion",
  "Droit & Sciences Po",
  "Informatique & Numérique",
  "Arts & Design",
  "Santé & Médecine",
];

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.trim().replace(/^#/, "");
  const normalized =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const r = parseInt(normalized.slice(0, 2), 16) / 255;
  const g = parseInt(normalized.slice(2, 4), 16) / 255;
  const b = parseInt(normalized.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hNorm = ((h % 360) + 360) % 360;
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) => {
    const k = (n + hNorm / 30) % 12;
    const color = lNorm - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function buildFolderPaletteFromHex(hex: string): FolderColorPalette {
  const cleanHex = /^#[0-9a-fA-F]{6}$/.test(hex.trim())
    ? hex.trim()
    : "#38bdf8";
  const { h, s, l } = hexToHsl(cleanHex);
  return {
    b1: cleanHex,
    b2: hslToHex(h, Math.min(95, s + 6), Math.max(18, l - 22)),
    f1: hslToHex(h, Math.min(95, Math.max(25, s + 4)), Math.min(90, l + 28)),
    f2: hslToHex(h, s, Math.min(72, l + 3)),
    glow: hslToHex(h, Math.min(95, s + 8), Math.min(74, l + 6)),
    accent: hslToHex(h, Math.min(95, s + 6), Math.min(82, l + 16)),
  };
}

export const SUBJECTS_STORAGE_KEY = "atelier_noir_subjects_chapters_v2";
export const SUBJECTS_TRASH_STORAGE_KEY = "xelup_subjects_trash_v1";
export const STORAGE_KEY = SUBJECTS_STORAGE_KEY;
export const STRUCTURED_SUBJECTS_SEED_FLAG = "xelup_structured_subjects_seed_v5";
export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export const DEFAULT_SUBJECTS: SubjectFolder[] = [
  {
    id: "maths",
    name: "Mathématiques",
    group: "Sciences",
    description: "Analyse, suites numériques, probabilités et géométrie",
    palette: {
      b1: "#38bdf8",
      b2: "#0369a1",
      f1: "#bae6fd",
      f2: "#38bdf8",
      glow: "#38bdf8",
      accent: "#7dd3fc",
    },
    chapters: [
      {
        id: "maths-ch1",
        number: 1,
        title: "Suites numériques et récurrence",
        updated: "Aujourd'hui",
        files: [
          {
            id: "m-1",
            name: "Cours · Raisonnement par récurrence",
            fileName: "Suites_Recurrence.md",
            fileExtension: "MD",
            size: "2.4 Mo",
            updated: "Aujourd'hui",
            summary:
              "### Indices & Mots-clés\n- **Initialisation / Hérédité / Conclusion** : 3 étapes obligatoires pour tout $n \\ge n_0$.\n- **Convergence monotone** : croissante majorée $\\implies$ limite $\\ell \\le M$.\n\n### Notes structurées\n1. Pour l'hérédité, fixer un entier $k \\ge n_0$, supposer $P(k)$ vraie et démontrer $P(k+1)$.\n2. Si $u_{n+1} = f(u_n)$ converge vers $\\ell$ avec $f$ continue, alors $f(\\ell) = \\ell$.\n3. Pour comparer $(u_n)$ et $(v_n)$ : étudier le signe de $u_{n+1} - u_n$ ou le théorème des gendarmes.\n\n### Synthèse\nLa démonstration par récurrence permet d'encadrer $(u_n)$ et d'établir sa monotonie avant d'appliquer le théorème de convergence monotone.",
          },
          {
            id: "m-2",
            name: "Fiche méthodes · Suites arithmético-géométriques",
            fileName: "Fiches_Suites.md",
            fileExtension: "MD",
            size: "320 Ko",
            updated: "Hier",
            summary:
              "### Indices & Mots-clés\n- **Point fixe** : $\\ell = a\\ell + b \\implies \\ell = \\frac{b}{1-a}$.\n- **Suite auxiliaire** : $v_n = u_n - \\ell$.\n\n### Notes structurées\nMontrer que $v_{n+1} = a v_n$, d'où $u_n = \\ell + a^n(u_0 - \\ell)$.\nSomme géométrique ($q \\neq 1$) : $S_n = u_0 \\frac{1 - q^{n+1}}{1-q}$.\n\n### Synthèse\nToujours passer par l'écart au point fixe $v_n = u_n - \\ell$ pour ramener une récurrence affine à une suite géométrique.",
          },
        ],
        exercises: [
          {
            id: "m-ex-1",
            name: "TD · Récurrence forte et convergence monotone",
            fileName: "TD_Suites_Convergence.md",
            fileExtension: "EXO",
            size: "180 Ko",
            updated: "Aujourd'hui",
            summary:
              "Soit $(u_n)$ définie par $u_0 = 2$ et $u_{n+1} = \\frac{1}{2}u_n + \\frac{1}{u_n}$.\n\n1. Montrer par récurrence que pour tout $n \\in \\mathbb{N}$, $u_n \\ge \\sqrt{2}$.\n2. Étudier la monotonie de $(u_n)$ et déterminer sa limite $\\ell$.\n\n**Correction clé** : $u_{n+1} - u_n = \\frac{2 - u_n^2}{2u_n} \\le 0$, suite décroissante minorée par $\\sqrt{2}$ donc convergente vers $\\ell = \\sqrt{2}$.",
          },
          {
            id: "m-ex-2",
            name: "TD · Suite arithmético-géométrique guidée",
            fileName: "TD_Suite_Auxiliaire.md",
            fileExtension: "EXO",
            size: "145 Ko",
            updated: "Hier",
            summary:
              "Soit $u_{n+1} = 0{,}6 u_n + 8$ avec $u_0 = 5$.\n\n1. Déterminer le point fixe $\\ell$.\n2. Montrer que $v_n = u_n - 20$ est géométrique puis calculer $\\lim u_n$.",
          },
        ],
      },
      {
        id: "maths-ch2",
        number: 2,
        title: "Dérivées, convexité et limites",
        updated: "Hier",
        files: [
          {
            id: "m-3",
            name: "Cours · Dérivées composées, convexité et asymptotes",
            fileName: "Derivees_Convexite.md",
            fileExtension: "MD",
            size: "1.8 Mo",
            updated: "Hier",
            summary:
              "### Indices & Mots-clés\n- **Composées** : $(e^u)' = u'e^u$, $(\\ln u)' = \\frac{u'}{u}$.\n- **Convexité** : $f$ convexe $\\iff f'' \\ge 0$ ($\\mathcal{C}_f$ au-dessus de ses tangentes).\n- **Point d'inflexion** : $f''$ s'annule **en changeant de signe**.\n\n### Notes structurées\nCroissances comparées en $+\\infty$ : $\\lim \\frac{e^x}{x^n} = +\\infty$ et $\\lim \\frac{\\ln x}{x^n} = 0$.\n\n### Synthèse\nLe signe de $f'$ donne les variations ; le signe de $f''$ livre la convexité et les inégalités par position relative par rapport aux tangentes.",
          },
        ],
        exercises: [
          {
            id: "m-ex-3",
            name: "TD · Étude de convexité et point d'inflexion",
            fileName: "TD_Convexite.md",
            fileExtension: "EXO",
            size: "160 Ko",
            updated: "Hier",
            summary:
              "Soit $f(x) = x \\ln(x)$ sur $]0;+\\infty[$ et $g(x) = (x^2 - 1)e^{-x}$ sur $\\mathbb{R}$.\n1. Calculer $f''(x)$ et conclure sur la convexité de $f$.\n2. Déterminer les abscisses des points d'inflexion éventuels de $\\mathcal{C}_g$.",
          },
        ],
      },
      {
        id: "maths-ch3",
        number: 3,
        title: "Probabilités & loi binomiale",
        updated: "10 déc.",
        files: [
          {
            id: "m-4",
            name: "Arbres pondérés et probabilités totales",
            fileName: "Probabilites_Binomiale.md",
            fileExtension: "MD",
            size: "450 Ko",
            updated: "10 déc.",
            summary:
              "Arbres pondérés, formule des probabilités totales, indépendance de deux événements et calcul d'espérance.",
          },
        ],
      },
      {
        id: "maths-ch4",
        number: 4,
        title: "Géométrie dans l'espace",
        updated: "8 déc.",
        files: [
          {
            id: "m-5",
            name: "Produit scalaire et équations de plans",
            fileName: "Geometrie_Espace.pdf",
            fileExtension: "PDF",
            size: "3.1 Mo",
            updated: "8 déc.",
            summary:
              "Vecteurs normaux, équations cartésiennes de plans, représentations paramétriques de droites et orthogonalité.",
          },
        ],
      },
    ],
  },
  {
    id: "physics",
    name: "Physique-Chimie",
    group: "Sciences",
    description: "Mécanique newtonienne, ondes et réactions acido-basiques",
    palette: {
      b1: "#8b5cf6",
      b2: "#4c1d95",
      f1: "#ddd6fe",
      f2: "#8b5cf6",
      glow: "#a78bfa",
      accent: "#c4b5fd",
    },
    chapters: [
      {
        id: "phy-ch1",
        number: 1,
        title: "Cinématique et lois de Newton",
        updated: "Aujourd'hui",
        files: [
          {
            id: "p-1",
            name: "Cours · Mouvement dans un champ uniforme",
            fileName: "Lois_Newton.md",
            fileExtension: "MD",
            size: "4.2 Mo",
            updated: "Aujourd'hui",
            summary:
              "### Indices & Mots-clés\n- **2e loi de Newton** : $\\sum \\vec{F}_{\\text{ext}} = m\\vec{a}_G$ en référentiel galiléen.\n- **Repère de Frenet** : $\\vec{a} = \\frac{\\mathrm{d}v}{\\mathrm{d}t}\\vec{u}_T + \\frac{v^2}{R}\\vec{u}_N$.\n\n### Notes structurées\nEn chute libre ($\\vec{a} = \\vec{g}$), l'intégration livre $x(t) = (v_0\\cos\\alpha)t$ et $y(t) = -\\frac{1}{2}gt^2 + (v_0\\sin\\alpha)t + h$. Flèche au sommet pour $v_y(t_S) = 0$.\n\n### Synthèse\nToujours poser système, référentiel, repère et bilan des forces avant d'intégrer l'accélération selon les conditions initiales.",
          },
        ],
        exercises: [
          {
            id: "p-ex-1",
            name: "TD · Tir parabolique & repère de Frenet",
            fileName: "TD_Mecanique_Newton.md",
            fileExtension: "EXO",
            size: "210 Ko",
            updated: "Aujourd'hui",
            summary:
              "Un projectile est lancé depuis $h = 2{,}0\\,\\text{m}$ avec $v_0 = 14\\,\\text{m}\\cdot\\text{s}^{-1}$ et $\\alpha = 35^{\\circ}$ ($g = 9{,}81\\,\\text{m}\\cdot\\text{s}^{-2}$).\n1. Établir les équations horaires puis l'équation de trajectoire $y(x)$.\n2. Déterminer la flèche et la portée au sol.",
          },
        ],
      },
      {
        id: "phy-ch2",
        number: 2,
        title: "Titrages et équilibres acido-basiques",
        updated: "Hier",
        files: [
          {
            id: "p-2",
            name: "Cours · Titrage pH-métrique, conductimétrie et pKa",
            fileName: "Titrage_pH.md",
            fileExtension: "MD",
            size: "2.1 Mo",
            updated: "Hier",
            summary:
              "### Indices & Mots-clés\n- **Critères titrage** : réaction rapide, totale ($K > 10^4$) et unique.\n- **Équivalence** : $C_A V_A = C_B V_{BE}$ (stœchiométrie 1:1).\n- **Demi-équivalence** : à $V_{BE}/2$, $\\text{pH} = \\text{p}K_a$.\n\n### Notes structurées\n1. Repérage de $V_{BE}$ par tangentes parallèles, courbe dérivée $\\frac{\\mathrm{d}\\text{pH}}{\\mathrm{d}V}$ ou rupture de pente en conductimétrie.\n2. Diagramme de prédominance : $\\text{pH} = \\text{p}K_a + \\log([\\text{A}^-]/[\\text{AH}])$.\n\n### Synthèse\nÀ l'équivalence, réactif titré et titrant sont entièrement consommés : le bilan stœchiométrique donne la concentration inconnue.",
          },
          {
            id: "p-3",
            name: "Méthode · Équations d'oxydoréduction en milieu acide",
            fileName: "Redox_Milieu_Acide.md",
            fileExtension: "MD",
            size: "680 Ko",
            updated: "9 déc.",
            summary:
              "### Indices & Mots-clés\n- **Oxydation** : perte d'$\\text{e}^-$. **Réduction** : gain d'$\\text{e}^-$.\n\n### Notes structurées\nÉquilibrage en 4 temps : éléments principaux $\\rightarrow$ oxygène par $\\text{H}_2\\text{O}$ $\\rightarrow$ hydrogène par $\\text{H}^+$ $\\rightarrow$ charges par $\\text{e}^-$.",
          },
        ],
        exercises: [
          {
            id: "p-ex-2",
            name: "TD · Titrage d'un acide faible après dilution",
            fileName: "TD_Titrage_AcidoBasique.md",
            fileExtension: "EXO",
            size: "195 Ko",
            updated: "Hier",
            summary:
              "On dose $V_A = 10{,}0\\,\\text{mL}$ d'une solution diluée $10$ fois d'acide éthanoïque par de la soude $C_B = 0{,}10\\,\\text{mol/L}$. On relève $V_{BE} = 15{,}0\\,\\text{mL}$ et $\\text{pH}(7{,}5\\,\\text{mL}) = 4{,}75$.\n1. En déduire le $\\text{p}K_a$ du couple.\n2. Calculer la concentration molaire de la solution mère commerciale.",
          },
        ],
      },
      {
        id: "phy-ch3",
        number: 3,
        title: "Ondes, diffraction et interférences",
        updated: "5 déc.",
        files: [
          {
            id: "p-4",
            name: "Diffraction et conditions d'interférences",
            fileName: "Ondes_Optique.pdf",
            fileExtension: "PDF",
            size: "3.5 Mo",
            updated: "5 déc.",
            summary:
              "Célérité, retard temporel, écart angulaire de diffraction et conditions d'interférences constructives ou destructives.",
          },
        ],
      },
    ],
  },
  {
    id: "svt",
    name: "SVT & Biologie",
    group: "Sciences",
    description: "Génétique, synthèse des protéines et immunologie",
    palette: {
      b1: "#2fb48c",
      b2: "#166b54",
      f1: "#b4f8e0",
      f2: "#4dd1a7",
      glow: "#49e3b4",
      accent: "#7cebc6",
    },
    chapters: [
      {
        id: "svt-ch1",
        number: 1,
        title: "Expression du patrimoine génétique",
        updated: "Aujourd'hui",
        files: [
          {
            id: "s-1",
            name: "Cours · Transcription et traduction de l'ARNm",
            fileName: "Synthese_Proteines.md",
            fileExtension: "MD",
            size: "3.8 Mo",
            updated: "Aujourd'hui",
            summary:
              "### Indices & Mots-clés\n- **Transcription (noyau)** : ARN polymérase lit le brin transcrit ($A \\leftrightarrow U$).\n- **Épissage alternatif** : excision des introns, combinaisons d'exons.\n- **Traduction (cytoplasme)** : initiation en **AUG** jusqu'au codon stop.\n\n### Notes structurées\nLe code génétique est universel, redondant (dégénéré) et non ambigu. Un même gène peut ainsi coder plusieurs isoformes protéiques selon le tissu.\n\n### Synthèse\nDe l'ADN nucléaire à la protéine cytoplasmique, l'ARNm mature sert d'intermédiaire fidèle amplifié par l'épissage alternatif.",
          },
        ],
        exercises: [
          {
            id: "s-ex-1",
            name: "TD · De la séquence d'ADN au polypeptide",
            fileName: "TD_Code_Genetique.md",
            fileExtension: "EXO",
            size: "175 Ko",
            updated: "Aujourd'hui",
            summary:
              "Brin transcrit d'ADN : `3'-TAC GGA CTT ATT-5'`.\n1. Déterminer la séquence de l'ARNm synthétisé.\n2. Identifier le codon initiateur, le codon stop et expliquer l'impact d'une mutation non-sens.",
          },
        ],
      },
      {
        id: "svt-ch2",
        number: 2,
        title: "Brassage génétique et méiose",
        updated: "11 déc.",
        files: [
          {
            id: "s-2",
            name: "Cours · Brassages intra et interchromosomiques",
            fileName: "Genetique_Meiose.md",
            fileExtension: "MD",
            size: "2.9 Mo",
            updated: "11 déc.",
            summary:
              "### Indices & Mots-clés\n- **Intrachromosomique (Prophase I)** : *crossing-over* sur gènes liés.\n- **Interchromosomique (Anaphase I)** : migration aléatoire sur gènes indépendants ($2^n$ combinaisons).\n\n### Notes structurées\nDans un **test-cross**, 4 phénotypes à 25 % prouvent des gènes indépendants ; des phénotypes parentaux très majoritaires ($> 50\\%$) prouvent des gènes liés avec recombinaison.\n\n### Synthèse\nMéiose + fécondation créent une diversité génétique quasi infinie ; les erreurs méiotiques peuvent engendrer aneuploïdies ou familles multigéniques.",
          },
        ],
        exercises: [
          {
            id: "s-ex-2",
            name: "TD · Analyse d'un test-cross (gènes liés vs indépendants)",
            fileName: "TD_Test_Cross.md",
            fileExtension: "EXO",
            size: "190 Ko",
            updated: "11 déc.",
            summary:
              "Un croisement test produit : 420 [AB], 415 [ab], 85 [Ab] et 80 [aB].\n1. Montrer que les deux gènes étudiés sont liés.\n2. Schématiser le comportement des chromosomes en prophase I expliquant les phénotypes recombinés.",
          },
        ],
      },
      {
        id: "svt-ch3",
        number: 3,
        title: "Immunologie et défense de l'organisme",
        updated: "7 déc.",
        files: [
          {
            id: "s-3",
            name: "Immunité innée et adaptative",
            fileName: "Immunologie.md",
            fileExtension: "MD",
            size: "620 Ko",
            updated: "7 déc.",
            summary:
              "Phagocytose, réaction inflammatoire, lymphocytes T CD4/CD8, anticorps et mémoire immunitaire.",
          },
        ],
      },
    ],
  },
  {
    id: "philosophy",
    name: "Philosophie",
    group: "Lettres & Humanités",
    description: "Dissertation, explication de texte et notions clés",
    palette: {
      b1: "#f59e0b",
      b2: "#b45309",
      f1: "#fde68a",
      f2: "#f59e0b",
      glow: "#fbbf24",
      accent: "#fcd34d",
    },
    chapters: [
      {
        id: "phi-ch1",
        number: 1,
        title: "Méthodologie des épreuves",
        updated: "Hier",
        files: [
          {
            id: "ph-1",
            name: "Cours · Méthode de la dissertation philosophique",
            fileName: "Methode_Dissertation.md",
            fileExtension: "MD",
            size: "1.2 Mo",
            updated: "Hier",
            summary:
              "### Indices & Mots-clés\n- **Introduction en 4 temps** : Amorce $\\rightarrow$ Définitions $\\rightarrow$ Paradoxe / Problématique $\\rightarrow$ Plan.\n- **3e partie** : dépassement conceptuel (jamais « oui et non »).\n\n### Notes structurées\nChaque sous-partie applique la méthode **A-E-E** : Argument clair $\\rightarrow$ Explication logique avec repères/auteurs $\\rightarrow$ Exemple analysé.\n\n### Synthèse\nDisserter consiste à mettre une opinion évidente à l'épreuve d'une objection radicale pour accéder à une compréhension critique du concept.",
          },
          {
            id: "ph-3",
            name: "Répertoire · Distinctions conceptuelles clés",
            fileName: "Distinctions_Conceptuelles.md",
            fileExtension: "MD",
            size: "980 Ko",
            updated: "2 déc.",
            summary:
              "### Repères essentiels\n- **En droit / en fait** · **Absolu / relatif** · **Cause / fin** · **Légal / légitime** · **Essence / existence** · **Expliquer / comprendre**.",
          },
        ],
        exercises: [
          {
            id: "ph-ex-1",
            name: "TD · Problématiser un sujet d'annale",
            fileName: "TD_Problematisation.md",
            fileExtension: "EXO",
            size: "140 Ko",
            updated: "Hier",
            summary:
              "Sujet : *« Sommes-nous responsables de ce dont nous n'avons pas conscience ? »*\n1. Dégager la tension entre responsabilité morale (conscience) et inconscient psychique.\n2. Formuler une problématique et un plan dialectique en 3 axes.",
          },
        ],
      },
      {
        id: "phi-ch2",
        number: 2,
        title: "La conscience, l'inconscient et le sujet",
        updated: "6 déc.",
        files: [
          {
            id: "ph-2",
            name: "Cours · Descartes, Kant, Freud et Sartre",
            fileName: "Conscience_Sujet.md",
            fileExtension: "MD",
            size: "540 Ko",
            updated: "6 déc.",
            summary:
              "### Indices & Mots-clés\n- **Descartes** : cogito, transparence du sujet.\n- **Husserl / Sartre** : intentionnalité (« conscience de quelque chose ») et mauvaise foi.\n- **Freud** : 2e topique (Ça / Moi / Surmoi) et refoulement.\n\n### Notes structurées\nSi l'hypothèse de l'inconscient limite l'illusion de toute-puissance du Moi, la responsabilité morale exige selon Sartre et Kant de ne pas s'y réfugier comme alibi.\n\n### Synthèse\nLa conscience n'est ni pure transparence donnée d'emblée ni impuissance totale : elle est une conquête critique de lucidité.",
          },
        ],
        exercises: [
          {
            id: "ph-ex-2",
            name: "TD · Explication comparée Freud vs Sartre",
            fileName: "TD_Conscience_Sujet.md",
            fileExtension: "EXO",
            size: "155 Ko",
            updated: "6 déc.",
            summary:
              "Comparer le concept freudien de **refoulement** et le concept sartrien de **mauvaise foi** face à un acte manqué ou une conduite d'évitement.",
          },
        ],
      },
    ],
  },
  {
    id: "literature",
    name: "Littérature & Français",
    group: "Lettres & Humanités",
    description: "Commentaire composé, mouvements littéraires et poésie",
    palette: {
      b1: "#fb7185",
      b2: "#9f1239",
      f1: "#fecdd3",
      f2: "#fb7185",
      glow: "#fda4af",
      accent: "#fda4af",
    },
    chapters: [
      {
        id: "lit-ch1",
        number: 1,
        title: "Méthode du commentaire composé",
        updated: "Hier",
        files: [
          {
            id: "lt-1",
            name: "Plan détaillé et procédés stylistiques",
            fileName: "Commentaire_Compose.pdf",
            fileExtension: "PDF",
            size: "1.6 Mo",
            updated: "Hier",
            summary:
              "Repérage des procédés lexicaux, syntaxiques et stylistiques, formulation du projet de lecture et rédaction structurée.",
          },
        ],
      },
      {
        id: "lit-ch2",
        number: 2,
        title: "Histoire littéraire (XVIe – XXe)",
        updated: "8 déc.",
        files: [
          {
            id: "lt-2",
            name: "Panorama des mouvements littéraires",
            fileName: "Mouvements_Litteraires.md",
            fileExtension: "MD",
            size: "1.1 Mo",
            updated: "8 déc.",
            summary:
              "Humanisme, classicisme, Lumières, romantisme, réalisme, symbolisme et surréalisme avec auteurs majeurs.",
          },
        ],
      },
      {
        id: "lit-ch3",
        number: 3,
        title: "Poésie et versification",
        updated: "3 déc.",
        files: [
          {
            id: "lt-3",
            name: "Alexandrin, césure et sonorités",
            fileName: "Versification.docx",
            fileExtension: "DOCX",
            size: "740 Ko",
            updated: "3 déc.",
            summary:
              "Alexandrin, césure à l'hémistiche, enjambement, rimes croisées/embrassées et sonorités.",
          },
        ],
      },
    ],
  },
  {
    id: "history",
    name: "Histoire-Géographie",
    group: "Lettres & Humanités",
    description: "Relations internationales, XXe siècle et mondialisation",
    palette: {
      b1: "#eab308",
      b2: "#854d0e",
      f1: "#fef08a",
      f2: "#eab308",
      glow: "#facc15",
      accent: "#fde047",
    },
    chapters: [
      {
        id: "his-ch1",
        number: 1,
        title: "La Guerre froide (1947–1991)",
        updated: "11 déc.",
        files: [
          {
            id: "h-1",
            name: "Bipolarisation et crises majeures",
            fileName: "Guerre_Froide.pdf",
            fileExtension: "PDF",
            size: "5.1 Mo",
            updated: "11 déc.",
            summary:
              "Bipolarisation (1947-1991), crises de Berlin et Cuba, détente, chute du mur et nouvel ordre mondial.",
          },
        ],
      },
      {
        id: "his-ch2",
        number: 2,
        title: "Dynamiques de la mondialisation",
        updated: "4 déc.",
        files: [
          {
            id: "h-2",
            name: "Acteurs, flux et métropolisation",
            fileName: "Mondialisation.md",
            fileExtension: "MD",
            size: "750 Ko",
            updated: "4 déc.",
            summary:
              "Façades maritimes, métropolisation, firmes transnationales et intégration différenciée des territoires.",
          },
        ],
      },
    ],
  },
  {
    id: "languages",
    name: "Langues vivantes",
    group: "Lettres & Humanités",
    description: "Anglais C1, Espagnol B2 et essais argumentés",
    palette: {
      b1: "#06b6d4",
      b2: "#155e75",
      f1: "#a5f3fc",
      f2: "#22d3ee",
      glow: "#22d3ee",
      accent: "#67e8f9",
    },
    chapters: [
      {
        id: "lan-ch1",
        number: 1,
        title: "Anglais · Academic Writing",
        updated: "7 déc.",
        files: [
          {
            id: "l-1",
            name: "Essay Connectors & Idiomatic Phrases",
            fileName: "English_Connectors.pdf",
            fileExtension: "PDF",
            size: "1.5 Mo",
            updated: "7 déc.",
            summary:
              "Structuring arguments, concession clauses, nuanced modal verbs and high-register academic transitions.",
          },
        ],
      },
      {
        id: "lan-ch2",
        number: 2,
        title: "Espagnol · Expresión escrita",
        updated: "1 déc.",
        files: [
          {
            id: "l-2",
            name: "Subjuntivo y ejes temáticos",
            fileName: "Espanol_Expresion.md",
            fileExtension: "MD",
            size: "490 Ko",
            updated: "1 déc.",
            summary:
              "Concordancia de tiempos, subjuntivo en oraciones subordinadas y vocabulario de ciudadanía e innovación.",
          },
        ],
      },
    ],
  },
];

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function extractExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx > 0 && idx < fileName.length - 1) {
    return fileName.slice(idx + 1).toUpperCase().slice(0, 6);
  }
  return "FICHIER";
}

export function stripExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx > 0) return fileName.slice(0, idx);
  return fileName;
}

export function scrubMethodText(value: string | undefined): string | undefined {
  if (!value) return value;
  return value
    .replace(/\s*\((?:Méthode\s+)?Cornell\)/gi, "")
    .replace(/_Cornell(?=\.)/gi, "")
    .replace(/Synthèse\s+Cornell/gi, "Synthèse")
    .replace(/\s*&\s*Méthode\s+Cornell/gi, "");
}

export function normalizeLoadedSubjects(rawSubjects: SubjectFolder[]): SubjectFolder[] {
  return rawSubjects.map((sub) => ({
    ...sub,
    chapters: (sub.chapters ?? []).map((ch) => ({
      ...ch,
      files: Array.isArray(ch.files)
        ? ch.files.map((f) => ({
            ...f,
            name: scrubMethodText(f.name) ?? f.name,
            fileName: scrubMethodText(f.fileName) ?? f.fileName,
            summary: scrubMethodText(f.summary) ?? f.summary,
          }))
        : [],
      exercises: Array.isArray(ch.exercises)
        ? ch.exercises.map((e) => ({
            ...e,
            name: scrubMethodText(e.name) ?? e.name,
            fileName: scrubMethodText(e.fileName) ?? e.fileName,
            summary: scrubMethodText(e.summary) ?? e.summary,
          }))
        : [],
    })),
  }));
}

export function annotateSubjectsSummaries(subjects: SubjectFolder[]): SubjectFolder[] {
  return subjects.map((sub) => ({
    ...sub,
    chapters: sub.chapters.map((ch) => ({
      ...ch,
      files: ch.files.map((f) => ({
        ...f,
        summary:
          f.summary && !/<mark\b/i.test(f.summary)
            ? autoAnnotatePedagogicalContent(f.summary, 3)
            : f.summary,
      })),
      exercises: (ch.exercises ?? []).map((e) => ({
        ...e,
        summary:
          e.summary && !/<mark\b/i.test(e.summary)
            ? autoAnnotatePedagogicalContent(e.summary, 3)
            : e.summary,
      })),
    })),
  }));
}

export function loadSubjects(): SubjectFolder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const alreadyMigrated =
      localStorage.getItem(STRUCTURED_SUBJECTS_SEED_FLAG) === "1";
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const normalized = normalizeLoadedSubjects(parsed as SubjectFolder[]);
        if (SHOW_EXAMPLES && !alreadyMigrated) {
          const defaultSubMap = new Map(DEFAULT_SUBJECTS.map((s) => [s.id, s]));
          const upgraded = annotateSubjectsSummaries(
            normalized.map((sub) => {
              const defSub = defaultSubMap.get(sub.id);
              if (!defSub) return sub;
              const defChapMap = new Map(defSub.chapters.map((c) => [c.id, c]));
              return {
                ...sub,
                chapters: sub.chapters.map((ch) => {
                  const defChap = defChapMap.get(ch.id);
                  if (!defChap) return ch;
                  const defFilesMap = new Map(defChap.files.map((f) => [f.id, f]));
                  const existingFileIds = new Set(ch.files.map((f) => f.id));
                  const upgradedFiles = ch.files.map((f) => {
                    const df = defFilesMap.get(f.id);
                    if (!df || f.dataUrl || f.isCustom) return f;
                    return df;
                  });
                  for (const df of defChap.files) {
                    if (!existingFileIds.has(df.id)) upgradedFiles.push(df);
                  }

                  const existingEx = ch.exercises ?? [];
                  const defExList = defChap.exercises ?? [];
                  const defExMap = new Map(defExList.map((e) => [e.id, e]));
                  const existingExIds = new Set(existingEx.map((e) => e.id));
                  const upgradedEx = existingEx.map((e) => {
                    const de = defExMap.get(e.id);
                    if (!de || e.dataUrl || e.isCustom) return e;
                    return de;
                  });
                  for (const de of defExList) {
                    if (!existingExIds.has(de.id)) upgradedEx.push(de);
                  }

                  return {
                    ...ch,
                    files: upgradedFiles,
                    exercises: upgradedEx,
                  };
                }),
              };
            })
          );
          localStorage.setItem(STORAGE_KEY, JSON.stringify(upgraded));
          localStorage.setItem(STRUCTURED_SUBJECTS_SEED_FLAG, "1");
          return upgraded;
        }
        return normalized;
      }
    } else {
      localStorage.setItem(STRUCTURED_SUBJECTS_SEED_FLAG, "1");
    }
  } catch {
    // ignore storage errors
  }
  return SHOW_EXAMPLES
    ? annotateSubjectsSummaries(normalizeLoadedSubjects(DEFAULT_SUBJECTS))
    : [];
}

export function persistSubjectsSafe(subjects: SubjectFolder[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subjects));
  } catch {
    // If large binary dataUrls exceed localStorage quota, store metadata without large dataUrls
    try {
      const stripped = subjects.map((sub) => ({
        ...sub,
        chapters: sub.chapters.map((ch) => ({
          ...ch,
          files: ch.files.map((f) => ({
            ...f,
            dataUrl:
              f.dataUrl && f.dataUrl.length > 80_000 ? undefined : f.dataUrl,
          })),
          exercises: (ch.exercises ?? []).map((f) => ({
            ...f,
            dataUrl:
              f.dataUrl && f.dataUrl.length > 80_000 ? undefined : f.dataUrl,
          })),
        })),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stripped));
    } catch {
      // ignore
    }
  }
}

export function loadSubjectsTrash(): SubjectsTrashItem[] {
  try {
    const raw = localStorage.getItem(SUBJECTS_TRASH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const valid = (parsed as SubjectsTrashItem[]).filter(
      (item) =>
        item &&
        typeof item.deletedAt === "number" &&
        now - item.deletedAt < TRASH_RETENTION_MS
    );
    if (valid.length !== parsed.length) {
      localStorage.setItem(SUBJECTS_TRASH_STORAGE_KEY, JSON.stringify(valid));
    }
    return valid;
  } catch {
    return [];
  }
}

export function persistSubjectsTrash(items: SubjectsTrashItem[]) {
  try {
    const now = Date.now();
    const pruned = items.filter((item) => now - item.deletedAt < TRASH_RETENTION_MS);
    localStorage.setItem(SUBJECTS_TRASH_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // ignore storage errors
  }
}

export function addCourseDocumentToSubject(
  subjectName: string,
  doc: {
    name: string;
    summary: string;
    fileName?: string;
    fileExtension?: string;
    mimeType?: string;
    dataUrl?: string;
    chapterTitle?: string;
    kind?: "course" | "exercise";
  }
): { subjectId: string; chapterId: string } {
  const current = loadSubjects();
  const normalizedTarget = subjectName.trim().toLowerCase();
  const firstWord = normalizedTarget.split(/[\s·-]+/)[0] ?? normalizedTarget;
  let subjectIdx = current.findIndex(
    (s) =>
      s.name.toLowerCase() === normalizedTarget ||
      s.name.toLowerCase().includes(normalizedTarget) ||
      (firstWord.length >= 3 && s.name.toLowerCase().includes(firstWord))
  );
  if (subjectIdx === -1) {
    // Jamais dans une matière sans rapport : on crée la bonne.
    subjectIdx = current.length;
    current.push({
      id: `sub-${Date.now()}`,
      name: subjectName.trim() || "Général",
      group: "Sciences",
      description: "",
      palette: buildFolderPaletteFromHex("#38bdf8"),
      isCustom: true,
      chapters: [],
    });
  }

  const targetSubject = current[subjectIdx];
  const targetChapterTitle =
    doc.chapterTitle?.trim() || "Annales & Ressources importées";
  const chapterIdx = targetSubject.chapters.findIndex(
    (ch) => ch.title.toLowerCase() === targetChapterTitle.toLowerCase()
  );

  const isExercise = doc.kind === "exercise";
  const approxBytes = doc.dataUrl
    ? Math.round((doc.dataUrl.length * 3) / 4)
    : Math.max(2048, (doc.summary.length || 120) * 12);
  const newFile: CourseFile = {
    id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: doc.name.trim(),
    fileName: doc.fileName,
    fileExtension: doc.fileExtension || (isExercise ? "EXO" : "ANNALE"),
    mimeType: doc.mimeType,
    size:
      approxBytes >= 1024 * 1024
        ? `${(approxBytes / (1024 * 1024)).toFixed(1)} Mo`
        : `${Math.max(2, Math.round(approxBytes / 1024))} Ko`,
    updated: "À l'instant",
    summary: doc.summary,
    dataUrl: doc.dataUrl,
    isCustom: true,
  };

  let destChapterId = "";
  const updatedSubjects = current.map((sub, sIdx) => {
    if (sIdx !== subjectIdx) return sub;
    if (chapterIdx >= 0) {
      destChapterId = sub.chapters[chapterIdx].id;
      return {
        ...sub,
        chapters: sub.chapters.map((ch, cIdx) =>
          cIdx === chapterIdx
            ? {
                ...ch,
                updated: "À l'instant",
                files: isExercise ? ch.files : [newFile, ...ch.files],
                exercises: isExercise
                  ? [newFile, ...(ch.exercises ?? [])]
                  : ch.exercises ?? [],
              }
            : ch
        ),
      };
    }
    destChapterId = `ch-annals-${Date.now()}`;
    const createdChapter: SubjectChapter = {
      id: destChapterId,
      number: sub.chapters.length + 1,
      title: targetChapterTitle,
      updated: "À l'instant",
      files: isExercise ? [] : [newFile],
      exercises: isExercise ? [newFile] : [],
    };
    return {
      ...sub,
      chapters: [...sub.chapters, createdChapter],
    };
  });

  persistSubjectsSafe(updatedSubjects);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("xelup-subjects-updated"));
  }
  return { subjectId: targetSubject.id, chapterId: destChapterId };
}
