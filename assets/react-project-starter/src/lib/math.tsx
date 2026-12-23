import type { ReactNode } from "react";

type Typesetter = { renderToString: (tex: string, options: { displayMode: boolean; throwOnError: boolean }) => string };
let katex: Typesetter | null = null;

/** Loads KaTeX before the first render, and only for a deck that contains math. */
export async function loadMath(deck: unknown) {
  if (!hasMath(deck)) return;
  const [module] = await Promise.all([import("katex"), import("katex/dist/katex.min.css")]);
  katex = module.default;
  await loadMathFonts();
}

/* ── math: start ── */
/* Text can hold LaTeX between $…$, $$…$$, \(…\), or \[…\], as in the HTML deck. A single $ opens math only before ink, and the
   next $ closes it only after ink and not before a digit, so "$5M to $10M" stays text. \$ is always a plain dollar sign. */
type MathPart = { tex: string; display: boolean; source: string };
const MATH_CLOSE: Record<string, string> = { $$: "$$", $: "$", "\\(": "\\)", "\\[": "\\]" };

function splitMath(text: string): (string | MathPart)[] {
  const parts: (string | MathPart)[] = [];
  let plain = "";
  const closeAt = (from: number, close: string) => {
    let depth = 0;
    for (let i = from; i < text.length; i++) {
      if (depth <= 0 && text.startsWith(close, i)) return i;
      if (text[i] === "\\") i++;
      else if (text[i] === "{") depth++;
      else if (text[i] === "}") depth--;
    }
    return -1;
  };
  for (let i = 0; i < text.length; ) {
    if (text.startsWith("\\$", i)) {
      plain += "$";
      i += 2;
      continue;
    }
    const open = ["$$", "$", "\\(", "\\["].find((mark) => text.startsWith(mark, i));
    const from = i + (open?.length ?? 0);
    const end = open ? closeAt(from, MATH_CLOSE[open]) : -1;
    const tex = end < 0 ? "" : text.slice(from, end);
    const spaced = /^\s/.test(tex) && /\s$/.test(tex);
    const math = open === "$" ? (spaced ? /[\\^_]/.test(tex) : !/^\s|\s$/.test(tex) && !/\d/.test(text[end + 1] ?? "")) : true;
    if (!open || !tex.trim() || !math) {
      plain += text[i++];
      continue;
    }
    if (plain) parts.push(plain);
    plain = "";
    i = end + MATH_CLOSE[open].length;
    parts.push({ tex, display: open === "$$" || open === "\\[", source: text.slice(from - open.length, i) });
  }
  if (plain) parts.push(plain);
  return parts;
}

/* An equation may leave the delimiters out: a LaTeX command tells it from a plain-text equation, and so does a script such as
   x_t or mc^2 when no word stands beside it (loss_total = task_loss + 1 stays text). */
function equationSource(value: unknown) {
  const text = String(value ?? "").trim();
  const bare = /[\w)\]}][\^_][\w{(+-]/.test(text) && !/[A-Za-z]{3}/.test(text);
  return (bare || /\\[a-zA-Z]+/.test(text)) && splitMath(text).every((part) => typeof part === "string") ? `$$${text}$$` : text;
}

function hasMath(value: unknown, equation = false): boolean {
  if (typeof value === "string") return splitMath(equation ? equationSource(value) : value).some((part) => typeof part !== "string");
  if (!value || typeof value !== "object") return false;
  const isEquation = (key: string) => key === "equation" || (key === "content" && (value as { type?: unknown }).type === "equation");
  return Object.entries(value).some(([key, item]) => hasMath(item, isEquation(key)));
}

/* A browser loads a font when it is first shown. Loaded ahead, equations are fitted and printed with their own glyphs.
   A slow connection does not hold the deck for more than a second. */
function loadMathFonts(): Promise<unknown> {
  const faces = Array.from(document.fonts ?? []).filter((face) => /KaTeX_(Main|Math|AMS|Size|Caligraphic)/.test(face.family));
  return Promise.race([Promise.allSettled(faces.map((face) => face.load())), new Promise((done) => window.setTimeout(done, 1000))]);
}

/* Slide text: a plain string stays one, and math becomes KaTeX output, or its source until KaTeX is there. */
function rich(value: unknown): ReactNode {
  const text = String(value ?? "");
  if (!/[$\\]/.test(text)) return text;
  const parts = splitMath(text);
  if (parts.every((part) => typeof part === "string")) return parts.join("");
  return parts.map((part, index) => {
    if (typeof part === "string") return part;
    const html = typeset(part);
    return html ? <span key={index} className="math" dangerouslySetInnerHTML={{ __html: html }} /> : <span key={index} className="math">{part.source}</span>;
  });
}
/* ── math: end ── */

function typeset(part: MathPart): string | null {
  return katex ? katex.renderToString(part.tex, { displayMode: part.display, throwOnError: false }) : null;
}

export { equationSource, rich };
