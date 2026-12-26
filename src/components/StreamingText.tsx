import React, { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { ScientificMarkdown } from "./ScientificMarkdown";
import { compileWhiteboardFromStream } from "../lib/whiteboard/whiteboard-compiler";

interface StreamingTextProps {
  text: string;
  animateOnMount?: boolean;
  isStreaming?: boolean;
  className?: string;
  onProgress?: () => void;
  onVisibleLengthChange?: (visibleLength: number) => void;
}

/**
 * Checks whether `pos` falls inside an open ```wb or ```whiteboard block
 * so the typewriter loop advances crisply through live whiteboard JSON commands.
 */
function isInsideWhiteboardFence(text: string, pos: number): boolean {
  const before = text.slice(0, pos);
  const openMatches = [...before.matchAll(/```(?:wb|whiteboard)\b/gi)];
  if (openMatches.length === 0) return false;
  const lastOpen = openMatches[openMatches.length - 1];
  const openIdx = (lastOpen.index ?? 0) + lastOpen[0].length;
  const closeIdx = before.indexOf("```", openIdx);
  return closeIdx === -1;
}

/**
 * Ensures character reveal never slices inside a `$...$`, `$$...$$`, `\(...\)`, or `\[...\]`
 * math expression so formulas always appear directly as rendered mathematical notation.
 */
function snapToMathBoundary(text: string, proposedLen: number): number {
  if (proposedLen >= text.length) return text.length;

  let i = 0;
  let inCodeFence = false;
  let inInlineCode = false;

  while (i < proposedLen) {
    if (text.startsWith("```", i) && !inInlineCode) {
      inCodeFence = !inCodeFence;
      i += 3;
      continue;
    }
    if (text[i] === "`" && !inCodeFence) {
      inInlineCode = !inInlineCode;
      i += 1;
      continue;
    }
    if (inCodeFence || inInlineCode) {
      i += 1;
      continue;
    }

    // Escaped character
    if (text[i] === "\\" && i + 1 < text.length) {
      const nextCh = text[i + 1];
      // Display \[ ... \]
      if (nextCh === "[") {
        const closeIdx = text.indexOf("\\]", i + 2);
        if (closeIdx === -1) return i;
        const end = closeIdx + 2;
        if (end > proposedLen) return end;
        i = end;
        continue;
      }
      // Inline \( ... \)
      if (nextCh === "(") {
        const closeIdx = text.indexOf("\\)", i + 2);
        if (closeIdx === -1) return i;
        const end = closeIdx + 2;
        if (end > proposedLen) return end;
        i = end;
        continue;
      }
      i += 2;
      continue;
    }

    // Display $$ ... $$
    if (text.startsWith("$$", i)) {
      const closeIdx = text.indexOf("$$", i + 2);
      if (closeIdx === -1) return i;
      const end = closeIdx + 2;
      if (end > proposedLen) return end;
      i = end;
      continue;
    }

    // Inline $ ... $
    if (text[i] === "$") {
      let search = i + 1;
      let closeIdx = -1;
      while (search < text.length) {
        if (text[search] === "\\" && search + 1 < text.length) {
          search += 2;
          continue;
        }
        if (text[search] === "\n") break;
        if (text[search] === "$") {
          closeIdx = search;
          break;
        }
        search += 1;
      }
      if (closeIdx === -1) return i;
      const end = closeIdx + 1;
      if (end > proposedLen) return end;
      i = end;
      continue;
    }

    i += 1;
  }

  return proposedLen;
}

export const StreamingText: React.FC<StreamingTextProps> = React.memo(({
  text,
  animateOnMount = false,
  isStreaming = false,
  className = "",
  onProgress,
  onVisibleLengthChange,
}) => {
  const reduced = useReducedMotion();
  const [visibleLength, setVisibleLength] = useState(() =>
    animateOnMount && !reduced ? 0 : text.length
  );
  const targetRef = useRef(text);
  const currentRef = useRef(animateOnMount && !reduced ? 0 : text.length);
  const onProgressRef = useRef(onProgress);
  const onVisibleLenRef = useRef(onVisibleLengthChange);
  const rafIdRef = useRef<number | null>(null);

  targetRef.current = text;
  onProgressRef.current = onProgress;
  onVisibleLenRef.current = onVisibleLengthChange;

  useEffect(() => {
    if (reduced) {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      currentRef.current = text.length;
      setVisibleLength(text.length);
      onVisibleLenRef.current?.(text.length);
      return;
    }

    if (text.length < currentRef.current) {
      currentRef.current = text.length;
      setVisibleLength(text.length);
      onVisibleLenRef.current?.(text.length);
      return;
    }

    if (currentRef.current >= text.length) return;

    // Keep the running animation loop intact across fast SSE chunks
    if (rafIdRef.current !== null) return;

    const tick = () => {
      const fullText = targetRef.current;
      const targetLen = fullText.length;
      const cur = currentRef.current;
      if (cur >= targetLen) {
        rafIdRef.current = null;
        return;
      }

      const backlog = targetLen - cur;
      const inWb = isInsideWhiteboardFence(fullText, cur);
      const baseStep = inWb
        ? Math.max(48, Math.min(180, Math.ceil(backlog * 0.45)))
        : Math.max(4, Math.min(40, Math.ceil(backlog * 0.18)));
      let proposed = Math.min(targetLen, cur + baseStep);
      if (inWb) {
        const nl = fullText.indexOf("\n", cur);
        if (nl !== -1 && nl + 1 <= cur + 260) {
          proposed = Math.max(proposed, nl + 1);
        }
      }
      const next = inWb ? proposed : snapToMathBoundary(fullText, proposed);

      if (next <= cur) {
        // Waiting for the closing math delimiter to arrive from stream
        rafIdRef.current = null;
        return;
      }

      currentRef.current = next;
      setVisibleLength(next);
      onVisibleLenRef.current?.(next);
      onProgressRef.current?.();

      if (next < targetLen) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [text, reduced]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  const shown = text.slice(0, visibleLength);
  const prose = useMemo(
    () => compileWhiteboardFromStream(shown).prose,
    [shown]
  );
  const isAnimating = !reduced && visibleLength < text.length;

  if (!prose.trim() && !isStreaming && !isAnimating) {
    return null;
  }

  return (
    <div className={className}>
      {prose.trim() ? (
        <ScientificMarkdown
          content={prose}
          isStreaming={isStreaming || isAnimating}
          showTableauSuggestion={!isStreaming && !isAnimating}
        />
      ) : null}
      {(isStreaming || isAnimating) && (
        <span
          aria-hidden="true"
          className="mt-1 inline-block h-1.5 w-1.5 rounded-full bg-[var(--foreground)]/70 animate-pulse"
        />
      )}
    </div>
  );
});
