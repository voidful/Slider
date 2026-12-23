export type Layout = "cover" | "takeaway" | "experiment-headline" | "problem-framing" | "prior-gap" | "contribution" | "objective" | "comparison" | "timeline" | "hero-stat" | "split" | "diagram" | "method-overview" | "ablation" | "qualitative-evidence" | "bullets" | "metrics" | "result-table" | "result-table-focus" | "limitations" | "table-focus";
/** A known venue id (neurips, iclr, acl, cvpr) or the name to print on the cover. */
export type Venue = string;
export type Theme = "zinc-editorial" | "deep-navy-academic" | "monochrome-impeccable";

export type Metric = {
  label: string;
  value: string;
  detail?: string;
  delta?: "positive" | "negative" | "neutral";
};

export type SlideTable = {
  headers: string[];
  rows: Array<string[] | { cells: string[]; best?: boolean; highlight?: boolean }>;
  caption?: string;
  /** 0-based index of the row to highlight as the best/result row. */
  highlightRow?: number;
};

export type VisualAsset = {
  src: string;
  alt?: string;
  caption?: string;
  pageNumber?: number;
  storyRole?: string;
  score?: number;
  cropMode?: string;
  confidence?: "high" | "medium" | "low";
};

export type ReviewTarget = {
  id: string;
  label: string;
};

export type ReviewComment = {
  id: string;
  slideIndex: number;
  slideTitle: string;
  targetId: string;
  targetLabel: string;
  text: string;
  createdAt: string;
};

export type Slide = {
  id: number;
  title: string;
  layout: Layout;
  purpose: string;
  keyMessage: string;
  speakerNote: string;
  subtitle?: string;
  /* A layout shows the fields it has a place for; the others follow it as blocks (ExtraBlocks), so none is dropped. */
  bullets?: Array<string | { text: string }>;
  metrics?: Metric[];
  table?: SlideTable;
  /** The table in the single-file component's form. */
  tableHeaders?: string[];
  tableRows?: Array<{ cells: string[]; best?: boolean; highlight?: boolean }>;
  equation?: string;
  equationExplain?: string;
  callout?: string;
  calloutStyle?: "accent" | "positive" | "negative";
  comparisonLeft?: { label?: string; items?: string[] };
  comparisonRight?: { label?: string; items?: string[] };
  timelineSteps?: string[];
  figureLabel?: string;
  visualBinding?: { label?: string; pageNumber?: number; caption?: string; storyRole?: string; recommendedDeck?: string; score?: number };
  visual?: VisualAsset;
  visualBindingStatus?: { status?: "bound" | "placeholder"; confidence?: "high" | "medium" | "low"; reason?: string; candidateScore?: number; exportScore?: number; bindingScore?: number; policy?: string; fallbackStrategy?: string };
  appendix?: boolean;
  /** The small label above the title, in place of the one the layout gives. */
  label?: string;
  evidenceNote?: string;
  /**
   * The HTML deck's blocks (references/slide-data-generation.md). They replace the layout, except when the only blocks are
   * scenes and charts (references/scenes-and-charts.md): those take the figure slot of the slide's layout.
   */
  contentBlocks?: ContentBlock[];
  /** CSS grid-template for contentBlocks; `placement` puts a block in the left or right column. */
  gridTemplate?: string;
  /** Backdrop of a contentBlocks slide: warm, cool, vibrant, or dramatic. */
  atmosphere?: string;
  customCSS?: Record<string, string | number>;
  /**
   * Presenter steps in order: a target name reveals it, { beat: "contentBlocks.N" } places the next beat of a scene, and
   * { focus, region } dims the rest and can zoom the figure. Beats left out follow at the end.
   */
  revealOrder?: Array<string | RevealStep>;
  /** Narrative role from slide planning; opener, main result, limitation, and takeaway are accent slides. */
  pageRole?: string;
  /** Transition into this slide (see lib/motion.ts); overrides the deck default. */
  transition?: string;
  /** Motion preset name, or channel overrides such as { title: "scramble" }, for this slide. */
  motion?: string | Record<string, string | number>;
  /** Force or suppress the deck's stronger accent transition for this slide. */
  accent?: boolean;
  /** Morph ids by build target, e.g. { visual: "fig-2" }; the same id on the next slide flies there with the morph transition. */
  morph?: Record<string, string>;
};

export type ContentBlock = { type: string; content?: unknown; placement?: string; style?: string; emphasis?: string; explanation?: string; attribution?: string; size?: number };

export type RevealStep = { reveal?: string; beat?: string; focus?: string; region?: number[]; note?: string };
