import type { CSSProperties, ReactNode } from "react";
import { equationSource, rich } from "../lib/math";

/* ── content blocks: start ── */
/* The HTML deck's blocks (references/slide-data-generation.md), one for one: `classes` names what the host already styles, and
   the rest is styled by the "block styles" section of the stylesheet. Text is bound to its data path, so focus steps and
   comments can point at it. A block's path is contentBlocks.N, or the name of the slide field it draws (see ExtraBlocks). */
type BlockData = { type?: string; content?: unknown; placement?: string; style?: string; emphasis?: string; explanation?: string; attribution?: string; size?: number };
type BlockSlide = { contentBlocks?: BlockData[]; gridTemplate?: string; customCSS?: Record<string, string | number> };
type SideField = { label?: string; items?: string[] };
type FieldSlide = {
  bullets?: unknown[];
  metrics?: unknown[];
  table?: { headers?: unknown[]; rows?: unknown[]; caption?: string; highlightRow?: number };
  tableHeaders?: unknown[];
  tableRows?: unknown[];
  comparisonLeft?: SideField;
  comparisonRight?: SideField;
  timelineSteps?: string[];
  equation?: string;
  equationExplain?: string;
  visual?: { src?: string; alt?: string; caption?: string };
  figureLabel?: string;
  callout?: string;
  calloutStyle?: string;
};
type BlockHost = {
  classes: Record<"root" | "label" | "text" | "bullet" | "card" | "table" | "caption", string>;
  build: (target: string) => Record<string, unknown>;
  bind: (path: string, label: string) => Record<string, unknown>;
  scene: (index: number) => ReactNode;
};
type Fields = Record<string, unknown>;

const fields = (value: unknown) => (value && typeof value === "object" ? value : {}) as Fields;
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : value == null || value === "" ? [] : [value]);
/* A bullet is a string or { text }. */
const bulletText = (value: unknown) => (value && typeof value === "object" ? fields(value).text : value);
const toneOf = (value: unknown) => (value === "positive" || value === "negative" ? ` ${value}` : "");
/* A cell that reads as a number: 28.4, +4,000, 2.3e19, 3.3·10^18, 81.2 ± 0.3, 12.5%, ×2. A column of them is set flush right, header included;
   the first column names the rows. */
const NUMERIC = /^[~≈<>≤≥+\-−–±$]*\d[\d.,\s]*(?:[eE][+-]?\d+|\s*[·×x]\s*10\^?\{?[-−]?\d+\}?)?(?:\s*(?:±|\+\/-)\s*[\d.]+)?\s*[%×xKMBTkmst$]?\*?$/;
function numericColumns(rows: unknown[][]) {
  const width = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: width }, (_, column) => {
    const cells = rows.map((row) => String(row[column] ?? "").trim()).filter((cell) => !/^(?:[-–—]|n\/?a)?$/i.test(cell));
    return column > 0 && cells.length > 0 && cells.every((cell) => NUMERIC.test(cell));
  });
}

/* Rows are lists of cells, or { cells, best, highlight }; highlightRow marks the best one by its index. */
function tableRows(table: unknown) {
  const own = fields(table);
  return asList(own.rows).map((entry, index) => {
    const row = fields(entry);
    return { cells: asList(Array.isArray(entry) ? entry : row.cells), best: Boolean(row.best) || own.highlightRow === index, highlight: Boolean(row.highlight) };
  });
}
/* The slide's table, written as table: { headers, rows } or as tableHeaders and tableRows. */
function tableOf(slide: FieldSlide) {
  const table = slide.table ?? { headers: slide.tableHeaders, rows: slide.tableRows };
  return table.rows?.length ? { headers: asList(table.headers), rows: tableRows(table), caption: table.caption } : null;
}

/* Type size follows what is printed: \mathrm{Attention} counts as nine letters, not eighteen. */
function equationSize(tex: string) {
  const printed = tex.replace(/\\(?:mathrm|mathbf|mathcal|mathbb|mathit|text|textbf|operatorname|left|right|d?frac|sqrt|[,;:!])(?![a-zA-Z])/g, "").replace(/\\[a-zA-Z]+/g, "x").replace(/[\s{}$^_\\]/g, "").length;
  return printed > 90 ? " equation-tight" : printed > 46 ? " equation-compact" : "";
}

