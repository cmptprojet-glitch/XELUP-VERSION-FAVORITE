import type { Env } from "./auth";
import { chatPrompt, taskPrompt } from "./ai-prompts";
import { CHAT_TOOLS, clamp, newId, pick, S, strings, toolAction } from "./ai-tools";
import { hasPlus } from "./billing";
import { fail, json, list, readJson, str, type Json } from "./http";
import { adjust, DAY, perWindow, read, take, today } from "./quota";

/**
 * Modèle ouvert (licence Apache 2.0) hébergé par Cloudflare. Les conditions de Workers AI
 * n'imposent pas d'âge minimal, contrairement à l'API Gemini utilisée à l'origine.
 */
const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const SPEECH_MODEL = "@cf/openai/whisper-large-v3-turbo";

export const AI_LIMITS = { free: 20, plus: 100 };
const MAX_BODY = 8_000_000;
const MAX_IMAGES = 4;

/** Prix du modèle en « neurones », l'unité de Cloudflare, par jeton. */
const IN_COST = 9_091 / 1e6;
const OUT_COST = 27_273 / 1e6;

const neuronCap = (env: Env) => Number(env.AI_DAILY_NEURONS) || 9_000;
const userBucket = (userId: string) => `ai:user:${userId}:${today()}`;
const appBucket = () => `ai:app:${today()}`;

export const aiOn = (env: Env) => env.AI_ENABLED === "true" && Boolean(env.AI);

class AiError extends Error {
  constructor(readonly status: number, message: string, readonly code: string) {
    super(message);
  }
}

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
interface Message {
  role: "system" | "user" | "assistant";
  content: string | Part[];
}
interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  neurons?: number;
}
interface Completion {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  usage?: Usage;
}

const estimateIn = (messages: Message[]) =>
  messages.reduce(
    (n, m) =>
      n +
      (typeof m.content === "string"
        ? m.content.length / 3.5
        : m.content.reduce((k, p) => k + (p.type === "text" ? p.text.length / 3.5 : 1_100), 0)),
    0
  );

const costOf = (usage: Usage | undefined, fallback: number) =>
  usage?.neurons ?? (usage?.prompt_tokens
    ? usage.prompt_tokens * IN_COST + (usage.completion_tokens ?? 0) * OUT_COST
    : fallback);

/** Réserve une demande pour l'élève et un budget pour l'application, avant tout appel payant. */
async function reserve(env: Env, userId: string, neurons: number) {
  if (!(await perWindow(env.DB, userId, "ai", 8))) {
    throw new AiError(429, "Tu vas vite ! Attends une minute avant la prochaine demande.", "AI_RATE");
  }
  const limit = (await hasPlus(env, userId)) ? AI_LIMITS.plus : AI_LIMITS.free;
  if (!(await take(env.DB, userBucket(userId), limit, 2 * DAY))) {
    throw new AiError(429, `Tu as utilisé tes ${limit} demandes à l'IA aujourd'hui. Elles reviennent demain. Le scan, la dictée, les cartes et les quiz déjà créés restent disponibles.`, "AI_DAILY");
  }
  const bucket = appBucket();
  if (!(await take(env.DB, bucket, neuronCap(env), 2 * DAY, neurons))) {
    await adjust(env.DB, userBucket(userId), -1);
    throw new AiError(503, "L'assistant a atteint sa limite du jour pour toute l'application. Il revient demain matin. Tout le reste de XELUP fonctionne.", "AI_BUDGET");
  }
  return {
    settle: (real: number) => adjust(env.DB, bucket, real - neurons),
    refund: async () => {
      await adjust(env.DB, bucket, -neurons);
      await adjust(env.DB, userBucket(userId), -1);
    },
  };
}

// Le typage de Cloudflare ne connaît pas encore toutes les options de ce modèle.
type Run = (model: string, input: object, options?: object) => Promise<unknown>;
const run = (env: Env): Run => env.AI!.run.bind(env.AI) as unknown as Run;

interface JsonJob {
  task: string;
  text: string;
  images?: string[];
  schema: object;
  maxTokens?: number;
  think?: boolean;
}

