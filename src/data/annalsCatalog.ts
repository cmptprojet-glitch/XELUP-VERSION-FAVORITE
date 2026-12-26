export type AnnalLevel =
  | "Terminale · Bac"
  | "CPGE · Concours"
  | "PASS / LAS"
  | "Licence";

export type AnnalDifficulty =
  | "Fondamental"
  | "Intermédiaire"
  | "Avancé"
  | "Élite";

export type AnnalResourceType = "exam" | "exercise";

export interface AnnalResource {
  id: string;
  title: string;
  level: AnnalLevel;
  year: number;
  university: string;
  subject: string;
  difficulty: AnnalDifficulty;
  resourceType: AnnalResourceType;
  durationLabel: string;
  statement: string;
  correction: string;
  method: string;
  examinerTraps: string[];
  isAiGenerated?: boolean;
}

export const ANNAL_LEVELS: AnnalLevel[] = [
  "Terminale · Bac",
  "CPGE · Concours",
  "PASS / LAS",
  "Licence",
];

export const ANNAL_DIFFICULTIES: AnnalDifficulty[] = [
  "Fondamental",
  "Intermédiaire",
  "Avancé",
  "Élite",
];

export const ANNAL_SUBJECTS: string[] = [
  "Mathématiques",
  "Physique-Chimie",
  "SVT & Biologie",
  "Philosophie",
  "Littérature & Français",
  "Histoire-Géographie",
  "Langues vivantes",
];

export const ANNAL_UNIVERSITIES: string[] = [
  "Académie de Paris",
  "Académie de Lyon",
  "Concours X-ENS / Centrale",
  "Concours Mines-Ponts",
  "Université Paris Cité PASS",
  "Sorbonne Université",
];

export const ANNAL_YEARS: number[] = [2025, 2024, 2023, 2022];

export const ANNALS_SAVED_STORAGE_KEY = "xelup_annals_saved_v1";
export const ANNALS_GENERATED_STORAGE_KEY = "xelup_annals_generated_v1";

