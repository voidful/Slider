/*
 * Motion graphics for the audience deck: slide transitions plus text, figure, card,
 * and number entrances modeled on effects catalogued at kittenjam-motion-library.vercel.app.
 * Mirrors the MOTION GRAPHICS engine in assets/html-slideshow-starter/paper-presentation.html
 * (same ids, presets, and timings; see references/motion-graphics.md).
 *
 * Guarantees: Web Animations only; every effect ends on the static layout; text is split only
 * when its line breaks stay identical; React-owned text nodes are restored, never replaced;
 * finishMotion() snaps everything to the final frame and runs before each slide/build commit.
 */
import type { Slide } from "../types";
import { playFocus, type FocusCamera, type FocusTarget } from "./focus";
import { createScenes, type EnterOptions } from "./scene";

export const MOTION_PRESET_IDS = ["none", "subtle", "editorial", "kinetic", "cinematic", "digital"] as const;
export const MOTION_TRANSITIONS = ["none", "fade", "flow", "rise", "push", "wipe", "swell", "curtain", "circle", "doors", "slices", "zoom", "depth", "glitch", "pixel", "morph"] as const;
export const MOTION_TEXT_EFFECTS = ["none", "fade-up", "rise", "blur", "spread", "merge", "scramble", "typewriter", "lines", "soft"] as const;
export const MOTION_CHANNELS = {
  kicker: MOTION_TEXT_EFFECTS,
  title: MOTION_TEXT_EFFECTS,
  hero: MOTION_TEXT_EFFECTS,
  text: MOTION_TEXT_EFFECTS,
  media: ["none", "fade-up", "clip", "mask", "zoom", "draw"],
  data: ["none", "count", "roll", "scramble"],
  group: ["none", "fade-up", "stagger"],
  emphasis: ["none", "sweep"],
} as const;

export type MotionPresetId = (typeof MOTION_PRESET_IDS)[number];
export type MotionTransition = (typeof MOTION_TRANSITIONS)[number];
export type MotionChannel = keyof typeof MOTION_CHANNELS;
export type MotionProfile = { transition: MotionTransition; accent: MotionTransition } & { [K in MotionChannel]: string };
export type DeckMotion = Partial<MotionProfile> & { preset: MotionPresetId; speed?: number };
export type ResolvedMotion = MotionProfile & { speed: number; reduced?: boolean };
type MotionPreset = MotionProfile & { name: string; note: string };

export const MOTION_PRESETS: Record<MotionPresetId, MotionPreset> = {
  none: { name: "None", note: "Instant cuts", transition: "none", accent: "none", kicker: "none", title: "none", hero: "none", text: "none", media: "none", data: "none", group: "none", emphasis: "none" },
  subtle: { name: "Subtle", note: "Short fades", transition: "fade", accent: "rise", kicker: "fade-up", title: "fade-up", hero: "fade-up", text: "fade-up", media: "fade-up", data: "none", group: "fade-up", emphasis: "none" },
  editorial: { name: "Editorial", note: "Flow, self-drawing figures", transition: "flow", accent: "swell", kicker: "fade-up", title: "rise", hero: "rise", text: "soft", media: "draw", data: "roll", group: "stagger", emphasis: "sweep" },
  kinetic: { name: "Kinetic", note: "Wipes, blur letters", transition: "wipe", accent: "circle", kicker: "rise", title: "blur", hero: "merge", text: "lines", media: "draw", data: "roll", group: "stagger", emphasis: "sweep" },
  cinematic: { name: "Cinematic", note: "Camera depth, doors", transition: "depth", accent: "doors", kicker: "fade-up", title: "spread", hero: "spread", text: "soft", media: "zoom", data: "count", group: "stagger", emphasis: "none" },
  digital: { name: "Digital", note: "Glitch, scramble", transition: "glitch", accent: "pixel", kicker: "typewriter", title: "scramble", hero: "scramble", text: "blur", media: "clip", data: "scramble", group: "stagger", emphasis: "sweep" },
};