/** Demande un résultat structuré. Une réponse illisible ou coupée n'est pas comptée à l'élève. */
async function generate(env: Env, userId: string, job: JsonJob): Promise<Json> {
  const messages: Message[] = [
    { role: "system", content: taskPrompt(job.task) },
    {
      role: "user",
      content: job.images?.length
        ? [{ type: "text", text: job.text }, ...job.images.map((url) => ({ type: "image_url" as const, image_url: { url } }))]
        : job.text,
    },
  ];
  const maxTokens = job.maxTokens ?? 4_000;
  const guess = estimateIn(messages) * IN_COST + maxTokens * OUT_COST * 0.5;
  const budget = await reserve(env, userId, guess);
  let reply: Completion;
  try {
    reply = (await run(env)(MODEL, {
      messages,
      max_completion_tokens: maxTokens,
      temperature: 0.3,
      chat_template_kwargs: { enable_thinking: job.think ?? false },
      response_format: { type: "json_schema", json_schema: { name: "resultat", schema: job.schema } },
    })) as Completion;
  } catch (err) {
    await budget.refund();
    console.error("Workers AI", err instanceof Error ? err.message : err);
    throw new AiError(503, "L'assistant est occupé. Réessaie dans un instant.", "AI_BUSY");
  }
  await budget.settle(costOf(reply.usage, guess));
  const choice = reply.choices?.[0];
  try {
    const value = JSON.parse(choice?.message?.content ?? "") as Json;
    if (value && typeof value === "object") return value;
  } catch {
    // Traité juste après.
  }
  await adjust(env.DB, userBucket(userId), -1);
  throw new AiError(
    502,
    choice?.finish_reason === "length"
      ? "Le résultat était trop long. Réduis le texte ou le nombre de questions."
      : "Le résultat n'était pas exploitable. Réessaie.",
    "AI_FORMAT"
  );
}

// ── Pièces jointes ────────────────────────────────────────────────────────

const IMAGE = /^image\/(png|jpe?g|webp)$/;
const BASE64 = /^[A-Za-z0-9+/]+=*$/;
const rawBase64 = (v: unknown) => str(v, 6_000_000).replace(/^data:[^,]*,/, "");

const imageUrl = (mime: unknown, data: unknown): string | null => {
  const body = rawBase64(data);
  const type = str(mime, 40, "image/jpeg");
  return IMAGE.test(type) && body && BASE64.test(body.slice(0, 2000)) ? `data:${type};base64,${body}` : null;
};

const toBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Images transmises telles quelles ; PDF et documents convertis en texte par Cloudflare. */
async function readAttachments(env: Env, raw: unknown) {
  const images: string[] = [];
  const texts: string[] = [];
  for (const a of list(raw, 5) as Json[]) {
    const name = str(a?.name, 120, "document");
    const mime = str(a?.mimeType, 100);
    const image = imageUrl(mime, a?.base64);
    if (image) {
      if (images.length < MAX_IMAGES) images.push(image);
      continue;
    }
    const data = rawBase64(a?.base64);
    if (!data || !BASE64.test(data.slice(0, 2000))) continue;
    if (/^text\/|json|csv/.test(mime)) {
      texts.push(`[Fichier ${name}]\n${new TextDecoder().decode(toBytes(data)).slice(0, 24_000)}`);
    } else {
      const result = await env.AI!.toMarkdown({ name, blob: new Blob([toBytes(data)], { type: mime }) });
      const text = result.format === "markdown" ? result.data.trim() : "";
      texts.push(`[Fichier ${name}]\n${text.slice(0, 24_000) || "Texte illisible : demande à l'élève de scanner les pages."}`);
    }
  }
  return { images, text: texts.join("\n\n") };
}

// ── Discussion ────────────────────────────────────────────────────────────

interface StreamChunk {
  choices?: {
    delta?: {
      content?: string | null;
      tool_calls?: { index?: number; function?: { name?: string; arguments?: string } }[];
    };
    finish_reason?: string | null;
  }[];
  usage?: Usage;
}

/** Découpe un flux d'événements en objets JSON. */
async function* sseObjects(stream: ReadableStream<Uint8Array>): AsyncGenerator<StreamChunk> {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const part of stream) {
    buffer += decoder.decode(part, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (data && data !== "[DONE]") yield JSON.parse(data) as StreamChunk;
    }
  }
}

const DONE_TEXT: Record<string, string> = {
  create_tasks: "C'est ajouté à tes tâches.",
  schedule_slots: "La séance est dans ton emploi du temps.",
  start_timer: "Ton minuteur est prêt. Lance-le quand tu veux.",
  create_flashcards: "Tes cartes sont prêtes. Ouvre-les juste en dessous, relis-les, puis commence la révision.",
  create_fiche: "Ta fiche est prête. Relis-la, puis essaie de la redire sans regarder.",
  create_quiz: "Ton quiz est prêt. Réponds sans ton cours pour vraiment tester ta mémoire.",
};

