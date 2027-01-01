import { scanDocument } from "./scanDocument.ts";

export interface ExerciseCorrectionResult {
  transcription: string;
  correctionMarkdown: string;
  errorsFound: string[];
  scoreLabel?: string;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("Lecture du fichier impossible"));
    reader.readAsDataURL(file);
  });
}

export async function correctExerciseFile(
  file: File,
  options?: { subject?: string; contextTitle?: string }
): Promise<ExerciseCorrectionResult> {
  const base64 = await fileToBase64(file);
  const mimeType = file.type || "image/jpeg";
  const data = (await scanDocument([{ mimeType, base64, name: file.name }], {
    route: "/api/handwriting/process",
    body: {
      mode: "analyze",
      correct: true,
      source: "scanner",
      titleHint: options?.contextTitle
        ? `Correction — ${options.contextTitle} (${options.subject || "Général"})`
        : `Correction — ${file.name}`,
    },
  })) as {
    title?: string;
    plainTranscription?: string;
    markdownContent?: string;
    summary?: string;
    errorsAndTips?: string[];
    local?: boolean;
  };

  if (data.local) {
    return {
      transcription: (data.plainTranscription || "").trim(),
      correctionMarkdown: `**La correction a besoin de l'assistant, indisponible pour le moment.** Voici le texte lu sur ton appareil :\n\n${data.markdownContent ?? ""}`,
      errorsFound: [],
    };
  }

  const transcription = (data.plainTranscription || "").trim();
  const tipsBlock =
    Array.isArray(data.errorsAndTips) && data.errorsAndTips.length > 0
      ? `\n\n### Erreurs & conseils\n${data.errorsAndTips.map((t) => `- ${t}`).join("\n")}`
      : "";

  const correctionMarkdown = `${(
    data.markdownContent ||
    data.summary ||
    transcription ||
    "Correction terminée."
  ).trim()}${tipsBlock}`;

  return {
    transcription,
    correctionMarkdown,
    errorsFound: Array.isArray(data.errorsAndTips) ? data.errorsAndTips : [],
  };
}
