"use client";

import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import { create, all } from "mathjs";
import { Calculator, CornerDownLeft, Delete, PlusCircle, X } from "lucide-react";
import type { ColorThemeMode } from "../types/themeMode";

const math = create(all, {});

export interface TableauCalculatorProps {
  themeMode: ColorThemeMode;
  accentHex: string;
  onClose: () => void;
  onInsertToBoard: (formattedText: string) => void;
}

type FractionPart = "num" | "den";

interface VisualToken {
  kind: "text" | "frac";
  value: string;
  num?: string;
  den?: string;
}

function tokenizeDisplay(expr: string): VisualToken[] {
  const tokens: VisualToken[] = [];
  const regex = /\\frac\{([^{}]+)\}\{([^{}]+)\}|(\d+(?:\.\d+)?|[a-zA-Zπ])\/(\d+(?:\.\d+)?|[a-zA-Zπ])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(expr)) !== null) {
    if (m.index > last) {
      tokens.push({ kind: "text", value: expr.slice(last, m.index) });
    }
    const num = (m[1] ?? m[3] ?? "").trim();
    const den = (m[2] ?? m[4] ?? "").trim();
    tokens.push({ kind: "frac", value: m[0], num, den });
    last = m.index + m[0].length;
  }
  if (last < expr.length) {
    tokens.push({ kind: "text", value: expr.slice(last) });
  }
  return tokens;
}

function toMathjsExpression(raw: string): string {
  return raw
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "(($1)/($2))")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/π/g, "pi")
    .replace(/√\(([^)]+)\)/g, "sqrt($1)")
    .replace(/√(\d+(?:\.\d+)?)/g, "sqrt($1)")
    .replace(/,/g, ".");
}

function formatNumberFr(val: unknown): string {
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "Indéfini";
    if (Math.abs(val) < 1e-12) return "0";
    const rounded = Math.round(val * 1e6) / 1e6;
    return String(rounded).replace(".", ",");
  }
  if (typeof val === "object" && val !== null && "toString" in val) {
    return String(val);
  }
  return String(val ?? "");
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function tryExactFraction(val: number): { num: number; den: number } | null {
  if (!Number.isFinite(val) || Math.abs(val) > 1e6) return null;
  if (Number.isInteger(val)) return null;
  const maxDen = 120;
  for (let d = 2; d <= maxDen; d++) {
    const n = val * d;
    if (Math.abs(n - Math.round(n)) < 1e-7) {
      const g = gcd(n, d);
      const sn = Math.round(n) / g;
      const sd = d / g;
      if (sd > 1) return { num: sn, den: sd };
    }
  }
  return null;
}