const THINKING: Record<string, number> = { quick: 900, balanced: 2_000, deep: 4_000, max: 6_000, marathon: 8_000 };

async function chat(env: Env, userId: string, body: Json, ctx: ExecutionContext): Promise<Response> {
  const started = Date.now();
  const prompt = str(body.prompt, 12_000);
  const files = await readAttachments(env, body.attachments);
  if (!prompt && !files.text && !files.images.length) return fail(400, "Écris ta question.");

  const history = (list(body.history, 200).slice(-12) as Json[])
    .map((h): Message => ({ role: h?.role === "user" ? "user" : "assistant", content: str(h?.text, 4_000) }))
    .filter((m) => m.content);
  const question = [files.text, prompt || "Analyse ce document et résume-le pour m'aider à réviser."]
    .filter(Boolean)
    .join("\n\n");
  const messages: Message[] = [
    { role: "system", content: chatPrompt(body) },
    ...history,
    {
      role: "user",
      content: files.images.length
        ? [{ type: "text", text: question }, ...files.images.map((url) => ({ type: "image_url" as const, image_url: { url } }))]
        : question,
    },
  ];
  const level = body.voiceAssistant === true ? "quick" : str(body.thinkingLevel, 20, "balanced");
  const maxTokens = THINKING[level] ?? THINKING.balanced;
  const inCost = estimateIn(messages) * IN_COST;
  const budget = await reserve(env, userId, inCost + maxTokens * OUT_COST * 0.5);

  let upstream: ReadableStream<Uint8Array>;
  try {
    upstream = (await run(env)(MODEL, {
      messages,
      tools: CHAT_TOOLS,
      stream: true,
      stream_options: { include_usage: true },
      max_completion_tokens: maxTokens,
      temperature: 0.4,
      // La réflexion longue coûte cher : elle sert aux demandes qui la choisissent.
      chat_template_kwargs: { enable_thinking: ["deep", "max", "marathon"].includes(level) },
    })) as ReadableStream<Uint8Array>;
  } catch (err) {
    await budget.refund();
    console.error("Workers AI", err instanceof Error ? err.message : err);
    return fail(503, "L'assistant est occupé. Réessaie dans un instant.", { code: "AI_BUSY" });
  }

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event: string, data: object) =>
    writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
  const elapsed = () => Math.round((Date.now() - started) / 100) / 10;

  const pump = async () => {
    let usage: Usage | undefined;
    let chars = 0;
    try {
      await send("status", { state: files.text || files.images.length ? "analyzing" : "thinking" });
      const calls: { name: string; args: string }[] = [];
      let cut = false;
      for await (const chunk of sseObjects(upstream)) {
        // Chaque morceau porte sa part ; le dernier, sans « choices », porte le total.
        usage = chunk.choices
          ? { neurons: (usage?.neurons ?? 0) + (chunk.usage?.neurons ?? 0) }
          : chunk.usage ?? usage;
        const choice = chunk.choices?.[0];
        if (choice?.finish_reason === "length") cut = true;
        for (const call of choice?.delta?.tool_calls ?? []) {
          const slot = (calls[call.index ?? 0] ??= { name: "", args: "" });
          slot.name ||= call.function?.name ?? "";
          slot.args += call.function?.arguments ?? "";
        }
        const text = choice?.delta?.content;
        if (text) {
          if (!chars) await send("status", { state: "writing" });
          chars += text.length;
          await send("chunk", { text });
        }
      }
      for (const call of calls.filter(Boolean)) {
        let args: Json;
        try {
          args = JSON.parse(call.args || "{}") as Json;
        } catch {
          cut = true;
          continue;
        }
        if (call.name === "create_quiz") await send("status", { state: "writing", detail: "Quiz" });
        const action = call.name === "create_quiz" ? await quizAction(env, userId, args) : toolAction(call.name, args);
        if (!action) continue;
        await send("action", action);
        if (!chars) {
          const text = DONE_TEXT[String(action.kind)] ?? "C'est prêt.";
          chars += text.length;
          await send("chunk", { text });
        }
      }
      if (cut) await send("chunk", { text: "\n\n_Ma réponse a été coupée. Écris « continue » pour avoir la suite._" });
      else if (!chars) await send("chunk", { text: "Je n'ai pas réussi à répondre. Reformule ta question en une phrase." });
      await send("done", { elapsed: elapsed() });
    } catch (err) {
      if (!(err instanceof AiError)) console.error("Discussion", err instanceof Error ? err.message : err);
      const error = err instanceof AiError ? err.message : "La réponse s'est interrompue. Réessaie.";
      await send("error", { error, elapsed: elapsed() }).catch(() => {});
    } finally {
      await budget.settle(costOf(usage, inCost + (chars / 3.5) * OUT_COST));
      await writer.close().catch(() => {});
    }
  };
  ctx.waitUntil(pump());

  return new Response(readable, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// ── Quiz, cartes, fiches ──────────────────────────────────────────────────

const QUIZ_TYPES = ["qcm", "true_false", "qa", "cloze", "ordering", "matching", "code_formula", "advanced_study"];
const LEVELS = ["Fondamental", "Intermédiaire", "Avancé"];

function cleanQuestion(raw: unknown): Json | null {
  const q = (raw ?? {}) as Json;
  const prompt = str(q.prompt, 2_000);
  const type = pick(q.type, QUIZ_TYPES, "qa");
  const options = strings(q.options, 6);
  const correctIndex = clamp(q.correctIndex, 0, 5, -1);
  const orderItems = strings(q.orderItems, 8);
  const pairs = (list(q.pairs, 8) as Json[])
    .map((p) => ({ left: str(p?.left, 300), right: str(p?.right, 300) }))
    .filter((p) => p.left && p.right);
  const correctAnswer =
    type === "qcm" ? options[correctIndex] : type === "true_false" ? (q.isTrue === true ? "Vrai" : "Faux") : str(q.correctAnswer, 1_500);
  // Une question sans réponse vérifiable est retirée plutôt que montrée fausse.
  if (!prompt) return null;
  if (type === "qcm" && (options.length < 2 || !correctAnswer || new Set(options).size !== options.length)) return null;
  if (type === "true_false" && typeof q.isTrue !== "boolean") return null;
  if (type === "ordering" && orderItems.length < 3) return null;
  if (type === "matching" && pairs.length < 2) return null;
  if (!["ordering", "matching"].includes(type) && !correctAnswer) return null;
  return {
    type,
    prompt,
    ...(type === "qcm" && { options, correctIndex }),
    ...(type === "true_false" && { isTrue: q.isTrue }),
    ...(type === "ordering" && { orderItems }),
    ...(type === "matching" && { pairs }),
    ...(str(q.codeOrFormula, 2_000) && { codeOrFormula: str(q.codeOrFormula, 2_000) }),
    correctAnswer: correctAnswer || undefined,
    explanation: str(q.explanation, 2_000),
    hint: str(q.hint, 400),
    trap: str(q.trap, 400),
    methodNote: str(q.methodNote, 400),
  };
}

async function makeQuiz(env: Env, userId: string, b: Json) {
  const subject = str(b.subject, 120, "Général");
  const chapter = str(b.chapter, 200);
  const difficulty = pick(b.difficulty, LEVELS, "Intermédiaire");
  const count = clamp(b.count, 3, 12, 8);
  const types = strings(b.selectedTypes, 8).filter((t) => QUIZ_TYPES.includes(t));
  const source = str(b.sourceText, 16_000);
  const out = await generate(env, userId, {
    task: `Écris un quiz de ${count} questions pour faire travailler la mémoire et la compréhension.
Mélange rappel, application et question « pourquoi ». Des choix faux mais plausibles, tirés d'erreurs réelles d'élèves. Une seule bonne réponse.
qcm : options et correctIndex (à partir de 0). true_false : isTrue. ordering : orderItems dans le bon ordre. matching : pairs. Autres : correctAnswer courte.
Refais chaque calcul avant d'écrire la réponse. explanation dit pourquoi la réponse est juste et pourquoi l'erreur fréquente est fausse.`,
    text: `Matière : ${subject}\nChapitre : ${chapter || "au choix"}\nDifficulté : ${difficulty}\nNiveau : ${str(b.academicTier, 60, "lycée")}\nFormats : ${(types.length ? types : ["qcm", "true_false", "qa", "cloze"]).join(", ")}\n${str(b.instructions, 800)}\n${source ? `Cours à utiliser, et rien d'autre :\n${source}` : ""}`,
    schema: S.obj({
      title: S.str(),
      questions: S.arr(
        S.obj(
          {
            type: S.one(...QUIZ_TYPES),
            prompt: S.str(),
            explanation: S.str(),
            hint: S.str(),
            trap: S.str(),
            options: S.arr(S.str()),
            correctIndex: S.num(),
            isTrue: S.bool(),
            orderItems: S.arr(S.str()),
            pairs: S.arr(S.obj({ left: S.str(), right: S.str() })),
            correctAnswer: S.str(),
            codeOrFormula: S.str(),
            methodNote: S.str(),
          },
          ["options", "correctIndex", "isTrue", "orderItems", "pairs", "correctAnswer", "codeOrFormula", "methodNote"]
        ),
        count
      ),
    }),
    maxTokens: 900 + count * 420,
  });
  const questions = list(out.questions, count).map(cleanQuestion).filter((q) => q !== null);
  if (questions.length < Math.min(3, count)) {
    throw new AiError(502, "Les questions créées n'étaient pas assez fiables. Réessaie avec un chapitre plus précis.", "AI_FORMAT");
  }
  return {
    title: str(out.title, 160, chapter ? `${subject} · ${chapter}` : subject),
    subject,
    chapter,
    difficulty,
    durationMinutes: Math.max(5, Math.round(questions.length * 1.5)),
    questions,
  };
}

async function quizAction(env: Env, userId: string, args: Json): Promise<Json> {
  const quiz = await makeQuiz(env, userId, args);
  return { kind: "create_quiz", quizId: newId("quiz-ai"), ...quiz, questionsCount: quiz.questions.length };
}

// ── Scan, écriture, documents ─────────────────────────────────────────────

const SCAN_SCHEMA = S.obj({
  title: S.str(),
  subject: S.str(),
  chapter: S.str(),
  summary: S.str(),
  plainTranscription: S.str("Tout le texte lu, sans rien ajouter"),
  markdownContent: S.str("Le même contenu mis en forme en Markdown, formules en LaTeX"),
  keyPoints: S.arr(S.str(), 10),
  keyFormulas: S.arr(S.str(), 10),
  traps: S.arr(S.str(), 6),
  errorsAndTips: S.arr(S.str(), 6),
});

const CORRECT_TASK = `Corrige ce travail d'élève. plainTranscription : ce qu'il a écrit, fidèlement. markdownContent : la correction, question par question (ce qui est juste, l'erreur précise et sa cause, la démarche complète refaite et vérifiée). errorsAndTips : une phrase par erreur, avec le réflexe à prendre. traps : ce qu'il faut retravailler. Bienveillant et exact. N'invente pas d'énoncé.`;

async function readPages(env: Env, userId: string, images: string[], text: string, hints: string, correct = false) {
  const out = await generate(env, userId, {
    think: correct,
    task: correct ? CORRECT_TASK : `Transcris fidèlement ce document d'élève, puis aide à le réviser. Ne corrige pas en silence : note les erreurs repérées dans errorsAndTips. Écris [illisible] quand tu ne peux pas lire. N'invente aucun contenu.`,
    text: `${hints}\n${text ? `Texte déjà lu sur l'appareil, à relire et corriger avec prudence :\n${text}` : ""}`.trim() || "Transcris ce document.",
    images,
    schema: SCAN_SCHEMA,
    maxTokens: 5_000,
  });
  return {
    title: str(out.title, 200, "Document scanné"),
    subject: str(out.subject, 80, "Général"),
    chapter: str(out.chapter, 160),
    summary: str(out.summary, 2_000),
    plainTranscription: str(out.plainTranscription, 40_000),
    markdownContent: str(out.markdownContent, 40_000) || str(out.plainTranscription, 40_000),
    pageTranscriptions: [],
    keyPoints: strings(out.keyPoints, 10),
    keyFormulas: strings(out.keyFormulas, 10),
    traps: strings(out.traps, 6),
    errorsAndTips: strings(out.errorsAndTips, 6),
    aiContextPrompt: "",
    layoutZones: [],
    detectedDiagrams: [],
    source: "ai",
    pageCount: images.length || 1,
  };
}

/** Accepte les différents formats d'envoi des écrans de scan. */
function pagesOf(b: Json): string[] {
  const single = b.imageBase64 ?? b.base64 ?? b.imageDataUrl;
  const pages = list(b.pages ?? b.images, MAX_IMAGES) as (Json | string)[];
  return [...(single ? [{ base64: single, mimeType: b.mimeType } as Json] : []), ...pages]
    .map((p) => {
      const item: Json = typeof p === "string" ? { base64: p } : p ?? {};
      const data = item.base64 ?? item.imageBase64 ?? item.dataUrl;
      const mime = /^data:([^;,]+)/.exec(str(data, 60))?.[1] ?? item.mimeType;
      return imageUrl(mime, data);
    })
    .filter((u) => u !== null)
    .slice(0, MAX_IMAGES);
}

// ── Autres aides ──────────────────────────────────────────────────────────

type Handler = (env: Env, userId: string, b: Json) => Promise<Json>;

const text = (b: Json, key: string, max = 6_000) => str(b[key], max);
const lines = (o: Json) =>
  Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k} : ${v}`).join("\n");

const ROUTES: Record<string, Handler> = {
  "/api/learning/quiz/generate": makeQuiz,

  "/api/flashcards/generate": async (env, userId, b) => {
    const count = clamp(b.count, 3, 20, 8);
    const out = await generate(env, userId, {
      task: `Écris ${count} flashcards. Une seule idée par carte, question précise, réponse courte et exacte. Au moins un tiers de cartes « pourquoi », « comment reconnaître » ou application. hintCue : un indice qui ne donne pas la réponse. deepExplanation : 2 phrases simples.`,
      text: lines({ Matière: text(b, "subject", 120), Chapitre: text(b, "chapter", 160), Difficulté: text(b, "difficulty", 40), Style: strings(b.types, 4).join(", "), "Cours à utiliser": text(b, "sourceText", 16_000) }),
      schema: S.obj({
        title: S.str(),
        description: S.str(),
        cards: S.arr(S.obj({ front: S.str(), back: S.str(), hintCue: S.str(), deepExplanation: S.str() }), count),
      }),
      maxTokens: 600 + count * 260,
    });
    return {
      title: str(out.title, 160),
      description: str(out.description, 400),
      cards: (list(out.cards, count) as Json[])
        .filter((c) => str(c?.front, 800) && str(c?.back, 2_000))
        .map((c) => ({ type: "qa", front: str(c.front, 800), back: str(c.back, 2_000), hintCue: str(c.hintCue, 300), deepExplanation: str(c.deepExplanation, 1_000) })),
    };
  },

  "/api/learning/fiche/generate": async (env, userId, b) => {
    const out = await generate(env, userId, {
      task: `Écris une fiche de révision courte et aérée : l'essentiel d'abord, 3 à 5 parties de 120 mots au plus, un exemple résolu, les pièges. recallCues : 4 à 6 questions pour se tester sans regarder. feynmanPrompt : une consigne pour expliquer la notion à un débutant.`,
      text: lines({ Matière: text(b, "subject", 120), Chapitre: text(b, "chapter", 200), Titre: text(b, "title", 200), Niveau: text(b, "level", 60) || text(b, "academicTier", 60), Consignes: text(b, "instructions", 800), "Cours à utiliser": text(b, "sourceText", 16_000) }),
      schema: S.obj({
        title: S.str(), subject: S.str(), chapter: S.str(), level: S.str(), summary: S.str(), schemaNote: S.str(), feynmanPrompt: S.str(),
        recallCues: S.arr(S.obj({ question: S.str(), answer: S.str() }), 6),
        keyFormulas: S.arr(S.str(), 10),
        sections: S.arr(S.obj({ heading: S.str(), content: S.str() }), 6),
        traps: S.arr(S.str(), 6),
      }),
    });
    return out;
  },

  "/api/learning/feynman-check": async (env, userId, b) =>
    generate(env, userId, {
      task: `L'élève explique une notion avec ses mots. Compare avec la référence. masteryScore de 0 à 100 : juste, complet, clair. Dis d'abord ce qui est compris, puis ce qui manque, puis une seule correction précise et une seule prochaine action.`,
      text: lines({ Notion: text(b, "title", 200), Matière: text(b, "subject", 120), Niveau: text(b, "academicTier", 60), Référence: text(b, "referenceSummary"), "Explication de l'élève": text(b, "studentExplanation") }),
      schema: S.obj({ masteryScore: S.num(), understoodPoints: S.arr(S.str(), 5), missingConcepts: S.arr(S.str(), 5), precisionFix: S.str(), followUpTip: S.str() }),
      maxTokens: 1_200,
    }),

  "/api/annals/similar": async (env, userId, b) =>
    generate(env, userId, {
      task: `Écris un exercice nouveau, de même méthode et de même difficulté que le modèle, avec des valeurs et un contexte différents. Résous-le entièrement et vérifie chaque calcul. Ne le présente jamais comme un sujet officiel.`,
      text: lines({ Matière: text(b, "subject", 120), Chapitre: text(b, "chapter", 200), Titre: text(b, "title", 200), Modèle: text(b, "statement", 8_000), Méthode: text(b, "method", 3_000) }),
      schema: S.obj({ title: S.str(), statement: S.str(), correction: S.str(), method: S.str(), examinerTraps: S.arr(S.str(), 5) }),
      think: true,
      maxTokens: 6_000,
    }),

  "/api/annals/rubric": async (env, userId, b) =>
    generate(env, userId, {
      task: `Aide à démarrer cet exercice sans donner la solution : données, inconnues, méthode, deux indices de plus en plus précis, et un barème indicatif.`,
      text: lines({ Matière: text(b, "subject", 120), Titre: text(b, "title", 200), Énoncé: text(b, "statement", 8_000), Correction: text(b, "correction", 8_000) }),
      schema: S.obj({
        cadrageGuide: S.obj({ givens: S.arr(S.str(), 8), unknowns: S.arr(S.str(), 6), recommendedMethod: S.str() }),
        hint1: S.str(), hint2: S.str(),
        gradingRubric: S.arr(S.obj({ criterion: S.str(), points: S.num(), expectation: S.str() }), 8),
        juryTraps: S.arr(S.str(), 5),
      }),
      maxTokens: 2_000,
    }),

  "/api/tasks/auto": async (env, userId, b) => {
    const out = await generate(env, userId, {
      task: `Transforme la demande en tâches d'étude courtes (30 à 50 minutes), concrètes, réparties sur plusieurs jours si c'est utile. dueDate au format AAAA-MM-JJ, ou chaîne vide. Date du jour : ${today()}.`,
      text: lines({ Demande: text(b, "instruction", 2_000), Contexte: text(b, "recentContext", 3_000), Matières: strings(b.subjects, 20, 80).join(", ") }),
      schema: S.obj({
        tasks: S.arr(S.obj({ title: S.str(), subject: S.str(), description: S.str(), priority: S.one("low", "medium", "high"), dueDate: S.str(), subtasks: S.arr(S.str(), 6) }), 8),
      }),
      maxTokens: 1_800,
    });
    return { tasks: list(out.tasks, 8) };
  },

  "/api/explain": async (env, userId, b) => {
    const mode = pick(b.mode, ["explain", "dissect", "schema", "hypotheses"], "explain");
    const goals: Record<string, string> = {
      explain: "Explique ce passage simplement, avec un exemple concret.",
      dissect: "Décompose cette formule ou cette phrase : rôle de chaque élément, unités, conditions d'emploi.",
      schema: "Explique avec un schéma en texte : étapes et flèches.",
      hypotheses: "Donne les conditions d'emploi, et ce qui se passe si l'une d'elles manque.",
    };
    const out = await generate(env, userId, {
      task: `${goals[mode]} 180 mots au plus.`,
      text: lines({ Matière: text(b, "subject", 120), Niveau: text(b, "academicTier", 60), Passage: text(b, "text", 4_000), Contexte: text(b, "context", 4_000) }),
      schema: S.obj({ explanation: S.str() }),
      maxTokens: 1_000,
    });
    return { explanation: str(out.explanation, 6_000), mode };
  },

  "/api/tableau/answer": async (env, userId, b) => {
    const language = b.language === "en" ? "en" : "fr";
    const out = await generate(env, userId, {
      task: `L'élève pose une question pendant la leçon au tableau. Réponds en 2 à 4 phrases faites pour être lues à voix haute, sans LaTeX, en ${language === "en" ? "anglais" : "français"}.`,
      text: lines({ Leçon: text(b, "title", 200), Étape: text(b, "currentStepLabel", 200), Texte: text(b, "currentStepText", 2_000), Tableau: text(b, "boardContext", 4_000), Question: text(b, "question", 1_000) }),
      schema: S.obj({ answer: S.str() }),
      maxTokens: 500,
    });
    return { answer: str(out.answer, 2_000), language };
  },

  "/api/documents/summarize": async (env, userId, b) => {
    const files = await readAttachments(env, [{ name: b.fileName, mimeType: b.mimeType, base64: b.base64 }]);
    const out = await generate(env, userId, {
      task: "Résume ce document pour réviser : idée générale, points clés, formules, pièges. Uniquement ce qui s'y trouve.",
      text: `${text(b, "instructions", 800)}\n${files.text}`.trim() || "Résume ce document.",
      images: files.images,
      schema: S.obj({ title: S.str(), subject: S.str(), chapter: S.str(), summary: S.str(), keyPoints: S.arr(S.str(), 12), keyFormulas: S.arr(S.str(), 10), traps: S.arr(S.str(), 6) }),
      maxTokens: 2_500,
    });
    return { ...out, sourceFileName: text(b, "fileName", 200) };
  },

  "/api/scanner/transcribe": async (env, userId, b) => ({
    ...(await readPages(env, userId, pagesOf(b), text(b, "localText", 20_000), lines({ "Type de document": text(b, "documentType", 80), Titre: text(b, "titleHint", 200) }))),
    mode: str(b.mode, 40),
  }),
  "/api/handwriting/process": async (env, userId, b) => ({
    ...(await readPages(env, userId, pagesOf(b), text(b, "localText", 20_000), lines({ Consigne: text(b, "prompt", 2_000) || text(b, "titleHint", 300), "Éléments du tableau": text(b, "elementsSummary", 3_000), Énoncé: text(b, "statement", 4_000) }), b.correct === true)),
    mode: str(b.mode, 40),
  }),
};