/* React project markup (SlideRenderer.tsx). */
const SEL = {
  targets: ".eyebrow,.cover-title,.slide-title,.hero-text,.subtitle,.key-message,.bullet-list li,.quote-block,.scene-frame,.figure-frame,.figure-placeholder,.equation-block,.equation-explain,.metric-card,.comparison-side,.timeline-step,.timeline-arrow,.data-table tr,.data-table-frame figcaption,.table-caption,.callout-box,.limitation-panel,.binding-note",
  owners: ".metric-card,.scene-frame,.figure-frame,.figure-placeholder,.equation-block,.comparison-side,.quote-block,.callout-box",
  kicker: ".eyebrow",
  hero: ".cover-title,.hero-text",
  title: ".slide-title",
  media: ".figure-frame,.figure-placeholder,.equation-block",
  group: ".metric-card,.comparison-side,.timeline-step,.timeline-arrow,.data-table tr",
  emphasis: ".callout-box,.limitation-panel",
  bullet: ".bullet-list li",
  data: ".metric-value,.hero-number",
  best: 'tr[data-best="true"],tr.best,tr.highlight',
};
const MOTION_KEYS = ["transition", "accent", ...Object.keys(MOTION_CHANNELS)] as (keyof MotionProfile)[];
/* Spring curves as CSS linear() easings; zeta is the damping ratio (1 = no overshoot). Browsers without linear() get the closest bezier. */
function spring(zeta: number, fallback: string) {
  if (typeof CSS === "undefined" || !CSS.supports?.("transition-timing-function", "linear(0,1)")) return fallback;
  const w = 6.6 / zeta;
  const wd = w * Math.sqrt(1 - zeta * zeta);
  const at = (t: number) => 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + ((zeta * w) / wd) * Math.sin(wd * t));
  return `linear(${Array.from({ length: 33 }, (_, i) => (i === 32 ? 1 : +at(i / 32).toFixed(4))).join(",")})`;
}
const EASE = { out: "cubic-bezier(.22,1,.36,1)", expo: "cubic-bezier(.16,1,.3,1)", inOut: "cubic-bezier(.65,0,.35,1)", in: "cubic-bezier(.55,0,1,.45)", soft: "cubic-bezier(.33,1,.68,1)", card: "cubic-bezier(.215,.61,.355,1)", spring: spring(0.82, "cubic-bezier(.22,1,.36,1)"), pop: spring(0.6, "cubic-bezier(.34,1.56,.64,1)") };
/* Motion discipline tokens (ms): one vocabulary across all three engines. Item/line staggers stay in 50-80ms; transitions overlap 200-500ms with no empty frame; a result holds 600-1000ms before the next move; exits take at least 400ms and a move across more than half the stage at least 600ms. See references/motion-graphics.md. */
export const MOTION_TOKENS = { staggerItem: 65, staggerLine: 80, overlap: 320, nearStill: 400, holdResult: 800, holdReadBase: 500, exitMin: 400, travelMin: 600, springZeta: 0.82, popZeta: 0.6 } as const;
const easeOf = (name?: string): string | undefined => (name ? (EASE as Record<string, string>)[name] : undefined);
type PlayChannel = MotionChannel | "scene"; // a scene follows the media setting, but directs itself
const GAPS: Record<PlayChannel, number> = { kicker: 70, title: 120, hero: 150, text: 110, media: 150, group: 95, emphasis: 110, data: 0, scene: 200 };
const BLOCKERS = ".katex,img,svg,canvas,video,iframe,table,input,textarea,select,button,br";
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/; // Korean is set in words, as Latin is
const CJK = /[\u2e80-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef\uac00-\ud7af]/;
const CLOSE = /^[、。，．・：；？！ー々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ」』）】〉》〕｝〗〙〛’”…‥,.;:!?)\]}%％]$/;
const OPEN = /^[「『（【〈《〔｛〖〘〚‘“(\[{]$/;
const GLYPHS = { latin: "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=?", digit: "0123456789", cjk: "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン", other: "#%&*+=<>/|" };
const NUMBER = /^(\D*?)([+\-−–]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\D*)$/;
const GLITCH = "drop-shadow(5px 0 0 rgba(255,0,92,.75)) drop-shadow(-5px 0 0 rgba(0,224,255,.75))";

type Job = { stop: () => void; done: boolean };
type Ctx = { speed: number; S: (ms: number) => number; accent: string };
type Split = { units: HTMLElement[]; restore: () => void };
type LineSplit = { lines: HTMLElement[]; blocks: HTMLElement[]; restore: () => void };
type TransitionCtx = Ctx & {
  ghost: HTMLElement;
  incoming: HTMLElement;
  dir: number;
  deck: HTMLElement;
  under: HTMLElement;
  over: HTMLElement;
  add: (anim: Animation | null) => Animation | null;
};

const engine = { anims: new Set<Animation>(), jobs: new Set<Job>(), lastNavAt: -1e9 };
let segmenter: Intl.Segmenter | null | undefined;
let maskSupport: boolean | null = null;

/* ── Configuration ── */
export function sanitizeMotion(src: unknown, withPreset = true): Partial<DeckMotion> {
  const out: Partial<DeckMotion> = {};
  if (!src || typeof src !== "object") return out;
  const value = src as Record<string, unknown>;
  if (withPreset && typeof value.preset === "string" && value.preset in MOTION_PRESETS) out.preset = value.preset as MotionPresetId;
  for (const key of MOTION_KEYS) {
    const allowed: readonly string[] = key === "transition" || key === "accent" ? MOTION_TRANSITIONS : MOTION_CHANNELS[key as MotionChannel];
    if (typeof value[key] === "string" && allowed.includes(value[key] as string)) (out as Record<string, unknown>)[key] = value[key];
  }
  const speed = Number(value.speed);
  if (Number.isFinite(speed) && speed > 0) out.speed = Math.max(0.25, Math.min(4, speed));
  return out;
}

export function normalizeDeckMotion(next: unknown): DeckMotion {
  const clean = sanitizeMotion(typeof next === "string" ? { preset: next } : next);
  return { ...clean, preset: clean.preset ?? "editorial" };
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/* ?motion=<preset> previews or disables motion (e.g. ?motion=none for PDF capture) without saving it. */
function urlPreset(): MotionPresetId | null {
  try {
    const id = new URLSearchParams(window.location.search).get("motion");
    return id && id in MOTION_PRESETS ? (id as MotionPresetId) : null;
  } catch {
    return null;
  }
}

export function isAccentSlide(slides: Slide[], index: number) {
  const slide = slides[index];
  if (!slide) return false;
  if (typeof slide.accent === "boolean") return slide.accent;
  if (slide.layout === "cover" || slide.layout === "limitations") return true;
  if (["title", "main-result", "limitation", "takeaway"].includes(slide.pageRole ?? "")) return true;
  return Boolean(slide.appendix && index > 0 && !slides[index - 1]?.appendix);
}

export function resolveMotion(deck: DeckMotion, slides: Slide[], index: number, ignoreReduced = false): ResolvedMotion {
  const none = MOTION_PRESETS.none;
  if (!ignoreReduced && prefersReducedMotion()) return { ...none, speed: 1, reduced: true };
  const accent = isAccentSlide(slides, index);
  const forced = urlPreset();
  if (forced) {
    const preset = MOTION_PRESETS[forced];
    return { ...preset, transition: accent ? preset.accent : preset.transition, speed: 1 };
  }
  let profile: MotionProfile & { speed?: number } = { ...(MOTION_PRESETS[deck.preset] ?? MOTION_PRESETS.editorial), ...sanitizeMotion(deck, false) };
  const own = slides[index]?.motion;
  if (typeof own === "string" && own in MOTION_PRESETS) profile = { ...MOTION_PRESETS[own as MotionPresetId], speed: profile.speed };
  else if (own && typeof own === "object") {
    const patch = sanitizeMotion(own);
    profile = { ...(patch.preset ? { ...MOTION_PRESETS[patch.preset], speed: profile.speed } : profile), ...patch };
  }
  const slideTransition = slides[index]?.transition;
  const transition = (MOTION_TRANSITIONS as readonly string[]).includes(slideTransition ?? "") ? (slideTransition as MotionTransition) : accent ? profile.accent : profile.transition;
  return { ...profile, transition, speed: profile.speed ?? 1 };
}

function context(profile: ResolvedMotion, scope: Element): Ctx {
  const speed = Math.max(0.25, Math.min(4, Number(profile.speed) || 1));
  return { speed, S: (ms) => Math.max(0, ms) / speed, accent: getComputedStyle(scope).getPropertyValue("--accent").trim() || "#1f1f1f" };
}

/* ── Bookkeeping: every animation and timer job can be finished synchronously ── */
function animate(el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation | null {
  if (!el || typeof (el as HTMLElement).animate !== "function") return null;
  const anim = (el as HTMLElement).animate(frames, { fill: "backwards", easing: EASE.out, ...opts });
  engine.anims.add(anim);
  const done = () => engine.anims.delete(anim);
  anim.finished.then(done, done);
  return anim;
}
function job(stop: () => void): Job {
  const entry = { stop, done: false };
  engine.jobs.add(entry);
  return entry;
}
function endJob(entry: Job) {
  if (entry.done) return;
  entry.done = true;
  engine.jobs.delete(entry);
  try {
    entry.stop();
  } catch {
    /* restoring must never break the deck */
  }
}
function waitFor(entry: Job, anims: (Animation | null)[]) {
  const list = anims.filter((anim): anim is Animation => Boolean(anim));
  if (!list.length) {
    endJob(entry);
    return;
  }
  void Promise.all(list.map((anim) => anim.finished.catch(() => undefined))).then(() => endJob(entry));
}
function after(anims: (Animation | null)[], stop: () => void) {
  waitFor(job(stop), anims);
}
function trackSplit(split: { restore: () => void }, make: () => (Animation | null)[]) {
  const entry = job(split.restore);
  try {
    waitFor(entry, make());
  } catch {
    endJob(entry);
  }
}

export function motionActive() {
  return engine.anims.size > 0 || engine.jobs.size > 0;
}

/** Snap all running motion to its final frame and restore split text and layers. */
export function finishMotion() {
  for (const anim of [...engine.anims]) {
    try {
      anim.finish();
    } catch {
      try {
        anim.cancel();
      } catch {
        /* already gone */
      }
    }
  }
  engine.anims.clear();
  for (const entry of [...engine.jobs]) endJob(entry);
}

if (typeof window !== "undefined") window.addEventListener("beforeprint", finishMotion);

/* ── Text splitting: units keep the static line breaks or the split is undone ── */
function graphemes(text: string) {
  if (segmenter === undefined) segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  return segmenter ? Array.from(segmenter.segment(text), (part) => part.segment) : Array.from(text);
}
type Token = { space: boolean; text: string };
function tokens(text: string): Token[] {
  const out: Token[] = [];
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      out.push({ space: true, text: part });
      continue;
    }
    const units: string[] = [];
    let latin = "";
    for (const g of graphemes(part)) {
      if (CJK.test(g) && !HANGUL.test(g)) {
        if (latin) units.push(latin);
        latin = "";
        units.push(g);
      } else latin += g;
    }
    if (latin) units.push(latin);
    let prefix = "";
    for (const unit of units) {
      const last = out[out.length - 1];
      if (OPEN.test(unit)) {
        prefix += unit;
        continue;
      }
      if (!prefix && CLOSE.test(unit) && last && !last.space) {
        last.text += unit;
        continue;
      }
      out.push({ space: false, text: prefix + unit });
      prefix = "";
    }
    if (prefix) out.push({ space: false, text: prefix });
  }
  return out;
}
/* Only a single React text node is split, so React's node references stay valid. */
function soleText(el: HTMLElement): Text | null {
  if (!el.isConnected || el.childNodes.length !== 1 || el.firstChild?.nodeType !== Node.TEXT_NODE || el.querySelector(BLOCKERS)) return null;
  const text = el.textContent ?? "";
  return text.trim() && text.length <= 420 ? (el.firstChild as Text) : null;
}
function srOnly(text: string) {
  const sr = document.createElement("span");
  sr.className = "mo-sr";
  sr.textContent = text;
  return sr;
}
function lineIndices(tops: number[]) {
  let line = 0;
  let last: number | null = null;
  return tops.map((top) => {
    if (last !== null && Math.abs(top - last) > 3) line++;
    last = top;
    return line;
  });
}
function rangeTops(node: Text, list: Token[]) {
  const range = document.createRange();
  const tops: number[] = [];
  let offset = 0;
  for (const token of list) {
    if (!token.space) {
      range.setStart(node, offset);
      range.setEnd(node, offset + token.text.length);
      const rects = range.getClientRects();
      if (rects.length !== 1) return null;
      tops.push(rects[0].top);
    }
    offset += token.text.length;
  }
  return tops;
}
function splitText(el: HTMLElement, { chars = false, mask = false } = {}): Split | null {
  const node = soleText(el);
  if (!node) return null;
  const text = node.data;
  const list = tokens(text);
  const tops = rangeTops(node, list);
  if (!tops) return null;
  const height = el.offsetHeight;
  const width = el.offsetWidth;
  const rows = lineIndices(tops);
  const nodes: Node[] = [srOnly(text)];
  const units: HTMLElement[] = [];
  const words: HTMLElement[] = [];
  for (const token of list) {
    if (token.space) {
      nodes.push(document.createTextNode(token.text));
      continue;
    }
    const word = document.createElement("span");
    word.className = "mo-w";
    word.setAttribute("aria-hidden", "true");
    for (const part of chars ? graphemes(token.text) : [token.text]) {
      const unit = document.createElement("span");
      unit.className = "mo-c";
      unit.textContent = part;
      if (mask) {
        const holder = document.createElement("span");
        holder.className = "mo-m";
        holder.appendChild(unit);
        word.appendChild(holder);
      } else word.appendChild(unit);
      units.push(unit);
    }
    // Loose words would wrap by their own rules, so the lines of the plain text are kept.
    if (words.length && rows[words.length] !== rows[words.length - 1]) {
      const row = document.createElement("br");
      row.className = "mo-br";
      nodes.push(row);
    }
    nodes.push(word);
    words.push(word);
  }
  el.replaceChildren(...nodes);
  const restore = () => el.replaceChildren(node);
  const same =
    Math.abs(el.offsetHeight - height) <= 1 &&
    Math.abs(el.offsetWidth - width) <= 1 &&
    rows.join() === lineIndices(words.map((word) => word.getBoundingClientRect().top)).join();
  if (!same) {
    restore();
    return null;
  }
  return { units, restore };
}
function splitLines(el: HTMLElement, { mask = false } = {}): LineSplit | null {
  const node = soleText(el);
  if (!node || getComputedStyle(el).display.startsWith("inline")) return null;
  const text = node.data;
  const height = el.offsetHeight;
  const width = el.offsetWidth;
  const restore = () => el.replaceChildren(node);
  const pieces: (Text | HTMLElement)[] = tokens(text).map((token) => {
    if (token.space) return document.createTextNode(token.text);
    const span = document.createElement("span");
    span.textContent = token.text;
    return span;
  });
  el.replaceChildren(...pieces);
  const groups: Node[][] = [];
  let top: number | null = null;
  for (const piece of pieces) {
    if (piece instanceof HTMLElement) {
      if (piece.getClientRects().length > 1) {
        restore();
        return null;
      }
      if (top === null || Math.abs(piece.offsetTop - top) > 2) {
        groups.push([]);
        top = piece.offsetTop;
      }
    }
    if (!groups.length) groups.push([]);
    groups[groups.length - 1].push(piece);
  }
  const lines: HTMLElement[] = [];
  const blocks = groups.map((group) => {
    const line = document.createElement("span");
    line.className = mask ? "mo-l mo-lm" : "mo-l";
    line.setAttribute("aria-hidden", "true");
    let inner = line;
    if (mask) {
      inner = document.createElement("span");
      inner.className = "mo-li";
      line.appendChild(inner);
    }
    inner.append(...group);
    lines.push(inner);
    return line;
  });
  el.replaceChildren(srOnly(text), ...blocks);
  if (Math.abs(el.offsetHeight - height) > 1 || Math.abs(el.offsetWidth - width) > 1) {
    restore();
    return null;
  }
  return { lines, blocks, restore };
}

/* ── Text effects: (element, start ms, context) -> end ms, all at 1x speed ── */
type Fx = (el: HTMLElement, t: number, ctx: Ctx) => number;
const fxFadeUp = (el: HTMLElement, t: number, ctx: Ctx, distance = 18) => {
  animate(el, [{ opacity: 0, transform: `translateY(${distance}px)` }, { opacity: 1, transform: "none" }], { duration: ctx.S(640), delay: ctx.S(t), easing: EASE.out });
  return t + 640;
};
const fxRise: Fx = (el, t, ctx) => {
  const split = splitText(el, { mask: true });
  if (!split) return fxFadeUp(el, t, ctx);
  const n = split.units.length;
  const step = Math.min(42, 420 / Math.max(1, n - 1));
  trackSplit(split, () => split.units.map((unit, i) => animate(unit, [{ transform: "translateY(122%)" }, { transform: "none" }], { duration: ctx.S(780), delay: ctx.S(t + i * step), easing: EASE.expo })));
  return t + (n - 1) * step + 780;
};
const fxBlur: Fx = (el, t, ctx) => {
  const short = (el.textContent ?? "").length <= 60;
  const split = splitText(el, { chars: short });
  if (!split) return fxSoft(el, t, ctx);
  const n = split.units.length;
  const step = Math.min(short ? 28 : 46, (short ? 520 : 620) / Math.max(1, n - 1));
  trackSplit(split, () =>
    split.units.map((unit, i) =>
      animate(unit, [{ opacity: 0, filter: "blur(10px)", transform: "translateY(.25em) scale(1.15)" }, { opacity: 1, filter: "blur(0px)", transform: "none" }], { duration: ctx.S(720), delay: ctx.S(t + i * step), easing: EASE.out }),
    ),
  );
  return t + (n - 1) * step + 720;
};
const fxSpread: Fx = (el, t, ctx) => {
  const split = (el.textContent ?? "").length <= 90 ? splitText(el, { chars: true }) : null;
  if (!split) return fxSoft(el, t, ctx);
  const rows: { top: number; min: number; max: number; units: HTMLElement[] }[] = [];
  for (const unit of split.units) {
    const top = unit.offsetTop;
    const left = unit.offsetLeft;
    const right = left + unit.offsetWidth;
    let row = rows.find((candidate) => Math.abs(candidate.top - top) <= 4);
    if (!row) {
      row = { top, min: left, max: right, units: [] };
      rows.push(row);
    }
    row.min = Math.min(row.min, left);
    row.max = Math.max(row.max, right);
    row.units.push(unit);
  }
  trackSplit(split, () =>
    rows.flatMap((row, r) => {
      const center = (row.min + row.max) / 2;
      const half = Math.max(1, (row.max - row.min) / 2);
      return row.units.map((unit) => {
        const off = unit.offsetLeft + unit.offsetWidth / 2 - center;
        const delay = t + r * 90 + (Math.abs(off) / half) * 190;
        return animate(unit, [{ opacity: 0, filter: "blur(5px)", transform: `translateX(${(-off * 0.16).toFixed(1)}px)` }, { opacity: 1, filter: "blur(0px)", offset: 0.6 }, { opacity: 1, filter: "blur(0px)", transform: "none" }], { duration: ctx.S(1050), delay: ctx.S(delay), easing: EASE.out });
      });
    }),
  );
  return t + (rows.length - 1) * 90 + 1240;
};
const fxMerge: Fx = (el, t, ctx) => {
  const split = splitLines(el);
  if (!split) return fxFadeUp(el, t, ctx);
  trackSplit(split, () =>
    split.blocks.flatMap((line, i) => {
      line.classList.add("mo-merge");
      const top = document.createElement("span");
      top.className = "mo-half mo-top";
      top.append(...Array.from(line.childNodes));
      const bottom = top.cloneNode(true) as HTMLElement;
      bottom.className = "mo-half mo-bottom";
      line.append(top, bottom);
      const timing = { duration: ctx.S(880), delay: ctx.S(t + i * MOTION_TOKENS.staggerLine), easing: EASE.expo };
      return [
        animate(top, [{ opacity: 0, transform: "translateX(-26%)" }, { opacity: 1, transform: "none" }], timing),
        animate(bottom, [{ opacity: 0, transform: "translateX(26%)" }, { opacity: 1, transform: "none" }], timing),
      ];
    }),
  );
  return t + (split.blocks.length - 1) * MOTION_TOKENS.staggerLine + 880;
};
function glyph(ch: string) {
  const pool = /\d/.test(ch) ? GLYPHS.digit : /[A-Za-z]/.test(ch) ? GLYPHS.latin : CJK.test(ch) ? GLYPHS.cjk : GLYPHS.other;
  return pool[Math.floor(Math.random() * pool.length)];
}
const fxScramble: Fx = (el, t, ctx) => {
  const split = (el.textContent ?? "").length <= 64 ? splitText(el, { chars: true }) : null;
  if (!split) return fxBlur(el, t, ctx);
  const chars = split.units.filter((unit) => unit.textContent?.trim());
  chars.forEach((unit) => {
    unit.dataset.g = glyph(unit.textContent ?? "");
    unit.classList.add("mo-scr");
  });
  animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: ctx.S(160), delay: ctx.S(t), easing: "linear" });
  const start = performance.now() + ctx.S(t);
  const total = ctx.S(820);
  let timer = 0;
  const entry = job(() => {
    window.clearTimeout(timer);
    split.restore();
  });
  const tick = () => {
    const p = (performance.now() - start) / total;
    if (p >= 0) {
      chars.forEach((unit, i) => {
        if (!unit.classList.contains("mo-scr")) return;
        if (p >= 0.25 + (0.75 * i) / Math.max(1, chars.length - 1)) unit.classList.remove("mo-scr");
        else if (Math.random() < 0.55) unit.dataset.g = glyph(unit.textContent ?? "");
      });
    }
    if (p < 1) timer = window.setTimeout(tick, 45);
    else endJob(entry);
  };
  tick();
  return t + 820;
};
const fxTypewriter: Fx = (el, t, ctx) => {
  const split = (el.textContent ?? "").length <= 160 ? splitText(el, { chars: true }) : null;
  if (!split) return fxSoft(el, t, ctx);
  const units = split.units;
  const n = units.length;
  const step = Math.max(10, Math.min(34, 1100 / Math.max(1, n)));
  const on = `2px 0 0 0 ${ctx.accent}`;
  const off = "0 0 0 0 transparent";
  const blink: Keyframe[] = [{ boxShadow: on }, { boxShadow: on, offset: 0.3 }, { boxShadow: off, offset: 0.31 }, { boxShadow: off, offset: 0.6 }, { boxShadow: on, offset: 0.61 }, { boxShadow: on, offset: 0.9 }, { boxShadow: off, offset: 0.91 }, { boxShadow: off }];
  trackSplit(split, () =>
    units.flatMap((unit, i) => {
      const at = ctx.S(t + i * step);
      const last = i === n - 1;
      return [
        animate(unit, [{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: at, easing: "steps(1,end)" }),
        animate(unit, last ? blink : [{ boxShadow: on }, { boxShadow: on }], { duration: ctx.S(last ? 900 : step), delay: at, easing: "linear", fill: "none" }),
      ];
    }),
  );
  return t + n * step + 300;
};
const fxLines: Fx = (el, t, ctx) => {
  const split = splitLines(el, { mask: true });
  if (!split) return fxFadeUp(el, t, ctx);
  trackSplit(split, () => split.lines.map((line, i) => animate(line, [{ transform: "translateY(118%) rotate(2.5deg)" }, { transform: "none" }], { duration: ctx.S(820), delay: ctx.S(t + i * MOTION_TOKENS.staggerLine), easing: EASE.expo })));
  return t + (split.lines.length - 1) * MOTION_TOKENS.staggerLine + 820;
};
const fxSoft: Fx = (el, t, ctx) => {
  const split = splitLines(el);
  const lines = split ? split.lines : [el];
  const make = () => lines.map((line, i) => animate(line, [{ opacity: 0, transform: "translateY(10px)", filter: "blur(4px)" }, { opacity: 1, transform: "none", filter: "blur(0px)" }], { duration: ctx.S(900), delay: ctx.S(t + i * MOTION_TOKENS.staggerLine), easing: EASE.out }));
  if (split) trackSplit(split, make);
  else make();
  return t + (lines.length - 1) * MOTION_TOKENS.staggerLine + 900;
};
const TEXT_FX: Record<string, Fx> = { "fade-up": fxFadeUp, rise: fxRise, blur: fxBlur, spread: fxSpread, merge: fxMerge, scramble: fxScramble, typewriter: fxTypewriter, lines: fxLines, soft: fxSoft };

/* ── Figure, card, number, and panel effects ── */
const fxClip: Fx = (el, t, ctx) => {
  const media = el.querySelector("img,svg");
  animate(el, [{ clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)" }], { duration: ctx.S(980), delay: ctx.S(t), easing: "cubic-bezier(.7,0,.2,1)" });
  if (media) animate(media, [{ transform: "scale(1.18)" }, { transform: "none" }], { duration: ctx.S(1300), delay: ctx.S(t), easing: EASE.out });
  return t + 1300;
};
function maskReady() {
  if (maskSupport !== null) return maskSupport;
  maskSupport = false;
  try {
    const supported = CSS.supports("mask-image", "linear-gradient(#000,transparent)") || CSS.supports("-webkit-mask-image", "linear-gradient(#000,transparent)");
    if (supported && "registerProperty" in CSS) {
      CSS.registerProperty({ name: "--mo-p", syntax: "<percentage>", inherits: false, initialValue: "130%" });
      maskSupport = true;
    }
  } catch (error) {
    maskSupport = error instanceof DOMException && error.name === "InvalidModificationError";
  }
  return maskSupport;
}
const fxMask: Fx = (el, t, ctx) => {
  if (!maskReady()) return fxClip(el, t, ctx);
  const media = el.querySelector("img,svg");
  el.classList.add("mo-masking");
  after(
    [
      animate(el, [{ "--mo-p": "0%" } as Keyframe, { "--mo-p": "130%" } as Keyframe], { duration: ctx.S(1150), delay: ctx.S(t), easing: EASE.inOut }),
      media && animate(media, [{ transform: "translateX(-10px) scale(1.08)" }, { transform: "none" }], { duration: ctx.S(1400), delay: ctx.S(t), easing: EASE.out }),
    ],
    () => el.classList.remove("mo-masking"),
  );
  return t + 1400;
};
const fxZoom: Fx = (el, t, ctx) => {
  animate(el, [{ opacity: 0, transform: "scale(1.06)", filter: "blur(8px)" }, { opacity: 1, transform: "none", filter: "blur(0px)" }], { duration: ctx.S(900), delay: ctx.S(t), easing: EASE.out });
  return t + 900;
};
/* ── Figures that draw themselves ──
   draw reads the figure and picks the motion its content calls for: an SVG figure traces its strokes, grows its bars, and
   pops its boxes in the order they were authored; a bitmap assembles panel by panel along its own white gutters. React keeps
   its <img>: the drawing plays in nodes laid over it, and the untouched original is what stays. */
const SVG_NS = "http://www.w3.org/2000/svg";
const SVG_SKIP = "defs,clipPath,mask,marker,symbol,pattern,linearGradient,radialGradient,filter,title,desc,metadata,style";
const SVG_SHAPES = "path,line,polyline,polygon,rect,circle,ellipse";
/* Hides el until t, then measures and runs: images have decoded by then, and nothing is measured that may not play. */
function defer(el: HTMLElement, t: number, ctx: Ctx, run: () => void) {
  let timer = 0;
  el.classList.add("mo-wait");
  const entry = job(() => {
    window.clearTimeout(timer);
    el.classList.remove("mo-wait");
  });
  const img = el.querySelector("img");
  const deadline = performance.now() + ctx.S(t) + 500;
  const tick = () => {
    if (img && !img.complete && performance.now() < deadline) {
      timer = window.setTimeout(tick, 30);
      return;
    }
    endJob(entry);
    if (!el.isConnected) return;
    try {
      run();
    } catch {
      /* a failed drawing leaves the figure static */
    }
  };
  timer = window.setTimeout(tick, ctx.S(t));
}
/* Equations are written left to right: glyphs arrive in the accent color and dry to the text color, bars and roots are drawn. */
const fxWrite: Fx = (el, t, ctx) => {
  const math = el.querySelector(".katex-html");
  fxFadeUp(el, t, ctx, 12);
  if (!math) return t + 640;
  const terms: { node: Element; rule: boolean; x: number; y: number }[] = [];
  math.querySelectorAll("*").forEach((node) => {
    const rule = node.matches(".frac-line,.overline-line,.underline-line,svg");
    if (!rule && (node.children.length || !node.textContent?.trim() || node.closest("svg"))) return;
    const target = node.localName === "svg" ? node.parentElement : node;
    if (!target) return;
    const box = target.getBoundingClientRect();
    terms.push({ node: target, rule, x: box.left + (rule ? 0 : box.width / 2), y: box.top });
  });
  if (!terms.length || terms.length > 260) return t + 640;
  terms.sort((a, b) => (Math.abs(a.x - b.x) > 2 ? a.x - b.x : a.y - b.y));
  const span = Math.min(1300, terms.length * 48);
  terms.forEach(({ node, rule }, i) => {
    const delay = ctx.S(t + 160 + span * (terms.length > 1 ? i / (terms.length - 1) : 0));
    if (rule) animate(node, [{ clipPath: "inset(-10% 100% -10% 0%)" }, { clipPath: "inset(-10% 0% -10% 0%)" }], { duration: ctx.S(520), delay, easing: EASE.out });
    else animate(node, [{ opacity: 0, color: ctx.accent }, { opacity: 1, color: ctx.accent, offset: 0.35 }, { opacity: 1, color: getComputedStyle(node).color }], { duration: ctx.S(620), delay, easing: "ease-out" });
  });
  return t + 160 + span + 620;
};
const fxDraw: Fx = (el, t, ctx) => {
  if (el.matches(".equation-block")) return fxWrite(el, t, ctx);
  if (!el.querySelector("img")) return fxMask(el, t, ctx);
  defer(el, t, ctx, () => {
    const img = el.querySelector("img");
    const caption = el.querySelector("figcaption");
    if (!img) return;
    animate(el, [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(560), easing: EASE.out });
    const end = drawVectorImage(img, 120, ctx) || assembleImage(img, 100, ctx) || revealImage(img, 60, ctx);
    if (caption) animate(caption, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(520), delay: ctx.S(Math.max(260, end - 420)), easing: EASE.out });
  });
  return t + 1500;
};
function revealImage(img: HTMLElement, t: number, ctx: Ctx) {
  animate(img, [{ clipPath: "inset(0% 100% 0% 0%)", transform: "scale(1.05)" }, { clipPath: "inset(0% 0% 0% 0%)", transform: "none" }], { duration: ctx.S(1050), delay: ctx.S(t), easing: EASE.inOut });
  return t + 1050;
}
function parseSvg(source: string): SVGSVGElement | null {
  const text = source.replace(/<svg\b(?![^>]*\sxmlns=)/i, `<svg xmlns="${SVG_NS}"`);
  const parser = new DOMParser();
  let svg: Element | null = parser.parseFromString(text, "image/svg+xml").documentElement;
  if (!svg || svg.localName !== "svg" || svg.querySelector("parsererror")) svg = parser.parseFromString(text, "text/html").querySelector("svg");
  if (!svg) return null;
  svg.querySelectorAll("script,foreignObject,iframe,animate,animateTransform,animateMotion,set").forEach((node) => node.remove());
  for (const node of [svg, ...Array.from(svg.querySelectorAll("*"))]) {
    for (const attr of Array.from(node.attributes)) {
      if (/^on/i.test(attr.name) || (/^(?:xlink:)?href$/i.test(attr.name) && !/^(?:#|data:image\/)/i.test(attr.value.trim()))) node.removeAttribute(attr.name);
    }
  }
  svg.querySelectorAll("style").forEach((node) => {
    node.textContent = (node.textContent ?? "").replace(/@import[^;]*;?/gi, "").replace(/url\(\s*['"]?(?!#|data:)[^)]*\)/gi, "none");
  });
  if (!svg.getAttribute("viewBox")) {
    const w = parseFloat(svg.getAttribute("width") ?? "");
    const h = parseFloat(svg.getAttribute("height") ?? "");
    if (w && h) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  }
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  return document.importNode(svg, true) as unknown as SVGSVGElement;
}
/* A sanitized copy of the SVG plays in a shadow root exactly over the <img>, then dissolves into it. */
function drawVectorImage(img: HTMLImageElement, t: number, ctx: Ctx) {
  const src = img.getAttribute("src") ?? "";
  const head = /^data:image\/svg\+xml([^,]*),/i.exec(src);
  const parent = img.parentElement;
  if (!head || !img.offsetWidth || !parent) return 0;
  let text = "";
  try {
    const body = src.slice(head[0].length);
    text = /;base64/i.test(head[1]) ? new TextDecoder().decode(Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0))) : decodeURIComponent(body);
  } catch {
    return 0;
  }
  const svg = parseSvg(text);
  if (!svg) return 0;
  const host = document.createElement("div");
  host.className = "mo-vector";
  host.setAttribute("aria-hidden", "true");
  parent.classList.add("mo-host");
  Object.assign(host.style, { left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`, width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px`, background: getComputedStyle(img).backgroundColor });
  host.attachShadow({ mode: "open" }).appendChild(svg);
  parent.appendChild(host);
  const drop = () => {
    host.remove();
    parent.classList.remove("mo-host");
  };
  const end = drawVector(svg, t, ctx);
  if (!end) {
    drop();
    return 0;
  }
  const total = end + 200;
  after(
    [
      animate(img, [{ opacity: 0 }, { opacity: 0, offset: 1 - 200 / total }, { opacity: 1, offset: 1 - 100 / total }, { opacity: 1 }], { duration: ctx.S(total), easing: "linear" }),
      animate(host, [{ opacity: 1 }, { opacity: 1, offset: 1 - 100 / total }, { opacity: 0 }], { duration: ctx.S(total), easing: "linear", fill: "both" }),
    ],
    drop,
  );
  return end;
}
function svgBox(el: SVGGraphicsElement) {
  const b = el.getBBox();
  const m = el.getCTM() ?? { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const xs = corners.map((p) => p[0]);
  const ys = corners.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
type VectorUnit = { el: SVGGraphicsElement; kind: string; x: number; y: number; w: number; h: number; order: number; at: number; end: number };
/* Classifies every visible leaf from its geometry, then staggers the leaves in document order. Authors can override with
   data-motion="draw|pop|grow-up|grow-right|wipe|fade|none" and data-motion-order. Returns 0 when the figure is too dense.
   scope limits the drawing to one group: a scene draws itself group by group. */
function drawVector(svg: SVGSVGElement, t: number, ctx: Ctx, scope: Element = svg) {
  const leaves: SVGGraphicsElement[] = [];
  const walk = (node: Element) => {
    for (const el of Array.from(node.children)) {
      if (el.matches(SVG_SKIP)) continue;
      if (/^(?:g|a|svg|switch)$/.test(el.localName) && el.children.length && !el.matches('[data-motion],[id^="text_"]')) walk(el);
      else if (el.localName !== "g" || el.children.length) leaves.push(el as SVGGraphicsElement);
    }
  };
  walk(scope);
  const frame = svg.getBoundingClientRect();
  const W = svg.clientWidth || frame.width;
  const H = svg.clientHeight || frame.height;
  if (!leaves.length || leaves.length > 420 || !W) return 0;
  const units: VectorUnit[] = leaves
    .map((el, i) => {
      const box = svgBox(el);
      const cs = getComputedStyle(el);
      const hint = el.getAttribute("data-motion");
      const filled = cs.fill !== "none" && Number(cs.fillOpacity) > 0 && !/^rgba\(.*, 0\)$/.test(cs.fill);
      const stroked = cs.stroke !== "none" && parseFloat(cs.strokeWidth) > 0;
      const area = box.w * box.h;
      let kind = "box";
      if (hint) kind = hint;
      else if (el.localName === "text" || /^text_/.test(el.id)) kind = "text";
      else if (el.localName === "image" || (el.localName === "use" && area > 0.2 * W * H)) kind = "fade";
      else if (area > 0.8 * W * H) kind = "base";
      else if (!filled && stroked) kind = "draw";
      else if (Math.max(box.w, box.h) < 0.035 * W) kind = "dot";
      return { el, kind, ...box, order: Number(el.getAttribute("data-motion-order") ?? i), at: t, end: 0 };
    })
    .filter((unit) => unit.kind !== "none")
    .sort((a, b) => a.order - b.order);
  if (!units.length) return 0;
  /* Boxes that share a baseline and a thickness but differ in length are bars, so they grow from that baseline. */
  const boxes = units.filter((unit) => unit.kind === "box");
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
  const varies = (list: VectorUnit[], key: "w" | "h") => {
    const sizes = list.map((unit) => unit[key]);
    return list.length > 1 && Math.max(...sizes) - Math.min(...sizes) > 0.05 * Math.max(...sizes);
  };
  for (const u of boxes) {
    const column = boxes.filter((o) => near(o.y + o.h, u.y + u.h, 1.5) && near(o.w, u.w, Math.max(1.5, u.w * 0.12)));
    const row = boxes.filter((o) => near(o.x, u.x, 1.5) && near(o.h, u.h, Math.max(1.5, u.h * 0.12)));
    if (varies(column, "h")) u.kind = "grow-up";
    else if (varies(row, "w")) u.kind = "grow-right";
  }
  const paced = units.filter((unit) => unit.kind !== "base");
  const span = Math.max(240, Math.min(900, paced.length * 46));
  let previous: VectorUnit | null = null;
  for (const u of units) {
    if (u.kind !== "base") {
      u.at = t + span * (paced.length > 1 ? paced.indexOf(u) / (paced.length - 1) : 0);
      if (u.kind === "text") {
        const cx = u.x + u.w / 2;
        const cy = u.y + u.h / 2;
        const home = boxes.filter((b) => cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h).sort((a, b) => a.w * a.h - b.w * b.h)[0];
        if (home && home.end) u.at = Math.max(u.at, home.at + 90);
      }
      /* An arrowhead lands when its line reaches it. */
      if (u.kind === "dot" && previous?.kind === "draw") u.at = Math.max(u.at, previous.end - 140);
    }
    u.end = u.at + vectorEnter(svgHost(u.el), u.kind, u.at, ctx);
    previous = u;
  }
  return Math.max(...units.map((unit) => unit.end));
}
/* Scale and translate use the individual CSS properties, which compose with a transform attribute only from outside it. */
function svgHost(el: SVGGraphicsElement): SVGGraphicsElement {
  if (!el.hasAttribute("transform")) return el;
  const wrap = document.createElementNS(SVG_NS, "g");
  el.replaceWith(wrap);
  wrap.appendChild(el);
  return wrap;
}
/* One SVG entrance: shared by self-drawing figures, scenes, and charts. Returns its duration at 1x speed. */
function vectorEnter(el: SVGGraphicsElement, kind: string, at: number, ctx: Ctx, options: EnterOptions = {}): number {
  const shown = getComputedStyle(el).opacity;
  const boxed = !/^(?:draw|fade|base|wipe)$/.test(kind);
  const go = (frames: Keyframe[], ms: number, easing: string) => {
    const duration = options.dur || ms;
    animate(el, boxed ? frames.map((frame) => ({ transformBox: "fill-box", transformOrigin: "50% 50%", ...frame })) : frames, { duration: ctx.S(duration), delay: ctx.S(at), easing: easeOf(options.ease) ?? easing });
    return duration;
  };
  switch (kind) {
    case "base":
      return go([{ opacity: 0 }, { opacity: shown }], 320, "ease-out");
    case "text":
    case "rise":
      return go([{ opacity: 0, translate: "0 12px" }, { opacity: shown, translate: "0 0" }], 480, EASE.out);
    case "dot":
      return go([{ opacity: 0, scale: "0" }, { opacity: shown, offset: 0.3 }, { opacity: shown, scale: "1" }], 460, EASE.pop);
    case "box":
    case "pop":
      return go([{ opacity: 0, scale: ".72" }, { opacity: shown, offset: 0.35 }, { opacity: shown, scale: "1" }], 660, EASE.pop);
    case "grow-up":
      return go([{ scale: "1 0", transformOrigin: "50% 100%" }, { scale: "1 1", transformOrigin: "50% 100%" }], 900, EASE.expo);
    case "grow-down":
      return go([{ scale: "1 0", transformOrigin: "50% 0%" }, { scale: "1 1", transformOrigin: "50% 0%" }], 900, EASE.expo);
    case "grow-right":
      return go([{ scale: "0 1", transformOrigin: "0% 50%" }, { scale: "1 1", transformOrigin: "0% 50%" }], 900, EASE.expo);
    case "grow-left":
      return go([{ scale: "0 1", transformOrigin: "100% 50%" }, { scale: "1 1", transformOrigin: "100% 50%" }], 900, EASE.expo);
    case "wipe":
      return go([{ clipPath: "inset(-20% 100% -20% -2%)" }, { clipPath: "inset(-20% -2% -20% -2%)" }], 700, EASE.inOut);
    case "draw": {
      const strokes = el instanceof SVGGeometryElement ? [el] : Array.from(el.querySelectorAll<SVGGeometryElement>(SVG_SHAPES));
      const longest = Math.max(0, ...strokes.map((line) => traceStroke(line, at, ctx, options)));
      el.querySelectorAll<SVGGraphicsElement>("text").forEach((node) => vectorEnter(node, "text", at + longest * 0.5, ctx));
      return longest || go([{ opacity: 0 }, { opacity: shown }], 420, "ease-out");
    }
    default:
      return go([{ opacity: 0 }, { opacity: shown }], 420, "ease-out");
  }
}
/* Traces one outline with a dash as long as the path; a fill, dash pattern, or arrow marker arrives with the end of the line. */
function traceStroke(line: SVGGeometryElement, at: number, ctx: Ctx, options: EnterOptions = {}) {
  const cs = getComputedStyle(line);
  let length = 0;
  try {
    length = Number(line.getAttribute("pathLength")) || line.getTotalLength();
  } catch {
    /* nothing to trace */
  }
  const ms = options.dur || Math.max(320, Math.min(1100, 280 + length * 0.9 * Math.min(1.5, Math.abs(line.getCTM()?.a || 1))));
  const timing = { duration: ctx.S(ms), delay: ctx.S(at), easing: easeOf(options.ease) ?? EASE.inOut };
  if (!length || cs.stroke === "none" || cs.strokeDasharray !== "none" || cs.vectorEffect === "non-scaling-stroke") {
    animate(line, [{ opacity: 0 }, { opacity: cs.opacity }], { ...timing, easing: "ease-out" });
    return ms;
  }
  const pad = (parseFloat(cs.strokeWidth) || 1) * 2 + 2;
  const dash = `${length} ${length + pad * 2}`;
  animate(line, [{ strokeDasharray: dash, strokeDashoffset: length + pad }, { strokeDasharray: dash, strokeDashoffset: 0 }], timing);
  if (cs.fill !== "none" && Number(cs.fillOpacity) > 0) animate(line, [{ fillOpacity: 0 }, { fillOpacity: 0, offset: 0.5 }, { fillOpacity: cs.fillOpacity }], { ...timing, easing: "linear" });
  for (const key of ["markerStart", "markerEnd"] as const) {
    const lands = key === "markerEnd" ? 0.9 : 0.05;
    if (cs[key] && cs[key] !== "none") animate(line, [{ [key]: "none" }, { [key]: "none", offset: lands }, { [key]: cs[key], offset: lands + 0.001 }, { [key]: cs[key] }], { ...timing, easing: "linear" });
  }
  return ms;
}
/* Bitmap figures: a recursive X-Y cut (document layout analysis) finds the white gutters between panels. */
type Panel = [number, number, number, number];
const panelCache = new Map<string, Panel[]>();
function imagePanels(img: HTMLImageElement): Panel[] {
  const src = img.currentSrc || img.src;
  const known = panelCache.get(src);
  if (known) return known;
  let cells: Panel[] = [];
  try {
    const w = Math.min(240, img.naturalWidth);
    const h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    if (g) {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
      g.drawImage(img, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h).data;
      const base = [0, 1, 2].map((c) => [0, w - 1, (h - 1) * w, h * w - 1].map((i) => px[i * 4 + c]).sort((a, b) => a - b)[2]);
      const ink = (x: number, y: number) => {
        const i = (y * w + x) * 4;
        return Math.abs(px[i] - base[0]) + Math.abs(px[i + 1] - base[1]) + Math.abs(px[i + 2] - base[2]) > 42;
      };
      /* Widest blank run strictly inside the cell, along one axis. */
      const gutter = (from: number, to: number, blank: (i: number) => boolean) => {
        let best = { size: 0, at: 0 };
        let start = -1;
        let seen = false;
        for (let i = from; i < to; i++) {
          if (blank(i)) {
            if (start < 0) start = i;
            continue;
          }
          if (seen && start >= 0 && i - start > best.size) best = { size: i - start, at: Math.round(start + (i - start) / 2) };
          seen = true;
          start = -1;
        }
        return best;
      };
      const clear = (from: number, to: number, hit: (i: number) => boolean) => {
        for (let i = from; i < to; i++) if (hit(i)) return false;
        return true;
      };
      const cut = (x0: number, y0: number, x1: number, y1: number, depth: number) => {
        const col = gutter(x0, x1, (x) => clear(y0, y1, (y) => ink(x, y)));
        const row = gutter(y0, y1, (y) => clear(x0, x1, (x) => ink(x, y)));
        const cs = col.size >= w * 0.018 ? col.size / w : 0;
        const rs = row.size >= h * 0.03 ? row.size / h : 0;
        if (depth >= 4 || (!cs && !rs) || cells.length > 12) cells.push([x0 / w, y0 / h, x1 / w, y1 / h]);
        else if (cs >= rs) {
          cut(x0, y0, col.at, y1, depth + 1);
          cut(col.at, y0, x1, y1, depth + 1);
        } else {
          cut(x0, y0, x1, row.at, depth + 1);
          cut(x0, row.at, x1, y1, depth + 1);
        }
      };
      cut(0, 0, w, h, 0);
    }
  } catch {
    cells = [];
  }
  if (cells.length > 14) cells = [];
  panelCache.set(src, cells);
  return cells;
}
function assembleImage(img: HTMLImageElement, t: number, ctx: Ctx) {
  const parent = img.parentElement;
  if (!parent || !img.naturalWidth || !img.offsetWidth) return 0;
  const cells = imagePanels(img);
  if (cells.length < 2) return 0;
  parent.classList.add("mo-host");
  const step = Math.min(150, 900 / cells.length);
  const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
  const fit = getComputedStyle(img).objectFit;
  const tiles: HTMLElement[] = [];
  const anims = cells.map(([x0, y0, x1, y1], i) => {
    const tile = document.createElement("img");
    tile.src = img.src;
    tile.alt = "";
    tile.className = "mo-tile";
    tile.dataset.fitBound = "1";
    tile.setAttribute("aria-hidden", "true");
    Object.assign(tile.style, { left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`, width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px`, objectFit: fit, clipPath: `inset(${pct(y0)} ${pct(1 - x1)} ${pct(1 - y1)} ${pct(x0)})`, transformOrigin: `${pct((x0 + x1) / 2)} ${pct((y0 + y1) / 2)}` });
    parent.appendChild(tile);
    tiles.push(tile);
    return animate(tile, [{ opacity: 0, transform: "translateY(20px) scale(.94)" }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }], { duration: ctx.S(760), delay: ctx.S(t + i * step), easing: EASE.spring, fill: "both" });
  });
  const end = t + (cells.length - 1) * step + 760;
  anims.push(animate(img, [{ opacity: 0 }, { opacity: 0 }], { duration: ctx.S(end), easing: "linear" }));
  after(anims, () => {
    tiles.forEach((tile) => tile.remove());
    parent.classList.remove("mo-host");
  });
  return end;
}
const MEDIA_FX: Record<string, Fx> = { "fade-up": fxFadeUp, clip: fxClip, mask: fxMask, zoom: fxZoom, draw: fxDraw };
/* Cards and table rows land on springs. The entrance also says what the group means: comparison sides arrive from their own
   side, pipeline steps hand over to the next one through the arrow, and the best row lights up last. */
const fxCard: Fx = (el, t, ctx) => {
  if (el.tagName === "TR") {
    animate(el, [{ opacity: 0, transform: "translateX(-22px)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(620), delay: ctx.S(t), easing: EASE.out });
    if (!el.matches(SEL.best)) return t + 620;
    Array.from(el.children).forEach((cell, i) =>
      animate(cell, [{ backgroundColor: "transparent", boxShadow: `inset 0 0 0 0 ${ctx.accent}` }, { boxShadow: `inset 0 -3px 0 0 ${ctx.accent}`, offset: 0.45 }, { backgroundColor: getComputedStyle(cell).backgroundColor, boxShadow: "inset 0 0 0 0 transparent" }], { duration: ctx.S(820), delay: ctx.S(t + 420 + i * 70), easing: EASE.soft }),
    );
    return t + 1240 + el.children.length * 70;
  }
  if (el.matches(".timeline-arrow")) {
    animate(el, [{ opacity: 0, transform: "translateX(-14px) scaleX(.2)" }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: "none" }], { duration: ctx.S(420), delay: ctx.S(t), easing: EASE.expo });
    return t + 420;
  }
  if (el.matches(".timeline-step")) {
    animate(el, [{ opacity: 0, transform: "translateX(-20px) scale(.9)" }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: "none" }], { duration: ctx.S(680), delay: ctx.S(t), easing: EASE.pop });
    animate(el, [{ boxShadow: `0 0 0 0 ${ctx.accent}` }, { boxShadow: `0 0 0 3px ${ctx.accent}`, offset: 0.3 }, { boxShadow: "0 0 0 3px transparent" }], { duration: ctx.S(760), delay: ctx.S(t + 60), easing: "ease-out", fill: "none" });
    return t + 820;
  }
  const from = el.matches(".comparison-side") ? `translateX(${el.previousElementSibling ? 52 : -52}px)` : "translateY(34px) scale(.94)";
  animate(el, [{ opacity: 0, transform: from }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }], { duration: ctx.S(860), delay: ctx.S(t), easing: EASE.spring });
  return t + 860;
};
/* Odometer digits: each digit column rolls to its value, so the figure shown at rest is the reported one, digit for digit. */
const fxRoll: Fx = (el, t, ctx) => {
  const text = (el.textContent ?? "").trim();
  if (!/\d/.test(text) || text.length > 18) return fxRise(el, t, ctx);
  const split = splitText(el, { chars: true });
  if (!split) return fxCount(el, t, ctx);
  const digits = split.units.filter((unit) => /^\d$/.test(unit.textContent ?? ""));
  let end = t;
  trackSplit(split, () =>
    split.units.map((unit, i) => {
      const k = digits.indexOf(unit);
      if (k < 0) {
        end = Math.max(end, t + 900);
        return animate(unit, [{ opacity: 0, transform: "translateY(.35em)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(520), delay: ctx.S(t + 180 + i * 40), easing: EASE.out });
      }
      const digit = Number(unit.textContent);
      const turns = 5 + k * 3;
      const height = unit.offsetHeight;
      const reel = document.createElement("span");
      reel.className = "mo-reel";
      for (let n = turns; n >= 0; n--) {
        const cell = document.createElement("span");
        cell.textContent = String((digit - n + 100) % 10);
        cell.style.height = cell.style.lineHeight = `${height}px`;
        reel.appendChild(cell);
      }
      unit.classList.add("mo-roll");
      unit.appendChild(reel);
      const duration = 1000 + k * 160;
      end = Math.max(end, t + duration);
      return animate(reel, [{ transform: "none" }, { transform: `translateY(${-turns * height}px)` }], { duration: ctx.S(duration), delay: ctx.S(t), easing: EASE.expo, fill: "both" });
    }),
  );
  return end;
};
/* Counts on the existing text node so React keeps its reference. */
const fxCount: Fx = (el, t, ctx) => {
  const node = soleText(el);
  const text = node?.data ?? "";
  const match = node && text.trim() === text ? text.match(NUMBER) : null;
  if (!node || !match || !/^(block|flex|grid|flow-root|list-item)$/.test(getComputedStyle(el).display)) return t;
  const [, prefix, sign, whole, fraction = "", suffix] = match;
  const target = Number(whole.replace(/,/g, "") + fraction);
  if (!Number.isFinite(target)) return t;
  const decimals = Math.max(0, fraction.length - 1);
  const grouped = whole.includes(",");
  const format = (value: number) => {
    let s = value.toFixed(decimals);
    if (grouped) {
      const [i, f] = s.split(".");
      s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? `.${f}` : "");
    }
    return prefix + sign + s + suffix;
  };
  const start = performance.now() + ctx.S(t + 60);
  const duration = ctx.S(1100);
  let frame = 0;
  node.data = format(0);
  const entry = job(() => {
    cancelAnimationFrame(frame);
    node.data = text;
  });
  const step = (now: number) => {
    const p = Math.min(1, Math.max(0, (now - start) / duration));
    node.data = format(target * (1 - Math.pow(1 - p, 3)));
    if (p < 1) frame = requestAnimationFrame(step);
    else endJob(entry);
  };
  frame = requestAnimationFrame(step);
  return t + 1160;
};
const fxSweep: Fx = (el, t, ctx) => {
  animate(el, [{ clipPath: "inset(0% 100% 0% 0% round 8px)" }, { clipPath: "inset(0% 0% 0% 0% round 8px)" }], { duration: ctx.S(820), delay: ctx.S(t), easing: EASE.inOut });
  return t + 820;
};

/* Scenes and charts play on this engine: same bookkeeping, same SVG entrances, same ending on the static layout. */
const scenes = createScenes<Ctx>({ animate, job, endJob, after, parseSvg, svgBox, drawVector, vectorEnter, graphemes, font: () => getComputedStyle(document.body).fontFamily, ease: EASE, number: NUMBER, cjk: CJK, skip: SVG_SKIP, shapes: SVG_SHAPES });
export const { isBlock: isSceneBlock, compile: compileScene, apply: applySceneState, summary: chartSummary, sourceLine, nextId: nextSceneId, markupFor: sceneMarkup } = scenes;

/** Moves the camera and the pulse of a focus step that layoutFocus has just laid out (lib/focus.ts). */
export function playFocusMotion(stage: HTMLElement, from: FocusCamera, focus: FocusTarget | null, profile: ResolvedMotion) {
  if (profile.media !== "none") playFocus(stage, from, focus, context(profile, stage), { animate, zoomPath: scenes.zoomPath, zoomFrames: scenes.zoomFrames, zoomTime: scenes.zoomTime });
}

/* ── Choreography: reading-order stagger, compressed so long slides settle quickly ── */
function channelOf(el: Element): PlayChannel {
  if (el.matches(".scene-frame")) return "scene";
  if (el.matches(SEL.kicker)) return "kicker";
  if (el.matches(SEL.hero)) return "hero";
  if (el.matches(SEL.title)) return "title";
  if (el.matches(SEL.media)) return "media";
  if (el.matches(SEL.group)) return "group";
  if (el.matches(SEL.emphasis)) return "emphasis";
  return "text";
}
function collectTargets(scope: Element) {
  return Array.from(scope.querySelectorAll<HTMLElement>(SEL.targets)).filter((el) => {
    if (el.closest('[data-build-state="pending"]')) return false;
    const owner = el.parentElement?.closest(SEL.owners);
    return !(owner && scope.contains(owner));
  });
}
function playTarget(el: HTMLElement, channel: PlayChannel, t: number, profile: ResolvedMotion, ctx: Ctx) {
  if (channel === "scene") return profile.media === "none" ? t : scenes.arrive(el, t, ctx);
  const effect = profile[channel];
  if (channel === "media") return MEDIA_FX[effect]?.(el, t, ctx) ?? t;
  if (channel === "group") {
    let end = effect === "stagger" ? fxCard(el, t, ctx) : effect === "fade-up" ? fxFadeUp(el, t, ctx, 12) : t;
    const fx = ({ count: fxCount, roll: fxRoll, scramble: fxScramble } as Record<string, Fx>)[profile.data];
    if (fx) {
      el.querySelectorAll<HTMLElement>(SEL.data).forEach((value) => {
        end = Math.max(end, fx(value, t + (profile.data === "count" ? 0 : 80), ctx));
      });
    }
    return end;
  }
  if (channel === "emphasis") {
    let end = effect === "sweep" ? fxSweep(el, t, ctx) : t;
    const words = el.matches(".callout-box") ? TEXT_FX[profile.text] : undefined;
    if (words) end = Math.max(end, words(el, t + (effect === "sweep" ? 160 : 0), ctx));
    return end;
  }
  const fx = TEXT_FX[effect];
  if (!fx) return t;
  if (el.matches(SEL.bullet)) {
    const dot = el.querySelector(".bullet-dot");
    const text = el.lastElementChild as HTMLElement | null;
    if (dot) animate(dot, [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(620), delay: ctx.S(t), easing: EASE.pop });
    return text && text !== dot ? fx(text, t + 40, ctx) : t;
  }
  if (el.matches(".quote-block")) {
    const [quote, source] = Array.from(el.children) as HTMLElement[];
    if (source) fxFadeUp(source, t + 240, ctx, 10);
    return quote ? fx(quote, t, ctx) : fxFadeUp(el, t, ctx);
  }
  return fx(el, t, ctx);
}
function playEntrance(scope: Element, profile: ResolvedMotion, startAt = 0, targets?: HTMLElement[]) {
  const ctx = context(profile, scope);
  const plan: [HTMLElement, PlayChannel, number][] = [];
  let cursor = 0;
  for (const el of targets ?? collectTargets(scope)) {
    if (morphedWithin(el, scope)) continue;
    const channel = channelOf(el);
    plan.push([el, channel, cursor]);
    cursor += GAPS[channel] || 100;
  }
  const squeeze = cursor > 760 ? 760 / cursor : 1;
  for (const [el, channel, at] of plan) {
    try {
      playTarget(el, channel, startAt + at * squeeze, profile, ctx);
    } catch {
      /* a failed effect leaves the element static */
    }
  }
}

/* Morph ("magic move"): elements on both slides fly from the old box to the new one while the rest
   crossfades. Pairs, in order: data-morph ids (slide.morph maps build targets to ids), the same image,
   the same metric label, the same label, title, or equation text, then title to title. Styled clones fly
   in the over layer because slide columns clip their children. */
const MORPH = { text: ".eyebrow,.slide-title,.cover-title", title: ".slide-title,.cover-title", frame: ".figure-frame", metric: ".metric-card", metricLabel: ".metric-label", eq: ".equation-block" };
type Box = { x: number; y: number; w: number; h: number };
type Flight = { a: HTMLElement; b: HTMLElement; boxA: Box; boxB: Box; inkA: Box; inkB: Box; sx: number; sy: number; same: boolean; cloneA: HTMLElement | null; cloneB: HTMLElement };
const MORPH_STYLE = ["display", "flexDirection", "alignItems", "justifyContent", "gap", "fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "color", "textAlign", "textTransform", "whiteSpace", "overflowWrap", "backgroundColor", "borderRadius", "boxShadow", "objectFit"] as const;
const morphed = new WeakSet<Element>();
function morphedWithin(el: Element, scope: Element) {
  for (let node: Element | null = el; node && node !== scope; node = node.parentElement) if (morphed.has(node)) return true;
  return false;
}
function morphKeys(scope: Element) {
  const keyed = new Map<string, HTMLElement>();
  const take = (key: string | false | undefined | null, el: HTMLElement) => {
    if (key && !keyed.has(key) && !el.closest('[data-build-state="pending"]')) keyed.set(key, el);
  };
  scope.querySelectorAll<HTMLElement>("[data-morph]").forEach((el) => take(`id:${el.dataset.morph}`, el));
  scope.querySelectorAll<HTMLElement>(MORPH.frame).forEach((el) => {
    const src = el.querySelector("img")?.getAttribute("src");
    take(src && `img:${src}`, el);
  });
  scope.querySelectorAll<HTMLElement>(MORPH.metric).forEach((el) => {
    const label = el.querySelector(MORPH.metricLabel)?.textContent?.trim();
    take(label && `metric:${label}`, el);
  });
  scope.querySelectorAll<HTMLElement>(`${MORPH.text},${MORPH.eq}`).forEach((el) => {
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    take(text && `${el.matches(MORPH.eq) ? "eq" : el.matches(MORPH.title) ? "title" : "text"}:${text}`, el);
  });
  return keyed;
}
function morphPairs(ghost: HTMLElement, incoming: HTMLElement, titles = true) {
  const from = morphKeys(ghost);
  const pairs: [HTMLElement, HTMLElement][] = [];
  const used = new Set<Element>();
  const free = (a: HTMLElement, b: HTMLElement) =>
    !used.has(a) && !used.has(b) && a.querySelectorAll("*").length <= 80 && !pairs.some(([x, y]) => x.contains(a) || a.contains(x) || y.contains(b) || b.contains(y));
  const pair = (a: HTMLElement | null | undefined, b: HTMLElement) => {
    if (a && free(a, b)) {
      pairs.push([a, b]);
      used.add(a);
      used.add(b);
    }
  };
  for (const [key, b] of morphKeys(incoming)) pair(from.get(key), b);
  const titleB = titles ? incoming.querySelector<HTMLElement>(MORPH.title) : null;
  if (titleB && !titleB.closest('[data-build-state="pending"]')) pair(ghost.querySelector<HTMLElement>(MORPH.title), titleB);
  return pairs;
}
function morphClone(el: HTMLElement, box: Box) {
  const clone = el.cloneNode(true) as HTMLElement;
  const copy = (src: Element, dst: Element) => {
    const from = getComputedStyle(src);
    const to = (dst as HTMLElement).style;
    for (const prop of MORPH_STYLE) to[prop] = from[prop];
  };
  copy(el, clone);
  const nodes = clone.querySelectorAll("*");
  el.querySelectorAll("*").forEach((node, i) => copy(node, nodes[i]));
  clone.removeAttribute("id");
  clone.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
  clone.classList.add("mo-morph");
  Object.assign(clone.style, { position: "absolute", left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, margin: "0", boxSizing: "border-box", visibility: "visible", opacity: "1", pointerEvents: "none" });
  return clone;
}
/* Measures every pair before any clone or hidden element changes layout. */
function morphFlights(c: TransitionCtx, pairs: [HTMLElement, HTMLElement][]): Flight[] {
  const deckRect = c.deck.getBoundingClientRect();
  const scale = deckRect.width / (c.deck.offsetWidth || 1) || 1;
  const local = (r: DOMRect): Box => ({ x: (r.left - deckRect.left) / scale - c.deck.clientLeft, y: (r.top - deckRect.top) / scale - c.deck.clientTop, w: r.width / scale || 1, h: r.height / scale || 1 });
  const ink = (el: HTMLElement) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return r.width && r.height ? r : el.getBoundingClientRect();
  };
  return pairs.map(([a, b]) => {
    const text = a.matches(MORPH.text) && b.matches(MORPH.text);
    const boxA = local(a.getBoundingClientRect());
    const boxB = local(b.getBoundingClientRect());
    const inkA = text ? local(ink(a)) : boxA;
    const inkB = text ? local(ink(b)) : boxB;
    const ratio = text ? parseFloat(getComputedStyle(a).fontSize) / parseFloat(getComputedStyle(b).fontSize) || 1 : 0;
    const same = (a.textContent || "").trim() === (b.textContent || "").trim() && a.querySelector("img")?.getAttribute("src") === b.querySelector("img")?.getAttribute("src");
    return { a, b, boxA, boxB, inkA, inkB, sx: ratio || boxA.w / boxB.w, sy: ratio || boxA.h / boxB.h, same, cloneA: same ? null : morphClone(a, boxA), cloneB: morphClone(b, boxB) };
  });
}
/* ── Transitions: (context) -> ms when the incoming slide's entrance should begin ── */
function piece(layer: HTMLElement, ghost: HTMLElement, clip: string) {
  const holder = document.createElement("div");
  holder.className = "motion-piece";
  holder.appendChild(ghost.cloneNode(true));
  holder.style.clipPath = clip;
  layer.appendChild(holder);
  return holder;
}
/* Styled clones carry each pair from the old box to the new one; the real target stays hidden until they land. */
function flyMorph(c: TransitionCtx, pairs: [HTMLElement, HTMLElement][], ms: number) {
  if (!pairs.length) return;
  const duration = c.S(ms);
  const timing: KeyframeAnimationOptions = { duration, easing: "cubic-bezier(.6,0,.12,1)", fill: "both" };
  for (const f of morphFlights(c, pairs)) {
    f.cloneB.style.transformOrigin = `${f.inkB.x - f.boxB.x}px ${f.inkB.y - f.boxB.y}px`;
    const start = `translate(${f.inkA.x - f.inkB.x}px,${f.inkA.y - f.inkB.y}px) scale(${f.sx},${f.sy})`;
    f.a.style.visibility = "hidden";
    morphed.add(f.b);
    c.add(animate(f.b, [{ opacity: 0 }, { opacity: 0 }], { duration, easing: "linear" }));
    c.over.appendChild(f.cloneB);
    if (f.same || !f.cloneA) {
      c.add(animate(f.cloneB, [{ transform: start }, { transform: "none" }], timing));
      continue;
    }
    f.cloneA.style.transformOrigin = `${f.inkA.x - f.boxA.x}px ${f.inkA.y - f.boxA.y}px`;
    c.over.insertBefore(f.cloneA, f.cloneB);
    c.add(animate(f.cloneA, [{ transform: "none", opacity: 1 }, { transform: `translate(${f.inkB.x - f.inkA.x}px,${f.inkB.y - f.inkA.y}px) scale(${1 / f.sx},${1 / f.sy})`, opacity: 0 }], timing));
    c.add(animate(f.cloneB, [{ transform: start, opacity: 0 }, { transform: "none", opacity: 1 }], timing));
  }
}
const TRANSITION_FX: Record<string, (c: TransitionCtx) => number> = {
  fade(c) {
    c.over.appendChild(c.ghost);
    c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: c.S(460), easing: EASE.soft, fill: "forwards" }));
    return 60;
  },
  rise(c) {
    c.over.appendChild(c.ghost);
    c.add(animate(c.ghost, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateY(${-14 * c.dir}px)` }], { duration: c.S(360), easing: EASE.soft, fill: "forwards" }));
    c.add(animate(c.incoming, [{ opacity: 0, transform: `translateY(${20 * c.dir}px)` }, { opacity: 1, transform: "none" }], { duration: c.S(600), delay: c.S(80), easing: EASE.out }));
    return 120;
  },
  push(c) {
    const d = c.dir;
    c.under.appendChild(c.ghost);
    c.add(animate(c.ghost, [{ transform: "none", filter: "brightness(1)" }, { transform: `translateX(${-26 * d}%)`, filter: "brightness(.86)" }], { duration: c.S(720), easing: EASE.inOut, fill: "forwards" }));
    c.add(animate(c.incoming, [{ transform: `translateX(${100 * d}%)`, boxShadow: `${-28 * d}px 0 56px rgba(15,23,42,.24)` }, { transform: "none", boxShadow: `${-28 * d}px 0 56px rgba(15,23,42,0)` }], { duration: c.S(720), easing: EASE.inOut }));
    return 300;
  },
  wipe(c) {
    const d = c.dir;
    const W = c.deck.clientWidth;
    const H = c.deck.clientHeight;
    const slant = W * 0.32;
    c.under.appendChild(c.ghost);
    c.add(
      animate(
        c.incoming,
        d > 0
          ? [{ clipPath: "polygon(0% 0%, 0% 0%, -32% 100%, -32% 100%)" }, { clipPath: "polygon(0% 0%, 132% 0%, 100% 100%, 0% 100%)" }]
          : [{ clipPath: "polygon(100% 0%, 100% 0%, 132% 100%, 132% 100%)" }, { clipPath: "polygon(100% 0%, -32% 0%, 0% 100%, 100% 100%)" }],
        { duration: c.S(780), easing: EASE.inOut },
      ),
    );
    const edge = document.createElement("div");
    edge.className = "mo-wipe-edge";
    c.over.appendChild(edge);
    const skew = ((Math.atan2(slant, H) * 180) / Math.PI) * (d > 0 ? -1 : 1);
    const from = d > 0 ? -slant / 2 : W + slant / 2;
    const to = d > 0 ? W * 1.32 - slant / 2 : W - W * 1.32 + slant / 2;
    c.add(animate(edge, [{ transform: `translateX(${from}px) skewX(${skew}deg)` }, { transform: `translateX(${to}px) skewX(${skew}deg)` }], { duration: c.S(780), easing: EASE.inOut, fill: "both" }));
    return 260;
  },
  curtain(c) {
    const d = c.dir;
    const n = 3;
    const duration = 1020;
    const gap = 70;
    const colors = ["var(--accent)", "color-mix(in srgb,var(--accent) 80%,var(--text))", "color-mix(in srgb,var(--accent) 60%,var(--text))"];
    c.over.appendChild(c.ghost);
    for (let i = 0; i < n; i++) {
      const panel = document.createElement("div");
      panel.className = "mo-curtain";
      panel.style.left = `${(i * 100) / n}%`;
      panel.style.width = `calc(${100 / n}% + 1px)`;
      panel.style.background = "var(--accent)";
      panel.style.background = colors[i];
      c.over.appendChild(panel);
      const enter = d > 0 ? -101 : 101;
      const leave = d > 0 ? 101 : -101;
      c.add(
        animate(
          panel,
          [{ transform: `translateY(${enter}%)`, easing: EASE.inOut }, { transform: "none", offset: 0.44 }, { transform: "none", offset: 0.56, easing: EASE.inOut }, { transform: `translateY(${leave}%)` }],
          { duration: c.S(duration), delay: c.S((d > 0 ? i : n - 1 - i) * gap), easing: "linear", fill: "both" },
        ),
      );
    }
    const covered = (n - 1) * gap + duration * 0.45;
    c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: c.S(covered), easing: "steps(1,end)", fill: "forwards" }));
    return covered + duration * 0.1;
  },
  circle(c) {
    const forward = c.dir > 0;
    const timing = { duration: c.S(forward ? 820 : 760), easing: EASE.inOut };
    const radius = (0.75 * Math.hypot(c.deck.clientWidth, c.deck.clientHeight)) / Math.SQRT2;
    const ring = document.createElement("div");
    ring.className = "mo-ring";
    ring.style.width = ring.style.height = `${radius * 2}px`;
    if (forward) {
      c.under.appendChild(c.ghost);
      c.add(animate(c.incoming, [{ clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(75% at 50% 50%)" }], timing));
      c.add(animate(c.ghost, [{ transform: "none", opacity: 1 }, { transform: "scale(.94)", opacity: 0.45 }], { ...timing, fill: "forwards" }));
    } else {
      c.over.appendChild(c.ghost);
      c.add(animate(c.ghost, [{ clipPath: "circle(75% at 50% 50%)" }, { clipPath: "circle(0% at 50% 50%)" }], { ...timing, fill: "forwards" }));
      c.add(animate(c.incoming, [{ transform: "scale(.94)", opacity: 0.45 }, { transform: "none", opacity: 1 }], timing));
    }
    c.over.appendChild(ring);
    c.add(
      animate(
        ring,
        [{ transform: `translate(-50%,-50%) scale(${forward ? 0 : 1})`, opacity: forward ? 1 : 0 }, { opacity: 1, offset: forward ? 0.72 : 0.28 }, { transform: `translate(-50%,-50%) scale(${forward ? 1 : 0})`, opacity: forward ? 0 : 1 }],
        { ...timing, fill: "both" },
      ),
    );
    return 220;
  },
  doors(c) {
    const left = piece(c.over, c.ghost, "inset(0 50% 0 0)");
    const right = piece(c.over, c.ghost, "inset(0 0 0 50%)");
    c.ghost.remove();
    c.add(animate(left, [{ transform: "none" }, { transform: "translateX(-51%)" }], { duration: c.S(860), easing: EASE.inOut, fill: "forwards" }));
    c.add(animate(right, [{ transform: "none" }, { transform: "translateX(51%)" }], { duration: c.S(860), easing: EASE.inOut, fill: "forwards" }));
    c.add(animate(c.incoming, [{ transform: "scale(.9)", filter: "blur(6px)", opacity: 0.6 }, { transform: "none", filter: "blur(0px)", opacity: 1 }], { duration: c.S(900), easing: EASE.out }));
    return 280;
  },
  slices(c) {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const left = ((i * 100) / n).toFixed(3);
      const right = (100 - ((i + 1) * 100) / n).toFixed(3);
      const strip = piece(c.over, c.ghost, `inset(0 calc(${right}% - 1px) 0 calc(${left}% - 1px))`);
      c.add(animate(strip, [{ transform: "none" }, { transform: `translateY(${i % 2 ? 112 : -112}%)` }], { duration: c.S(640), delay: c.S((c.dir > 0 ? i : n - 1 - i) * 55), easing: "cubic-bezier(.55,0,.75,.2)", fill: "both" }));
    }
    c.ghost.remove();
    c.add(animate(c.incoming, [{ transform: "scale(1.08)" }, { transform: "none" }], { duration: c.S(1000), easing: EASE.out }));
    return 180;
  },
  zoom(c) {
    const d = c.dir;
    c.over.appendChild(c.ghost);
    c.add(animate(c.ghost, [{ transform: "none", opacity: 1, filter: "blur(0px)" }, { transform: `scale(${d > 0 ? 1.4 : 0.82})`, opacity: 0, filter: "blur(10px)" }], { duration: c.S(620), easing: EASE.in, fill: "forwards" }));
    c.add(animate(c.incoming, [{ transform: `scale(${d > 0 ? 0.88 : 1.12})`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: c.S(760), delay: c.S(140), easing: EASE.out }));
    return 260;
  },
  glitch(c) {
    const n = 7;
    const steps = 6;
    for (let i = 0; i < n; i++) {
      const top = ((i * 100) / n).toFixed(3);
      const bottom = (100 - ((i + 1) * 100) / n).toFixed(3);
      const strip = piece(c.over, c.ghost, `inset(calc(${top}% - 1px) 0 calc(${bottom}% - 1px) 0)`);
      const frames: Keyframe[] = [];
      for (let f = 0; f <= steps; f++) {
        const x = f === 0 || f === steps ? 0 : (Math.random() * 2 - 1) * 38;
        frames.push({ offset: f / steps, transform: `translateX(${x.toFixed(1)}px)`, filter: f % 2 ? GLITCH : "none", opacity: f === steps ? 0 : 1, easing: "steps(1,end)" });
      }
      c.add(animate(strip, frames, { duration: c.S(400), easing: "linear", fill: "forwards" }));
    }
    c.ghost.remove();
    c.add(
      animate(
        c.incoming,
        [
          { opacity: 0, easing: "steps(1,end)" },
          { opacity: 1, transform: "translateX(-12px)", filter: GLITCH, offset: 0.25, easing: "steps(1,end)" },
          { opacity: 1, transform: "translateX(8px) skewX(-6deg)", filter: "none", offset: 0.5, easing: "steps(1,end)" },
          { opacity: 1, transform: "translateX(-3px)", filter: GLITCH, offset: 0.75, easing: "steps(1,end)" },
          { opacity: 1, transform: "none", filter: "none" },
        ],
        { duration: c.S(300), delay: c.S(340), easing: "linear" },
      ),
    );
    return 380;
  },
  pixel(c) {
    const cols = 16;
    const rows = 9;
    const duration = 900;
    const grid = document.createElement("div");
    grid.className = "mo-pixels";
    c.over.appendChild(c.ghost);
    c.over.appendChild(grid);
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        const cell = document.createElement("i");
        cell.style.left = `${(q * 100) / cols}%`;
        cell.style.top = `${(r * 100) / rows}%`;
        if (Math.random() < 0.14) cell.className = "hot";
        grid.appendChild(cell);
        const a = Math.random() * 0.38;
        const b = 0.56 + Math.random() * 0.38;
        c.add(animate(cell, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: a }, { opacity: 1, offset: a + 0.001 }, { opacity: 1, offset: b }, { opacity: 0, offset: b + 0.001 }, { opacity: 0, offset: 1 }], { duration: c.S(duration), easing: "linear", fill: "both" }));
      }
    }
    c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: c.S(duration * 0.42), easing: "steps(1,end)", fill: "forwards" }));
    return duration * 0.55;
  },
  /* Elements, not slides, move: shared ones travel, the rest leave in reading order, and the new ones arrive on the same
     current. The page itself stays still, so there is no blank plane between two slides. */
  flow(c) {
    const d = c.dir;
    const backdrop = document.createElement("div");
    c.over.appendChild(c.ghost);
    backdrop.className = "mo-backdrop";
    backdrop.style.background = getComputedStyle(c.ghost).background;
    c.under.appendChild(backdrop);
    c.ghost.style.background = "transparent";
    const pairs = morphPairs(c.ghost, c.incoming, false);
    const leaving = collectTargets(c.ghost).filter((el) => !pairs.some(([a]) => a.contains(el) || el.contains(a)));
    flyMorph(c, pairs, 720);
    const step = Math.min(22, 120 / Math.max(1, leaving.length - 1));
    leaving.forEach((el, i) =>
      c.add(animate(el, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${(el.matches(SEL.media) ? -26 : -52) * d}px)` }], { duration: c.S(280), delay: c.S((d > 0 ? i : leaving.length - 1 - i) * step), easing: "cubic-bezier(.45,0,.9,.55)", fill: "both" })),
    );
    c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: c.S(480), easing: "linear", fill: "forwards" }));
    c.add(animate(c.incoming, [{ opacity: 0, transform: `translateX(${44 * d}px)` }, { opacity: 1, offset: 0.42 }, { opacity: 1, transform: "none" }], { duration: c.S(760), delay: c.S(120), easing: EASE.spring }));
    return 180;
  },
  /* The camera moves through space: the old slide swings past, the new one comes up from behind it. */
  depth(c) {
    const d = c.dir;
    const at = (x: number, z: number, r: number) => `perspective(1500px) translate3d(${x}%,0,${z}px) rotateY(${r}deg)`;
    const space = document.createElement("div");
    space.className = "mo-space";
    c.under.appendChild(space);
    c.add(animate(space, [{ opacity: 0 }, { opacity: 1, offset: 0.22 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: c.S(980), easing: "linear", fill: "both" }));
    (d > 0 ? c.over : c.under).appendChild(c.ghost);
    c.ghost.classList.add("mo-plane");
    const past = at(-84, 160, 46);
    const behind = at(38, -760, -26);
    const here = at(0, 0, 0);
    c.add(animate(c.ghost, [{ transform: here, opacity: 1 }, { opacity: 1, offset: d > 0 ? 0.6 : 0.45 }, { transform: d > 0 ? past : behind, opacity: 0 }], { duration: c.S(820), easing: EASE.inOut, fill: "both" }));
    c.incoming.classList.add("mo-plane");
    const arrive = animate(c.incoming, [{ transform: d > 0 ? behind : past, opacity: 0 }, { opacity: 1, offset: d > 0 ? 0.35 : 0.4 }, { transform: here, opacity: 1 }], { duration: c.S(980), easing: EASE.inOut });
    c.add(arrive);
    after([arrive], () => c.incoming.classList.remove("mo-plane"));
    return 420;
  },
  /* Two curved bands rise ahead of the new slide, which is the third band. The edge bows with its speed and lands flat. */
  swell(c) {
    const d = c.dir;
    const W = c.deck.clientWidth;
    const H = c.deck.clientHeight;
    const n = 16;
    const frames: Keyframe[] = Array.from({ length: n + 1 }, (_, i) => {
      const p = i / n;
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;
      const bow = Math.sin(Math.PI * p) * 120;
      const edge = H + 8 - (H + 16) * e;
      const y = d > 0 ? edge : H - edge;
      const far = d > 0 ? H + 2 : -2;
      return { clipPath: `path("M0 ${y.toFixed(1)} Q${W / 2} ${(y - bow * d).toFixed(1)} ${W} ${y.toFixed(1)} L${W} ${far} L0 ${far} Z")` };
    });
    c.under.appendChild(c.ghost);
    c.add(animate(c.ghost, [{ transform: "none" }, { transform: `translateY(${-90 * d}px)` }], { duration: c.S(980), easing: EASE.inOut, fill: "forwards" }));
    ["color-mix(in srgb,var(--accent) 26%,var(--frame, #fff))", "var(--accent)"].forEach((color, i) => {
      const band = document.createElement("div");
      band.className = "mo-band";
      band.style.background = "var(--accent)";
      band.style.background = color;
      c.under.appendChild(band);
      c.add(animate(band, frames, { duration: c.S(860), delay: c.S(i * MOTION_TOKENS.staggerLine), easing: "linear", fill: "both" }));
    });
    c.add(animate(c.incoming, frames, { duration: c.S(860), delay: c.S(190), easing: "linear" }));
    return 560;
  },
  morph(c) {
    c.over.appendChild(c.ghost);
    const pairs = morphPairs(c.ghost, c.incoming);
    if (!pairs.length) return TRANSITION_FX.fade(c);
    flyMorph(c, pairs, 820);
    c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: c.S(420), easing: EASE.soft, fill: "forwards" }));
    return 160;
  },
};

