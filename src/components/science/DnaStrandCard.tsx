"use client";

import React, { useMemo } from "react";

const CODON_TABLE: Record<string, { short: string; name: string }> = {
  UUU: { short: "Phe", name: "Phénylalanine" },
  UUC: { short: "Phe", name: "Phénylalanine" },
  UUA: { short: "Leu", name: "Leucine" },
  UUG: { short: "Leu", name: "Leucine" },
  CUU: { short: "Leu", name: "Leucine" },
  CUC: { short: "Leu", name: "Leucine" },
  CUA: { short: "Leu", name: "Leucine" },
  CUG: { short: "Leu", name: "Leucine" },
  AUU: { short: "Ile", name: "Isoleucine" },
  AUC: { short: "Ile", name: "Isoleucine" },
  AUA: { short: "Ile", name: "Isoleucine" },
  AUG: { short: "Met", name: "Méthionine (Initiation)" },
  GUU: { short: "Val", name: "Valine" },
  GUC: { short: "Val", name: "Valine" },
  GUA: { short: "Val", name: "Valine" },
  GUG: { short: "Val", name: "Valine" },
  UCU: { short: "Ser", name: "Sérine" },
  UCC: { short: "Ser", name: "Sérine" },
  UCA: { short: "Ser", name: "Sérine" },
  UCG: { short: "Ser", name: "Sérine" },
  CCU: { short: "Pro", name: "Proline" },
  CCC: { short: "Pro", name: "Proline" },
  CCA: { short: "Pro", name: "Proline" },
  CCG: { short: "Pro", name: "Proline" },
  ACU: { short: "Thr", name: "Thréonine" },
  ACC: { short: "Thr", name: "Thréonine" },
  ACA: { short: "Thr", name: "Thréonine" },
  ACG: { short: "Thr", name: "Thréonine" },
  GCU: { short: "Ala", name: "Alanine" },
  GCC: { short: "Ala", name: "Alanine" },
  GCA: { short: "Ala", name: "Alanine" },
  GCG: { short: "Ala", name: "Alanine" },
  UAU: { short: "Tyr", name: "Tyrosine" },
  UAC: { short: "Tyr", name: "Tyrosine" },
  UAA: { short: "STOP", name: "Codon stop (Ochre)" },
  UAG: { short: "STOP", name: "Codon stop (Ambre)" },
  CAU: { short: "His", name: "Histidine" },
  CAC: { short: "His", name: "Histidine" },
  CAA: { short: "Gln", name: "Glutamine" },
  CAG: { short: "Gln", name: "Glutamine" },
  AAU: { short: "Asn", name: "Asparagine" },
  AAC: { short: "Asn", name: "Asparagine" },
  AAA: { short: "Lys", name: "Lysine" },
  AAG: { short: "Lys", name: "Lysine" },
  GAU: { short: "Asp", name: "Acide aspartique" },
  GAC: { short: "Asp", name: "Acide aspartique" },
  GAA: { short: "Glu", name: "Acide glutamique" },
  GAG: { short: "Glu", name: "Acide glutamique" },
  UGU: { short: "Cys", name: "Cystéine" },
  UGC: { short: "Cys", name: "Cystéine" },
  UGA: { short: "STOP", name: "Codon stop (Opale)" },
  UGG: { short: "Trp", name: "Tryptophane" },
  CGU: { short: "Arg", name: "Arginine" },
  CGC: { short: "Arg", name: "Arginine" },
  CGA: { short: "Arg", name: "Arginine" },
  CGG: { short: "Arg", name: "Arginine" },
  AGU: { short: "Ser", name: "Sérine" },
  AGC: { short: "Ser", name: "Sérine" },
  AGA: { short: "Arg", name: "Arginine" },
  AGG: { short: "Arg", name: "Arginine" },
  GGU: { short: "Gly", name: "Glycine" },
  GGC: { short: "Gly", name: "Glycine" },
  GGA: { short: "Gly", name: "Glycine" },
  GGG: { short: "Gly", name: "Glycine" },
};

const BASE_COLORS: Record<string, string> = {
  A: "#34d399",
  T: "#fbbf24",
  U: "#fb923c",
  G: "#38bdf8",
  C: "#fb7185",
};

interface ParsedDnaSpec {
  sequence: string;
  title?: string;
  isRna: boolean;
  strandMode: "template" | "coding";
}

