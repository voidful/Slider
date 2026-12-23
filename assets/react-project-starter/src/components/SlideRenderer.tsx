import { Image as ImageIcon } from "lucide-react";
import type { Slide, Theme, VisualAsset } from "../types";
import { slideLabel } from "../lib/labels";
import { besideScene, drawsBlocks, isBuildTargetVisible, isSplitLayout, sceneIndexes } from "../lib/presentationBuilds";
import { rich } from "../lib/math";
import { bulletText, ContentBlocks, ExtraBlocks, tableOf, type BlockHost } from "./ContentBlocks";
import { SceneFrame } from "./SceneFrame";

function staggerClass(index: number) {
  return `stagger-${(index % 4) + 1}`;
}

function buildProps(slide: Slide, target: string, revealedBuilds?: number) {
  const visible = isBuildTargetVisible(slide, target, revealedBuilds);
  return {
    "data-build-target": target,
    "data-build-state": visible ? "revealed" : "pending",
    "data-morph": slide.morph?.[target] || undefined,
    "aria-hidden": visible ? undefined : true,
  } as const;
}

function FigureFrame({ slide, label, visual, revealedBuilds }: { slide: Slide; label?: string; visual?: VisualAsset; revealedBuilds?: number }) {
  const props = buildProps(slide, "visual", revealedBuilds);
  if (visual?.src) {
    return (
      <figure className="figure-frame" {...props}>
        <div className="figure-media">
          <img data-review-target="visual.image" data-review-label="Visual image" src={visual.src} alt={visual.alt || label || "Paper visual"} />
        </div>
        <figcaption>
          {rich(visual.caption || label || "Paper visual")}{visual.confidence ? ` · ${visual.confidence} confidence` : ""}
        </figcaption>
      </figure>
    );
  }
  return (
    <div className="figure-placeholder" {...props}>
      <ImageIcon aria-hidden="true" />
      <span data-review-target="visual.placeholder" data-review-label="Visual placeholder">{rich(label || "Insert paper figure")}</span>
    </div>
  );
}

function BulletList({ slide, bullets, revealedBuilds }: { slide: Slide; bullets?: Slide["bullets"]; revealedBuilds?: number }) {
  if (!bullets?.length) return null;
  return (
    <ul className="bullet-list">
      {bullets.map((bullet, index) => (
        <li key={index} className={staggerClass(index)} {...buildProps(slide, `bullets.${index}`, revealedBuilds)}>
          <span className="bullet-dot" aria-hidden="true" />
          <span data-bind={`bullets.${index}`} data-review-target={`bullet.${index}`} data-review-label={`Bullet ${index + 1}`}>{rich(bulletText(bullet))}</span>
        </li>
      ))}
    </ul>
  );
}

/** The slide's metrics as cards, from the one at `from` on. */
function MetricsGrid({ slide, from = 0, revealedBuilds }: { slide: Slide; from?: number; revealedBuilds?: number }) {
  if (!slide.metrics?.length) return null;
  return (
    <div className="metric-grid">
      {slide.metrics.map((metric, index) => index < from ? null : (
        <div key={index} className={`metric-card ${staggerClass(index)}`} {...buildProps(slide, `metrics.${index}`, revealedBuilds)}>
          <p className="metric-label" data-bind={`metrics.${index}.label`} data-review-target={`metric.${metric.label}.label`} data-review-label={`${metric.label} label`}>{rich(metric.label)}</p>
          <p className={`metric-value${metric.delta === "positive" || metric.delta === "negative" ? ` ${metric.delta}` : ""}`} data-bind={`metrics.${index}.value`} data-review-target={`metric.${metric.label}.value`} data-review-label={`${metric.label} value`}>{rich(metric.value)}</p>
          {metric.detail ? <p className="metric-detail" data-bind={`metrics.${index}.detail`} data-review-target={`metric.${metric.label}.detail`} data-review-label={`${metric.label} detail`}>{rich(metric.detail)}</p> : null}
        </div>
      ))}
    </div>
  );
}

