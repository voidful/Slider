/*
 * Scenes and charts for the React targets: one SVG plus beats, one beat per press.
 * Port of compileScene / compileChart / playSceneBeat in assets/html-slideshow-starter/paper-presentation.html; the block
 * format is references/scenes-and-charts.md. The text between the two "scene engine" markers is repeated word for word in
 * assets/react-slideshow-starter/App.tsx. scripts/test_react_scenes.py checks both: the copies are identical, and this engine
 * compiles and plays every block as the HTML deck does.
 */

/* ── scene engine: start ── */
/* A scene is one SVG plus beats. A beat is a list of cues, and each press plays one beat. What the slide shows after beat k is
   a pure fold of the cues up to k, so back, jumps, print, and the presenter view are exact without replaying. Every cue target
   gets its own wrapper group: the wrapper holds state (place, size, dimming), the element inside it plays entrances, and the
   two never fight over a property. */
type SceneBlock = { type?: string; content?: unknown; placement?: string };
type SceneTo = { x?: number; y?: number; scale?: number; rotate?: number; opacity?: number; strokeWidth?: number; fill?: string; stroke?: string; d?: string; text?: string; over?: string; arc?: number };
type SceneCue = { target?: string; effect?: string; at?: number | string; dur?: number; stagger?: number; ease?: string; to?: SceneTo; region?: number[]; pad?: number; count?: number; repeat?: number; color?: string; r?: number; from?: number | string; ride?: number[] };
type SceneBeat = { note?: string; cues?: string | SceneCue | (string | SceneCue)[] };
type SceneContent = { svg?: string; beats?: (string | string[] | SceneBeat)[] };
type UnitState = { on: boolean; dim: boolean; x: number; y: number; scale: number; rotate: number; opacity: number; fill?: string; stroke?: string; strokeWidth?: number; d?: string; text?: string };
type SceneState = { cam: number[] | null; u: UnitState[] };
type CompiledCue = { effect: string; at?: number | string; dur: number; stagger: number | null; ease?: string; count?: number; repeat?: number; color?: string; r?: number; from?: number | string; ride?: number[]; to?: SceneTo; over?: number[][]; view?: number[] | null; all?: boolean; units: number[]; dark: number[] };
type Scene = { markup: string; view: number[]; beats: { note: string; cues: CompiledCue[] }[]; states: SceneState[]; units: { d: string; text: string }[]; fold: (from: SceneState, cue: CompiledCue) => SceneState };
type ChartRow = { label?: unknown; value?: unknown; highlight?: boolean };
type ChartAxis = { label?: string; unit?: string; scale?: string; min?: number; max?: number; ticks?: number[] };
type ChartSeries = { name?: string; highlight?: boolean; points?: unknown[][] };
type ChartContent = { kind?: string; data?: ChartRow[]; frames?: { name?: string; data?: ChartRow[] }[]; series?: ChartSeries[]; x?: ChartAxis; y?: ChartAxis; unit?: string; min?: number; max?: number; height?: number; size?: string; delta?: boolean | string; lowerIsBetter?: boolean; pace?: string; notes?: string | string[] };
type SceneJob = { stop: () => void; done: boolean };
type EnterOptions = { dur?: number; ease?: string };
/* What the motion engine lends to scenes: its animation bookkeeping and its SVG entrances. */
type SceneKit<C extends { S: (ms: number) => number }> = {
  animate: (el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions) => Animation | null;
  job: (stop: () => void) => SceneJob;
  endJob: (entry: SceneJob) => void;
  after: (anims: (Animation | null)[], stop: () => void) => void;
  parseSvg: (source: string) => SVGSVGElement | null;
  svgBox: (el: SVGGraphicsElement) => { x: number; y: number; w: number; h: number };
  drawVector: (svg: SVGSVGElement, t: number, ctx: C, scope?: Element) => number;
  vectorEnter: (el: SVGGraphicsElement, kind: string, at: number, ctx: C, options?: EnterOptions) => number;
  graphemes: (text: string) => string[];
  font: () => string;
  ease: Record<string, string>;
  number: RegExp;
  cjk: RegExp;
  skip: string;
  shapes: string;
};

const SCENE_ENTER = ["auto", "fade", "rise", "pop", "draw", "grow-up", "grow-down", "grow-right", "grow-left", "wipe", "count"];
const SCENE_EFFECTS = [...SCENE_ENTER, "to", "out", "dim", "undim", "spotlight", "camera", "pulse", "flow"];
const CHART_KINDS = ["bar", "hbar", "dot", "line", "scatter"];
const SCENE_ID = "__scene__";

