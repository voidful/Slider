/* ── focus steps: start ── */
/* A focus step ({ focus, region, note } in revealOrder) keeps the layout and moves attention: a veil dims everything but the
   target, and a figure can zoom into region [x, y, w, h], given as fractions of the image. The veil and the zoom are laid
   out on the committed slide, so they run after fitting. Port of layoutFocus and playFocusMotion in the HTML deck. */
type FocusTarget = { target: string; region?: number[] };
type FocusCamera = { img: HTMLElement; matrix: DOMMatrix } | null;
type FocusKit = {
  animate: (el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) => Animation | null;
  zoomPath: (from: number[], to: number[]) => { length: number; at: (p: number) => number[] };
  zoomFrames: (path: { at: (p: number) => number[] }) => number[][];
  zoomTime: (length: number) => number;
};

function readRegion(region: unknown): number[] | undefined {
  const values = Array.isArray(region) ? region.map(Number) : [];
  return values.length === 4 && values.every(Number.isFinite) ? values : undefined;
}

function focusElements(stage: Element, target: string): HTMLElement[] {
  const key = CSS.escape(target);
  let found = Array.from(stage.querySelectorAll<HTMLElement>(`[data-build-target="${key}"],[data-bind="${key}"]`));
  if (!found.length) found = Array.from(stage.querySelectorAll<HTMLElement>("[data-bind]")).filter((el) => el.dataset.bind?.startsWith(`${target}.`)); // a table row: its cells
  return found.flatMap((el) => (getComputedStyle(el).display === "contents" ? (Array.from(el.children) as HTMLElement[]) : [el])).filter((el) => el.getClientRects().length);
}

/* The picture inside the image box: object-fit: contain can leave bands around it. */
function pictureBox(img: HTMLImageElement) {
  const { offsetWidth: w, offsetHeight: h, naturalWidth: nw, naturalHeight: nh } = img;
  const fit = nw && nh ? Math.min(w / nw, h / nh) : 0;
  return fit ? { x: (w - nw * fit) / 2, y: (h - nh * fit) / 2, w: nw * fit, h: nh * fit } : { x: 0, y: 0, w, h };
}

function clearFocus(stage: Element) {
  stage.querySelectorAll<HTMLElement>("img[data-focus-zoom]").forEach((img) => {
    img.style.transform = "";
    img.removeAttribute("data-focus-zoom");
  });
}

/* Draws the veil and the zoom for the step the slide shows now, or removes them. `live` fades the veil in. */
function layoutFocus(stage: HTMLElement, focus: FocusTarget | null, live = false) {
  clearFocus(stage);
  let spot = stage.querySelector<HTMLElement>(":scope > .focus-spot");
  const found = focus ? focusElements(stage, focus.target) : [];
  if (!focus || !found.length) {
    spot?.classList.remove("on");
    return;
  }
  const box = stage.getBoundingClientRect();
  const scale = box.width / (stage.offsetWidth || 1) || 1;
  const img = focus.region ? found[0].querySelector<HTMLImageElement>(".figure-media img") : null;
  if (img && focus.region && img.offsetWidth && img.parentElement) {
    const media = img.parentElement.getBoundingClientRect();
    const own = img.getBoundingClientRect();
    const [x, y, w, h] = focus.region.map((v) => Math.max(0, Math.min(1, v)));
    const picture = pictureBox(img);
    const mw = media.width / scale;
    const mh = media.height / scale;
    const zoom = Math.max(1, Math.min(4, mw / Math.max(1, w * picture.w), mh / Math.max(1, h * picture.h)));
    const tx = mw / 2 - (own.left - media.left) / scale - zoom * (picture.x + (x + w / 2) * picture.w);
    const ty = mh / 2 - (own.top - media.top) / scale - zoom * (picture.y + (y + h / 2) * picture.h);
    img.dataset.focusZoom = "1";
    img.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${zoom.toFixed(3)})`;
  }
  const rects = found.map((el) => el.getBoundingClientRect());
  const left = Math.max(4, (Math.min(...rects.map((r) => r.left)) - box.left) / scale - 10);
  const top = Math.max(4, (Math.min(...rects.map((r) => r.top)) - box.top) / scale - 10);
  const right = Math.min(stage.offsetWidth - 4, (Math.max(...rects.map((r) => r.right)) - box.left) / scale + 10);
  const bottom = Math.min(stage.offsetHeight - 4, (Math.max(...rects.map((r) => r.bottom)) - box.top) / scale + 10);
  const fresh = !spot;
  if (!spot) {
    spot = document.createElement("div");
    spot.className = "focus-spot";
    spot.setAttribute("aria-hidden", "true");
    stage.appendChild(spot);
  }
  Object.assign(spot.style, { left: `${left.toFixed(1)}px`, top: `${top.toFixed(1)}px`, width: `${(right - left).toFixed(1)}px`, height: `${(bottom - top).toFixed(1)}px` });
  if (fresh && live) void spot.offsetWidth; // commit the transparent veil first, so it fades in
  spot.classList.add("on");
}

/* Where the camera is now. Read it before the next step changes the page. */
function focusCamera(stage: Element | null | undefined): FocusCamera {
  const img = stage?.querySelector<HTMLElement>("img[data-focus-zoom]");
  return img ? { img, matrix: new DOMMatrix(getComputedStyle(img).transform) } : null;
}

/* The figure travels between focus regions, and back to the whole, along one camera path. A focused number answers with a pulse. */
function playFocus(stage: HTMLElement, from: FocusCamera, focus: FocusTarget | null, ctx: { S: (ms: number) => number }, kit: FocusKit) {
  for (const img of new Set([from?.img, stage.querySelector<HTMLElement>("img[data-focus-zoom]")])) {
    const media = img?.parentElement;
    if (!img?.isConnected || !img.offsetWidth || !media) continue;
    const mw = media.clientWidth;
    const mh = media.clientHeight;
    const inside = img.offsetParent === media;
    const left = img.offsetLeft - (inside ? 0 : media.offsetLeft);
    const top = img.offsetTop - (inside ? 0 : media.offsetTop);
    const view = (m: DOMMatrix) => [(mw / 2 - left - m.e) / m.a, (mh / 2 - top - m.f) / m.a, mw / m.a];
    const path = kit.zoomPath(view(from?.img === img ? from.matrix : new DOMMatrix()), view(new DOMMatrix(img.style.transform || "none")));
    if (!(path.length > 0.001)) continue;
    const frames = kit.zoomFrames(path).map(([cx, cy, w]) => ({ transformOrigin: "0 0", transform: `translate(${(mw / 2 - left - (mw / w) * cx).toFixed(2)}px,${(mh / 2 - top - (mw / w) * cy).toFixed(2)}px) scale(${(mw / w).toFixed(4)})` }));
    kit.animate(img, frames, { duration: ctx.S(kit.zoomTime(path.length)), easing: "linear" });
  }
  if (!focus) return;
  for (const el of focusElements(stage, focus.target)) {
    el.querySelectorAll(".metric-value,.hero-number,.slide-hero-number").forEach((value) => kit.animate(value, [1, 1.12, 1].map((v) => ({ transformOrigin: "0% 60%", scale: String(v) })), { duration: ctx.S(620), delay: ctx.S(160), easing: "ease-in-out", fill: "none" }));
  }
}
/* ── focus steps: end ── */

export { clearFocus, focusCamera, layoutFocus, playFocus, readRegion };
export type { FocusCamera, FocusTarget };
