"use client";

import React, { useMemo } from "react";
import { JSXGraphStudio, type JSXGraphModuleId, type JSXGraphStudioSpec } from "./JSXGraphStudio";

function parseGeoSpec(raw: string): JSXGraphStudioSpec | null {
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith("{")) return null;
  try {
    return JSON.parse(trimmed.replace(/,\s*([}\]])/g, "$1")) as JSXGraphStudioSpec;
  } catch {
    return null;
  }
}

export const InteractiveGeometryCard = React.memo(function InteractiveGeometryCard({
  code,
  defaultMode,
}: {
  code: string;
  defaultMode?: JSXGraphModuleId;
}) {
  const spec = useMemo(() => parseGeoSpec(code), [code]);

  if (!spec && code.trim().startsWith("{")) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--foreground)]">
        <code>{code}</code>
      </pre>
    );
  }

  return (
    <JSXGraphStudio
      className="my-3"
      initialMode={defaultMode || "vectors"}
      spec={spec}
      transparent={true}
      compact={true}
      allowModeSwitch={false}
    />
  );
});