function createScenes<C extends { S: (ms: number) => number }>(kit: SceneKit<C>) {
  const SVG = "http://www.w3.org/2000/svg";
  const DIM = 0.14;
  const cache = new WeakMap<object, Map<boolean, Scene | null>>();
  const bound = new WeakMap<Element, { scene: Scene; beat: number }>();
  let serial = 0;

  const list = <T,>(value: T | T[] | null | undefined): T[] => (Array.isArray(value) ? value : value == null || value === "" ? [] : [value]) as T[];
  const esc = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const finite = (value: unknown) => value != null && Number.isFinite(Number(value));

  function isBlock(block: SceneBlock | null | undefined): boolean {
    return Boolean(block && (block.type === "scene" || block.type === "chart") && block.content && typeof block.content === "object");
  }
  /* narrow: the block sits in a column, so a chart is laid out for half the slide. */
  function compile(block: SceneBlock, narrow: boolean): Scene | null {
    if (!isBlock(block) || typeof document === "undefined") return null;
    const content = block.content as object;
    const known = cache.get(content) ?? new Map<boolean, Scene | null>();
    const hit = known.get(narrow);
    if (hit !== undefined) return hit;
    let scene: Scene | null = null;
    try {
      scene = build(block.type === "chart" ? compileChart(content as ChartContent, narrow) : (content as SceneContent));
    } catch (error) {
      console.error("Scene could not be built", error);
    }
    cache.set(content, known.set(narrow, scene));
    return scene;
  }

  /* ── Compiling ── */
  function node<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
    const el = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    return el;
  }
  /* The SVG lives in the page, so a <style> element would restyle the deck: its rules become attributes instead. */
  function flattenStyles(svg: SVGSVGElement) {
    for (const style of Array.from(svg.querySelectorAll("style"))) {
      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(style.textContent ?? "");
        for (const rule of Array.from(sheet.cssRules)) {
          if (!(rule instanceof CSSStyleRule)) continue;
          svg.querySelectorAll<SVGElement>(rule.selectorText).forEach((el) => {
            for (const prop of Array.from(rule.style)) if (!el.style.getPropertyValue(prop)) el.style.setProperty(prop, rule.style.getPropertyValue(prop));
          });
        }
      } catch {
        /* an unreadable rule leaves the drawing as it is */
      }
      style.remove();
    }
    svg.querySelectorAll<SVGElement>("[style]").forEach((el) => {
      for (const prop of ["fill", "stroke", "stroke-width"]) {
        const value = el.style.getPropertyValue(prop);
        if (!value) continue;
        el.setAttribute(prop, value);
        el.style.removeProperty(prop);
      }
    });
  }
  function readBeats(beats: SceneContent["beats"]): { note: string; cues: SceneCue[] }[] {
    return (Array.isArray(beats) ? beats : []).map((entry) => {
      const beat: SceneBeat = Array.isArray(entry) || typeof entry === "string" ? { cues: entry } : entry && typeof entry === "object" ? entry : {};
      const cues = list<string | SceneCue>(beat.cues).map((cue) => (typeof cue === "string" ? { target: cue } : cue));
      return { note: typeof beat.note === "string" ? beat.note.trim() : "", cues: cues.filter((cue) => cue && typeof cue === "object") };
    });
  }
  function build(content: SceneContent | null): Scene | null {
    const svg = kit.parseSvg(String(content?.svg || ""));
    if (!content || !svg) return null;
    const view = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    if (view.length !== 4 || !view.every(Number.isFinite) || view[2] <= 0 || view[3] <= 0) return null;
    const [vx, vy, W, H] = view;
    const cam = node("g", { class: "scene-cam" });
    const hud: Element[] = [];
    flattenStyles(svg);
    for (const el of Array.from(svg.children)) {
      if (el.matches(kit.skip)) continue;
      if (el.hasAttribute("data-hud")) hud.push(el);
      else cam.appendChild(el);
    }
    if (hud.length) {
      /* A zoomed drawing must not show in the margin beside a fixed panel. */
      const clip = node("clipPath", { id: "scene-view" });
      const frame = node("g", { "clip-path": "url(#scene-view)" });
      clip.appendChild(node("rect", { x: vx, y: vy, width: W, height: H }));
      frame.appendChild(cam);
      svg.append(clip, frame, ...hud);
    } else svg.append(cam);
    const host = document.createElement("div");
    host.style.cssText = `position:absolute;left:-99999px;top:0;width:${W}px;height:${H}px;visibility:hidden`;
    host.appendChild(svg);
    document.body.appendChild(host);
    try {
      const units: { d: string; text: string }[] = [];
      const index = new Map<Element, number>();
      const find = (selector: unknown): SVGGraphicsElement[] => {
        if (typeof selector !== "string" || !selector.trim()) return [];
        try {
          const found = Array.from(svg.querySelectorAll(selector)).map((el) => el.closest("text") ?? el);
          return [...new Set(found)].filter((el) => el !== cam && !el.closest(kit.skip)) as SVGGraphicsElement[];
        } catch {
          return [];
        }
      };
      const box = (el: SVGGraphicsElement) => {
        const b = kit.svgBox(el);
        return { x: b.x + vx, y: b.y + vy, w: b.w, h: b.h };
      };
      const centre = (el: SVGGraphicsElement) => {
        const b = box(el);
        return [b.x + b.w / 2, b.y + b.h / 2];
      };
      const unit = (el: Element) => {
        const known = index.get(el);
        if (known !== undefined) return known;
        const n = units.length;
        const wrap = node("g", { class: "scene-unit", "data-unit": n });
        el.replaceWith(wrap);
        if (el.hasAttribute("transform")) {
          const inner = node("g");
          inner.appendChild(el);
          wrap.appendChild(inner);
        } else wrap.appendChild(el);
        const label = el.matches("text") ? el : el.querySelector("text");
        const shape = el.matches("path") ? el : el.querySelector("path");
        index.set(el, n);
        units.push({ d: shape?.getAttribute("d") || "", text: label?.textContent || "" });
        return n;
      };
      /* Everything a spotlight leaves in the dark: the largest groups that hold none of its targets. */
      const rest = (parent: Element, keep: Element[], out: Element[] = []) => {
        for (const el of Array.from(parent.children)) {
          if (keep.includes(el) || el.matches(kit.skip)) continue;
          if (!keep.some((k) => el.contains(k))) out.push(el);
          else if (/^(?:g|a|svg)$/.test(el.localName)) rest(el, keep, out);
        }
        return out;
      };
      const compileCue = (cue: SceneCue): CompiledCue | null => {
        const effect = cue.effect || (cue.to ? "to" : "auto");
        const els = find(cue.target);
        if (!SCENE_EFFECTS.includes(effect)) return null;
        const { at, ease, count, repeat, color, r, from, ride } = cue;
        const out: CompiledCue = { effect, at, dur: Number(cue.dur) || 0, stagger: finite(cue.stagger) ? Number(cue.stagger) : null, ease, count, repeat, color, r, from, ride, units: [], dark: [] };
        if (effect === "camera") {
          out.view = null;
          if (Array.isArray(cue.region) && cue.region.length === 4 && cue.region.every((v) => Number.isFinite(Number(v)))) out.view = cue.region.map(Number);
          else if (els.length) {
            const pad = Number(cue.pad ?? 28);
            const boxes = els.map(box);
            const x = Math.min(...boxes.map((b) => b.x)) - pad;
            const y = Math.min(...boxes.map((b) => b.y)) - pad;
            out.view = [x, y, Math.max(...boxes.map((b) => b.x + b.w)) + pad - x, Math.max(...boxes.map((b) => b.y + b.h)) + pad - y];
          }
          return out;
        }
        if (effect === "undim" && !cue.target) return { ...out, all: true };
        if (!els.length) return null;
        if (effect === "to") {
          out.to = { ...cue.to };
          const over = find(cue.to?.over)[0];
          if (over) {
            const to = centre(over);
            out.over = els.map((el) => {
              const own = centre(el);
              return [to[0] - own[0] + (Number(cue.to?.x) || 0), to[1] - own[1] + (Number(cue.to?.y) || 0)];
            });
          }
        }
        const dark = effect === "spotlight" ? rest(cam, els) : [];
        out.units = els.map(unit);
        out.dark = dark.map(unit);
        return out;
      };
      const beats = readBeats(content.beats).map((beat) => ({ note: beat.note, cues: beat.cues.map(compileCue).filter((cue): cue is CompiledCue => Boolean(cue)) }));

      /* Fold the cues into one state per beat. states[0] is the scene before its first beat. */
      const first: SceneState = { cam: null, u: units.map(() => ({ on: true, dim: false, x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 })) };
      const decided = new Set<number>();
      for (const beat of beats) {
        for (const cue of beat.cues) {
          for (const n of cue.units) {
            if (decided.has(n)) continue;
            if (SCENE_ENTER.includes(cue.effect)) {
              first.u[n].on = false;
              decided.add(n);
            } else if (cue.effect === "out") decided.add(n);
          }
        }
      }
      const fold = (from: SceneState, cue: CompiledCue): SceneState => {
        const state: SceneState = { cam: from.cam, u: from.u.map((u) => ({ ...u })) };
        const set = (which: number[], patch: Partial<UnitState> | ((i: number) => Partial<UnitState>)) => which.forEach((n, i) => Object.assign(state.u[n], typeof patch === "function" ? patch(i) : patch));
        const light = () => state.u.forEach((u) => (u.dim = false));
        if (SCENE_ENTER.includes(cue.effect)) set(cue.units, { on: true });
        else if (cue.effect === "out") set(cue.units, { on: false });
        else if (cue.effect === "dim") set(cue.units, { dim: true });
        else if (cue.effect === "undim") {
          if (cue.all) light();
          else set(cue.units, { dim: false });
        } else if (cue.effect === "spotlight") {
          light();
          set(cue.dark, { dim: true });
        } else if (cue.effect === "camera") state.cam = cue.view ?? null;
        else if (cue.effect === "to") {
          const to = cue.to ?? {};
          set(cue.units, (i) => {
            const patch: Partial<UnitState> = {};
            for (const key of ["x", "y", "scale", "rotate", "opacity", "strokeWidth"] as const) if (finite(to[key])) patch[key] = Number(to[key]);
            for (const key of ["fill", "stroke", "d", "text"] as const) if (to[key] != null) patch[key] = String(to[key]);
            if (cue.over) [patch.x, patch.y] = cue.over[i];
            return patch;
          });
        }
        return state;
      };
      const states = [first];
      beats.forEach((beat) => states.push(beat.cues.reduce(fold, states[states.length - 1])));
      /* Like a slide that ends on a focus: a scene that ends zoomed in or dimmed gets one closing beat, so the complete slide is whole. */
      const last = states[states.length - 1];
      if (last.cam || last.u.some((u) => u.dim)) {
        const bare = { dur: 0, stagger: null, units: [], dark: [] };
        const cues: CompiledCue[] = [{ ...bare, effect: "camera", view: null }, { ...bare, effect: "undim", all: true, at: 0 }];
        beats.push({ note: "", cues });
        states.push(cues.reduce(fold, last));
      }
      const ids = new Set(Array.from(svg.querySelectorAll("[id]"), (el) => el.id));
      if (ids.size) {
        for (const el of [svg, ...Array.from(svg.querySelectorAll("*"))]) {
          for (const attr of Array.from(el.attributes)) {
            if (attr.name === "id") el.setAttribute("id", SCENE_ID + attr.value);
            else if (attr.value.includes("#")) el.setAttribute(attr.name, attr.value.replace(/#([\w:.-]+)/g, (all, id) => (ids.has(id) ? `#${SCENE_ID}${id}` : all)));
          }
        }
      }
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      return { markup: svg.outerHTML, view, beats, states, units, fold };
    } finally {
      host.remove();
    }
  }

  /* ── Showing a beat ── */
  const PAINT = ["fill", "stroke", "strokeWidth"] as const;
  const MS: Record<string, number> = { to: 700, out: 320, dim: 420, undim: 420, spotlight: 460 };
  const shown = (u: UnitState) => (u.on ? (u.dim ? DIM : 1) * u.opacity : 0);
  /* A view is [centre x, centre y, width], in viewBox units. */
  function centred(scene: Scene, view: number[] | null) {
    const [vx, vy, W, H] = scene.view;
    if (!view) return [vx + W / 2, vy + H / 2, W];
    const [x, y, w, h] = view;
    return [x + w / 2, y + h / 2, W / Math.min(W / Math.max(1, w), H / Math.max(1, h))];
  }
  function cameraTransform(scene: Scene, [cx, cy, w]: number[]) {
    const [vx, vy, W, H] = scene.view;
    const z = W / w;
    return `translate(${(vx + W / 2 - z * cx).toFixed(2)}px,${(vy + H / 2 - z * cy).toFixed(2)}px) scale(${z.toFixed(4)})`;
  }
  const inside = (wrap: Element) => wrap.firstElementChild as SVGGraphicsElement | null;
  function painted(wrap: Element): SVGElement[] {
    const inner = inside(wrap);
    const el = inner?.localName === "g" && !inner.attributes.length && inner.children.length === 1 ? (inner.firstElementChild as SVGElement) : inner;
    return !el ? [] : el.localName === "g" ? Array.from(el.querySelectorAll<SVGElement>(kit.shapes)) : [el];
  }
  /* Sets the stage to the state after `beat` (-1: before the first one) without motion. */
  function apply(stage: Element, scene: Scene, beat: number) {
    const state = scene.states[Math.max(0, Math.min(scene.states.length - 1, beat + 1))];
    const cam = stage.querySelector<SVGElement>(".scene-cam");
    if (cam) cam.style.transform = state.cam ? cameraTransform(scene, centred(scene, state.cam)) : "";
    stage.querySelectorAll<SVGElement>("[data-unit]").forEach((wrap) => {
      const n = Number(wrap.dataset.unit);
      const u = state.u[n];
      const own = scene.units[n];
      if (!u) return;
      const opacity = shown(u);
      wrap.style.opacity = opacity === 1 ? "" : String(opacity);
      wrap.style.translate = u.x || u.y ? `${u.x}px ${u.y}px` : "";
      wrap.style.scale = u.scale === 1 ? "" : String(u.scale);
      wrap.style.rotate = u.rotate ? `${u.rotate}deg` : "";
      if (PAINT.some((key) => u[key] != null) || wrap.dataset.painted) {
        wrap.dataset.painted = "1";
        painted(wrap).forEach((el) => PAINT.forEach((key) => (el.style[key] = String(u[key] ?? ""))));
      }
      if (own.d) {
        const shape = wrap.querySelector("path");
        const d = u.d ?? own.d;
        if (shape && shape.getAttribute("d") !== d) shape.setAttribute("d", d);
      }
      if (own.text) {
        const label = wrap.querySelector("text");
        const text = u.text ?? own.text;
        if (label && label.textContent !== text) label.textContent = text;
      }
    });
    bound.set(stage, { scene, beat });
  }

  /* ── Playing a beat ── */
  /* One rAF tween that the engine can complete: update(p) runs from 0 to 1, done() writes the resting value. */
  function tween(at: number, ms: number, ctx: C, update: (p: number) => void, done: () => void) {
    const start = performance.now() + ctx.S(at);
    const duration = Math.max(1, ctx.S(ms));
    let frame = 0;
    const entry = kit.job(() => {
      cancelAnimationFrame(frame);
      done();
    });
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / duration));
      if (p >= 1) {
        kit.endJob(entry);
        return;
      }
      update(p);
      frame = requestAnimationFrame(step);
    };
    update(0);
    frame = requestAnimationFrame(step);
  }
  /* The CSS curves as functions, so a counting number and the bar beside it agree at every frame. */
  function bezier(x1: number, y1: number, x2: number, y2: number) {
    const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) * (1 - s) + 3 * b * s * s * (1 - s) + s * s * s;
    const solve = (a: number, b: number, v: number) => {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2;
        if (at(a, b, mid) < v) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    };
    const curve = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : at(y1, y2, solve(x1, x2, p)));
    const when = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : at(x1, x2, solve(y1, y2, v))); // the time at which the curve reaches v
    return Object.assign(curve, { when });
  }
  const TRAVEL = "cubic-bezier(.6,0,.12,1)";
  const curveTravel = bezier(0.6, 0, 0.12, 1);
  const curveGrow = bezier(0.16, 1, 0.3, 1);
  const curveDraw = bezier(0.65, 0, 0.35, 1);
  function numberTween(text: string) {
    const match = text.match(kit.number);
    if (!match) return null;
    const [, prefix, sign, whole, fraction = "", suffix] = match;
    const decimals = Math.max(0, fraction.length - 1);
    const format = (v: number) => {
      let s = v.toFixed(decimals);
      if (whole.includes(",")) {
        const [i, f] = s.split(".");
        s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? `.${f}` : "");
      }
      return prefix + sign + s + suffix;
    };
    return { value: Number(whole.replace(/,/g, "") + fraction), format };
  }
  function changeText(label: Element, from: string, to: string, at: number, ms: number, ctx: C, curve = curveTravel) {
    const a = numberTween(from);
    const b = numberTween(to);
    const rest = () => void (label.textContent = to);
    if (a && b) {
      tween(at, ms, ctx, (p) => void (label.textContent = p <= 0 ? from : b.format(a.value + (b.value - a.value) * curve(p))), rest);
      return;
    }
    tween(at, ms, ctx, (p) => {
      const text = p < 0.5 ? from : to;
      if (label.textContent !== text) label.textContent = text;
    }, rest);
    kit.animate(label, [{ opacity: 1 }, { opacity: 0, offset: 0.48 }, { opacity: 0, offset: 0.52 }, { opacity: 1 }], { duration: ctx.S(ms), delay: ctx.S(at), easing: "linear" });
  }
  /* Two paths with the same commands blend number by number; otherwise the shape changes halfway. */
  function morph(shape: Element, from: string, to: string, at: number, ms: number, ctx: C) {
    const number = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
    const a = from.match(number) ?? [];
    const b = to.match(number) ?? [];
    const bones = (d: string) => d.replace(number, "#").replace(/[\s,]+/g, "");
    const same = a.length === b.length && bones(from) === bones(to);
    const blend = (e: number) => {
      let i = 0;
      return to.replace(number, () => {
        const k = i++;
        return (Number(a[k]) + (Number(b[k]) - Number(a[k])) * e).toFixed(2);
      });
    };
    tween(at, ms, ctx, (p) => shape.setAttribute("d", same ? blend(curveTravel(p)) : p < 0.5 ? from : to), () => shape.setAttribute("d", to));
  }
  /* Dots travel along an edge: how data moves, not only that two boxes are connected. */
  function flow(inner: SVGGraphicsElement, at: number, cue: CompiledCue, ctx: C) {
    const line = (inner.matches(kit.shapes) ? inner : inner.querySelector(kit.shapes)) as SVGGeometryElement | null;
    let length = 0;
    try {
      length = line?.getTotalLength() ?? 0;
    } catch {
      /* nothing to follow */
    }
    if (!line || !length) return 0;
    const count = Math.max(1, Math.min(12, Number(cue.count) || 3));
    const repeat = Math.max(1, Math.min(6, Number(cue.repeat) || 1));
    const lap = cue.dur || Math.max(700, Math.min(1800, length * 2.6));
    const n = 20;
    const track = Array.from({ length: n + 1 }, (_, i) => {
      const p = line.getPointAtLength((length * i) / n);
      return { translate: `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`, opacity: i === 0 || i === n ? 0 : 1 };
    });
    const dots = Array.from({ length: count }, () => node("circle", { r: Number(cue.r) || 6, fill: cue.color || "var(--accent)" }));
    line.parentNode?.append(...dots);
    const anims = dots.map((dot, i) => kit.animate(dot, track, { duration: ctx.S(lap), delay: ctx.S(at + (i * lap) / count), iterations: repeat, easing: "linear", fill: "both" }));
    kit.after(anims, () => dots.forEach((dot) => dot.remove()));
    return lap * repeat + ((count - 1) * lap) / count;
  }
  /* The smoothest path between two views zooms out while it pans, then back in (van Wijk and Nuij, 2003). */
  function zoomPath([x0, y0, w0]: number[], [x1, y1, w1]: number[]) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d2 = dx * dx + dy * dy;
    const rho = 1.3;
    const r2 = rho * rho;
    if (d2 < 1e-6 * w0 * w0) {
      const S = Math.log(w1 / w0) / rho;
      return { length: Math.abs(S), at: (p: number) => [x0 + p * dx, y0 + p * dy, w0 * Math.exp(rho * p * S)] };
    }
    const d = Math.sqrt(d2);
    const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d);
    const b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d);
    const a0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
    const S = (Math.log(Math.sqrt(b1 * b1 + 1) - b1) - a0) / rho;
    const at = (p: number) => {
      const s = p * S;
      const u = (w0 / (r2 * d)) * (Math.cosh(a0) * Math.tanh(rho * s + a0) - Math.sinh(a0));
      return [x0 + u * dx, y0 + u * dy, (w0 * Math.cosh(a0)) / Math.cosh(rho * s + a0)];
    };
    return { length: S, at };
  }
  const zoomTime = (length: number) => Math.max(620, Math.min(1500, 520 + length * 430));
  const zoomFrames = (path: { at: (p: number) => number[] }) => Array.from({ length: 29 }, (_, i) => path.at(0.5 - Math.cos((Math.PI * i) / 28) / 2));
  /* Plays beat b on a stage that already shows its result. Returns when the last cue ends. */
  function playBeat(stage: Element, scene: Scene, b: number, t: number, ctx: C) {
    type Segment = { t0: number; t1: number; to?: string | number; path?: string[]; ease?: string };
    const beat = scene.beats[b];
    const svg = stage.querySelector<SVGSVGElement>("svg");
    if (!beat || !svg) return t;
    const wraps = new Map(Array.from(stage.querySelectorAll<SVGGElement>("[data-unit]"), (wrap) => [Number(wrap.dataset.unit), wrap]));
    const before = scene.states[b];
    const tracks = new Map<Element, Record<string, { from: string | number; list: Segment[] }>>();
    const segment = (el: Element | null | undefined, key: string, from: string | number, seg: Segment) => {
      if (!el) return;
      const own = tracks.get(el) ?? {};
      tracks.set(el, own);
      (own[key] ??= { from, list: [] }).list.push(seg);
    };
    let now = before;
    let start = t;
    let end = t;
    let last = t;
    const ready = new Map<number, number>(); // when each part has arrived: dots and pulses wait for the line or shape they belong to

    const enter = (cue: CompiledCue, n: number, wrap: Element, inner: SVGGraphicsElement, s: number, next: SceneState) => {
      if (!now.u[n].on) segment(wrap, "opacity", shown(before.u[n]), { t0: s, t1: s, to: shown(next.u[n]) });
      let done = 0;
      if (cue.effect === "count") {
        const label = inner.matches("text") ? inner : inner.querySelector("text");
        const text = next.u[n].text ?? scene.units[n].text;
        const number = numberTween(text);
        done = s + kit.vectorEnter(inner, "fade", s, ctx, { dur: 260 });
        if (label && number) {
          const ms = cue.dur || 900;
          changeText(label, number.format(Number(cue.from) || 0), text, s, ms, ctx, curveGrow);
          done = s + ms;
          if (Array.isArray(cue.ride)) kit.animate(inner, [{ translate: `${Number(cue.ride[0]) || 0}px ${Number(cue.ride[1]) || 0}px` }, { translate: "0px 0px" }], { duration: ctx.S(ms), delay: ctx.S(s), easing: kit.ease.expo });
        }
      } else if (cue.effect === "auto") done = kit.drawVector(svg, s, ctx, wrap) || s + kit.vectorEnter(inner, "fade", s, ctx);
      else done = s + kit.vectorEnter(inner, cue.effect, s, ctx, { dur: cue.dur, ease: cue.ease });
      ready.set(n, done);
      end = Math.max(end, done);
    };
    const change = (cue: CompiledCue, n: number, wrap: Element, s: number, ms: number, next: SceneState) => {
      const a = now.u[n];
      const z = next.u[n];
      const rest = before.u[n];
      const own = scene.units[n];
      const seg = { t0: s, t1: s + ms, ease: kit.ease[cue.ease ?? ""] || TRAVEL };
      const place = (u: UnitState) => `${u.x}px ${u.y}px`;
      if (a.x !== z.x || a.y !== z.y) {
        const arc = Number(cue.to?.arc) || 0;
        const dx = z.x - a.x;
        const dy = z.y - a.y;
        const far = Math.hypot(dx, dy) || 1;
        const bend = (k: number) => {
          const p = curveTravel(k / 20);
          const lift = 4 * p * (1 - p) * arc;
          return `${(a.x + dx * p - (dy / far) * lift).toFixed(2)}px ${(a.y + dy * p + (dx / far) * lift).toFixed(2)}px`;
        };
        segment(wrap, "translate", place(rest), { ...seg, to: place(z), path: arc ? Array.from({ length: 21 }, (_, k) => bend(k)) : undefined });
      }
      if (a.scale !== z.scale) segment(wrap, "scale", String(rest.scale), { ...seg, to: String(z.scale) });
      if (a.rotate !== z.rotate) segment(wrap, "rotate", `${rest.rotate}deg`, { ...seg, to: `${z.rotate}deg` });
      if (shown(a) !== shown(z)) segment(wrap, "opacity", shown(rest), { ...seg, to: shown(z) });
      for (const key of PAINT) {
        if (a[key] === z[key]) continue;
        const fallback = { fill: "#000", stroke: "none", strokeWidth: "1" }[key];
        painted(wrap).forEach((el) => segment(el, key, rest[key] ?? el.getAttribute(key === "strokeWidth" ? "stroke-width" : key) ?? fallback, { ...seg, to: z[key] }));
      }
      const shape = own.d ? wrap.querySelector("path") : null;
      const label = own.text ? wrap.querySelector("text") : null;
      if (shape && z.d != null && (a.d ?? own.d) !== z.d) morph(shape, a.d ?? own.d, z.d, s, ms, ctx);
      if (label && z.text != null && (a.text ?? own.text) !== z.text) changeText(label, a.text ?? own.text, z.text, s, ms, ctx);
      end = Math.max(end, s + ms);
    };

    beat.cues.forEach((cue, c) => {
      const next = scene.fold(now, cue);
      const relative = typeof cue.at === "string" ? /^([+<])\s*(-?\d+(?:\.\d+)?)?$/.exec(cue.at.trim()) : null;
      if (relative) start = (relative[1] === "+" ? end : start) + (Number(relative[2]) || 0);
      else start = finite(cue.at) ? t + Number(cue.at) : c ? start + 140 : t;
      start = Math.max(t, start);
      end = start;
      const ms = cue.dur || MS[cue.effect] || 700;
      const step = cue.stagger ?? (cue.effect === "spotlight" || cue.effect === "dim" ? 0 : 70);
      if (cue.effect === "camera") {
        const path = zoomPath(centred(scene, now.cam), centred(scene, next.cam));
        const duration = cue.dur || zoomTime(path.length);
        const views = zoomFrames(path).map((view) => cameraTransform(scene, view));
        if (path.length > 0.001) segment(stage.querySelector(".scene-cam"), "transform", cameraTransform(scene, centred(scene, before.cam)), { t0: start, t1: start + duration, path: views });
        end = start + duration;
      } else if (["dim", "undim", "spotlight", "out"].includes(cue.effect)) {
        const leaving = cue.effect === "out";
        (leaving ? cue.units : next.u.map((_, n) => n)).forEach((n, i) => {
          if (shown(now.u[n]) === shown(next.u[n]) || !wraps.has(n)) return;
          const s = start + (leaving ? i * step : 0);
          segment(wraps.get(n), "opacity", shown(before.u[n]), { t0: s, t1: s + ms, to: shown(next.u[n]), ease: "ease-out" });
          end = Math.max(end, s + ms);
        });
      } else {
        cue.units.forEach((n, i) => {
          const wrap = wraps.get(n);
          const inner = wrap && inside(wrap);
          const follows = cue.effect === "flow" || cue.effect === "pulse";
          const s = Math.max(start + i * step, follows ? (ready.get(n) ?? 0) : 0);
          if (!wrap || !inner) return;
          if (SCENE_ENTER.includes(cue.effect)) enter(cue, n, wrap, inner, s, next);
          else if (cue.effect === "to") change(cue, n, wrap, s, ms, next);
          else if (cue.effect === "flow") end = Math.max(end, s + flow(inner, s, cue, ctx));
          else {
            const beatMs = cue.dur || 900;
            kit.animate(inner, [1, 1.14, 1, 1.08, 1].map((v) => ({ transformBox: "fill-box", transformOrigin: "50% 50%", scale: String(v) })), { duration: ctx.S(beatMs), delay: ctx.S(s), easing: "ease-in-out", fill: "none" });
            end = Math.max(end, s + beatMs);
          }
        });
      }
      now = next;
      last = Math.max(last, end);
    });
    /* One animation per property, holding every change of the beat, so a later cue never overrides an earlier one while it waits. */
    for (const [el, own] of tracks) {
      for (const [key, { from, list: segments }] of Object.entries(own)) {
        const total = Math.max(...segments.map((seg) => seg.t1));
        if (total <= 0) continue;
        const frames: Keyframe[] = [{ offset: 0, [key]: from }];
        let value = from;
        let clock = 0;
        for (const seg of segments.sort((x, y) => x.t0 - y.t0)) {
          const t0 = Math.max(clock, seg.t0);
          const t1 = Math.max(t0, seg.t1);
          const path = seg.path ?? [];
          frames.push({ offset: t0 / total, [key]: value, easing: path.length ? "linear" : seg.ease || "linear" });
          path.slice(1, -1).forEach((v, i) => frames.push({ offset: (t0 + ((t1 - t0) * (i + 1)) / (path.length - 1)) / total, [key]: v }));
          value = seg.to ?? path[path.length - 1];
          clock = t1;
          frames.push({ offset: t1 / total, [key]: value });
        }
        kit.animate(el, frames, { duration: ctx.S(total), easing: "linear" });
      }
    }
    return last;
  }
  /* Plays one beat of a stage that apply() has set. */
  function play(stage: Element, beat: number, ctx: C) {
    const own = bound.get(stage);
    if (own) playBeat(stage, own.scene, beat, 0, ctx);
  }
  /* A scene arriving with its slide plays its first beat; without beats it draws itself. */
  function arrive(frame: Element, t: number, ctx: C) {
    const stage = frame.querySelector(".scene-stage");
    const own = stage && bound.get(stage);
    const caption = frame.querySelector("figcaption");
    if (!stage || !own) return t;
    kit.animate(stage, [{ opacity: 0 }, { opacity: 1 }], { duration: ctx.S(360), delay: ctx.S(t), easing: "ease-out" });
    let end = t + 360;
    const svg = stage.querySelector<SVGSVGElement>("svg");
    if (!own.scene.beats.length) end = (svg && kit.drawVector(svg, t, ctx)) || end;
    else if (own.beat === 0) end = playBeat(stage, own.scene, 0, t, ctx);
    if (caption) kit.animate(caption, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(520), delay: ctx.S(t + Math.min(700, Math.max(200, (end - t) * 0.6))), easing: kit.ease.out });
    return end;
  }

  /* ── Charts: data in, storyboard out ──
     compileChart turns numbers into an SVG with beats, so a chart plays, dims, prints, and steps back like any scene. The
     choreography is the argument: prior results first, then the highlighted one passes the best of them and the gap is measured.
     Bars always start at zero; use "dot" when the interesting range is far from it. */
  const COLORS = ["var(--accent)", "#f47230", "#00b894", "#6a4ce2", "#f2a600"];
  const QUIET = "color-mix(in srgb,var(--muted) 38%,var(--frame))";
  type Num = { text: string; value: number; ok: boolean; decimals: number };
  type Row = { label: string; highlight: boolean; cells: (Num & { highlight: boolean })[] };
  type Line = { name: string; highlight: boolean; i: number; points: [Num, Num, unknown][] };
  let pen: CanvasRenderingContext2D | null = null;
  const f1 = (v: number) => v.toFixed(1);
  const maxOf = (values: number[]) => Math.max(...values);
  const minOf = (values: number[]) => Math.min(...values);
  function widthOf(text: unknown, size: number, weight = 500) {
    pen = pen ?? document.createElement("canvas").getContext("2d");
    if (!pen) return String(text).length * size * 0.55;
    pen.font = `${weight} ${size}px ${kit.font() || "sans-serif"}`;
    return pen.measureText(String(text)).width;
  }
  function wrapLabel(text: string, size: number, room: number) {
    const lines = [""];
    for (const word of kit.cjk.test(text) && !/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(text) ? kit.graphemes(text) : text.split(/(?<=\s)/)) {
      if (lines[lines.length - 1] && widthOf(lines[lines.length - 1] + word.trimEnd(), size) > room && lines.length < 2) lines.push(word);
      else lines[lines.length - 1] += word;
    }
    return lines.map((line) => line.trim());
  }
  function readNumber(value: unknown): Num {
    const text = String(value ?? "").trim();
    const number = text === "" ? NaN : Number(text.replace(/,/g, ""));
    return { text, value: number, ok: Number.isFinite(number), decimals: (text.split(".")[1] || "").length };
  }
  function ticksFor(min: number, max: number, count: number) {
    const raw = (max - min) / count || 1;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw - 1e-12) || raw;
    const lo = Math.floor(min / step + 1e-9) * step;
    const hi = Math.ceil(max / step - 1e-9) * step;
    const ticks: number[] = [];
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
    return { lo, hi, ticks };
  }
  function tickText(v: number, most = 0) {
    const a = Math.abs(v);
    if (a >= 1e9) return `${+(v / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `${+(v / 1e6).toFixed(2)}M`;
    return a >= 1e4 || (a >= 1e3 && most >= 1e4) ? `${+(v / 1e3).toFixed(1)}k` : String(+v.toPrecision(6));
  }
  /* One or more readings of the same rows: frames replay the chart on the next metric, on the same axis. */
  function readRows(c: ChartContent): { frames: string[]; rows: Row[] } {
    const frames = Array.isArray(c.frames) && c.frames.length ? c.frames : [{ name: "", data: c.data }];
    const labels: string[] = [];
    for (const frame of frames) for (const row of frame.data ?? []) if (row && !labels.includes(String(row.label))) labels.push(String(row.label));
    const rows = labels.map((label) => {
      const cells = frames.map((frame) => {
        const row = (frame.data ?? []).find((r) => r && String(r.label) === label);
        return { ...readNumber(row?.value), highlight: Boolean(row?.highlight) };
      });
      return { label, cells, highlight: cells.some((cell) => cell.highlight) };
    });
    return { frames: frames.map((frame) => String(frame.name || "")), rows };
  }
  function summary(content: unknown) {
    const c = content as ChartContent;
    if (c.series) return `Chart of ${c.series.map((s) => s.name).filter(Boolean).join(", ")}${c.y?.label ? `: ${c.y.label}` : ""}`;
    const { frames, rows } = readRows(c);
    const reading = (f: number) => rows.filter((row) => row.cells[f].ok).map((row) => `${row.label} ${row.cells[f].text}${c.unit || ""}`).join("; ");
    return frames.map((name, f) => `${name ? `${name}: ` : ""}${reading(f)}`).join(". ");
  }
  function sourceLine(content: unknown) {
    const { caption, source } = content as { caption?: unknown; source?: unknown };
    if (!source) return "";
    const cap = String(caption || "").trim();
    const zh = /[\u3400-\u9fff]/.test(cap || String(source));
    const stop = !cap ? "" : /[.!?。！？]$/.test(cap) ? (zh ? "" : " ") : zh ? "。" : ". ";
    return `${stop}${zh ? "來源：" : "Source: "}${source}`;
  }
  function compileChart(c: ChartContent, narrow: boolean): SceneContent | null {
    if (!CHART_KINDS.includes(c.kind ?? "")) return null;
    const W = narrow ? 620 : 1040;
    const H = Math.max(200, Math.min(900, Number(c.height) || (narrow ? 470 : 430)));
    return c.kind === "line" || c.kind === "scatter" ? compileSeries(c, W, H) : compileRows(c, W, H);
  }
  function label(x: number, y: number, text: string, { size = 18, weight = 500, fill = "var(--text)", anchor = "start", id = "" } = {}) {
    return `<text${id ? ` id="${id}"` : ""} x="${f1(x)}" y="${f1(y)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${esc(text)}</text>`;
  }
  /* A bar is square on its baseline and round at its data end. Every bar has the same commands, so one can become another. */
  function barPath(vertical: boolean, at: number, size: number, from: number, to: number) {
    const r = Math.min(5, Math.abs(to - from) / 2, size / 2) * Math.sign(to - from || 1);
    const f = (v: number) => v.toFixed(2);
    const a = at;
    const b = at + size;
    const q = Math.abs(r);
    return vertical
      ? `M${f(a)} ${f(from)}L${f(a)} ${f(to - r)}Q${f(a)} ${f(to)} ${f(a + q)} ${f(to)}L${f(b - q)} ${f(to)}Q${f(b)} ${f(to)} ${f(b)} ${f(to - r)}L${f(b)} ${f(from)}Z`
      : `M${f(from)} ${f(a)}L${f(to - r)} ${f(a)}Q${f(to)} ${f(a)} ${f(to)} ${f(a + q)}L${f(to)} ${f(b - q)}Q${f(to)} ${f(b)} ${f(to - r)} ${f(b)}L${f(from)} ${f(b)}Z`;
  }
  function pill(x: number, y: number, w: number, text: string, size: number) {
    const h = size + 14;
    return `<rect x="${f1(x - w / 2)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${h}" rx="${h / 2}" fill="var(--accent)"/>${label(x, y + (size + 2) * 0.36, text, { size: size + 2, weight: 800, anchor: "middle", fill: "var(--frame)" })}`;
  }
  function gridLine(x1: number | string, x2: number | string, y1: number | string, y2: number | string, stroke: string) {
    return `<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${stroke}"/>`;
  }
  function compileRows(c: ChartContent, W: number, H: number): SceneContent | null {
    const { frames, rows } = readRows(c);
    const values = rows.flatMap((row) => row.cells.filter((v) => v.ok).map((v) => v.value));
    const unit = String(c.unit || "");
    const percent = unit.trim() === "%" ? "%" : "";
    const dots = c.kind === "dot";
    const vertical = c.kind === "bar";
    const n = rows.length;
    if (!n || !values.length) return null;
    const better = (a: number, b: number) => (c.lowerIsBetter ? a < b : a > b);
    const hasOurs = rows.some((row) => row.highlight) && rows.some((row) => !row.highlight);
    const named = frames.length > 1 || frames[0] !== "";
    let lo = minOf(values);
    let hi = maxOf(values);
    if (dots) {
      const pad = (hi - lo || Math.abs(hi) || 1) * 0.14;
      lo = c.min ?? lo - pad;
      hi = c.max ?? hi + pad;
    } else {
      lo = Math.min(0, lo);
      hi = Math.max(0, hi);
    }
    const axis = ticksFor(lo, hi, vertical ? 4 : 5);
    const valueText = (v: Num) => (v.ok ? v.text + unit : vertical ? "n/a" : "not reported");
    const size = Math.max(15, Math.min(20, vertical ? W / n / 7 : H / n / 2.2));
    const small = Math.max(14, size - 3);
    const top = named ? 46 : vertical ? 16 : 10;
    const grid: string[] = [];
    const parts: string[] = [];
    const base: number[] = [];
    const ours: number[] = [];
    /* The best earlier result per frame, and the gap to it: this is what the slide is about. */
    const gaps = frames.map((_, f) => {
      const pick = (some: Row[]) => some.filter((row) => row.cells[f].ok).reduce<Row | null>((best, row) => (!best || better(row.cells[f].value, best.cells[f].value) ? row : best), null);
      const old = pick(rows.filter((row) => !row.highlight));
      const best = pick(rows.filter((row) => row.highlight));
      if (!old || !best || c.delta === false) return null;
      const a = old.cells[f];
      const b = best.cells[f];
      const diff = b.value - a.value;
      const measured = `${diff > 0 ? "+" : diff < 0 ? "−" : "±"}${Math.abs(diff).toFixed(Math.min(100, Math.max(a.decimals, b.decimals)))}${percent ? " pts" : unit}`;
      return { old, best, a: a.value, b: b.value, text: typeof c.delta === "string" && f === frames.length - 1 ? c.delta : measured };
    });
    const gapWidth = (text: string) => widthOf(text, size + 2, 800) + 22;
    const measuredGap = gaps.some(Boolean);
    let place: (v: number) => number;
    let at: (i: number) => number;
    let thick: number;
    let labels: string[][];
    let left: number;
    let right: number;
    let bottom: number;
    if (vertical) {
      left = 8 + maxOf(axis.ticks.map((v) => widthOf(tickText(v) + percent, 14))) + 10;
      right = W - 8;
      bottom = H - small * 2.6;
      const roof = top + (measuredGap ? 66 : 30);
      const band = (right - left) / n;
      thick = Math.min(84, band * 0.56);
      at = (i) => left + band * i + (band - thick) / 2;
      place = (v) => bottom - ((v - axis.lo) / (axis.hi - axis.lo)) * (bottom - roof);
      labels = rows.map((row) => wrapLabel(row.label, small, band - 10));
      for (const v of axis.ticks) {
        const y = f1(place(v));
        grid.push(`<g class="grid"><line x1="${f1(left)}" x2="${right}" y1="${y}" y2="${y}" stroke="${v === 0 ? "var(--muted)" : "var(--border)"}" stroke-width="${v === 0 ? 1.5 : 1}"/>${label(left - 10, place(v) + 5, tickText(v) + percent, { size: 14, fill: "var(--muted)", anchor: "end" })}</g>`);
      }
    } else {
      labels = rows.map((row) => wrapLabel(row.label, size, W * 0.36));
      const roof = top + 4;
      const widest = maxOf(rows.flatMap((row) => row.cells.map((v) => widthOf(valueText(v), size, 700))));
      left = maxOf(labels.flat().map((line) => widthOf(line, size, 650))) + 18;
      right = W - widest - 24 - (measuredGap ? maxOf(gaps.map((gap) => (gap ? gapWidth(gap.text) : 0))) + 14 : 0);
      bottom = H - (dots ? 34 : 8);
      const band = (bottom - roof) / n;
      thick = dots ? 18 : Math.min(38, band * 0.6);
      at = (i) => roof + band * i + (band - thick) / 2;
      place = (v) => left + ((v - axis.lo) / (axis.hi - axis.lo)) * (right - left);
      if (dots) {
        for (const v of axis.ticks) grid.push(`<g class="grid">${gridLine(f1(place(v)), f1(place(v)), roof, bottom, "var(--border)")}${label(place(v), H - 10, tickText(v) + percent, { size: 14, fill: "var(--muted)", anchor: "middle" })}</g>`);
      } else grid.push(`<line class="grid" x1="${f1(place(0))}" x2="${f1(place(0))}" y1="${roof}" y2="${bottom}" stroke="var(--muted)" stroke-width="1.5"/>`);
    }
    const zero = dots ? left : place(0);
    const valueAt = (v: number) => (vertical ? { x: 0, y: place(v) - (v < 0 ? -size - 4 : 10) } : { x: place(v) + (v < 0 ? -10 : dots ? 16 : 12), y: 0 });
    const order = rows.map((row, i) => ({ row, i })).sort((a, b) => (hasOurs ? Number(a.row.highlight) - Number(b.row.highlight) : 0)); // highlighted marks are drawn on top
    for (const { row, i } of order) {
      const own = row.cells[0].ok ? row.cells[0] : (row.cells.find((v) => v.ok) ?? { text: "", value: 0, ok: false, decimals: 0 });
      const mid = at(i) + thick / 2;
      const color = row.highlight || !hasOurs ? "var(--accent)" : QUIET;
      const spot = valueAt(own.value);
      const ink = { weight: row.highlight ? 700 : 500, fill: row.highlight ? "var(--text)" : "var(--muted)" };
      const tip = `<title>${esc(row.label)}: ${row.cells.map((v, f) => `${frames[f] ? `${frames[f]} ` : ""}${valueText(v)}`).join(", ")}</title>`;
      const name = labels[i].map((line, k) =>
        vertical
          ? label(mid, bottom + small * 1.35 + k * small * 1.15, line, { size: small, ...ink, anchor: "middle" })
          : label(left - 14, mid + size * 0.35 + (k - (labels[i].length - 1) / 2) * size * 1.1, line, { size, ...ink, anchor: "end" }),
      );
      parts.push(`<g id="l${i}">${name.join("")}</g>`);
      if (dots) {
        parts.push(`<line id="t${i}" x1="${left}" x2="${right}" y1="${f1(mid)}" y2="${f1(mid)}" stroke="var(--border)" stroke-dasharray="2 5"/>`);
        parts.push(`<circle id="b${i}" cx="${f1(place(own.value))}" cy="${f1(mid)}" r="${row.highlight ? 10 : 8}" fill="${color}" stroke="var(--frame)" stroke-width="2">${tip}</circle>`);
      } else parts.push(`<path id="b${i}" d="${barPath(vertical, at(i), thick, zero, place(own.value))}" fill="${color}">${tip}</path>`);
      parts.push(label(vertical ? mid : spot.x, vertical ? spot.y : mid + size * 0.35, valueText(own), { id: `v${i}`, size, weight: (row.highlight ? 700 : 500) + 100, anchor: vertical ? "middle" : place(own.value) < zero ? "end" : "start" }));
      (row.highlight && hasOurs ? ours : base).push(i);
    }
    /* Reference line and bracket for each frame. */
    gaps.forEach((gap, f) => {
      if (!gap) return;
      const a = place(gap.a);
      const b = place(gap.b);
      const oi = rows.indexOf(gap.best);
      const ob = rows.indexOf(gap.old);
      const tw = gapWidth(gap.text);
      const ruler = (x1: number, x2: number, y1: number, y2: number) => `<line id="r${f}" x1="${f1(x1)}" x2="${f1(x2)}" y1="${f1(y1)}" y2="${f1(y2)}" stroke="var(--text)" stroke-width="1.5" stroke-dasharray="5 5"/>`;
      if (vertical) {
        const x1 = at(oi) + thick;
        parts.push(`<g id="g${f}">${ruler(Math.min(at(ob) + thick / 2, x1), Math.min(W - 6, x1 + 12), a, a)}<g id="k${f}">${pill(at(oi) + thick / 2, b - size - 28, tw, gap.text, size)}</g></g>`);
        return;
      }
      const y0 = at(ob) + (dots ? thick / 2 : 0);
      const y1 = at(oi) + (dots ? thick / 2 : thick);
      const mid = f1(at(oi) + thick / 2);
      const span = dots ? `<line id="s${f}" x1="${f1(a)}" x2="${f1(b - 10 * Math.sign(b - a || 1))}" y1="${mid}" y2="${mid}" stroke="var(--accent)" stroke-width="5" stroke-linecap="round" opacity=".45"/>` : "";
      const end = valueAt(gap.b).x + widthOf(valueText(gap.best.cells[f]), size, 800) + 14 + tw / 2;
      parts.push(`<g id="g${f}">${ruler(a, a, Math.min(y0, y1), Math.max(y0, y1))}${span}<g id="k${f}">${pill(end, at(oi) + thick / 2, tw, gap.text, size)}</g></g>`);
    });
    if (named) frames.forEach((name, f) => parts.push(label(vertical ? left : 0, 24, name, { id: `n${f}`, size: 20, weight: 700 })));

    const notes = list(c.notes);
    const once = c.pace === "once" || !hasOurs;
    const all = (which: number[], key: string) => which.map((i) => `#${key}${i}`).join(",");
    const reported = (which: number[], f: number) => which.filter((i) => rows[i].cells[f].ok);
    const grow = dots ? "pop" : vertical ? "grow-up" : "grow-right";
    const rails = (which: number[]): SceneCue[] => (dots && which.length ? [{ target: all(which, "t"), effect: "fade", at: 120, stagger: 40 }] : []);
    const enter = (which: number[], f: number, from: number | string): SceneCue[] =>
      which.flatMap((i, k) => {
        const spot = place((rows[i].cells[0].ok ? rows[i].cells[0] : rows[i].cells[f]).value);
        const ride = dots ? {} : { ride: vertical ? [0, zero - spot] : [zero - spot, 0] };
        return [{ target: `#b${i}`, effect: grow, at: typeof from === "number" ? from + k * 85 : k ? "<85" : from }, { target: `#v${i}`, effect: "count", at: "<0", ...ride }];
      });
    const reveal = (f: number, from: number | string): SceneCue[] => {
      const gap = gaps[f];
      const win = reported(ours, f);
      const cues: SceneCue[] = gap ? [{ target: `#r${f}`, effect: "wipe", at: from, dur: 420 }] : [];
      cues.push({ target: all(ours, "l"), effect: "rise", at: gap ? "<60" : from }, ...rails(ours).map((cue) => ({ ...cue, at: "<0" })));
      if (win.length) cues.push(...enter(win, f, gap ? "<160" : "<80"));
      if (gap && dots) cues.push({ target: `#s${f}`, effect: "draw", at: "<160" });
      if (gap) cues.push({ target: `#k${f}`, effect: "pop", at: "+-260" }, { target: `#k${f}`, effect: "pulse", at: "+80", dur: 620 });
      return cues;
    };
    const opening: SceneCue[] = [{ target: ".grid", effect: "fade", at: 0, stagger: 30 }];
    if (named) opening.push({ target: "#n0", effect: "rise", at: 60 });
    opening.push({ target: all(base, "l"), effect: "rise", at: 100, stagger: 45 }, ...rails(base), ...enter(reported(base, 0), 0, 180));
    if (once && hasOurs) opening.push(...reveal(0, "+-250"));
    const beats: SceneBeat[] = [{ note: notes[0] || "", cues: opening }];
    if (!once) beats.push({ note: notes[1] || "", cues: reveal(0, 0) });
    /* The next frame: every mark travels to its new value on the same axis. */
    for (let f = 1; f < frames.length; f++) {
      const cues: SceneCue[] = [{ target: `#n${f - 1}`, effect: "out", at: 0 }, { target: `#n${f}`, effect: "rise", at: 160 }];
      if (gaps[f - 1]) cues.push({ target: `#g${f - 1}`, effect: "out", at: 0 });
      rows.forEach((row, i) => {
        const cell = row.cells[f];
        const start = row.cells.find((v) => v.ok);
        const delay = 200 + i * 45;
        if (!cell.ok) {
          if (!row.cells[f - 1].ok || !start) return;
          const from = valueAt(start.value);
          cues.push({ target: `#b${i}`, effect: "out", at: delay }, { target: `#v${i}`, to: { x: vertical ? 0 : zero + 12 - from.x, y: vertical ? zero - 10 - from.y : 0, text: "not reported", opacity: 0.6 }, at: delay });
          return;
        }
        if (!start || !row.cells.slice(0, f).some((v) => v.ok)) {
          cues.push(...enter([i], f, delay));
          return;
        }
        const from = valueAt(start.value);
        const to = valueAt(cell.value);
        if (!row.cells[f - 1].ok) cues.push({ target: `#b${i}`, effect: "fade", at: delay });
        cues.push({ target: `#b${i}`, to: dots ? { x: place(cell.value) - place(start.value) } : { d: barPath(vertical, at(i), thick, zero, place(cell.value)) }, at: delay, dur: 900 });
        cues.push({ target: `#v${i}`, to: { x: to.x - from.x, y: to.y - from.y, text: valueText(cell), opacity: 1 }, at: delay, dur: 900 });
      });
      if (gaps[f]) {
        cues.push({ target: `#r${f}`, effect: "wipe", at: 900, dur: 420 });
        if (dots) cues.push({ target: `#s${f}`, effect: "draw", at: "<160" });
        cues.push({ target: `#k${f}`, effect: "pop", at: "<220" }, { target: `#k${f}`, effect: "pulse", at: "+80", dur: 620 });
      }
      beats.push({ note: notes[once ? f : f + 1] || "", cues });
    }
    return { svg: `<svg xmlns="${SVG}" viewBox="0 0 ${W} ${H}">${grid.join("")}${parts.join("")}</svg>`, beats };
  }
  function compileSeries(c: ChartContent, W: number, H: number): SceneContent | null {
    const series: Line[] = (c.series ?? [])
      .filter((s) => s && Array.isArray(s.points))
      .map((s, i) => {
        const points = (s.points ?? []).map((p): [Num, Num, unknown] => [readNumber(p[0]), readNumber(p[1]), p[2]]);
        return { name: String(s.name || ""), highlight: Boolean(s.highlight), i, points: points.filter((p) => p[0].ok && p[1].ok) };
      })
      .filter((s) => s.points.length);
    if (!series.length) return null;
    const line = c.kind === "line";
    const hasOurs = series.some((s) => s.highlight) && series.some((s) => !s.highlight);
    const X = c.x ?? {};
    const Y = c.y ?? {};
    const scaleFor = (axis: ChartAxis, values: number[], count: number, from: number, to: number) => {
      const log = axis.scale === "log" && minOf(values) > 0;
      const f = log ? Math.log10 : (v: number) => v;
      const lo = axis.min ?? minOf(values);
      const hi = axis.max ?? maxOf(values);
      let ticks: number[] = [];
      let a: number;
      let b: number;
      if (log) {
        a = axis.min ? f(axis.min) : Math.floor(f(lo) + 1e-9);
        b = axis.max ? f(axis.max) : Math.ceil(f(hi) - 1e-9);
        const every = Math.max(1, Math.ceil((b - a) / 6));
        for (let e = Math.ceil(a); e <= b + 1e-9; e += every) ticks.push(Math.pow(10, e));
      } else {
        const nice = ticksFor(lo, hi, count);
        ticks = nice.ticks;
        a = axis.min ?? nice.lo;
        b = axis.max ?? nice.hi;
      }
      if (Array.isArray(axis.ticks)) ticks = axis.ticks.map(Number).filter(Number.isFinite);
      return { place: (v: number) => from + ((f(v) - a) / (b - a || 1)) * (to - from), ticks: ticks.filter((v) => f(v) >= a - 1e-9 && f(v) <= b + 1e-9) };
    };
    type Scale = ReturnType<typeof scaleFor>;
    const tick = (v: number, scale: Scale, unit?: string) => tickText(v, maxOf(scale.ticks.map(Math.abs))) + (String(unit || "").trim() === "%" ? "%" : "");
    const pinned = (s: Line) => line && s.points.some((p) => p[2]);
    const endRoom = line ? Math.min(W * 0.3, Math.max(18, ...series.map((s) => (pinned(s) ? 0 : widthOf(s.name, 17, s.highlight ? 700 : 500) + 18)))) : 12;
    const legend = !line && series.length > 1;
    const top = (Y.label ? 28 : 8) + (legend ? 28 : 0);
    const bottom = H - (X.label ? 58 : 32);
    const y = scaleFor(Y, series.flatMap((s) => s.points.map((p) => p[1].value)), 4, bottom, top + 12);
    const left = maxOf(y.ticks.map((v) => widthOf(tick(v, y, Y.unit), 14))) + 16;
    const right = W - endRoom - 6;
    const x = scaleFor(X, series.flatMap((s) => s.points.map((p) => p[0].value)), W < 800 ? 4 : 6, left + (line ? 0 : 10), right - (line ? 0 : 10));
    const at = (p: [Num, Num, unknown]) => [x.place(p[0].value), y.place(p[1].value)];
    const quiet = { size: 14, fill: "var(--muted)" };
    const parts: string[] = [];
    for (const v of y.ticks) parts.push(`<g class="grid">${gridLine(left, right, f1(y.place(v)), f1(y.place(v)), "var(--border)")}${label(left - 10, y.place(v) + 5, tick(v, y, Y.unit), { ...quiet, anchor: "end" })}</g>`);
    for (const v of x.ticks) parts.push(`<g class="grid">${label(x.place(v), bottom + 22, tick(v, x, X.unit), { ...quiet, anchor: "middle" })}</g>`);
    parts.push(`<line class="grid" x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}" stroke="var(--muted)" stroke-width="1.5"/>`);
    if (Y.label) parts.push(`<g class="axis">${label(0, 16, Y.label, { size: 15, weight: 600, fill: "var(--muted)" })}</g>`);
    if (X.label) parts.push(`<g class="axis">${label((left + right) / 2, H - 8, X.label, { size: 15, weight: 600, fill: "var(--muted)", anchor: "middle" })}</g>`);
    const color = (s: Line) => (hasOurs ? (s.highlight ? "var(--accent)" : "color-mix(in srgb,var(--muted) 55%,var(--frame))") : COLORS[s.i % COLORS.length]);
    const ink = (s: Line) => (s.highlight || !hasOurs ? "var(--text)" : "var(--muted)");
    /* End labels keep a line's height apart and stay beside their line. */
    const ends = series.filter((s) => !pinned(s)).map((s) => ({ s, y: at(s.points[s.points.length - 1])[1] })).sort((a, b) => a.y - b.y);
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 1; i < ends.length; i++) {
        const gap = ends[i].y - ends[i - 1].y;
        if (gap >= 20) continue;
        ends[i - 1].y -= (20 - gap) / 2;
        ends[i].y += (20 - gap) / 2;
      }
    }
    let legendX = 0;
    for (const s of [...series].sort((a, b) => Number(a.highlight) - Number(b.highlight))) {
      const pts = s.points.map(at);
      const weight = s.highlight ? 700 : 500;
      if (line) parts.push(`<path id="p${s.i}" d="M${pts.map((p) => p.map(f1).join(" ")).join("L")}" fill="none" stroke="${color(s)}" stroke-width="${s.highlight || !hasOurs ? 3.5 : 2.5}" stroke-linejoin="round" stroke-linecap="round"><title>${esc(s.name)}</title></path>`);
      if (!line || pts.length <= 12) {
        const mark = (p: number[], k: number) => `<circle id="m${s.i}-${k}" cx="${f1(p[0])}" cy="${f1(p[1])}" r="${line ? (s.highlight ? 5.5 : 4) : 6}" fill="${color(s)}" stroke="var(--frame)" stroke-width="2"><title>${esc([s.name, s.points[k][2]].filter(Boolean).join(" · "))}: ${esc(s.points[k][0].text)}, ${esc(s.points[k][1].text)}</title></circle>`;
        parts.push(`<g id="m${s.i}">${pts.map(mark).join("")}</g>`);
      }
      if (pinned(s)) {
        /* A labeled point names its line there, for lines that meet at the end. The text sits on the side the line leaves free. */
        const pins = s.points.map((p, k) => {
          if (!p[2]) return "";
          const climbs = pts[k + 1] && pts[k + 1][1] < pts[k][1];
          return label(pts[k][0] + (climbs ? -12 : 12), pts[k][1] - 8, String(p[2]), { size: 17, weight, anchor: climbs ? "end" : "start", fill: ink(s) });
        });
        parts.push(`<g id="e${s.i}">${pins.join("")}</g>`);
      } else if (line && s.name) parts.push(label(right + 12, (ends.find((e) => e.s === s)?.y ?? 0) + 6, s.name, { id: `e${s.i}`, size: 17, weight, fill: ink(s) }));
      if (legend) {
        parts.push(`<g id="e${s.i}"><circle cx="${legendX + 8}" cy="${top - 16}" r="6" fill="${color(s)}"/>${label(legendX + 22, top - 11, s.name, { size: 16, weight })}</g>`);
        legendX += widthOf(s.name, 16, 600) + 52;
      }
    }
    const base = series.filter((s) => !hasOurs || !s.highlight);
    const ours = series.filter((s) => hasOurs && s.highlight);
    const notes = list(c.notes);
    const span = (s: Line) => (line ? Math.max(900, Math.min(1500, s.points.length * 150)) : Math.min(700, s.points.length * 50));
    /* The share of the line drawn when it reaches each point: a marker lands as the line passes it. */
    const reach = (s: Line) => {
      const pts = s.points.map(at);
      if (!line) return pts.map((_, k) => k / Math.max(1, pts.length - 1));
      let sum = 0;
      const lengths = pts.map((p, k) => (sum += k ? Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0));
      return lengths.map((v) => v / (sum || 1));
    };
    const enter = (which: Line[], from: number): SceneCue[] =>
      which.flatMap((s, order) => {
        const start = from + order * 260;
        const ms = span(s);
        const cues: SceneCue[] = line ? [{ target: `#p${s.i}`, effect: "draw", at: start, dur: ms }] : [];
        if (!line || s.points.length <= 12) reach(s).forEach((share, k) => cues.push({ target: `#m${s.i}-${k}`, effect: "pop", at: line ? start + ms * curveDraw.when(share) - 60 * Number(k > 0) : start + ms * share, dur: 360 }));
        const named = !line ? start : pinned(s) ? start + ms * curveDraw.when(reach(s)[s.points.findIndex((p) => p[2])]) : start + ms * 0.7;
        if (pinned(s) || (s.name && (line || legend))) cues.push({ target: `#e${s.i}`, effect: "rise", at: named });
        return cues;
      });
    const beats: SceneBeat[] = [{ note: notes[0] || "", cues: [{ target: ".grid", effect: "fade", at: 0, stagger: 25 }, { target: ".axis", effect: "rise", at: 80 }, ...enter(base, 260), ...(c.pace === "once" ? enter(ours, 560 + base.length * 260) : [])] }];
    if (ours.length && c.pace !== "once") beats.push({ note: notes[1] || "", cues: enter(ours, 0) });
    return { svg: `<svg xmlns="${SVG}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`, beats };
  }

  /* Ids in the markup carry a placeholder: every copy on the page needs its own. */
  const nextId = () => `sc${++serial}-`;
  const markupFor = (scene: Scene, id: string) => scene.markup.split(SCENE_ID).join(id);
  return { isBlock, compile, apply, play, arrive, summary, sourceLine, nextId, markupFor, zoomPath, zoomFrames, zoomTime };
}
/* ── scene engine: end ── */

export { createScenes };
export type { EnterOptions, Scene, SceneBlock };
