import { type AiStatusState } from "../components/AiStatus";
import { type WorkspaceAction } from "../types/chat";

export type ChatSseEvent =
  | { type: "status"; state: AiStatusState; detail?: string }
  | { type: "chunk"; text: string; isThought?: boolean }
  | { type: "action"; action: WorkspaceAction }
  | { type: "done"; elapsed: number }
  | { type: "error"; error: string; elapsed?: number };

export async function consumeChatStream(
  response: Response,
  onEvent: (event: ChatSseEvent) => void
): Promise<void> {
  if (!response.ok) {
    let msg = `Erreur serveur (${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // ignore non-json body
    }
    throw new Error(msg);
  }

  if (!response.body) {
    throw new Error("Flux de réponse vide.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      if (!frame.trim()) continue;
      const lines = frame.split("\n");
      let eventName = "message";
      const dataLines: string[] = [];

      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }

      const raw = dataLines.join("\n");
      if (!raw) continue;

      try {
        const payload = JSON.parse(raw) as Record<string, unknown>;
        if (eventName === "status") {
          onEvent({
            type: "status",
            state: (payload.state as AiStatusState) ?? "thinking",
            detail:
              typeof payload.detail === "string" ? payload.detail : undefined,
          });
        } else if (eventName === "chunk") {
          onEvent({
            type: "chunk",
            text: typeof payload.text === "string" ? payload.text : "",
            isThought: Boolean(payload.isThought),
          });
        } else if (eventName === "action" && payload.kind) {
          onEvent({
            type: "action",
            action: payload as unknown as WorkspaceAction,
          });
        } else if (eventName === "done") {
          onEvent({
            type: "done",
            elapsed: typeof payload.elapsed === "number" ? payload.elapsed : 0,
          });
        } else if (eventName === "error") {
          onEvent({
            type: "error",
            error:
              typeof payload.error === "string"
                ? payload.error
                : "Une erreur est survenue.",
            elapsed:
              typeof payload.elapsed === "number" ? payload.elapsed : undefined,
          });
        }
      } catch {
        // ignore partial frame
      }
    }
  }
}