export const TableauCalculator: React.FC<TableauCalculatorProps> = ({
  themeMode,
  accentHex,
  onClose,
  onInsertToBoard,
}) => {
  const isLight = themeMode === "light";
  const [expr, setExpr] = useState("1/2 + 3/4");
  const [fracOpen, setFracOpen] = useState(false);
  const [fracNum, setFracNum] = useState("1");
  const [fracDen, setFracDen] = useState("2");
  const [activePart, setActivePart] = useState<FractionPart>("num");
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [lastExactFrac, setLastExactFrac] = useState<{
    num: number;
    den: number;
  } | null>(null);

  const tokens = useMemo(() => tokenizeDisplay(expr), [expr]);

  const append = (token: string) => {
    if (fracOpen) {
      if (activePart === "num") setFracNum((p) => (p === "0" ? token : p + token));
      else setFracDen((p) => (p === "0" ? token : p + token));
      return;
    }
    setExpr((p) => p + token);
    setLastResult(null);
    setLastExactFrac(null);
  };

  const handleBackspace = () => {
    if (fracOpen) {
      if (activePart === "num") setFracNum((p) => p.slice(0, -1));
      else setFracDen((p) => p.slice(0, -1));
      return;
    }
    setExpr((p) => {
      const fracEnd = p.match(/\\frac\{[^{}]*\}\{[^{}]*\}$/);
      if (fracEnd) return p.slice(0, -fracEnd[0].length);
      return p.slice(0, -1);
    });
    setLastResult(null);
    setLastExactFrac(null);
  };

  const handleClear = () => {
    if (fracOpen) {
      setFracNum("");
      setFracDen("");
      setActivePart("num");
      return;
    }
    setExpr("");
    setLastResult(null);
    setLastExactFrac(null);
  };

  const commitFraction = () => {
    const n = fracNum.trim() || "1";
    const d = fracDen.trim() || "1";
    setExpr((p) => `${p}\\frac{${n}}{${d}}`);
    setFracOpen(false);
    setFracNum("");
    setFracDen("");
    setActivePart("num");
    setLastResult(null);
    setLastExactFrac(null);
  };

  const handleEvaluate = () => {
    const cleaned = toMathjsExpression(expr.trim());
    if (!cleaned) return;
    try {
      const evaluated = math.evaluate(cleaned);
      setLastResult(formatNumberFr(evaluated));
      if (typeof evaluated === "number") {
        setLastExactFrac(tryExactFraction(evaluated));
      } else {
        setLastExactFrac(null);
      }
    } catch {
      setLastResult("Expression invalide");
      setLastExactFrac(null);
    }
  };

  const handleInsert = () => {
    const base = expr.trim();
    if (!base) return;
    const prettyBase = base.replace(
      /(\d+(?:\.\d+)?|[a-zA-Zπ])\/(\d+(?:\.\d+)?|[a-zA-Zπ])/g,
      "\\frac{$1}{$2}"
    );
    const out =
      lastResult && lastResult !== "Expression invalide"
        ? lastExactFrac
          ? `${prettyBase} = \\frac{${lastExactFrac.num}}{${lastExactFrac.den}}`
          : `${prettyBase} = ${lastResult}`
        : prettyBase;
    onInsertToBoard(out);
  };

  const surfaceCls = isLight
    ? "border-black/10 bg-white/96 text-slate-900 shadow-[0_18px_44px_-14px_rgba(15,23,42,0.22)]"
    : "border-white/14 bg-[#12151e]/96 text-white shadow-[0_22px_50px_-14px_rgba(0,0,0,0.88)]";
  const keyCls = isLight
    ? "border-black/8 bg-slate-100/90 text-slate-900 hover:bg-slate-200/90"
    : "border-white/8 bg-white/[0.06] text-white/92 hover:bg-white/[0.12]";
  const opCls = isLight
    ? "border-black/8 bg-sky-500/12 text-sky-800 hover:bg-sky-500/20"
    : "border-white/10 bg-white/[0.1] text-white hover:bg-white/[0.16]";

  return (
    <motion.div
      initial={{ opacity: 0, y: -8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.96 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      role="dialog"
      aria-label="Calculatrice visuelle"
      className={`pointer-events-auto fixed top-14 right-3 z-35 w-[296px] overflow-hidden rounded-[22px] border p-3.5 backdrop-blur-xl ${surfaceCls}`}
    >
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="size-4 shrink-0" style={{ color: accentHex }} />
          <span className="text-[12.5px] font-bold tracking-tight">
            Calculatrice visuelle
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la calculatrice"
          className={`inline-flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
            isLight ? "hover:bg-black/8" : "hover:bg-white/10"
          }`}
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Visual Stacked-Fraction Display */}
      <div
        className={`mb-2.5 flex min-h-[78px] flex-col justify-between rounded-2xl border px-3 py-2.5 ${
          isLight
            ? "border-black/8 bg-slate-50/95"
            : "border-white/10 bg-black/35"
        }`}
      >
        <div className="flex min-h-[34px] flex-wrap items-center justify-end gap-1 text-[16px] font-semibold leading-none">
          {tokens.length === 0 ? (
            <span className="text-xs font-normal opacity-45">
              Ex : 1/2 + 3/4
            </span>
          ) : (
            tokens.map((tok, i) =>
              tok.kind === "frac" ? (
                <span
                  key={i}
                  className="mx-0.5 inline-flex flex-col items-center justify-center align-middle leading-none"
                >
                  <span className="px-1 pb-0.5 text-[12px] font-bold tabular-nums">
                    {tok.num}
                  </span>
                  <span className="h-[1.5px] w-full min-w-[16px] rounded-full bg-current" />
                  <span className="px-1 pt-0.5 text-[12px] font-bold tabular-nums">
                    {tok.den}
                  </span>
                </span>
              ) : (
                <span key={i} className="whitespace-pre tabular-nums">
                  {tok.value}
                </span>
              )
            )
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-end gap-2 border-t border-current/10 pt-1.5">
          {lastResult !== null ? (
            <div className="flex items-center gap-2">
              {lastExactFrac && (
                <span
                  className="inline-flex flex-col items-center justify-center leading-none"
                  style={{ color: accentHex }}
                >
                  <span className="px-0.5 pb-0.5 text-[11px] font-bold tabular-nums">
                    {lastExactFrac.num}
                  </span>
                  <span
                    className="h-[1.5px] w-full min-w-[14px] rounded-full"
                    style={{ backgroundColor: accentHex }}
                  />
                  <span className="px-0.5 pt-0.5 text-[11px] font-bold tabular-nums">
                    {lastExactFrac.den}
                  </span>
                </span>
              )}
              <span className="text-sm font-bold tabular-nums">
                {lastExactFrac ? `≈ ${lastResult}` : `= ${lastResult}`}
              </span>
            </div>
          ) : (
            <span className="text-[10.5px] opacity-45">
              Utilisez « a/b » ou « ÷ » pour empiler
            </span>
          )}
        </div>
      </div>

      {/* Interactive Stacked Fraction Composer */}
      {fracOpen && (
        <div
          className={`mb-2.5 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
            isLight
              ? "border-sky-500/35 bg-sky-500/8"
              : "border-sky-400/35 bg-sky-400/10"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-medium opacity-75">Fraction</span>
            <div className="inline-flex flex-col items-center gap-1">
              <input
                type="text"
                value={fracNum}
                onFocus={() => setActivePart("num")}
                onChange={(e) => setFracNum(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (activePart === "num") setActivePart("den");
                    else commitFraction();
                  }
                }}
                placeholder="Num."
                className={`h-6 w-14 rounded-md border text-center text-xs font-bold outline-none ${
                  activePart === "num"
                    ? "border-sky-500 ring-1 ring-sky-500/40"
                    : "border-current/20"
                } ${isLight ? "bg-white text-slate-900" : "bg-black/40 text-white"}`}
              />
              <span className="h-[2px] w-16 rounded-full bg-current" />
              <input
                type="text"
                value={fracDen}
                onFocus={() => setActivePart("den")}
                onChange={(e) => setFracDen(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitFraction();
                  }
                }}
                placeholder="Dén."
                className={`h-6 w-14 rounded-md border text-center text-xs font-bold outline-none ${
                  activePart === "den"
                    ? "border-sky-500 ring-1 ring-sky-500/40"
                    : "border-current/20"
                } ${isLight ? "bg-white text-slate-900" : "bg-black/40 text-white"}`}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={commitFraction}
              style={{ backgroundColor: accentHex, color: "#0b0d12" }}
              className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
            >
              <CornerDownLeft className="size-3" />
              OK
            </button>
            <button
              type="button"
              onClick={() => setFracOpen(false)}
              className="cursor-pointer rounded-lg px-2 py-0.5 text-[10.5px] opacity-65 hover:opacity-100"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Keypad */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setFracOpen(true);
            setActivePart("num");
          }}
          title="Saisir une fraction empilée (numérateur / dénominateur)"
          className={`flex h-10 cursor-pointer flex-col items-center justify-center rounded-xl border text-[10px] font-bold leading-none transition-colors ${opCls}`}
        >
          <span>a</span>
          <span className="my-[1.5px] h-[1.5px] w-3.5 bg-current" />
          <span>b</span>
        </button>
        <button
          type="button"
          onClick={() => append("√(")}
          className={`h-10 cursor-pointer rounded-xl border text-xs font-semibold transition-colors ${opCls}`}
        >
          √
        </button>
        <button
          type="button"
          onClick={() => append("^")}
          className={`h-10 cursor-pointer rounded-xl border text-xs font-semibold transition-colors ${opCls}`}
        >
          xʸ
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="h-10 cursor-pointer rounded-xl border border-rose-500/25 bg-rose-500/12 text-xs font-bold text-rose-500 transition-colors hover:bg-rose-500/20"
        >
          AC
        </button>

        {["(", ")", "π"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => append(k)}
            className={`h-9 cursor-pointer rounded-xl border text-xs font-semibold transition-colors ${opCls}`}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            const trailingNum = expr.match(/(\d+(?:\.\d+)?|[a-zA-Zπ])$/);
            if (!fracOpen && trailingNum) {
              setExpr((p) => p.slice(0, -trailingNum[0].length));
              setFracNum(trailingNum[0]);
              setFracDen("");
              setActivePart("den");
              setFracOpen(true);
            } else {
              setFracOpen(true);
              setActivePart("num");
            }
          }}
          title="Diviser en fraction visuelle"
          className={`h-9 cursor-pointer rounded-xl border text-sm font-bold transition-colors ${opCls}`}
        >
          ÷
        </button>

        {["7", "8", "9"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => append(k)}
            className={`h-9 cursor-pointer rounded-xl border text-sm font-semibold tabular-nums transition-colors ${keyCls}`}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={() => append(" × ")}
          className={`h-9 cursor-pointer rounded-xl border text-sm font-bold transition-colors ${opCls}`}
        >
          ×
        </button>

        {["4", "5", "6"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => append(k)}
            className={`h-9 cursor-pointer rounded-xl border text-sm font-semibold tabular-nums transition-colors ${keyCls}`}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={() => append(" − ")}
          className={`h-9 cursor-pointer rounded-xl border text-sm font-bold transition-colors ${opCls}`}
        >
          −
        </button>

        {["1", "2", "3"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => append(k)}
            className={`h-9 cursor-pointer rounded-xl border text-sm font-semibold tabular-nums transition-colors ${keyCls}`}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={() => append(" + ")}
          className={`h-9 cursor-pointer rounded-xl border text-sm font-bold transition-colors ${opCls}`}
        >
          +
        </button>

        <button
          type="button"
          onClick={() => append("0")}
          className={`h-9 cursor-pointer rounded-xl border text-sm font-semibold tabular-nums transition-colors ${keyCls}`}
        >
          0
        </button>
        <button
          type="button"
          onClick={() => append(".")}
          className={`h-9 cursor-pointer rounded-xl border text-sm font-bold transition-colors ${keyCls}`}
        >
          ,
        </button>
        <button
          type="button"
          onClick={handleBackspace}
          aria-label="Effacer"
          className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border transition-colors ${keyCls}`}
        >
          <Delete className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={handleEvaluate}
          style={{ backgroundColor: accentHex, color: "#0b0d12" }}
          className="h-9 cursor-pointer rounded-xl text-sm font-bold transition-opacity hover:opacity-90"
        >
          =
        </button>
      </div>

      {/* Insert onto board */}
      <button
        type="button"
        onClick={handleInsert}
        disabled={!expr.trim()}
        className={`mt-2.5 inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-[12px] font-semibold transition-colors disabled:opacity-40 ${
          isLight
            ? "border-black/10 bg-slate-900 text-white hover:bg-slate-800"
            : "border-white/15 bg-white text-slate-950 hover:bg-white/90"
        }`}
      >
        <PlusCircle className="size-3.5" />
        <span>Insérer sur le tableau</span>
      </button>
    </motion.div>
  );
};
