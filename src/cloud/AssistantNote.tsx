import { useEffect, useState } from "react";
import { IS_CLOUD, cloudFetch } from "./net.ts";

interface Status {
  enabled: boolean;
  used: number;
  limit: number;
  available: boolean;
}

/** Ligne sous la zone de message : rappel de prudence, et demandes restantes quand il en reste peu. */
export function AssistantNote({ refresh }: { refresh: unknown }) {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    if (!IS_CLOUD) return;
    let live = true;
    cloudFetch("/api/ai/status")
      .then((res) => (res.ok ? (res.json() as Promise<Status>) : null))
      .then((next) => live && setStatus(next))
      .catch(() => {});
    return () => void (live = false);
  }, [refresh]);

  const left = status ? Math.max(0, status.limit - status.used) : null;
  const text = !status
    ? "L'assistant peut se tromper. Vérifie avec ton cours."
    : !status.enabled
      ? "L'assistant est éteint. Le scan, la dictée, les cartes, les quiz et les fiches fonctionnent sans lui."
      : left === 0
        ? "Tu as utilisé toutes tes demandes du jour. Elles reviennent demain ; tes cartes et tes quiz restent disponibles."
        : !status.available
          ? "L'assistant a beaucoup servi aujourd'hui et se repose jusqu'à demain. Tout le reste fonctionne."
          : left! <= 5
            ? `Il te reste ${left} demande${left === 1 ? "" : "s"} aujourd'hui.`
            : "L'assistant peut se tromper. Vérifie avec ton cours.";
  return (
    <p role="status" className="mt-2 text-center text-xs text-[var(--foreground-muted)]">
      {text}
    </p>
  );
}