function parseDnaBlock(raw: string): ParsedDnaSpec | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let seq = "";
  let title: string | undefined;
  let strandMode: "template" | "coding" = "template";

  if (trimmed.startsWith("{")) {
    try {
      const cleanedJson = trimmed.replace(/,\s*([}\]])/g, "$1");
      const obj = JSON.parse(cleanedJson) as {
        sequence?: string;
        seq?: string;
        template?: string;
        coding?: string;
        title?: string;
        strand?: string;
      };
      if (obj.coding && !obj.template) {
        seq = obj.coding.toUpperCase();
        strandMode = "coding";
      } else {
        seq = (obj.template || obj.sequence || obj.seq || "").toUpperCase();
        if (obj.strand === "coding") strandMode = "coding";
      }
      title = obj.title;
    } catch {
      return null;
    }
  } else {
    const lines = trimmed
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      if (line.startsWith("#") || line.startsWith("//")) {
        title = line.replace(/^(#|\/\/)\s*/, "").trim();
        continue;
      }
      if (/codant|non[- ]?transcrit/i.test(line)) {
        strandMode = "coding";
      } else if (/transcrit|matrice/i.test(line)) {
        strandMode = "template";
      }
      const stripped = line
        .replace(/^(?:brin\s*(?:transcrit|codant|matrice)?|adn|arn|mrna|seq(?:uence)?)\s*:?\s*/i, "")
        .replace(/[53]['′]\s*-?/g, "")
        .replace(/-?\s*[53]['′]/g, "")
        .toUpperCase();
      const basesOnly = stripped.replace(/[^ATUGC]/g, "");
      if (basesOnly.length >= 3 && !seq) {
        seq = basesOnly;
      }
    }
  }

  const cleaned = seq.replace(/[^ATUGC]/g, "").slice(0, 120);
  if (cleaned.length < 3) return null;

  const isRna = cleaned.includes("U") && !cleaned.includes("T");
  return { sequence: cleaned, title, isRna, strandMode };
}

function complementBase(base: string, rnaMode: boolean): string {
  switch (base) {
    case "A":
      return rnaMode ? "U" : "T";
    case "T":
    case "U":
      return "A";
    case "G":
      return "C";
    case "C":
      return "G";
    default:
      return "N";
  }
}

export const DnaStrandCard = React.memo(function DnaStrandCard({
  code,
}: {
  code: string;
}) {
  const parsed = useMemo(() => parseDnaBlock(code), [code]);

  const analysis = useMemo(() => {
    if (!parsed) return null;
    const inputBases = parsed.sequence.split("");

    // Top strand in display is 5'->3' coding strand; bottom strand is 3'->5' template (matrice)
    // Unless user passed template (default when starting with TAC... -> AUG...)
    let topBases: string[];
    let botBases: string[];
    let mrnaStr: string;

    if (parsed.isRna) {
      topBases = inputBases;
      botBases = inputBases.map((b) => complementBase(b, true));
      mrnaStr = inputBases.join("");
    } else if (parsed.strandMode === "coding") {
      topBases = inputBases;
      botBases = inputBases.map((b) => complementBase(b, false));
      mrnaStr = inputBases.map((b) => (b === "T" ? "U" : b)).join("");
    } else {
      // template 3'->5'
      botBases = inputBases;
      topBases = inputBases.map((b) => complementBase(b, false));
      mrnaStr = inputBases.map((b) => complementBase(b, true)).join("");
    }

    const gcCount = inputBases.filter((b) => b === "G" || b === "C").length;
    const gcPercent = Math.round((gcCount / inputBases.length) * 100);

    const codons: Array<{ codon: string; short: string; name: string }> = [];
    for (let i = 0; i + 2 < mrnaStr.length; i += 3) {
      const codon = mrnaStr.slice(i, i + 3);
      const hit = CODON_TABLE[codon];
      codons.push({
        codon,
        short: hit?.short ?? "?",
        name: hit?.name ?? "Inconnu",
      });
    }

    // Chunk bases into rows of 18 (6 complete codons per row) so long genes never truncate or overflow
    const basesPerRow = 18;
    const rows: Array<{
      offset: number;
      top: string[];
      bot: string[];
    }> = [];
    for (let i = 0; i < inputBases.length; i += basesPerRow) {
      rows.push({
        offset: i,
        top: topBases.slice(i, i + basesPerRow),
        bot: botBases.slice(i, i + basesPerRow),
      });
    }

    return { topBases, botBases, mrnaStr, codons, gcPercent, rows };
  }, [parsed]);

  if (!parsed || !analysis) {
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0d10] p-3.5 text-xs text-white/80">
        <code>{code}</code>
      </pre>
    );
  }

  const step = 28;
  const padX = 32;

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0d10] p-4 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.9)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[11px] font-medium text-emerald-300">
            SVT · Génétique
          </span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-medium text-white">
            {parsed.title ||
              (parsed.isRna
                ? "Brin d'ARN & Traduction"
                : "ADN double brin, Transcription & Traduction")}
          </span>
        </div>
        <span className="font-mono text-[11px] text-white/55 tabular-nums">
          {analysis.topBases.length} nt · GC {analysis.gcPercent}%
        </span>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-3 text-[11px] text-white/50">
        <span>
          Haut : {parsed.isRna ? "ARNm (5'→3')" : "Brin codant (5'→3')"}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Bas : {parsed.isRna ? "Appariement codon-anticodon" : "Brin transcrit / matrice (3'→5')"}
        </span>
      </div>

      <div className="space-y-2">
        {analysis.rows.map((row, rowIdx) => {
          const svgW = Math.max(260, padX * 2 + row.top.length * step);
          const svgH = 122;
          return (
            <div key={rowIdx} className="no-scrollbar overflow-x-auto py-0.5">
              <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
                <line
                  x1={22}
                  y1={28}
                  x2={svgW - 22}
                  y2={28}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="2"
                />
                <line
                  x1={22}
                  y1={94}
                  x2={svgW - 22}
                  y2={94}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="2"
                />

                <text x={4} y={31} fill="rgba(255,255,255,0.45)" fontSize="10" fontFamily="ui-monospace, monospace">
                  {rowIdx === 0 ? "5'" : `${row.offset + 1}`}
                </text>
                <text x={svgW - 18} y={31} fill="rgba(255,255,255,0.45)" fontSize="10" fontFamily="ui-monospace, monospace">
                  {rowIdx === analysis.rows.length - 1 ? "3'" : "…"}
                </text>
                <text x={4} y={97} fill="rgba(255,255,255,0.45)" fontSize="10" fontFamily="ui-monospace, monospace">
                  {rowIdx === 0 ? "3'" : `${row.offset + 1}`}
                </text>
                <text x={svgW - 18} y={97} fill="rgba(255,255,255,0.45)" fontSize="10" fontFamily="ui-monospace, monospace">
                  {rowIdx === analysis.rows.length - 1 ? "5'" : "…"}
                </text>

                {row.top.map((b, i) => {
                  const c = row.bot[i];
                  const x = padX + i * step + step / 2;
                  const bonds = b === "G" || b === "C" ? 3 : 2;
                  const colTop = BASE_COLORS[b] ?? "#e4e4e7";
                  const colBot = BASE_COLORS[c] ?? "#e4e4e7";
                  const isCodonEnd = (row.offset + i + 1) % 3 === 0 && i < row.top.length - 1;

                  return (
                    <g key={i}>
                      {isCodonEnd && (
                        <line
                          x1={x + step / 2}
                          y1={12}
                          x2={x + step / 2}
                          y2={110}
                          stroke="rgba(255,255,255,0.08)"
                          strokeDasharray="3 3"
                        />
                      )}

                      {bonds === 3 ? (
                        <>
                          <line x1={x - 3} y1={41} x2={x - 3} y2={81} stroke="rgba(255,255,255,0.22)" strokeDasharray="2 2" />
                          <line x1={x} y1={41} x2={x} y2={81} stroke="rgba(255,255,255,0.22)" strokeDasharray="2 2" />
                          <line x1={x + 3} y1={41} x2={x + 3} y2={81} stroke="rgba(255,255,255,0.22)" strokeDasharray="2 2" />
                        </>
                      ) : (
                        <>
                          <line x1={x - 2} y1={41} x2={x - 2} y2={81} stroke="rgba(255,255,255,0.22)" strokeDasharray="2 2" />
                          <line x1={x + 2} y1={41} x2={x + 2} y2={81} stroke="rgba(255,255,255,0.22)" strokeDasharray="2 2" />
                        </>
                      )}

                      <rect x={x - 10} y={17} width={20} height={22} rx={6} fill="#141519" stroke={colTop} strokeWidth="1.2" />
                      <text
                        x={x}
                        y={32}
                        textAnchor="middle"
                        fill={colTop}
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="ui-monospace, monospace"
                      >
                        {b}
                      </text>

                      <rect x={x - 10} y={83} width={20} height={22} rx={6} fill="#141519" stroke={colBot} strokeWidth="1.2" />
                      <text
                        x={x}
                        y={98}
                        textAnchor="middle"
                        fill={colBot}
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="ui-monospace, monospace"
                      >
                        {c}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          );
        })}
      </div>

      {analysis.codons.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-2.5 text-xs">
          <span className="mr-1 text-[11px] font-medium text-white/50">
            Polypeptide (ARNm 5&apos;→3&apos;) :
          </span>
          {analysis.codons.map((c, idx) => (
            <span
              key={idx}
              title={c.name}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] tabular-nums"
            >
              <span className="text-white/45">{c.codon}</span>
              <span className="text-white/30">→</span>
              <span
                className={
                  c.short === "STOP"
                    ? "font-semibold text-rose-400"
                    : c.short === "Met"
                      ? "font-semibold text-emerald-300"
                      : "font-semibold text-white/90"
                }
              >
                {c.short}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
});
