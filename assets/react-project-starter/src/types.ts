export type Layout = "cover" | "split" | "bullets" | "metrics" | "limitations" | "diagram" | "table-focus";
export type Venue = "neurips" | "iclr" | "acl" | "cvpr";
export type Theme = "zinc-editorial" | "deep-navy-academic" | "monochrome-impeccable";

export type Metric = {
  label: string;
  value: string;
  detail: string;
};

export type SlideTable = {
  headers: string[];
  rows: string[][];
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
  bullets?: string[];
  metrics?: Metric[];
  table?: SlideTable;
  figureLabel?: string;
  visualBinding?: { label?: string; pageNumber?: number; caption?: string; storyRole?: string; recommendedDeck?: string; score?: number };
  visual?: VisualAsset;
  visualBindingStatus?: { status?: "bound" | "placeholder"; confidence?: "high" | "medium" | "low"; reason?: string; candidateScore?: number; exportScore?: number; bindingScore?: number; policy?: string; fallbackStrategy?: string };
  appendix?: boolean;
  evidenceNote?: string;
  /**
   * The HTML deck's blocks. This project shows the scene and chart blocks (references/scenes-and-charts.md) in the slide's
   * figure slot, with the slide's label and heading blocks; the other blocks belong to the HTML deck.
   */
  contentBlocks?: ContentBlock[];
  /**
   * Presenter steps in order: a target name reveals it, { beat: "contentBlocks.N" } places the next beat of a scene. Beats left
   * out follow at the end. Focus steps ({ focus, region }) run in the HTML deck and are skipped here.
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

export type ContentBlock = { type: string; content?: unknown; placement?: string };

export type RevealStep = { reveal?: string; beat?: string; focus?: string; region?: number[]; note?: string };
