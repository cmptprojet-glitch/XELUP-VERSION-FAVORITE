import { list, str, type Json } from "./http";

type Schema = Record<string, unknown>;
export const S = {
  str: (description?: string): Schema => ({ type: "string", ...(description && { description }) }),
  num: (description?: string): Schema => ({ type: "number", ...(description && { description }) }),
  bool: (): Schema => ({ type: "boolean" }),
  one: (...values: string[]): Schema => ({ type: "string", enum: values }),
  arr: (items: Schema, maxItems?: number): Schema => ({ type: "array", items, ...(maxItems && { maxItems }) }),
  obj: (properties: Record<string, Schema>, optional: string[] = []): Schema => ({
    type: "object",
    properties,
    required: Object.keys(properties).filter((k) => !optional.includes(k)),
  }),
};

const tool = (name: string, description: string, parameters: Schema) => ({
  type: "function" as const,
  function: { name, description, parameters },
});

const subject = S.str("Matière, par exemple Mathématiques");
const chapter = S.str("Chapitre ou thème précis");

export const CHAT_TOOLS = [
  tool("create_study_task", "Ajoute des tâches au tableau des tâches.", S.obj({
    tasks: S.arr(S.obj({
      title: S.str(),
      subject,
      description: S.str(),
      priority: S.one("low", "medium", "high"),
      dueDate: S.str("AAAA-MM-JJ ou AAAA-MM-JJTHH:MM"),
      timerMinutes: S.num(),
    }, ["description", "priority", "dueDate", "timerMinutes"])),
  })),
  tool("schedule_study_slot", "Place des séances dans l'emploi du temps.", S.obj({
    slots: S.arr(S.obj({
      name: S.str(),
      date: S.str("AAAA-MM-JJ"),
      time: S.str("HH:MM"),
      durationMinutes: S.num(),
      description: S.str(),
      category: S.one("Révision", "Cours", "Exercice", "Examen", "Personnel"),
    }, ["description", "category"])),
  })),
  tool("start_revision_timer", "Prépare le minuteur de révision, sans le lancer.", S.obj({
    task: S.str(),
    durationMinutes: S.num(),
    breakMinutes: S.num(),
    rounds: S.num(),
  }, ["breakMinutes", "rounds"])),
  tool("create_flashcards", "Crée un paquet de flashcards question / réponse.", S.obj({
    title: S.str(),
    subject,
    chapter,
    difficulty: S.one("Fondamental", "Intermédiaire", "Avancé", "Élite"),
    cards: S.arr(S.obj({ front: S.str("Question précise"), back: S.str("Réponse courte et exacte") })),
  }, ["title", "chapter", "difficulty"])),
  tool("create_revision_sheet", "Crée une fiche de révision.", S.obj({
    title: S.str(),
    subject,
    chapter,
    level: S.str(),
    summary: S.str(),
    keyFormulas: S.arr(S.str()),
    sections: S.arr(S.obj({ heading: S.str(), content: S.str("Markdown") })),
    traps: S.arr(S.str()),
  }, ["chapter", "level", "keyFormulas", "traps"])),
  tool("create_quiz", "Crée un quiz interactif.", S.obj({
    subject,
    chapter,
    difficulty: S.one("Fondamental", "Intermédiaire", "Avancé"),
    count: S.num("Entre 3 et 12"),
    instructions: S.str(),
  }, ["difficulty", "count", "instructions"])),
];

const strings = (v: unknown, count: number, max = 600) =>
  list(v, count).map((x) => str(x, max)).filter(Boolean);
const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const pick = (v: unknown, allowed: string[], fallback: string) =>
  typeof v === "string" && allowed.includes(v) ? v : fallback;
