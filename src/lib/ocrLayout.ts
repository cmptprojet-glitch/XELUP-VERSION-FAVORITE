export interface OcrLine {
  text: string;
  height: number;
  group: string;
  confidence: number;
}

// « e » et « o » : la puce ronde est souvent lue comme une lettre.
const BULLET = /^(?:[•●▪◦‣·*–—»>-]|[eo©®](?=\s+\p{Lu}))\s*(?=\S)/u;
const NUMBER = /^\(?(\d{1,2})[.)]\s+/;
const HEADING = /^(chapitre|partie|exercice|d[ée]finition|th[ée]or[èe]me|propri[ée]t[ée]|m[ée]thode|exemple|introduction|conclusion|[IVX]{1,4}[.)-]|[A-D][.)])(?![\p{L}])/iu;

/** Remet en forme les lignes lues : titres, listes et paragraphes. */
export function linesToMarkdown(lines: OcrLine[]): string {
  const kept = lines.filter((l) => l.text && (l.confidence >= 20 || l.text.length > 12));
  if (!kept.length) return "";
  const heights = kept.map((l) => l.height).sort((a, b) => a - b);
  const usual = heights[Math.floor(heights.length / 2)];
  const blocks: string[] = [];
  let paragraph: string[] = [];
  let group = "";
  const close = () => {
    if (paragraph.length) {
      // Recolle les mots coupés en fin de ligne : « dérivée » et non « déri- vée ».
      blocks.push(paragraph.join(" ").replace(/(\p{L})- (\p{Ll})/gu, "$1$2"));
    }
    paragraph = [];
  };
  for (const line of kept) {
    if (line.group !== group) close();
    group = line.group;
    const short = line.text.length <= 70 && !/[.;,]$/.test(line.text);
    if (short && (line.height > usual * 1.45 || HEADING.test(line.text))) {
      close();
      blocks.push(`${line.height > usual * 1.9 ? "#" : "##"} ${line.text}`);
    } else if (BULLET.test(line.text)) {
      close();
      paragraph.push(`- ${line.text.replace(BULLET, "")}`);
    } else if (NUMBER.test(line.text)) {
      close();
      paragraph.push(line.text.replace(NUMBER, "$1. "));
    } else paragraph.push(line.text);
  }
  close();
  return blocks.join("\n\n").replace(/^(- .*)\n\n(?=- )/gm, "$1\n");
}

const strip = (s: string) => s.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();

/** Titre, résumé et repères tirés du texte lui-même : rien n'est inventé. */
export function describeText(markdown: string, fallbackTitle: string) {
  const blocks = markdown.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const title = strip(blocks.find((b) => b.startsWith("#")) ?? "") || fallbackTitle;
  const prose = blocks.filter((b) => !b.startsWith("#") && !/^(-|\d+\.) /.test(b));
  const summary = strip(prose[0] ?? "").slice(0, 280);
  const keyPoints = blocks
    .filter((b) => /^(d[ée]finition|th[ée]or[èe]me|propri[ée]t[ée]|à retenir|remarque|loi)(?!\p{L})/iu.test(strip(b)) || /\b(est|sont) (un|une|le|la|l'|des)\b/i.test(b))
    .map((b) => strip(b).slice(0, 220))
    .slice(0, 6);
  const keyFormulas = markdown
    .split("\n")
    .map(strip)
    .filter((l) => l.length <= 90 && /[=≤≥≈→]/.test(l) && /[\d\w]/.test(l))
    .slice(0, 8);
  return { title: title.slice(0, 120), summary, keyPoints, keyFormulas };
}
