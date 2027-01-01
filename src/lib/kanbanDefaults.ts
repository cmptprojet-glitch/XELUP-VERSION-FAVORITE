import type { KanbanCard, KanbanColumn } from "../components/ui/kanban-board.tsx";

export const DEFAULT_KANBAN_COLUMNS: KanbanColumn[] = [
  { id: "backlog", title: "À faire", accent: "sky" },
  { id: "progress", title: "En cours", accent: "violet" },
  { id: "done", title: "Terminé", accent: "emerald" },
];

export const DEFAULT_KANBAN_CARDS: KanbanCard[] = [
  {
    id: "card-1",
    title: "Revoir les dérivées et limites",
    description:
      "Reprendre les théorèmes de convergence, les formes indéterminées et faire 3 exercices types bac.",
    columnId: "backlog",
    priority: "medium",
    tag: "Mathématiques",
    subtasks: [
      { id: "st-1", title: "Tableau des dérivées usuelles", done: true },
      { id: "st-2", title: "Formes indéterminées", done: false },
      { id: "st-3", title: "3 exercices d'annales", done: false },
    ],
    progress: 33,
  },
  {
    id: "card-3",
    title: "Équations d'oxydoréduction",
    description:
      "Équilibrer 5 couples redox en milieu acide et vérifier la conservation des atomes et des charges.",
    columnId: "backlog",
    priority: "high",
    tag: "Physique-Chimie",
    dueDate: new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 16),
  },
  {
    id: "card-4",
    title: "Titrage pH-métrique complet",
    description:
      "Tracer la courbe dérivée dpH/dV, repérer le volume équivalent et calculer la concentration inconnue.",
    columnId: "progress",
    priority: "high",
    tag: "Physique-Chimie",
    subtasks: [
      { id: "st-4", title: "Méthode des tangentes", done: true },
      { id: "st-5", title: "Calcul de C_a", done: true },
      { id: "st-6", title: "Choix de l'indicateur coloré", done: false },
    ],
    progress: 67,
  },
  {
    id: "card-5",
    title: "Suites numériques par récurrence",
    description:
      "Initialisation, hérédité et rédaction rigoureuse de la conclusion pour les suites arithmético-géométriques.",
    columnId: "progress",
    priority: "medium",
    tag: "Mathématiques",
    progress: 42,
  },
  {
    id: "card-7",
    title: "Flashcards Lois de Newton",
    description:
      "Révision rapide des 3 principes fondamentaux de la dynamique en référentiel galiléen.",
    columnId: "done",
    priority: "low",
    tag: "Physique-Chimie",
  },
];