const newId = (prefix: string) => `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

const addMinutes = (time: string, minutes: number) => {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

const COLORS: [RegExp, string][] = [
  [/math|info/i, "blue"],
  [/phys|chim/i, "purple"],
  [/svt|bio/i, "green"],
  [/litt|fran/i, "red"],
  [/hist|g[ée]o/i, "yellow"],
  [/lang|angl|espa|allem/i, "cyan"],
];

/** Vérifie et complète l'appel d'outil du modèle. Null si rien d'utilisable. */
export function toolAction(name: string, args: Json): Json | null {
  const sub = str(args.subject, 80, "Général");
  const chap = str(args.chapter, 160);

  if (name === "create_study_task") {
    const tasks = (list(args.tasks, 8) as Json[])
      .filter((t) => str(t?.title, 200))
      .map((t) => ({
        title: str(t.title, 200),
        subject: str(t.subject, 80, "Général"),
        description: str(t.description, 1000) || undefined,
        priority: pick(t.priority, ["low", "medium", "high"], "medium"),
        columnId: "backlog",
        ...(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(str(t.dueDate, 16)) && { dueDate: str(t.dueDate, 16) }),
        ...(t.timerMinutes !== undefined && { assignedTimerMinutes: clamp(t.timerMinutes, 5, 180, 25) }),
      }));
    return tasks.length ? { kind: "create_tasks", tasks } : null;
  }
  if (name === "schedule_study_slot") {
    const slots = (list(args.slots, 8) as Json[])
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(str(s?.date, 10)) && /^([01]\d|2[0-3]):[0-5]\d$/.test(str(s?.time, 5)))
      .map((s) => {
        const durationMinutes = clamp(s.durationMinutes, 10, 240, 60);
        return {
          name: str(s.name, 160, "Séance de révision"),
          date: str(s.date, 10),
          time: str(s.time, 5),
          endTime: addMinutes(str(s.time, 5), durationMinutes),
          durationMinutes,
          category: pick(s.category, ["Révision", "Cours", "Exercice", "Examen", "Personnel"], "Révision"),
          description: str(s.description, 1000) || undefined,
        };
      });
    return slots.length ? { kind: "schedule_slots", slots } : null;
  }
  if (name === "start_revision_timer") {
    return {
      kind: "start_timer",
      task: str(args.task, 160, "Session de révision"),
      durationMinutes: clamp(args.durationMinutes, 5, 180, 25),
      ...(args.breakMinutes !== undefined && { breakMinutes: clamp(args.breakMinutes, 1, 45, 5) }),
      ...(args.rounds !== undefined && { rounds: clamp(args.rounds, 1, 8, 1) }),
      autoStart: false,
    };
  }
  if (name === "create_flashcards") {
    const cards = (list(args.cards, 24) as Json[])
      .map((c) => ({ type: "qa", front: str(c?.front, 800), back: str(c?.back, 2000) }))
      .filter((c) => c.front && c.back);
    if (!cards.length) return null;
    return {
      kind: "create_flashcards",
      title: str(args.title, 160, chap ? `${sub} · ${chap}` : sub),
      subject: sub,
      chapter: chap || undefined,
      difficulty: pick(args.difficulty, ["Fondamental", "Intermédiaire", "Avancé", "Élite"], "Intermédiaire"),
      algorithm: "fsrs",
      colorClass: COLORS.find(([re]) => re.test(sub))?.[1] ?? "orange",
      cards,
    };
  }
  if (name === "create_revision_sheet") {
    const title = str(args.title, 200);
    const sections = (list(args.sections, 10) as Json[])
      .filter((s) => str(s?.content, 6000))
      .map((s, i) => ({ id: newId("sec"), heading: str(s.heading, 160, `Partie ${i + 1}`), content: str(s.content, 6000) }));
    const summary = str(args.summary, 2000);
    if (!title || (!sections.length && !summary)) return null;
    return {
      kind: "create_fiche",
      sheetId: newId("sheet-ai"),
      title,
      subject: sub,
      chapter: chap || title,
      level: str(args.level, 60) || undefined,
      summary,
      keyFormulas: strings(args.keyFormulas, 12),
      sections: sections.length ? sections : [{ id: newId("sec"), heading: "L'essentiel", content: summary }],
      traps: strings(args.traps, 10),
      isAiGenerated: true,
    };
  }
  return null;
}

export { clamp, newId, pick, strings };