/* Percent tracks plus the gap would overrun the slide; they are read as shares of the free space. Quoted area names are kept.
   A template with fewer rows than the full-width blocks on top (`lead`) plus one gets auto rows in front, so its last row stays
   the content's. */
function gridTracks(template: string, lead: number) {
  const [rows, columns] = template.split("/");
  const count = /["(]/.test(rows) || columns === undefined ? Infinity : rows.trim().split(/\s+/).length;
  return `${"auto ".repeat(Math.max(0, lead + 1 - count))}${template}`.split(/("[^"]*")/).map((part, index) => (index % 2 ? part : part.replace(/(\d+(?:\.\d+)?)%/g, "minmax(0,$1fr)"))).join("");
}

function inlineStyle(css: BlockSlide["customCSS"]) {
  return Object.fromEntries(Object.entries(css ?? {}).map(([name, value]) => [name.startsWith("--") ? name : name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]));
}

function drawEquation(value: unknown, explanation: unknown, extra = "") {
  const source = equationSource(value);
  const className = `equation-block${equationSize(source)}${extra}`;
  return (
    <>
      {/^\s*<[a-z!]/i.test(source) ? <div className={className} dangerouslySetInnerHTML={{ __html: source }} /> : <div className={className}>{rich(source)}</div>}
      {explanation ? <div className="equation-explain">{rich(explanation)}</div> : null}
    </>
  );
}

function drawCard(value: unknown, base: string, host: BlockHost, extra = "", big = false, step: Record<string, unknown> = {}) {
  const card = fields(value);
  return (
    <div key={base} className={`${host.classes.card} block-card${extra}`} {...step}>
      <div className="metric-label" {...host.bind(`${base}.label`, "Metric label")}>{rich(card.label)}</div>
      <div className={`${big ? "hero-number" : "metric-value"}${toneOf(card.delta)}`} {...host.bind(`${base}.value`, "Metric value")}>{rich(card.value)}</div>
      {card.detail ? <div className="metric-detail" {...host.bind(`${base}.detail`, "Metric detail")}>{rich(card.detail)}</div> : null}
    </div>
  );
}

function drawSide(value: unknown, label: unknown, base: string, side: "left" | "right", host: BlockHost, accent: boolean) {
  const items = asList(value);
  return (
    <div className="comparison-side">
      <div className={`comparison-label${accent ? " comparison-accent" : ""}`} {...host.bind(`${base}.${side}Label`, "Comparison label")}>{rich(label)}</div>
      {items.length > 1 ? <ul className="comparison-items">{items.map((item, index) => <li key={index}>{rich(item)}</li>)}</ul> : <div {...host.bind(`${base}.${side}`, "Comparison text")}>{rich(items[0])}</div>}
    </div>
  );
}

function drawBlock(block: BlockData, base: string, host: BlockHost): ReactNode {
  const { classes, bind } = host;
  const { content } = block;
  const field = !base.startsWith("contentBlocks.");
  const at = field ? base : `${base}.content`;
  /* A block appears as a whole. The items of a slide field are presenter steps of their own, as in every layout. */
  const step = (path: string) => (field ? host.build(path) : {});
  const emphasis = block.emphasis ? ` emphasis-${block.emphasis}` : "";
  const tone = toneOf(block.style);
  const c = fields(content);
  switch (block.type) {
    case "label":
      return <p className={`${classes.label}${tone && ` label${tone}`}`} {...bind(`${at}`, "Label")}>{rich(content)}</p>;
    case "heading":
      return <h2 className={`slide-title${emphasis}`} {...bind(`${at}`, "Title")}>{rich(content)}</h2>;
    case "hero-text":
      return <div className={`hero-text${emphasis}`} {...bind(`${at}`, "Headline")}>{rich(content)}</div>;
    case "bullets":
      return (
        <ul className={`bullet-list${emphasis}`}>
          {asList(content).map((item, index) => {
            const object = Boolean(item) && typeof item === "object";
            return (
              <li key={index} className={classes.bullet || undefined} {...step(`${at}.${index}`)}>
                <span className="bullet-dot" aria-hidden="true" />
                <span {...bind(`${at}.${index}${object ? ".text" : ""}`, `Bullet ${index + 1}`)}>{rich(bulletText(item))}</span>
              </li>
            );
          })}
        </ul>
      );
    case "figure":
      if (!c.src) return <div className={`figure-placeholder${emphasis}`} {...bind(`${at}.placeholder`, "Figure placeholder")}>{rich(c.placeholder || "Insert figure")}</div>;
      return (
        <figure className={`figure-frame${emphasis}`}>
          <div className="figure-media"><img src={String(c.src)} alt={String(c.alt || c.caption || "Paper figure")} /></div>
          {c.caption ? <figcaption className={classes.caption || undefined} {...bind(`${at}.caption`, "Figure caption")}>{rich(c.caption)}</figcaption> : null}
        </figure>
      );
    case "metric":
      return drawCard(content, `${at}`, host, emphasis, block.emphasis === "dramatic");
    case "metric-grid":
      return <div className={`metric-grid block-cards${emphasis}`}>{asList(content).map((item, index) => drawCard(item, `${at}.${index}`, host, "", false, step(`${at}.${index}`)))}</div>;
    case "table": {
      const rows = tableRows(c);
      const numeric = numericColumns(rows.map((row) => row.cells));
      return (
        <div className={`block-table${emphasis}`}>
          <table className={classes.table}>
            <thead><tr>{asList(c.headers).map((head, index) => <th key={index} scope="col" className={numeric[index] ? "num" : undefined} {...bind(`${at}.headers.${index}`, "Column header")}>{rich(head)}</th>)}</tr></thead>
            <tbody>
              {rows.map(({ cells, best, highlight }, row) => (
                <tr key={row} className={best ? "best" : highlight ? "highlight" : undefined} {...step(`${at}.rows.${row}`)}>
                  {cells.map((cell, index) => <td key={index} className={numeric[index] ? "num" : undefined} {...bind(`${at}.rows.${row}.cells.${index}`, `Row ${row + 1} cell ${index + 1}`)}>{rich(cell)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {c.caption ? <div className="table-caption" {...bind(`${at}.caption`, "Table caption")}>{rich(c.caption)}</div> : null}
        </div>
      );
    }
    case "equation":
      return drawEquation(content, block.explanation, emphasis);
    case "callout":
      return <div className={`callout-box${tone}${emphasis}`} {...bind(`${at}`, "Callout")}>{rich(content)}</div>;
    case "quote":
      return (
        <blockquote className={`quote-block${emphasis}`}>
          <span {...bind(`${at}`, "Quote")}>{rich(content)}</span>
          {block.attribution ? <div className="quote-attr" {...bind(`${base}.attribution`, "Attribution")}>— {rich(block.attribution)}</div> : null}
        </blockquote>
      );
    case "comparison":
      return (
        <div className={`comparison-panel${emphasis}`}>
          {drawSide(c.left, c.leftLabel || "Ours", at, "left", host, c.accent !== "right")}
          {drawSide(c.right, c.rightLabel || "Baseline", at, "right", host, c.accent === "right")}
        </div>
      );
    case "timeline":
      return (
        <div className={`timeline-flow${emphasis}`}>
          {asList(content).flatMap((step, index) => [
            ...(index ? [<div key={`arrow-${index}`} className="timeline-arrow" aria-hidden="true">→</div>] : []),
            <div key={index} className="timeline-step" {...bind(`${at}.${index}`, `Step ${index + 1}`)}>{rich(step)}</div>,
          ])}
        </div>
      );
    case "spacer":
      return <div style={{ flex: block.size || 1 }} />;
    case "custom-html":
      return <div className="block-html" dangerouslySetInnerHTML={{ __html: String(content ?? "") }} />;
    default:
      return <p className={`${classes.text}${emphasis}`} {...bind(`${at}`, "Text")}>{rich(content)}</p>;
  }
}

/* Nothing a plan fills in is dropped: the fields a layout has no place for (all but the `drawn` ones) follow it as blocks. */
function extraFields(slide: FieldSlide, drawn: string[]): [string, BlockData][] {
  const table = tableOf(slide);
  const { comparisonLeft: left, comparisonRight: right, visual } = slide;
  const found: [string, BlockData | false | null | undefined | "" | 0][] = [
    ["metrics", slide.metrics?.length && { type: "metric-grid", content: slide.metrics }],
    ["table", table && { type: "table", content: table }],
    ["comparison", (left || right) && { type: "comparison", content: { leftLabel: left?.label, left: left?.items, rightLabel: right?.label, right: right?.items, accent: "right" } }],
    ["timeline", slide.timelineSteps?.length && { type: "timeline", content: slide.timelineSteps }],
    ["equation", slide.equation && { type: "equation", content: slide.equation, explanation: slide.equationExplain }],
    ["visual", visual?.src && { type: "figure", content: { src: visual.src, alt: visual.alt, caption: visual.caption || slide.figureLabel } }],
    ["bullets", slide.bullets?.length && { type: "bullets", content: slide.bullets }],
    ["callout", slide.callout && { type: "callout", content: slide.callout, style: slide.calloutStyle }],
  ];
  return found.filter((entry): entry is [string, BlockData] => Boolean(entry[1]) && !drawn.includes(entry[0]));
}
/* The presenter steps those fields offer: one per bullet, card, and table row, and one for each of the others. */
function fieldTargets(slide: FieldSlide) {
  return extraFields(slide, []).flatMap(([name, block]) =>
    name === "bullets" || name === "metrics" ? asList(block.content).map((_, index) => `${name}.${index}`) : name === "table" ? asList(fields(block.content).rows).map((_, index) => `table.rows.${index}`) : [name],
  );
}
function ExtraBlocks({ slide, host, drawn }: { slide: FieldSlide; host: BlockHost; drawn: string[] }) {
  const extras = extraFields(slide, drawn);
  if (!extras.length) return null;
  return (
    <div className="block-extras" data-figure={extras.some(([name]) => name === "visual") || undefined}>
      {extras.map(([name, block]) => (
        <div key={name} className="build-block" {...(["metrics", "table", "bullets"].includes(name) ? {} : host.build(name))}>
          {drawBlock(block, name, host)}
        </div>
      ))}
    </div>
  );
}

/* A slide made of blocks. `atmosphere` and customCSS reach the edges of the stage, as they do in the HTML deck. */
function ContentBlocks({ slide, host, atmosphere }: { slide: BlockSlide; host: BlockHost; atmosphere?: string }) {
  const placeOf = (block?: BlockData) => {
    const asked = ["left", "right", "full", "center"].includes(block?.placement ?? "") ? block?.placement : undefined;
    return asked ?? (slide.gridTemplate && ["label", "heading"].includes(block?.type ?? "") ? "full" : undefined);
  };
  const narrow = (slide.contentBlocks ?? []).findIndex((block) => !["full", "center"].includes(placeOf(block) ?? ""));
  const grid: CSSProperties = slide.gridTemplate ? { display: "grid", gridTemplate: gridTracks(slide.gridTemplate, Math.max(0, narrow)), gap: 24 } : {};
  const bleed = atmosphere ? ` block-bleed atmosphere-${atmosphere}` : slide.customCSS ? " block-bleed" : "";
  return (
    <div className={`${host.classes.root} block-layout${bleed}`} data-slide-layout="blocks" style={{ ...grid, ...inlineStyle(slide.customCSS) }}>
      {slide.contentBlocks?.map((block, index) => {
        if (!block || typeof block !== "object") return null;
        const target = `contentBlocks.${index}`;
        const scene = block.type === "scene" || block.type === "chart";
        return (
          <div key={index} className="build-block" data-place={placeOf(block)} {...(scene ? {} : host.build(target))}>
            {scene ? host.scene(index) : drawBlock(block, target, host)}
          </div>
        );
      })}
    </div>
  );
}
/* ── content blocks: end ── */

export { bulletText, ContentBlocks, ExtraBlocks, extraFields, fieldTargets, tableOf };
export type { BlockHost };