/** One presenter step: a target to reveal, or one beat of the scene at that target. */
export type MotionStep = { target: string; beat?: number };
export type MotionLayers = { deck: HTMLElement; under: HTMLElement; over: HTMLElement };

function runTransition(id: MotionTransition, ghost: HTMLElement, incoming: HTMLElement, dir: number, profile: ResolvedMotion, layers: MotionLayers) {
  const fx = TRANSITION_FX[id];
  if (!fx) return 0;
  const anims: Animation[] = [];
  const entry = job(() => {
    layers.under.replaceChildren();
    layers.over.replaceChildren();
    ghost.remove();
  });
  const ctx: TransitionCtx = { ...context(profile, incoming), ghost, incoming, dir, deck: layers.deck, under: layers.under, over: layers.over, add: (anim) => (anim && anims.push(anim), anim) };
  let reveal = 0;
  try {
    reveal = fx(ctx);
  } catch {
    endJob(entry);
    return 0;
  }
  waitFor(entry, anims);
  return reveal;
}

/** Plays the incoming slide's transition (from a static clone of the outgoing stage) and entrance. */
export function playSlideMotion({ ghost, incoming, dir, entrance, force, profile, layers }: { ghost: HTMLElement | null; incoming: HTMLElement; dir: number; entrance: boolean; force?: boolean; profile: ResolvedMotion; layers: MotionLayers }) {
  const now = performance.now();
  const rapid = !force && now - engine.lastNavAt < 220;
  engine.lastNavAt = now;
  if (rapid) return;
  const reveal = ghost && profile.transition !== "none" ? runTransition(profile.transition, ghost, incoming, dir, profile, layers) : 0;
  if (entrance) playEntrance(incoming, profile, reveal);
}

/** Animates the steps taken between two build counts: a revealed target enters, and a scene plays its next beat. */
export function playBuildMotion(stage: HTMLElement, steps: MotionStep[], profile: ResolvedMotion) {
  const list: HTMLElement[] = [];
  for (const { target, beat } of steps) {
    if (beat !== undefined) {
      const scene = stage.querySelector(`.scene-stage[data-scene="${CSS.escape(target)}"]`);
      if (scene && profile.media !== "none") scenes.play(scene, beat, context(profile, stage));
      continue;
    }
    stage.querySelectorAll<HTMLElement>(`[data-build-target="${CSS.escape(target)}"]`).forEach((el) => {
      if (el.matches(SEL.targets)) list.push(el);
      else list.push(...collectTargets(el));
    });
  }
  if (list.length) playEntrance(stage, profile, 0, list);
}