/** The slide's table. Without one, its metrics are set as a table. */
function DataTable({ slide, revealedBuilds }: { slide: Slide; revealedBuilds?: number }) {
  const own = tableOf(slide);
  const table = own ?? (slide.metrics?.length ? { headers: ["Metric", "Value", "Detail"], rows: slide.metrics.map((metric) => ({ cells: [metric.label, metric.value, metric.detail], best: false })), caption: undefined } : null);
  if (!table) {
    return (
      <div className="figure-placeholder data-table-empty">
        <ImageIcon aria-hidden="true" />
        <span data-review-target="table.placeholder" data-review-label="Table placeholder">Insert comparison table</span>
      </div>
    );
  }
  return (
    <figure className="data-table-frame stagger-4">
      <div className="data-table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {table.headers.map((header, index) => (
                <th key={index} scope="col" data-review-target={`table.header.${index}`} data-review-label={`Column ${index + 1} header`}>{rich(header)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rowIndex) => (
              <tr key={rowIndex} data-best={row.best} {...buildProps(slide, own ? `table.rows.${rowIndex}` : `metrics.${rowIndex}`, revealedBuilds)}>
                {row.cells.map((cell, cellIndex) => (
                  <td key={cellIndex} data-review-target={`table.${rowIndex}.${cellIndex}`} data-review-label={`Row ${rowIndex + 1} cell ${cellIndex + 1}`}>{rich(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.caption ? <figcaption>{rich(table.caption)}</figcaption> : null}
    </figure>
  );
}

/* Layouts that need the full width, so a figure goes below. */
const STACKED = ["comparison", "timeline"];

const BLOCK_CLASSES: BlockHost["classes"] = { root: "slide-content", label: "eyebrow", text: "key-message", bullet: "", card: "metric-card", table: "data-table", caption: "" };

/** A slide with scene or chart blocks: they take the figure slot, and the full width when nothing stands beside them. */
function SceneSlide({ slide, themeClass, revealedBuilds }: { slide: Slide; themeClass: string; revealedBuilds?: number }) {
  const own = (type: string) => slide.contentBlocks?.find((block) => block.type === type && typeof block.content === "string")?.content as string | undefined;
  const beside = besideScene(slide);
  const head = (
    <>
      <p className="eyebrow stagger-1">{own("label") ?? slideLabel(slide)}</p>
      <h2 className="slide-title stagger-2" data-bind="title" data-review-target="title" data-review-label="Title">{rich(own("heading") ?? slide.title)}</h2>
      {slide.keyMessage ? <p className="key-message stagger-3" data-review-target="keyMessage" data-review-label="Key message" {...buildProps(slide, "keyMessage", revealedBuilds)}>{rich(slide.keyMessage)}</p> : null}
    </>
  );
  const scenes = <div className="scene-slot">{sceneIndexes(slide).map((index) => <SceneFrame key={index} slide={slide} index={index} revealedBuilds={revealedBuilds} />)}</div>;
  if (beside === "copy") {
    return (
      <div className={`${themeClass} split-layout scene-split`} data-slide-layout="scene">
        <div className="slide-copy">
          {head}
          <BulletList slide={slide} bullets={slide.bullets} revealedBuilds={revealedBuilds} />
        </div>
        {scenes}
      </div>
    );
  }
  return (
    <div className={`${themeClass} scene-layout`} data-slide-layout="scene">
      {head}
      {beside ? (
        <div className="scene-row">
          {beside === "metrics" ? <MetricsGrid slide={slide} revealedBuilds={revealedBuilds} /> : <DataTable slide={slide} revealedBuilds={revealedBuilds} />}
          {scenes}
        </div>
      ) : scenes}
    </div>
  );
}

export function SlideRenderer({ slide, theme, revealedBuilds }: { slide?: Slide; theme: Theme; revealedBuilds?: number }) {
  if (!slide) {
    return (
      <div className="slide-content cover-layout" data-slide-layout="empty">
        <p className="eyebrow">Slider</p>
        <h2 className="slide-title">No slides yet</h2>
        <p className="key-message">Render slide data to populate this deck.</p>
      </div>
    );
  }
  const themeClass = `slide-content slide-${theme}`;
  const host: BlockHost = {
    classes: { ...BLOCK_CLASSES, root: themeClass },
    build: (target) => buildProps(slide, target, revealedBuilds),
    bind: (path, label) => ({ "data-bind": path, "data-review-target": path, "data-review-label": label }),
    scene: (index) => <SceneFrame slide={slide} index={index} revealedBuilds={revealedBuilds} />,
  };
  if (drawsBlocks(slide)) return <ContentBlocks slide={slide} host={host} atmosphere={slide.atmosphere} />;
  if (sceneIndexes(slide).length) return <SceneSlide slide={slide} themeClass={themeClass} revealedBuilds={revealedBuilds} />;

  const eyebrow = slideLabel(slide);
  const keyMessage = (extra = "") =>
    slide.keyMessage ? <p className={`key-message${extra}`} data-bind="keyMessage" data-review-target="keyMessage" data-review-label="Key message" {...buildProps(slide, "keyMessage", revealedBuilds)}>{rich(slide.keyMessage)}</p> : null;
  const head = (
    <>
      <p className="eyebrow stagger-1">{eyebrow}</p>
      <h2 className="slide-title stagger-2" data-bind="title" data-review-target="title" data-review-label="Title">{rich(slide.title)}</h2>
    </>
  );
  const bullets = <BulletList slide={slide} bullets={slide.bullets} revealedBuilds={revealedBuilds} />;
  const figure = <FigureFrame slide={slide} label={slide.figureLabel} visual={slide.visual} revealedBuilds={revealedBuilds} />;
  const extras = (...drawn: string[]) => <ExtraBlocks slide={slide} host={host} drawn={drawn} />;

  switch (slide.layout) {
    case "cover":
    case "takeaway":
    case "experiment-headline":
      return (
        <div className={`${themeClass} cover-layout`} data-slide-layout="cover">
          <p className="eyebrow stagger-1">{eyebrow}</p>
          <h1 className="cover-title stagger-2" data-bind="title" data-review-target="title" data-review-label="Title">{rich(slide.title)}</h1>
          {slide.subtitle ? <p className="subtitle stagger-3">{rich(slide.subtitle)}</p> : null}
          {keyMessage(" cover-message stagger-4")}
          {bullets}
          {extras("bullets")}
        </div>
      );
    case "table-focus":
      return (
        <div className={`${themeClass} table-focus-layout`} data-slide-layout="table-focus">
          {head}
          {keyMessage(" stagger-3")}
          <DataTable slide={slide} revealedBuilds={revealedBuilds} />
          {bullets}
          {extras("table", "bullets", tableOf(slide) ? "" : "metrics")}
        </div>
      );
    case "metrics":
    case "result-table":
    case "result-table-focus": {
      const metrics = <MetricsGrid slide={slide} revealedBuilds={revealedBuilds} />;
      const shown = Boolean(slide.visual?.src || (slide.layout !== "metrics" && slide.figureLabel));
      return (
        <div className={`${themeClass} metrics-layout`} data-slide-layout="metrics">
          {head}
          {keyMessage(" stagger-3")}
          {!shown ? metrics : slide.metrics?.length ? <div className="metrics-with-visual">{metrics}{figure}</div> : figure}
          {bullets}
          {extras("metrics", "bullets", shown || slide.layout === "metrics" ? "visual" : "")}
          {slide.visualBindingStatus?.status === "placeholder" ? (
            <p className="binding-note">Visual fallback: {slide.visualBindingStatus.reason || "no reliable crop was bound."}{slide.visualBindingStatus.fallbackStrategy ? ` (${slide.visualBindingStatus.fallbackStrategy})` : ""}</p>
          ) : null}
        </div>
      );
    }
    case "hero-stat": {
      const [stat, ...rest] = slide.metrics ?? [];
      return (
        <div className={`${themeClass} cover-layout`} data-slide-layout="hero-stat">
          {head}
          {stat ? (
            <div className="hero-stat" {...buildProps(slide, "metrics.0", revealedBuilds)}>
              <p className="hero-number" data-bind="metrics.0.value" data-review-target="metric.0.value" data-review-label="Main number">{rich(stat.value)}</p>
              <p className="metric-label">{rich(stat.label)}{stat.detail ? <> · {rich(stat.detail)}</> : null}</p>
            </div>
          ) : null}
          {keyMessage(" cover-message stagger-3")}
          {rest.length ? <MetricsGrid slide={slide} from={1} revealedBuilds={revealedBuilds} /> : null}
          {bullets}
          {extras("metrics", "bullets")}
        </div>
      );
    }
    case "limitations":
      return (
        <div className={`${themeClass} limitations-layout`} data-slide-layout="limitations">
          {head}
          <div className="limitation-panel stagger-3">
            {keyMessage()}
            {bullets}
          </div>
          {extras("bullets")}
        </div>
      );
    default:
      /* Every other layout stacks its text, or sets it beside its figure. */
      return isSplitLayout(slide.layout) || (slide.visual?.src && !STACKED.includes(slide.layout)) ? (
        <div className={`${themeClass} split-layout`} data-slide-layout={slide.layout || "split"}>
          <div className="slide-copy">
            {head}
            {keyMessage(" stagger-3")}
            {slide.layout === "objective" ? extras("bullets", "visual") : null}
            {bullets}
            {slide.layout === "objective" ? null : extras("bullets", "visual")}
          </div>
          <div className="visual-column stagger-4">{figure}</div>
        </div>
      ) : (
        <div className={`${themeClass} bullets-layout`} data-slide-layout={slide.layout || "bullets"}>
          {head}
          {keyMessage(" stagger-3")}
          {slide.layout === "objective" ? extras("bullets") : null}
          {bullets}
          {slide.layout === "objective" ? null : extras("bullets")}
        </div>
      );
  }
}