export const ANNALS_CATALOG: AnnalResource[] = [
  {
    id: "ann-math-2025-bac-suites",
    title: "Suites imbriquées, logarithme et théorème des gendarmes",
    level: "Terminale · Bac",
    year: 2025,
    university: "Académie de Paris",
    subject: "Mathématiques",
    difficulty: "Avancé",
    resourceType: "exam",
    durationLabel: "1 h 15",
    statement: `On considère la suite $(u_n)$ définie par $u_0 = 2$ et pour tout entier naturel $n$ :
$$u_{n+1} = \\frac{1}{2} u_n + \\ln\\left(1 + \\frac{1}{u_n}\\right)$$

1. Montrer par récurrence que pour tout $n \\in \\mathbb{N}$, on a $u_n \\ge 1$.
2. Étudier les variations de la fonction $f(x) = \\frac{1}{2}x + \\ln\\left(1 + \\frac{1}{x}\\right)$ sur $[1, +\\infty[$.
3. En déduire que $(u_n)$ converge vers une limite $\\ell$ dont on donnera un encadrement à $10^{-2}$ près.`,
    correction: `### 1. Minoration par récurrence
- **Initialisation ($n=0$)** : $u_0 = 2 \\ge 1$, la propriété est vraie.
- **Hérédité** : Supposons $u_n \\ge 1$ pour un rang $n$ fixé. Alors $\\frac{1}{u_n} > 0$, donc $\\ln\\left(1 + \\frac{1}{u_n}\\right) > 0$. Par ailleurs, si $u_n \\ge 2$, $\\frac{1}{2}u_n \\ge 1$. Plus finement, pour $x \\ge 1$, $f'(x) = \\frac{1}{2} - \\frac{1}{x(x+1)}$. Sur $[1, +\\infty[$, $x(x+1) \\ge 2$, donc $\\frac{1}{x(x+1)} \\le \\frac{1}{2}$, d'où $f'(x) \\ge 0$.
Ainsi $f$ est croissante sur $[1, +\\infty[$ et $u_{n+1} = f(u_n) \\ge f(1) = \\frac{1}{2} + \\ln(2) \\approx 1{,}193 \\ge 1$.

### 2. Convergence et point fixe
Comme $f$ est croissante et que $u_1 = 1 + \\ln(3/2) \\approx 1{,}405 < u_0 = 2$, on montre aisément par récurrence que $(u_n)$ est décroissante. Minorée par $1$, elle converge vers $\\ell \\in [1, 2]$ vérifiant $f(\\ell) = \\ell$, soit :
$$\\frac{1}{2}\\ell = \\ln\\left(1 + \\frac{1}{\\ell}\\right)$$
En testant $g(\\ell) = \\frac{\\ell}{2} - \\ln(1 + 1/\\ell)$, on trouve $g(1{,}12) \\approx -0{,}078 < 0$ et $g(1{,}25) \\approx +0{,}038 > 0$, donc $\\ell \\approx 1{,}19$.`,
    method: `1. Toujours calculer $f(1)$ lorsqu'une récurrence porte sur $u_n \\ge 1$ et vérifier la monotonie de $f$ sur $[1, +\\infty[$ avant d'appliquer l'inégalité à $u_n$.
2. Pour le sens de variation d'une suite récurrente $u_{n+1} = f(u_n)$ avec $f$ croissante, comparer uniquement $u_1$ et $u_0$ puis propager par récurrence.
3. Utiliser le théorème de la limite monotone puis le théorème des valeurs intermédiaires sur $g(x) = f(x) - x$.`,
    examinerTraps: [
      "Oublier de justifier la dérivabilité de $f$ sur $[1, +\\infty[$ et vérifier que $1 + \\frac{1}{x} > 0$ avant de dériver $\\ln\\left(1 + \\frac{1}{x}\\right)$.",
      "Confondre monotonie de la fonction $f$ (croissante) et monotonie de la suite $(u_n)$ (décroissante ici car $u_1 < u_0$).",
      "Affirmer que la limite vérifie $f(\\ell) = \\ell$ sans rappeler que $f$ est continue sur $[1, +\\infty[$.",
    ],
  },
  {
    id: "ann-math-2024-xens-algebre",
    title: "Réduction d'endomorphismes nilpotents et commutant",
    level: "CPGE · Concours",
    year: 2024,
    university: "Concours X-ENS / Centrale",
    subject: "Mathématiques",
    difficulty: "Élite",
    resourceType: "exercise",
    durationLabel: "45 min",
    statement: `Soit $E$ un $\\mathbb{K}$-espace vectoriel de dimension finie $n \\ge 2$ et $u \\in \\mathcal{L}(E)$ un endomorphisme cyclique nilpotent d'indice $n$ ($u^{n-1} \\neq 0$ et $u^n = 0$).

1. Montrer qu'il existe un vecteur $x_0 \\in E$ tel que $(x_0, u(x_0), \\dots, u^{n-1}(x_0))$ soit une base de $E$.
2. Caractériser l'ensemble $\\mathcal{C}(u) = \\{ v \\in \\mathcal{L}(E) \\mid u \\circ v = v \\circ u \\}$ des endomorphismes commutant avec $u$.
3. En déduire la dimension de $\\mathcal{C}(u)$.`,
    correction: `### 1. Existence d'une base cyclique
Puisque $u^{n-1} \\neq 0$, il existe $x_0 \\in E$ tel que $u^{n-1}(x_0) \\neq 0$. Supposons $\\sum_{k=0}^{n-1} \\lambda_k u^k(x_0) = 0$. En appliquant $u^{n-1}$, tous les termes d'indice $k \\ge 1$ s'annulent (car $u^n = 0$), il reste $\\lambda_0 u^{n-1}(x_0) = 0 \\implies \\lambda_0 = 0$. Par récurrence descendante en appliquant $u^{n-2}, \\dots, \\mathrm{id}_E$, on obtient $\\lambda_0 = \\dots = \\lambda_{n-1} = 0$. Famille libre de cardinal $n = \\dim E$, donc base de $E$.

### 2. Caractérisation du commutant
Soit $v \\in \\mathcal{C}(u)$. Décomposons $v(x_0)$ dans la base cyclique :
$$v(x_0) = \\sum_{k=0}^{n-1} a_k u^k(x_0) = P(u)(x_0)$$
Pour tout $j \\in \\{0, \\dots, n-1\\}$, comme $v$ commute avec $u$, il commute avec $u^j$ :
$$v(u^j(x_0)) = u^j(v(x_0)) = u^j(P(u)(x_0)) = P(u)(u^j(x_0))$$
$v$ et $P(u)$ coïncident sur une base de $E$, donc $v = P(u) \\in \\mathbb{K}[u]$. Réciproquement, tout polynôme en $u$ commute avec $u$, d'où $\\mathcal{C}(u) = \\mathbb{K}[u]$.

### 3. Dimension
La famille $(\\mathrm{id}_E, u, \\dots, u^{n-1})$ est libre (appliquée à $x_0$, elle donne la base cyclique) et génératrice de $\\mathbb{K}[u]$ (car $u^n = 0$). Donc $\\dim \\mathcal{C}(u) = n$.`,
    method: `1. Pour prouver la liberté de $(x_0, u(x_0), \\dots, u^{n-1}(x_0))$, appliquer successivement les puissances décroissantes $u^{n-1}, u^{n-2}, \\dots$ à la relation linéaire nulle.
2. Identifier tout $v \\in \\mathcal{C}(u)$ par son action sur le seul vecteur générateur $x_0$.`,
    examinerTraps: [
      "Écrire « par récurrence » lors de la preuve de liberté sans montrer explicitement comment le terme de plus bas degré survit à $u^{n-1}$.",
      "Oublier la réciproque (tout polynôme en $u$ commute avec $u$) lors de la caractérisation par double inclusion.",
      "Conclure que $\\dim \\mathbb{K}[u] = n$ sans justifier la liberté de $(\\mathrm{id}_E, u, \\dots, u^{n-1})$.",
    ],
  },
  {
    id: "ann-phys-2025-bac-titrage",
    title: "Contrôle qualité d'un vinaigre par titrage conductimétrique et pH-métrique",
    level: "Terminale · Bac",
    year: 2025,
    university: "Académie de Lyon",
    subject: "Physique-Chimie",
    difficulty: "Fondamental",
    resourceType: "exam",
    durationLabel: "50 min",
    statement: `On souhaite vérifier le degré d'acidité ($8{,}0\\,^\\circ$) d'un vinaigre commercial d'acide éthanoïque $\\text{CH}_3\\text{COOH}$ ($M = 60{,}0\\,\\text{g}\\cdot\\text{mol}^{-1}$, densité $d = 1{,}01$).
On dilue $10\\,\\text{fois}$ le vinaigre pour obtenir une solution $S$. On prélève $V_A = 20{,}0\\,\\text{mL}$ de $S$ que l'on titre par une solution d'hydroxyde de sodium $(\\text{Na}^+ + \\text{HO}^-)$ de concentration $C_B = 0{,}100\\,\\text{mol}\\cdot\\text{L}^{-1}$. L'équivalence est repérée à $V_E = 26{,}8\\,\\text{mL}$.

1. Écrire l'équation de la réaction support du titrage et justifier qu'elle soit totale.
2. Calculer la concentration $C_0$ en acide éthanoïque du vinaigre commercial.
3. Le vinaigre est-il conforme à l'étiquette ($8{,}0\\,^\\circ$ correspond à $8{,}0\\,\\text{g}$ d'acide pur pour $100\\,\\text{g}$ de vinaigre) ?`,
    correction: `### 1. Équation et caractère total
$$\\text{CH}_3\\text{COOH}_{(aq)} + \\text{HO}^-_{(aq)} \\longrightarrow \\text{CH}_3\\text{COO}^-_{(aq)} + \\text{H}_2\\text{O}_{(\\ell)}$$
Constante d'équilibre : $K = \\frac{K_a}{K_e} = \\frac{10^{-4{,}8}}{10^{-14}} = 10^{9{,}2} \\gg 10^4$, la réaction est donc quasi-totale et rapide.

### 2. Concentration du vinaigre
À l'équivalence, les réactifs sont introduits dans les proportions stœchiométriques :
$$C_S \\cdot V_A = C_B \\cdot V_E \\implies C_S = \\frac{0{,}100 \\times 26{,}8}{20{,}0} = 0{,}134\\,\\text{mol}\\cdot\\text{L}^{-1}$$
La solution ayant été diluée $10\\,\\text{fois}$, $C_0 = 10 \\times C_S = 1{,}34\\,\\text{mol}\\cdot\\text{L}^{-1}$.

### 3. Degré d'acidité
Masse d'acide dans $100\\,\\text{mL}$ de vinaigre : $m_{\\text{acide}} = C_0 \\times 0{,}100 \\times M = 1{,}34 \\times 0{,}100 \\times 60{,}0 = 8{,}04\\,\\text{g}$.
Masse de $100\\,\\text{mL}$ de vinaigre : $m_{\\text{vin}} = d \\cdot \\rho_{\\text{eau}} \\cdot V = 1{,}01 \\times 100 = 101\\,\\text{g}$.
Degré $= \\frac{8{,}04}{101} \\times 100 \\approx 7{,}96\\,^\\circ \\approx 8{,}0\\,^\\circ$. Le vinaigre est conforme.`,
    method: `1. Toujours calculer $K$ à partir des $pK_a$ et de $pK_e = 14$ pour justifier qu'une réaction acido-basique convient pour un titrage.
2. Attention au facteur de dilution ($\\times 10$) entre la solution titrée $S$ et le vinaigre commercial.
3. Relier le volume de $100\\,\\text{mL}$ à sa masse via la densité $d$.`,
    examinerTraps: [
      "Oublier de multiplier par le facteur de dilution ($\\times 10$) pour remonter à $C_0$.",
      "Écrire $\\text{NaHO}$ dans l'équation bilan alors que $\\text{Na}^+$ est spectateur en solution aqueuse.",
      "Confondre $8{,}0\\,\\text{g}$ pour $100\\,\\text{mL}$ et $8{,}0\\,\\text{g}$ pour $100\\,\\text{g}$ de solution (nécessite $d = 1{,}01$).",
    ],
  },
  {
    id: "ann-phys-2024-pass-thermo",
    title: "Thermodynamique chimique & Équilibres enzymatiques (PASS)",
    level: "PASS / LAS",
    year: 2024,
    university: "Université Paris Cité PASS",
    subject: "Physique-Chimie",
    difficulty: "Avancé",
    resourceType: "exercise",
    durationLabel: "35 min",
    statement: `L'hydrolyse de l'ATP en ADP + $\\text{P}_i$ à $T = 310\\,\\text{K}$ et $\\text{pH} = 7{,}0$ possède une enthalpie libre standard biologique $\\Delta_r G^{\\circ'} = -30{,}5\\,\\text{kJ}\\cdot\\text{mol}^{-1}$.

1. Déterminer la constante d'équilibre $K'$ de cette réaction à $310\\,\\text{K}$ ($R = 8{,}314\\,\\text{J}\\cdot\\text{mol}^{-1}\\cdot\\text{K}^{-1}$).
2. Dans le cytosol, $[\\text{ATP}] = 5{,}0\\,\\text{mmol}\\cdot\\text{L}^{-1}$, $[\\text{ADP}] = 0{,}50\\,\\text{mmol}\\cdot\\text{L}^{-1}$ et $[\\text{P}_i] = 5{,}0\\,\\text{mmol}\\cdot\\text{L}^{-1}$. Calculer $\\Delta_r G'$ in vivo.
3. Expliquer pourquoi cette hydrolyse peut être couplée à la phosphorylation du glucose ($\\Delta_r G^{\\circ'}_2 = +13{,}8\\,\\text{kJ}\\cdot\\text{mol}^{-1}$).`,
    correction: `### 1. Constante d'équilibre
$$\\Delta_r G^{\\circ'} = -R T \\ln K' \\implies \\ln K' = \\frac{30\\,500}{8{,}314 \\times 310} \\approx 11{,}83 \\implies K' \\approx 1{,}38 \\times 10^5$$

### 2. Enthalpie libre réelle
Le quotient de réaction (avec concentrations rapportées à $c^\\circ = 1\\,\\text{mol}\\cdot\\text{L}^{-1}$) vaut :
$$Q'_r = \\frac{[\\text{ADP}] \\cdot [\\text{P}_i]}{[\\text{ATP}]} = \\frac{0{,}50 \\cdot 10^{-3} \\times 5{,}0 \\cdot 10^{-3}}{5{,}0 \\cdot 10^{-3}} = 5{,}0 \\times 10^{-4}$$
D'où :
$$\\Delta_r G' = \\Delta_r G^{\\circ'} + R T \\ln Q'_r = -30{,}5 + 2{,}577 \\times \\ln(5\\cdot 10^{-4}) \\approx -30{,}5 - 19{,}6 = -50{,}1\\,\\text{kJ}\\cdot\\text{mol}^{-1}$$

### 3. Couplage énergétique
Par additivité des enthalpies libres, $\\Delta_r G^{\\circ'}_{\\text{couplée}} = -30{,}5 + 13{,}8 = -16{,}7\\,\\text{kJ}\\cdot\\text{mol}^{-1} < 0$. La réaction couplée est thermodynamiquement favorable (exergonique).`,
    method: `1. Toujours convertir $\\Delta_r G^{\\circ'}$ en $\\text{J}\\cdot\\text{mol}^{-1}$ lorsque $R = 8{,}314\\,\\text{J}\\cdot\\text{mol}^{-1}\\cdot\\text{K}^{-1}$ est utilisé.
2. Attention aux unités dans $Q'_r$ : chaque concentration en $\\text{mmol}\\cdot\\text{L}^{-1}$ doit être divisée par $c^\\circ = 1\\,\\text{mol}\\cdot\\text{L}^{-1}$ (facteur $10^{-3}$).`,
    examinerTraps: [
      "Oublier de convertir $\\text{kJ}$ en $\\text{J}$ lors du calcul de $\\ln K' = -\\frac{\\Delta_r G^{\\circ'}}{RT}$.",
      "Laisser les concentrations en $\\text{mmol}\\cdot\\text{L}^{-1}$ dans $Q'_r$ sans convertir en $\\text{mol}\\cdot\\text{L}^{-1}$ (erreur d'un facteur $10^{-3}$).",
      "Confondre $\\Delta_r G^{\\circ'}$ (standard biologique) et $\\Delta_r G'$ (conditions cellulaires réelles).",
    ],
  },
  {
    id: "ann-svt-2025-pass-genetique",
    title: "Biologie moléculaire : Régulation de l'opéron lactose & Épigénétique",
    level: "PASS / LAS",
    year: 2025,
    university: "Université Paris Cité PASS",
    subject: "SVT & Biologie",
    difficulty: "Avancé",
    resourceType: "exam",
    durationLabel: "40 min",
    statement: `On étudie la régulation transcriptionnelle de l'opéron lactose (*lacZ, lacY, lacA*) chez *E. coli* en présence de différentes sources de carbone (glucose, lactose, allolactose) et de mutations du gène *lacI* ou de l'opérateur *O*.

1. Préciser le comportement transcriptionnel de l'opéron dans un milieu contenant **à la fois** du glucose et du lactose.
2. Quelle est la conséquence d'une mutation perte-de-fonction *lacI⁻* par rapport à une mutation constitutive de l'opérateur *Oᶜ* dans un mérodiploïde ($F'$) ?`,
    correction: `### 1. Effet combiné Glucose + Lactose (Répression catabolique)
- En présence de **lactose**, l'allolactose se fixe sur le répresseur LacI et l'empêche de bloquer l'opérateur : la répression négative est levée.
- En présence de **glucose**, l'activité de l'adénylate cyclase est inhibée : la concentration intracellulaire d'**AMPc** est très faible. Le complexe activateur **CAP-AMPc** ne se forme pas, donc l'ARN polymérase recrute très faiblement le promoteur.
- **Bilan** : Transcription **quasi nulle (niveau basal)** tant que le glucose n'est pas consommé (phénomène de diauxie).

### 2. Mérodiploïde ($lacI^- / F'\\,lacI^+$ vs $O^c / F'\\,O^+$)
- **$lacI$ code une protéine diffusible (action en *trans*)** : l'allèle sauvage $lacI^+$ restaure la régulation inductible sur les deux opérons ($lacI^+$ dominant sur $lacI^-$).
- **$O$ est une séquence ADN régulatrice (action en *cis*)** : la mutation $O^c$ rend constitutif uniquement le gène situé sur le même chromosome (*cis*-dominant).`,
    method: `1. Penser systématiquement au double verrou de l'opéron *lac* : régulation négative (LacI / allolactose) ET régulation positive (CAP-AMPc / glucose).
2. Pour tout QCM ou exercice sur les mérodiploïdes, distinguer facteur diffusible (*trans*) vs séquence ADN (*cis*).`,
    examinerTraps: [
      "Croire que la présence de lactose suffit à activer fortement l'opéron en présence de glucose.",
      "Inverser les actions *cis* (opérateur, promoteur) et *trans* (répresseur $\\text{LacI}$).",
    ],
  },
  {
    id: "ann-svt-2024-bac-immunologie",
    title: "Réponse immunitaire adaptative et vaccination à ARNm",
    level: "Terminale · Bac",
    year: 2024,
    university: "Académie de Paris",
    subject: "SVT & Biologie",
    difficulty: "Fondamental",
    resourceType: "exercise",
    durationLabel: "45 min",
    statement: `À partir d'une expérience de culture mixte de lymphocytes T et de cellules présentatrices d'antigène (CPA) exposées à un antigène viral ou à un vaccin à ARNm :

1. Expliquer le rôle pivot des lymphocytes **T CD4+** (auxiliaires) dans l'activation de la réponse humorale et cytotoxique.
2. Justifier l'intérêt d'une injection de rappel (2e dose) sur le plan cellulaire et sérologique.`,
    correction: `### 1. Rôle pivot des LT CD4+
Reconnaissant l'antigène présenté par les molécules du **CMH de classe II** des CPA, les LT CD4+ activés se différencient en **LT auxiliaires** sécréteurs d'**interleukine-2 (IL-2)**. Cette cytokine stimule :
- la prolifération clonale et la différenciation des **lymphocytes B** en plasmocytes sécréteurs d'anticorps ;
- la maturation des **lymphocytes T CD8+** en **LT cytotoxiques** détruisant les cellules infectées par apoptose (perforine / granzyme).

### 2. Rôle du rappel vaccinal
Lors du premier contact, des **LB et LT mémoire** à longue durée de vie sont générés. Lors du rappel, la réponse secondaire est **plus rapide** (délai réduit), **plus intense** (pic d'anticorps IgG nettement supérieur) et **plus durable**, grâce à la sélection clonale préalable et à l'affinité accrue des anticorps.`,
    method: `Structurer toute réponse d'immunologie selon la chronologie : Reconnaissance (CMH I vs CMH II) → Sélection clonale → Prolifération (IL-2) → Différenciation (Plasmocytes / LTC / Mémoire).`,
    examinerTraps: [
      "Confondre $\\text{CMH I}$ (reconnu par $\\text{LT CD8}^+$) et $\\text{CMH II}$ (reconnu par $\\text{LT CD4}^+$).",
      "Oublier de nommer l'interleukine-2 ($\\text{IL-2}$) comme messager clé de l'amplification clonale.",
    ],
  },
  {
    id: "ann-philo-2025-bac-liberte",
    title: "Dissertation : La liberté consiste-t-elle à n'obéir qu'à soi-même ?",
    level: "Terminale · Bac",
    year: 2025,
    university: "Académie de Paris",
    subject: "Philosophie",
    difficulty: "Avancé",
    resourceType: "exam",
    durationLabel: "4 h 00",
    statement: `### Sujet de dissertation (Voie générale)
**« La liberté consiste-t-elle à n'obéir qu'à soi-même ? »**

Travail attendu :
1. Problématisation conceptuelle du paradoxe entre « obéir » (contrainte) et « liberté » (absence d'entrave ou autonomie).
2. Plan dialectique structuré en trois parties mobilisant au moins trois références précises (Rousseau, Kant, Spinoza, Sartre ou Hegel).`,
    correction: `### Problématique
Obéir suppose une subordination à une règle, ce qui semble contredire la définition spontanée de la liberté comme indépendance totale. Pourtant, si « n'obéir qu'à soi-même » signifie suivre ses impulsions immédiates, l'individu devient esclave de ses désirs. À quelle condition l'obéissance à soi devient-elle véritablement libératrice plutôt qu'une illusion ou un enfermement ?

### Plan détaillé corrigé
- **I. Au premier abord, être libre semble exclure toute obéissance extérieure (indépendance et libre arbitre)** : critique de l'hétéronomie ; distinction entre désir spontané et libre arbitre (Descartes). Limite : le caprice individuel reste déterminé par nos passions (Spinoza, *Éthique*).
- **II. L'autonomie véritable : obéir à la loi que l'on se prescrit rationnellement** : chez **Rousseau** (*Du contrat social*, I, 8), « l'obéissance à la loi qu'on s'est prescrite est liberté », passage de la liberté naturelle à la liberté civile. Chez **Kant**, l'autonomie morale consiste à vouloir que la maxime de son action vaille comme loi universelle.
- **III. Dépasser le solipsisme : la liberté suppose aussi la reconnaissance d'autrui et du réel** : on ne se donne pas de loi rationnelle dans le vide ; la médiation des institutions justes (Hegel) et la prise en compte d'autrui (Sartre) donnent un contenu concret à l'émancipation.`,
    method: `1. Définir dès l'introduction l'opposition **hétéronomie / autonomie** et le double sens du mot « soi » (soi empirique/impulsif vs soi rationnel).
2. Veiller à ce que chaque transition montre **pourquoi** la thèse précédente est insuffisante.`,
    examinerTraps: [
      "Réduire « n'obéir qu'à soi-même » au simple fait de « faire ce que l'on veut » sans analyser le concept kantien et rousseauiste d'autonomie.",
      "Citer la formule célèbre de Rousseau (« l'obéissance à la loi qu'on s'est prescrite est liberté ») sans expliquer le passage de la volonté particulière à la volonté générale.",
      "Oublier la dimension politique du sujet en restant uniquement sur le registre psychologique.",
    ],
  },
  {
    id: "ann-philo-2024-licence-epistemo",
    title: "Explication de texte : Popper — Réfutabilité et démarche scientifique",
    level: "Licence",
    year: 2024,
    university: "Sorbonne Université",
    subject: "Philosophie",
    difficulty: "Intermédiaire",
    resourceType: "exercise",
    durationLabel: "2 h 00",
    statement: `Expliquer l'argumentation de Karl Popper dans *La Logique de la découverte scientifique* selon laquelle le critère de scientificité d'une théorie n'est pas sa vérifiabilité empirique mais sa **falsifiabilité (réfutabilité)**.`,
    correction: `### Structure argumentative
1. **Critique de l'inductivisme naïf** : aucune accumulation d'observations singulières (« tous les cygnes observés jusqu'ici sont blancs ») ne permet de vérifier universellement une loi générale.
2. **Asymétrie logique vérification / réfutation** : si un énoncé universel ne peut être prouvé vrai par l'expérience, un seul contre-exemple bien établi suffit à le réfuter logiquement (modus tollens).
3. **Critère de démarcation** : une théorie est scientifique si elle formule des prédictions risquées qui l'exposent à être démentie par l'expérience (ex. relativité générale d'Einstein vs pseudo-sciences qui expliquent tout rétrospectivement).`,
    method: `Ne jamais confondre *falsifiable* (testable et susceptible d'être réfuté) avec *faux*. Une théorie falsifiable peut être vraie ou corroborée provisoirement.`,
    examinerTraps: [
      "Traduire « falsifiable » par « faux » ou « truqué » : c'est un contre-sens fatal.",
      "Oublier d'opposer la science aux pseudo-sciences (et non au non-sens, comme le faisait le Cercle de Vienne).",
    ],
  },
  {
    id: "ann-litt-2025-bac-commentaire",
    title: "Commentaire composé : Baudelaire — Spleen et Idéal (Les Fleurs du Mal)",
    level: "Terminale · Bac",
    year: 2025,
    university: "Académie de Paris",
    subject: "Littérature & Français",
    difficulty: "Intermédiaire",
    resourceType: "exam",
    durationLabel: "4 h 00",
    statement: `Analyser un extrait du poème *« Spleen » (Quand le ciel bas et lourd...)* de Charles Baudelaire en montrant comment le poète met en scène l'enfermement progressif de la conscience dans la mélancolie.`,
    correction: `### Axes de lecture proposés
- **I. Une prison cosmique et sensorielle** : métaphore initiale du ciel « comme un couvercle » ; personnification de l'Espérance en chauve-souris captive ; rétrécissement vertical de l'espace par la pluie qui « imite les barreaux d'une vaste prison ».
- **II. L'effondrement intérieur et la défaite de la volonté** : passage de l'espace extérieur à l'intériorité du crâne (« peuple muet d'infâmes araignées »). Saturation auditive soudaine (« cloches tout à coup sautent avec furie ») suivie d'un silence funèbre.
- **III. Une défaite esthétique paradoxalement maîtrisée** : contraste entre le chaos décrit et la rigueur implacable des quatrains d'alexandrins à rimes croisées, transformant la douleur en beauté poétique.`,
    method: `Toujours lier l'analyse stylistique (rythme, sonorités, figures) à son **effet de sens** : ne jamais faire un simple catalogue de figures de style.`,
    examinerTraps: [
      "Paraphraser les strophes dans l'ordre linéaire sans dégager une tension ou problématique d'ensemble.",
      "Oublier la chute du poème (les « longs corbillards, sans tambours ni musique » et le drapeau noir planté par l'Angoisse).",
    ],
  },
  {
    id: "ann-hist-2025-bac-geopolitique",
    title: "Composition : Les recompositions géopolitiques depuis 1991",
    level: "Terminale · Bac",
    year: 2025,
    university: "Académie de Paris",
    subject: "Histoire-Géographie",
    difficulty: "Intermédiaire",
    resourceType: "exam",
    durationLabel: "2 h 30",
    statement: `Sujet : **« Un monde multipolaire mais instable : comment les rapports de puissance se sont-ils recomposés depuis la fin de la guerre froide (1991-2025) ? »**`,
    correction: `### Plan structuré
- **I. L'illusion unipolaire américaine (1991-2001)** : éclatement de l'URSS, hyperpuissance des États-Unis (« gendarme du monde » en 1991 dans le Golfe, accords d'Oslo), mais contestations précoces (attentats du 11 septembre 2001).
- **II. L'essor des puissances émergentes et la multipolarisation (2001-2014)** : affirmation économique et diplomatique de la Chine (entrée à l'OMC en 2001, Routes de la Soie), retour stratégique de la Russie (2008 Géorgie, 2014 Crimée), formation des BRICS.
- **III. Retour de la conflictualité de haute intensité et fragmentation (depuis 2014)** : rivalité sino-américaine dans l'Indo-Pacifique, guerre en Ukraine (2022), remise en cause du multilatéralisme onusien et fragmentation des chaînes de valeur.`,
    method: `Ancrer chaque affirmation sur **une date précise, un acteur et un espace géographique** (triade chrono-spatiale obligatoire).`,
    examinerTraps: [
      "Négliger les bornes chronologiques exactes (commencer avant 1991 ou ignorer la période récente post-2014).",
      "Confondre puissance économique (UE, Japon) et puissance complète intégrant projection militaire et poids diplomatique.",
    ],
  },
  {
    id: "ann-lang-2025-concours-synthese",
    title: "Synthèse & Essai C1 (Anglais) : AI Ethics & Democratic Governance",
    level: "CPGE · Concours",
    year: 2025,
    university: "Concours X-ENS / Centrale",
    subject: "Langues vivantes",
    difficulty: "Élite",
    resourceType: "exercise",
    durationLabel: "1 h 30",
    statement: `Write a structured **450-word analytical essay** in English addressing the following question based on contemporary debates in the US and UK press:
**"Should democratic states impose binding global moratoria on frontier AI deployment, or rely on agile sectoral regulation?"**`,
    correction: `### Sample High-Scoring Essay Structure (Band C1+/C2)
- **Hook & Thesis**: Contrast the *precautionary principle* favored in European frameworks (EU AI Act) with the *pro-innovation regulatory sandboxes* championed in Anglo-American policy circles.
- **Argument 1 — The case for enforceable safeguards**: Asymmetric capabilities, systemic misinformation risks during electoral cycles, and algorithmic accountability (*"regulation lags behind exponential compute"*).
- **Argument 2 — Why sweeping moratoria often fail**: Capital flight, geopolitical prisoners' dilemma (unilateral pauses weaken compliant democracies while non-signatories accelerate), and stifling beneficial biomedical breakthroughs.
- **Nuanced Synthesis**: Advocate *tiered compute-threshold auditing* coupled with international verification treaties modeled on nuclear non-proliferation rather than blanket bans.`,
    method: `1. Utiliser des connecteurs logiques précis (*Whereas, Notwithstanding, Conversely, To mitigate this trade-off*) et un lexique idiomatique exact (*regulatory arbitrage, enforceable compliance, binding oversight*).
2. Respecter strictement la fourchette de mots ($\\pm 10\\%$).`,
    examinerTraps: [
      "Calquer la syntaxe française (« According to me... », « Nowadays, in our society... ») au lieu d'attaquer directement la problématique.",
      "Dépasser ou rester très en dessous du décompte de mots exigé au concours (pénalité automatique de barème).",
    ],
  },
];

export function loadSavedAnnalIds(): string[] {
  try {
    const raw = localStorage.getItem(ANNALS_SAVED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(String);
    }
  } catch {
    // ignore
  }
  return ["ann-math-2025-bac-suites", "ann-phys-2024-pass-thermo"];
}

export function saveSavedAnnalIds(ids: string[]): void {
  try {
    localStorage.setItem(ANNALS_SAVED_STORAGE_KEY, JSON.stringify(ids));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xelup-annals-updated"));
    }
  } catch {
    // ignore
  }
}

export function loadGeneratedAnnals(): AnnalResource[] {
  try {
    const raw = localStorage.getItem(ANNALS_GENERATED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as AnnalResource[]).filter(
          (item) => item.resourceType === "exam" || item.resourceType === "exercise"
        );
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveGeneratedAnnals(items: AnnalResource[]): void {
  try {
    localStorage.setItem(ANNALS_GENERATED_STORAGE_KEY, JSON.stringify(items));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xelup-annals-updated"));
    }
  } catch {
    // ignore
  }
}