/** Dictée par le serveur : seulement pour les navigateurs sans reconnaissance vocale. */
async function transcribe(env: Env, userId: string, b: Json): Promise<Response> {
  const audio = rawBase64(b.audioBase64);
  if (!audio || audio.length > 2_700_000) return fail(413, "Enregistrement vide ou trop long (2 minutes au plus).");
  const budget = await reserve(env, userId, 95);
  try {
    const out = (await run(env)(SPEECH_MODEL, { audio, language: b.language === "en" ? "en" : "fr" })) as {
      text?: string;
      transcription_info?: { duration?: number };
    };
    const minutes = (out.transcription_info?.duration ?? 60) / 60;
    await budget.settle(Math.max(5, minutes * 47));
    const transcript = str(out.text, 20_000);
    return json({ transcript, text: transcript });
  } catch (err) {
    await budget.refund();
    console.error("Dictée", err instanceof Error ? err.message : err);
    return fail(503, "La dictée n'a pas marché. Réessaie ou écris ton texte.", { code: "AI_BUSY" });
  }
}

export async function aiStatus(env: Env, userId: string) {
  const plus = await hasPlus(env, userId);
  const [used, app] = await Promise.all([read(env.DB, userBucket(userId)), read(env.DB, appBucket())]);
  return { enabled: aiOn(env), used, limit: plus ? AI_LIMITS.plus : AI_LIMITS.free, available: aiOn(env) && app < neuronCap(env) };
}

