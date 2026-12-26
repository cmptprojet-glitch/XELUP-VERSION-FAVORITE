import { apiFetch } from "./requestGuard";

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
  const res = await apiFetch("/api/handwriting/process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pages: [{ mimeType, base64, name: file.name }],
      mode: "analyze",
      source: "scanner",
      complexity: "complex",
      documentType: "exercise_correction",
      subjectDomain: "all",
      titleHint: options?.contextTitle
        ? `Correction — ${options.contextTitle} (${options.subject || "Général"})`
        : `Correction — ${file.name}`,
    }),
  });

  if (!res.ok) {
    let msg = "Impossible de corriger cet exercice pour le moment.";
    try {
      const err = (await res.json()) as { error?: string };
      if (err?.error) msg = err.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const data = (await res.json()) as {
    title?: string;
    plainTranscription?: string;
    markdownContent?: string;
    summary?: string;
    errorsAndTips?: string[];
  };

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
