import type { WhiteboardDocument, WhiteboardElement } from "./whiteboard.models.ts";

/** Tableaux prêts à remplir. Ils fonctionnent sans l'assistant. */
export interface StudyTemplate {
  id: string;
  title: string;
  text: string;
  build: (light: boolean) => WhiteboardDocument;
}

export const TEMPLATE_ID = "modele-";

const COLORS = ["#38bdf8", "#34d399", "#f59e0b", "#a78bfa", "#f43f5e", "#22d3ee"];

/** Petit outil de dessin : des cadres titrés et des flèches, avec les bonnes couleurs de texte. */
function sheet(light: boolean) {
  const ink = light ? "#1e293b" : "#f1f5f9";
  const soft = light ? "#64748b" : "#94a3b8";
  const elements: WhiteboardElement[] = [];
  let n = 0;
  const add = (el: Partial<WhiteboardElement> & Pick<WhiteboardElement, "type" | "x" | "y" | "width" | "height">) =>
    elements.push({
      id: `${TEMPLATE_ID}${Date.now()}-${n++}`,
      stroke: ink,
      fill: "transparent",
      strokeWidth: 2,
      opacity: 1,
      lineStyle: "solid",
      fontSize: 18,
      ...el,
    });
  return {
    title: (text: string, x: number, y: number, width = 900) =>
      add({ type: "text", x, y, width, height: 40, text, fontSize: 28, fontWeight: 700 }),
    box(x: number, y: number, width: number, height: number, color: string, title: string, hint: string) {
      const groupId = `cadre-${n}`;
      add({ type: "rectangle", x, y, width, height, stroke: color, fill: `${color}14`, cornerRadius: 18, groupId });
      add({ type: "text", x: x + 20, y: y + 16, width: width - 40, height: 28, text: title, stroke: color, fontWeight: 700, groupId });
      add({ type: "text", x: x + 20, y: y + 50, width: width - 40, height: 50, text: hint, stroke: soft, fontSize: 15, groupId });
    },
    line: (x1: number, y1: number, x2: number, y2: number, color: string, type: "line" | "arrow" = "line") =>
      add({
        type,
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1),
        stroke: color,
        points: [x1 - Math.min(x1, x2), y1 - Math.min(y1, y2), x2 - Math.min(x1, x2), y2 - Math.min(y1, y2)],
      }),
    done: (): WhiteboardDocument => ({ version: 1, elements }),
  };
}

export const STUDY_TEMPLATES: StudyTemplate[] = [
  {
    id: "rappel",
    title: "Page blanche",
    text: "Écris tout ce dont tu te souviens, cours fermé. Compare ensuite.",
    build(light) {
      const s = sheet(light);
      s.title("Ce que je sais, cours fermé", 80, 40);
      s.box(80, 110, 620, 420, COLORS[0], "De mémoire", "Tout ce qui te revient, sans regarder ton cours.");
      s.box(740, 110, 380, 200, COLORS[4], "Ce que j'avais oublié", "Rouvre ton cours et complète ici.");
      s.box(740, 330, 380, 200, COLORS[2], "Mes questions", "Ce qui n'est pas encore clair.");
      return s.done();
    },
  },
  {
    id: "carte",
    title: "Carte mentale",
    text: "Une idée au centre, six branches pour l'organiser.",
    build(light) {
      const s = sheet(light);
      const spots = [
        [80, 60], [80, 250], [80, 440],
        [900, 60], [900, 250], [900, 440],
      ];
      spots.forEach(([x, y], i) => {
        const left = x < 400;
        s.line(left ? 480 : 740, 315, left ? x + 260 : x, y + 65, COLORS[i]);
      });
      s.box(480, 250, 260, 130, light ? "#1e293b" : "#f1f5f9", "Mon chapitre", "L'idée centrale.");
      ["Définitions", "Formules ou dates", "Exemples", "Liens avec d'autres cours", "Pièges", "Questions possibles"].forEach(
        (title, i) => s.box(spots[i][0], spots[i][1], 260, 130, COLORS[i], title, "Trois mots suffisent.")
      );
      return s.done();
    },
  },
  {
    id: "exercice",
    title: "Exercice en 5 étapes",
    text: "Comprendre l'énoncé avant de calculer, puis vérifier.",
    build(light) {
      const s = sheet(light);
      s.title("Mon exercice", 80, 40);
      s.box(80, 110, 320, 190, COLORS[0], "1. Ce que je sais", "Données, unités, hypothèses.");
      s.box(440, 110, 320, 190, COLORS[3], "2. Ce que je cherche", "La question, avec tes mots.");
      s.box(800, 110, 320, 190, COLORS[2], "3. La méthode", "Quel théorème ou quelle formule, et pourquoi ?");
      s.box(80, 340, 680, 250, COLORS[1], "4. Je résous", "Une étape par ligne.");
      s.box(800, 340, 320, 250, COLORS[4], "5. Je vérifie", "Ordre de grandeur, unité, réponse à la question.");
      s.line(404, 205, 436, 205, COLORS[0], "arrow");
      s.line(764, 205, 796, 205, COLORS[3], "arrow");
      return s.done();
    },
  },
  {
    id: "comparer",
    title: "Comparer",
    text: "Ressemblances et différences entre deux notions.",
    build(light) {
      const s = sheet(light);
      s.title("Je compare", 80, 40);
      s.box(80, 110, 330, 420, COLORS[0], "Notion A", "Ce qui lui est propre.");
      s.box(440, 110, 330, 420, COLORS[1], "Points communs", "Ce que les deux partagent.");
      s.box(800, 110, 330, 420, COLORS[2], "Notion B", "Ce qui lui est propre.");
      return s.done();
    },
  },
  {
    id: "plan",
    title: "Plan de dissertation",
    text: "Problématique, trois parties, une idée et une preuve à chaque fois.",
    build(light) {
      const s = sheet(light);
      s.box(80, 50, 1050, 130, COLORS[3], "Sujet et problématique", "Définis les mots du sujet, puis pose la question qui guide ton devoir.");
      ["I. Première partie", "II. Deuxième partie", "III. Troisième partie"].forEach((title, i) =>
        s.box(80 + i * 360, 210, 330, 300, COLORS[i], title, "Argument, exemple précis, explication, transition.")
      );
      s.box(80, 540, 1050, 120, COLORS[4], "Conclusion", "Réponds à la problématique, puis élargis.");
      return s.done();
    },
  },
];