export const aiModels = (env: Env) =>
  aiOn(env)
    ? {
        ok: true,
        updatedAt: Date.now(),
        geminiConnected: true,
        defaultModelId: "xelup",
        fastModelId: "xelup",
        providers: [{ id: "xelup", name: "XELUP", connected: true, modelCount: 1 }],
        models: [
          {
            id: "xelup",
            name: "Assistant XELUP",
            providerId: "xelup",
            provider: "XELUP",
            description: "Pour comprendre, s'entraîner et réviser.",
            speed: 4,
            intelligence: 4,
            accent: "#ff8a4c",
            recommended: true,
            isFast: true,
          },
        ],
      }
    : { ok: true, updatedAt: Date.now(), geminiConnected: false, providers: [], models: [] };

/** Renvoie null si l'adresse ne concerne pas l'assistant. */
export async function handleAi(request: Request, env: Env, userId: string, path: string, ctx: ExecutionContext): Promise<Response | null> {
  if (path === "/api/tts" || path === "/api/tts-stream") {
    // La lecture à voix haute utilise la voix de l'appareil, gratuite et disponible hors ligne.
    return fail(429, "Voix de l'appareil utilisée.", { code: "TTS_QUOTA_EXCEEDED", fallbackRecommended: true });
  }
  const route = ROUTES[path];
  if (!route && path !== "/api/chat" && path !== "/api/transcribe") return null;
  if (request.method !== "POST") return fail(405, "Méthode refusée.");
  if (!aiOn(env)) return fail(503, "L'assistant IA est désactivé pour le moment.", { code: "AI_DISABLED" });
  const body = await readJson(request, MAX_BODY);
  if (!body) return fail(413, "Envoi illisible ou trop volumineux (6 Mo au plus).");
  try {
    if (path === "/api/chat") return await chat(env, userId, body, ctx);
    if (path === "/api/transcribe") return await transcribe(env, userId, body);
    return json(await route(env, userId, body));
  } catch (err) {
    if (err instanceof AiError) return fail(err.status, err.message, { code: err.code });
    throw err;
  }
}
