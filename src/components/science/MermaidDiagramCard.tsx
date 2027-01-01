"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import mermaid from "mermaid";

let mermaidInitialized = false;

function ensureMermaidInit() {
  if (mermaidInitialized) return;
  mermaidInitialized = true;
  mermaid.initialize({
    startOnLoad: false,
    theme: "dark",
    securityLevel: "strict",
    fontFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    flowchart: {
      useMaxWidth: true,
      htmlLabels: true,
      curve: "basis",
      nodeSpacing: 34,
      rankSpacing: 42,
      padding: 14,
    },
    themeVariables: {
      background: "#0c0d10",
      primaryColor: "#1b1d24",
      primaryTextColor: "#f4f4f5",
      primaryBorderColor: "#52525b",
      lineColor: "#a1a1aa",
      secondaryColor: "#16171d",
      tertiaryColor: "#121318",
      nodeTextColor: "#f4f4f5",
      edgeLabelBackground: "#14151a",
      fontSize: "13px",
    },
  });
}

/**
 * Sanitizes common AI-generated Mermaid syntax issues (unquoted parentheses/colons/accents
 * inside node brackets or edge pipes) so biological/physics flowcharts render reliably.
 */
function sanitizeMermaidSource(raw: string): string {
  const lines = raw
    .trim()
    .replace(/[“”]/g, '"')
    .replace(/[’]/g, "'")
    .split("\n");

  const processed = lines.map((line) => {
    const trimmed = line.trim();
    if (
      !trimmed ||
      trimmed.startsWith("%%") ||
      trimmed.startsWith("subgraph") ||
      trimmed === "end" ||
      trimmed.startsWith("classDef") ||
      trimmed.startsWith("class ") ||
      trimmed.startsWith("style ") ||
      trimmed.startsWith("linkStyle") ||
      trimmed.startsWith("direction ")
    ) {
      return line;
    }

    // Quote unquoted edge labels: -->|text| -> -->|"text"|
    let out = line.replace(
      /\|([^"|\n][^|\n]*)\|/g,
      (_m, inner: string) => `|"${inner.replace(/"/g, "'").trim()}"|`
    );

    // Quote unquoted rectangular node labels: ID[Label (detail)] -> ID["Label (detail)"]
    out = out.replace(
      /\b([A-Za-z_][A-Za-z0-9_-]*)\[([^"\[\]\n][^\[\]\n]*)\]/g,
      (_m, id: string, label: string) => {
        if (label.startsWith("[") || label.startsWith("(") || label.startsWith("/")) {
          return _m;
        }
        return `${id}["${label.replace(/"/g, "'").trim()}"]`;
      }
    );

    // Quote unquoted rounded node labels: ID(Label) -> ID("Label")
    out = out.replace(
      /\b([A-Za-z_][A-Za-z0-9_-]*)\(([^"()\n][^()\n]*)\)/g,
      (_m, id: string, label: string) => {
        if (label.startsWith("(") || label.startsWith("[")) return _m;
        return `${id}("${label.replace(/"/g, "'").trim()}")`;
      }
    );

    // Quote unquoted diamond node labels: ID{Label} -> ID{"Label"}
    out = out.replace(
      /\b([A-Za-z_][A-Za-z0-9_-]*)\{([^"{}\n][^{}\n]*)\}/g,
      (_m, id: string, label: string) => {
        if (label.startsWith("{")) return _m;
        return `${id}{"${label.replace(/"/g, "'").trim()}"}`;
      }
    );

    return out;
  });

  return processed.join("\n");
}

export const MermaidDiagramCard = React.memo(function MermaidDiagramCard({
  code,
}: {
  code: string;
}) {
  const reactId = useId();
  const baseId = `mermaid-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const seqRef = useRef(0);
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const rawSource = code.trim();
    if (!rawSource) return;

    ensureMermaidInit();
    seqRef.current += 1;
    const renderId = `${baseId}-${seqRef.current}`;
    const sanitized = sanitizeMermaidSource(rawSource);

    const attemptRender = async () => {
      try {
        const res = await mermaid.render(renderId, sanitized);
        if (!cancelled) {
          setSvg(res.svg);
          setError(false);
        }
      } catch {
        // Clean up any error SVG Mermaid leaves in document.body
        document.getElementById(`d${renderId}`)?.remove();
        document.getElementById(renderId)?.remove();

        try {
          const fallbackRes = await mermaid.render(`${renderId}-raw`, rawSource);
          if (!cancelled) {
            setSvg(fallbackRes.svg);
            setError(false);
          }
        } catch {
          document.getElementById(`d${renderId}-raw`)?.remove();
          document.getElementById(`${renderId}-raw`)?.remove();
          if (!cancelled) {
            setError(true);
          }
        }
      }
    };

    void attemptRender();

    return () => {
      cancelled = true;
    };
  }, [code, baseId]);

  if (error) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{code}</code>
      </pre>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex items-center gap-2 border-b border-white/[0.07] pb-2 text-xs">
        <span className="font-medium text-violet-300">Schéma scientifique</span>
      </div>
      {svg ? (
        <div
          className="no-scrollbar flex justify-center overflow-x-auto [&_svg]:h-auto [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="py-6 text-center text-xs text-white/45">
          Rendu du schéma…
        </div>
      )}
    </div>
  );
});
