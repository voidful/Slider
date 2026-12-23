/* The browser half of simulate_users.py: it does what each person does and reports, for every need, what went wrong. */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const [jobFile, resultFile] = process.argv.slice(2);
const { jobs, root, katex, workers, playwright, shots } = JSON.parse(readFileSync(jobFile, "utf8"));
const { chromium } = require(playwright);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".svg": "image/svg+xml" };
const LOCALES = { en: "en-US", "zh-Hant": "zh-TW", "zh-Hans": "zh-CN" };// what each person's browser asks for; it also picks the language of the controls
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const server = createServer((request, response) => {
  const file = join(root, normalize(decodeURIComponent(request.url.split("?")[0])));
  const found = file.startsWith(root) && existsSync(file) && extname(file);
  response.writeHead(found ? 200 : 404, { "content-type": TYPES[extname(file)] ?? "text/plain" });
  response.end(found ? readFileSync(file) : "");
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

/* ── What a reader sees on the slide now. Runs in the page. ── */
function inspectSlide([expected, page]) {
  const root = page === undefined ? document.querySelector("#slide-root .slide") ?? document.querySelector(".motion-managed") : document.querySelectorAll("#print-root .slide, .print-page .motion-managed")[page];
  if (!root) return ["there is no slide on screen"];
  const problems = [];
  const stage = root.closest(".deck, .print-page, .deck-frame, .deck-container") ?? root;
  const box = stage.getBoundingClientRect(), scale = box.width / (stage.offsetWidth || 1200);
  const plain = (text) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
  const copy = root.cloneNode(true);
  copy.querySelectorAll(".katex-mathml, script, style, .motion-layer").forEach((el) => el.remove());
  const seen = plain(copy.textContent);
  for (const text of expected) if (!seen.includes(plain(text))) problems.push(`missing text "${text}"`);
  copy.querySelectorAll(".katex").forEach((el) => el.remove());
  const raw = copy.textContent;
  if (/\\(?:frac|sum|mathcal|mathrm|sqrt|alpha|beta|theta|left|log|to|underbrace|lVert)\b|\$\$/.test(raw)) problems.push(`raw LaTeX "${raw.match(/.{0,20}(?:\\[a-z]+|\$\$).{0,20}/i)?.[0]}"`);
  for (const el of copy.querySelectorAll(".equation-block")) if (/[\w)]\^[\w{(]/.test(el.textContent)) problems.push(`raw script in the equation "${el.textContent.trim().slice(0, 28)}"`);
  if (/\*\*|`/.test(raw)) problems.push(`Markdown markers "${raw.match(/.{0,16}(?:\*\*|`).{0,16}/)?.[0]}"`);
  if (/\[object |undefined|\bNaN\b/.test(raw)) problems.push(`broken value "${raw.match(/.{0,20}(?:\[object |undefined|NaN).{0,20}/)?.[0]}"`);
  if (root.closest("[data-overflow], [data-overflow-fail]")) problems.push("the slide does not fit even at tight density");
  if (root.querySelector(".katex-error")) problems.push("KaTeX reports an error");
  for (const img of root.querySelectorAll("img")) {
    const r = img.getBoundingClientRect();
    if (!img.naturalWidth) problems.push(`broken image "${img.alt}"`);
    else if (r.width / scale < 60 || r.height / scale < 40) problems.push(`image is only ${Math.round(r.width / scale)}×${Math.round(r.height / scale)}`);
    if (!img.alt) problems.push("an image has no description");
  }

  /* Text: inside the stage, inside its clipping boxes, large enough, legible against its background, and not on other text. */
  const parse = (color) => {
    const n = color.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
    if (color.startsWith("color(srgb")) return [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1];
    return [n[0], n[1], n[2], n[3] ?? 1];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const behind = (el) => {
    const layers = [];
    let grounds = [[255, 255, 255, 1]];
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node), color = parse(style.backgroundColor);
      const stops = (style.backgroundImage.match(/rgba?\([^)]+\)/g) ?? []).map(parse).filter((stop) => stop[3] === 1);
      if (stops.length) { grounds = stops; break; }
      if (color[3] > 0) layers.push(color);
      if (color[3] === 1) break;
    }
    layers.reverse();
    return grounds.map((ground) => layers.reduce((under, top) => over(top, under), ground)); // every color of a gradient can be under the text
  };
  const light = ([r, g, b]) => [r, g, b].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const pieces = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement, text = node.nodeValue.trim();
    if (!text || el.closest(".katex-mathml, script, style, .sr-only, [aria-hidden='true']:not(.katex-html)")) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") continue;
    const math = el.closest(".katex");
    let shown = 1;
    for (let up = el; up && up !== stage; up = up.parentElement) shown *= Number(getComputedStyle(up).opacity);
    const range = document.createRange();
    range.selectNodeContents(node);
    // Korean words are separated by spaces, so a line never ends inside one.
    if (/[\uac00-\ud7af]/.test(text) && !el.closest("svg")) {
      for (const word of node.nodeValue.matchAll(/[\uac00-\ud7af]{2,}/g)) {
        const part = document.createRange();
        part.setStart(node, word.index);
        part.setEnd(node, word.index + word[0].length);
        const tops = [...part.getClientRects()].map((r) => r.top);
        if (Math.max(...tops) - Math.min(...tops) > 6 * scale) problems.push(`"${word[0]}" is broken across two lines`);
      }
    }
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const line = Math.min(r.height, (parseFloat(style.lineHeight) || Infinity) * scale), top = r.top + (r.height - line) / 2;
      pieces.push({ el, math, text, shown, style, left: r.left, right: r.right, top, bottom: top + line });
    }
  }
  const name = (piece) => `"${piece.text.slice(0, 28)}"`;
  const limit = 2 * scale;
  for (const piece of pieces) {
    if (piece.shown < 0.35) { problems.push(`${name(piece)} is nearly invisible (opacity ${piece.shown.toFixed(2)})`); continue; }
    if (piece.left < box.left - limit || piece.right > box.right + limit || piece.top < box.top - limit || piece.bottom > box.bottom + limit) problems.push(`${name(piece)} leaves the slide`);
    const svg = piece.el.closest("svg");
    if (!piece.math && !svg) {
      for (let up = piece.el; up && up !== stage; up = up.parentElement) {
        if (getComputedStyle(up).overflow === "visible" || getComputedStyle(up).display === "inline") continue;
        const r = up.getBoundingClientRect();
        if (piece.left < r.left - limit || piece.right > r.right + limit || piece.top < r.top - limit * 2 || piece.bottom > r.bottom + limit * 2) { problems.push(`${name(piece)} is cut off by .${String(up.className).split(" ")[0]}`); break; }
      }
    }
    const matrix = svg ? svg.querySelector("text")?.getScreenCTM?.() : null;
    const size = parseFloat(piece.style.fontSize) * (matrix ? Math.hypot(matrix.a, matrix.b) / scale : 1);
    if (size < 10.5 && !piece.math) problems.push(`${name(piece)} is ${size.toFixed(1)} px`);
    if (!piece.math && !svg) {
      const ratio = Math.min(...behind(piece.el).map((under) => { const a = light(over(parse(piece.style.color), under)), b = light(under); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); })), large = size >= 24 || (size >= 18.6 && Number(piece.style.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5) - 0.05) problems.push(`${name(piece)} has contrast ${ratio.toFixed(2)}`);
    }
  }
  /* A filled box keeps some air between itself and the title above it. */
  const heading = pieces.filter((piece) => piece.el.closest(".title, .slide-title"));
  for (const el of heading.length ? root.querySelectorAll("div, table, blockquote, figure") : []) {
    const r = el.getBoundingClientRect(), last = Math.max(...heading.map((piece) => piece.bottom));
    if (parse(getComputedStyle(el).backgroundColor)[3] > 0 && r.top > last - 4 * scale && r.top < last + 5 * scale && r.left < heading[0].right && r.right > heading[0].left) problems.push(`the title touches .${String(el.className).split(" ")[0]}`);
  }
  const solid = pieces.filter((piece) => piece.shown > 0.35);
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j];
      if (a.math && a.math === b.math) continue;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 3 * scale && h > 4 * scale && !a.el.contains(b.el) && !b.el.contains(a.el)) problems.push(`${name(a)} overlaps ${name(b)}`);
    }
  }
  return [...new Set(problems)].slice(0, 6);
}

/* Where the deck is. The React decks count "3 / 12 · 1/4" in their toolbar, in every interface language. */
function readPlace() {
  if (document.querySelector("#slide-root")) return { slide: state.currentSlide + 1, step: state.currentBuild, count: slides.length };
  const words = document.querySelector(".slide-counter, .control-counter")?.textContent ?? "";
  const [, slide, count, step] = words.match(/^\s*(\d+) *\/ *(\d+)(?: *· *(\d+) *\/ *\d+)?\s*$/) ?? [];
  return { slide: Number(slide), count: Number(count), step: Number(step ?? 0) };
}

async function visit(browser, job) {
  const spent = {}, problems = {}, fail = (need, text) => ((problems[need] ??= []).push(text));
  const { target, viewport: [width, height] } = job;
  const options = { viewport: { width, height }, deviceScaleFactor: job.scale, hasTouch: job.touch, isMobile: job.touch, locale: LOCALES[job.language] ?? job.language, reducedMotion: job.reduced ? "reduce" : "no-preference", colorScheme: job.darkSystem ? "dark" : "light", acceptDownloads: true };
  const context = await browser.newContext(options);
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    const file = !job.offline && route.request().url().match(/katex@[\d.]+\/dist\/(.+)$/)?.[1];
    return file && existsSync(join(katex, file)) ? route.fulfill({ body: readFileSync(join(katex, file)), contentType: TYPES[extname(file)] ?? "text/plain", headers: { "access-control-allow-origin": "*" } }) : route.abort();
  });
  const noise = [];
  const listen = (page) => {
    page.on("pageerror", (error) => noise.push(`error: ${error.message.slice(0, 160)}`));
    page.on("console", (message) => { if (message.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(message.text())) noise.push(`console: ${message.text().slice(0, 160)}`); if (/does not fit even at tight density/.test(message.text())) noise.push(message.text().slice(0, 160)); });
  };
  const page = await context.newPage();
  listen(page);
  page.setDefaultTimeout(6000);
  const at = (query = "", hash = "") => (job.needs.includes("disk") ? pathToFileURL(join(root, job.page)).href : `${origin}/${job.page}`) + (query ? `?${query}` : "") + hash;
  const place = () => page.evaluate(readPlace);
  const stage = target === "html" ? ".deck" : target === "project" ? ".deck-frame" : ".deck-container";
  const slideReady = target === "html" ? "#slide-root .slide" : ".motion-managed";
  const open = async (query, hash) => { await page.goto("about:blank"); await page.goto(at(query, hash)); await page.waitForSelector(slideReady, { state: "attached" }); await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); };
  const total = job.steps.reduce((sum, steps) => sum + steps, 0) + job.steps.length - 1;
  /* The place after a number of presses from the start. */
  const after = (presses) => { let slide = 0, step = 0; for (let i = 0; i < presses; i++) { if (step < job.steps[slide]) step++; else if (slide < job.steps.length - 1) { slide++; step = 0; } } return { slide: slide + 1, step }; };
  const press = async (forward = true) => {
    if (job.input === "swipe") {
      const y = height / 2, [from, to] = forward ? [width * 0.75, width * 0.25] : [width * 0.25, width * 0.75], now = Date.now() / 1000;
      const touch = await (page.touchClient ??= context.newCDPSession(page));
      // A finger takes a tenth of a second for this, however busy the machine is.
      for (const [type, x, after] of [["touchStart", from, 0], ["touchMove", (from + to) / 2, 0.05], ["touchMove", to, 0.09], ["touchEnd", null, 0.1]]) await touch.send("Input.dispatchTouchEvent", { type, touchPoints: x === null ? [] : [{ x, y }], timestamp: now + after });
    } else if (job.input === "wheel" && target !== "single") {
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, forward ? 40 : -40);
      await wait(170);
    } else await page.keyboard.press({ clicker: ["PageUp", "PageDown"], space: ["Shift+Space", "Space"] }[job.input]?.[Number(forward)] ?? (forward ? "ArrowRight" : "ArrowLeft"));
  };
  const same = (a, b) => a.slide === b.slide && a.step === b.step;
  const settled = async (wanted, need, what) => {
    let now;
    for (let i = 0; i < 30; i++) { now = await place(); if (same(now, wanted)) return true; await wait(40); }
    fail(need, `${what}: expected slide ${wanted.slide} step ${wanted.step}, got slide ${now.slide} step ${now.step}`);
    return false;
  };

  const needs = {
    async open() {
      await open("motion=none");
      const now = await place();
      if (now.count !== job.steps.length) fail("open", `${now.count} slides instead of ${job.steps.length}`);
      const lang = await page.evaluate(() => (document.querySelector(".app-shell[lang]") ?? document.documentElement).lang);
      if (lang !== job.language) fail("open", `the deck says its language is "${lang}", not "${job.language}"`);
      // The controls speak the reader's Chinese, and English to everyone else.
      const words = await page.evaluate(() => (document.getElementById("next") ?? document.querySelectorAll(".control-dock button, .controls-bar button")[1]).getAttribute("aria-label"));
      const expected = { "zh-Hant": /^下一(?:張投影片|步)$/, "zh-Hans": /^下一(?:张幻灯片|步)$/ }[job.language] ?? /^Next /;
      if (!expected.test(words)) fail("open", `the Next button says "${words}" to a reader of ${job.language}`);
    },
    async read() {
      for (let i = 0; i < job.steps.length; i++) {
        await page.evaluate((hash) => { location.hash = hash; }, `#/${i + 1}`);
        await page.waitForFunction(([fn, n]) => new Function(`return (${fn})()`)().slide === n, [readPlace.toString(), i + 1]).catch(() => fail("read", `a link to slide ${i + 1} does not open it`));
        await page.waitForFunction(() => [...document.querySelectorAll("#slide-root img, .motion-managed img")].every((img) => img.complete)).catch(() => {});
        if (i < 2) { await page.evaluate(() => document.fonts.ready); await wait(60); }
        for (const text of await page.evaluate(inspectSlide, [job.expected[i]])) fail("read", `slide ${i + 1}: ${text}`);
        if (shots && (job.steps.length < 20 || i < 12)) await page.locator(stage).first().screenshot({ path: join(shots, `${String(job.id).padStart(3, "0")}-${String(i + 1).padStart(2, "0")}.png`), scale: "css" });
      }
    },
    async walk() {
      await open("motion=none");
      const presses = job.input === "swipe" || job.input === "wheel" ? Math.min(total, 9) : Math.min(total, 45);
      for (let i = 0; i < presses; i++) await press();
      if (!(await settled(after(presses), "walk", `${presses} presses forward`))) return;
      const back = Math.min(3, presses);
      for (let i = 0; i < back; i++) await press(false);
      await settled(after(presses - back), "walk", `then ${back} back`);
    },
    async fast() {
      await open();
      const presses = Math.min(9, total);
      await Promise.all(Array.from({ length: presses }, () => page.keyboard.press("PageDown")));
      await settled(after(presses), "fast", `${presses} presses at once with motion on`);
    },
    async jump() {
      await open("motion=none");
      for (const slide of [Math.min(12, job.steps.length), 3, job.steps.length]) {
        for (const digit of String(slide)) await page.keyboard.press(digit);
        await wait(1000);
        const now = await place();
        if (now.slide !== slide) fail("jump", `typing ${slide} opened slide ${now.slide}`);
      }
    },
    async link() {
      const slide = Math.min(3, job.steps.length);
      await open("motion=none", `#/${slide}`);
      await settled({ slide, step: job.steps[slide - 1] }, "link", `opening a link to slide ${slide}`);
    },
    async reload() {
      await open("motion=none");
      for (let i = 0; i < 4; i++) await press();
      await settled(after(4), "reload", "4 presses");
      await page.reload();
      await page.waitForSelector(slideReady, { state: "attached" });
      await settled(after(4), "reload", "after a reload");
    },
    async notes() {
      await open("motion=none");
      await press();
      await page.keyboard.press("n");
      await page.waitForFunction((note) => [...document.querySelectorAll(".notes-drawer.show, .notes-panel, .floating-panel")].some((el) => el.offsetHeight > 40 && el.textContent.includes(note)), job.note).catch(() => fail("notes", "N does not show the note"));
      await press();
      await settled(after(2), "notes", "pressing on with the notes open");
      const covered = await page.evaluate((selector) => { const panel = [...document.querySelectorAll(".notes-panel")].find((el) => el.offsetHeight), deck = document.querySelector(selector); if (!panel) return 0; const a = panel.getBoundingClientRect(), b = deck.getBoundingClientRect(); return Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); }, stage);
      if (target === "single" && covered > 4) fail("notes", `the notes cover ${Math.round(covered)} px of the slide`);
    },
    async presenter() {
      await open("motion=none");
      if (target === "single") await page.keyboard.press("n");
      const [popup] = await Promise.all([page.waitForEvent("popup"), target === "single" ? page.locator(".notes-button").first().click() : page.keyboard.press("p")]).catch(() => [null]);
      if (!popup) return fail("presenter", "no presenter window opened");
      listen(popup);
      await popup.waitForFunction((note) => document.body?.innerText.includes(note), job.note).catch(() => fail("presenter", "the presenter window does not show the note"));
      if (!/\d+:\d\d/.test(await popup.evaluate(() => document.body.innerText))) fail("presenter", "the presenter window shows no clock");
      for (let i = 0; i < 3; i++) { await popup.keyboard.press("ArrowRight"); await wait(60); }
      await settled(after(3), "presenter", "3 presses in the presenter window");
      if (shots) await popup.screenshot({ path: join(shots, `${String(job.id).padStart(3, "0")}-presenter.png`) });
      await popup.close();
    },
    async blank() {
      await open("motion=none");
      const black = () => page.evaluate(([x, y]) => { let el = document.elementFromPoint(x, y); for (; el; el = el.parentElement) { const color = getComputedStyle(el).backgroundColor; if (!/^rgba\(.*, 0\)$/.test(color)) return color; } return ""; }, [width / 2, height / 2]);
      await page.keyboard.press("b");
      await wait(300);
      if (!/^rgb\(([0-9]), ([0-9]), ([0-9])\)$/.test(await black())) fail("blank", `B shows ${await black()}, not black`);
      await page.keyboard.press("PageDown");
      await wait(300);
      if (/^rgb\(([0-9]), ([0-9]), ([0-9])\)$/.test(await black())) fail("blank", "the next press leaves the screen black");
      await settled(after(1), "blank", "the press after a black screen");
    },
    async overview() {
      await open("motion=none");
      if (target === "single") return; // the single file has no overview; numbers and links jump instead
      await page.keyboard.press("o");
      await wait(400);
      const third = target === "html" ? page.locator("#gallery-grid > *").nth(2) : page.locator(".overview-panel button, .overview-grid button").filter({ hasText: /./ }).nth(2);
      await third.click().catch(() => fail("overview", "the third slide in the overview cannot be clicked"));
      await wait(300);
      const now = await place();
      if (now.slide !== 3) fail("overview", `the third thumbnail opened slide ${now.slide}`);
    },
    async speed() {
      await open("motion=none");
      const times = [];
      for (let i = 0; i < 12; i++) times.push(await page.evaluate(([fn]) => new Promise((done) => { const read = new Function(`return (${fn})()`), from = JSON.stringify(read()), start = performance.now(); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); const look = () => (JSON.stringify(read()) !== from || performance.now() - start > 2000 ? done(performance.now() - start) : requestAnimationFrame(look)); look(); }), [readPlace.toString()]));
      const slow = times.sort((a, b) => a - b)[6]; // the median: a busy machine delays some presses, a slow deck all of them
      if (slow > 250) fail("speed", `a press takes ${Math.round(slow)} ms in a deck of ${job.steps.length} slides`);
    },
    async motion() {
      await open();
      await wait(1200);
      let moved = 0;
      const presses = Math.min(total, 14);
      for (let i = 0; i < presses; i++) {
        await press();
        await wait(90);
        moved += Number(await page.evaluate(() => document.getAnimations().some((a) => a.playState === "running")));
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity), null, { timeout: 9000 }).catch(() => fail("motion", `press ${i + 1} never comes to rest`));
        await wait(60);
      }
      await settled(after(presses), "motion", `${presses} presses with motion on`);
      if (moved < presses * 0.6) fail("motion", `only ${moved} of ${presses} presses moved anything`);
      const now = after(presses);
      if (now.step === job.steps[now.slide - 1]) for (const text of await page.evaluate(inspectSlide, [job.expected[now.slide - 1]])) fail("motion", `slide ${now.slide} after its motion: ${text}`);
    },
    async still() {
      await open();
      await wait(300);
      for (let i = 0; i < Math.min(total, 8); i++) {
        await press();
        await wait(50);
        const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getComputedTiming().activeDuration > 20 && a.effect.target?.closest("#slide-root, .motion-managed, .motion-layer")).length);
        if (running) fail("still", `press ${i + 1} plays ${running} animations though the system asks for less motion`);
      }
      const now = await place();
      if (now.step === job.steps[now.slide - 1]) for (const text of await page.evaluate(inspectSlide, [job.expected[now.slide - 1]])) fail("still", `slide ${now.slide}: ${text}`);
    },
    async pointer() {
      await open("motion=none");
      const bar = target === "html" ? "#controls-bar" : target === "project" ? ".control-dock" : ".controls-bar";
      const becomes = (visible) => page.waitForFunction(([selector, want]) => { const opacity = Number(getComputedStyle(document.querySelector(selector)).opacity); return want ? opacity > 0.9 : opacity < 0.05; }, [bar, visible], { timeout: 4500 }).then(() => true, () => false);
      await page.mouse.move(width / 2, height / 3);
      if (!(await becomes(true))) fail("pointer", "moving the pointer does not show the toolbar");
      await page.keyboard.press("ArrowRight");
      if (!(await becomes(false))) fail("pointer", "the toolbar stays over the slide while the pointer rests");
      await page.mouse.move(width / 2 + 40, height / 3);
      if (!(await becomes(true))) fail("pointer", "the toolbar does not come back");
    },
    async fits() {
      await open("motion=none");
      const look = await page.evaluate((selector) => { const r = document.querySelector(selector).getBoundingClientRect(), d = document.scrollingElement; return { left: r.left, top: r.top, right: innerWidth - r.right, bottom: innerHeight - r.bottom, fill: Math.max(r.width / innerWidth, r.height / innerHeight), wide: d.scrollWidth - innerWidth }; }, stage);
      if (Math.min(look.left, look.top, look.right, look.bottom) < -1) fail("fits", `the slide leaves the window (${[look.left, look.top, look.right, look.bottom].map(Math.round)})`);
      if (look.fill < 0.8) fail("fits", `the slide fills only ${Math.round(look.fill * 100)}% of the window`);
      if (Math.abs(look.left - look.right) > 6) fail("fits", `the slide is off center by ${Math.round(Math.abs(look.left - look.right) / 2)} px`);
      if (look.wide > 1) fail("fits", `the page scrolls sideways by ${look.wide} px`);
    },
    async names() {
      await open("motion=none");
      const unnamed = await page.evaluate(() => [...document.querySelectorAll("button, a[href], input, select, textarea")].filter((el) => el.offsetParent && !(el.getAttribute("aria-label") || el.textContent.trim() || el.title || el.labels?.length || el.getAttribute("aria-labelledby"))).map((el) => el.outerHTML.slice(0, 80)));
      for (const html of unnamed.slice(0, 3)) fail("names", `a control has no name: ${html}`);
      const heading = await page.evaluate(() => Boolean(document.querySelector("#slide-root h1, #slide-root h2, .motion-managed h1, .motion-managed h2")));
      if (!heading) fail("names", "the slide has no heading");
    },
    async announce() {
      await open("motion=none");
      await press();
      await wait(200);
      const said = await page.evaluate(() => [...document.querySelectorAll('[aria-live="polite"], [role="status"]')].map((el) => el.textContent).join(" "));
      const now = await place();
      if (!said.includes(String(now.slide)) || !said.includes(job.titles[now.slide - 1].slice(0, 10))) fail("announce", `a screen reader hears "${said.trim().slice(0, 80)}" on slide ${now.slide}`);
      const drawings = await page.evaluate(() => [...document.querySelectorAll('.scene-stage svg, .scene-stage')].filter((el) => el.offsetParent !== null || el.tagName === "svg").every((el) => el.closest("[aria-label], [role='img']") || el.querySelector("title")));
      if (!drawings) fail("announce", "a drawing has no description");
    },
    async handout() {
      if (target !== "html") return; // the text handout is part of the HTML deck
      await page.goto("about:blank");
      await page.goto(at("handout"));
      const text = await page.locator("main.handout").innerText();
      const missing = job.titles.filter((title) => title && !text.includes(title.replace(/\s*\$.*$/, "").slice(0, 20)));
      if (missing.length) fail("handout", `the text handout misses "${missing[0]}"`);
    },
    async tab() {
      await open("motion=none");
      let reached = false;
      for (let i = 0; i < 40 && !reached; i++) { await page.keyboard.press("Tab"); reached = await page.evaluate(() => document.activeElement === (document.getElementById("next") ?? document.querySelectorAll(".control-dock button, .controls-bar button")[1])); }
      if (!reached) return fail("tab", "Tab never reaches the Next button");
      const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none"; });
      if (!ring) fail("tab", "the focused button has no visible ring");
      await page.keyboard.press("Enter");
      await settled(after(1), "tab", "Enter on the Next button");
      await page.keyboard.press("Space");
      await settled(after(2), "tab", "Space on the Next button");
    },
    async font() {
      const session = await context.newCDPSession(page);
      await session.send("Page.setFontSizes", { fontSizes: { standard: 24, fixed: 20 } });
      await open("motion=none");
      for (const slide of [2, Math.max(2, job.steps.length - 1)]) {
        await page.evaluate((hash) => { location.hash = hash; }, `#/${slide}`);
        await wait(150);
        for (const text of await page.evaluate(inspectSlide, [job.expected[slide - 1]])) fail("font", `slide ${slide} with a large browser font: ${text}`);
      }
    },
    async disk() {
      await open("motion=none");
      const now = await place();
      if (now.count !== job.steps.length) fail("disk", "the deck does not open with a double click");
    },
    async print() {
      await open("motion=none");
      if (job.steps.length < 20) { // the pages as they are laid out for the printer
        await page.emulateMedia({ media: "print" });
        await page.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); });
        await wait(150);
        for (let i = 0; i < job.steps.length; i++) for (const text of await page.evaluate(inspectSlide, [job.expected[i], i])) fail("print", `page ${i + 1}: ${text}`);
        await page.evaluate(() => { window.dispatchEvent(new Event("afterprint")); });
        await page.emulateMedia({ media: null });
      }
      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
      writeFileSync(join(root, `${job.id}.pdf`), pdf); // simulate_users.py reads the pages
      await wait(100);
      const now = await place();
      if (now.slide !== 1) fail("print", "printing moved the deck");
      if (await page.evaluate(() => Boolean(document.querySelector("#print-root, .print-deck")))) fail("print", "the printed pages stay in the deck");
    },
    async edit() {
      await open("motion=none&edit=full");
      const title = page.locator("#edit-slide-root [data-bind='title']").first();
      await title.click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type("Reworded title 42");
      await page.keyboard.press("Tab");
      await wait(200);
      const [download] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => exportHTML())]).catch(() => [null]);
      if (!download) return fail("edit", "Download HTML saves nothing");
      const file = join(root, `${job.id}-edited.html`);
      await download.saveAs(file);
      const second = await context.newPage();
      await second.goto(`${origin}/${job.id}-edited.html?motion=none`);
      await second.waitForSelector("#slide-root .slide");
      const text = await second.locator("#slide-root").innerText();
      if (!text.includes("Reworded title 42")) fail("edit", "the downloaded deck does not have the new title");
      await second.close();
    },
    async "audience-copy"() {
      await open("motion=none");
      const [download] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => exportAudienceCopy())]).catch(() => [null]);
      if (!download) return fail("audience-copy", "no audience copy is saved");
      const file = join(root, `${job.id}-audience.html`);
      await download.saveAs(file);
      const second = await context.newPage();
      await second.goto(`${origin}/${job.id}-audience.html?motion=none`);
      await second.waitForSelector("#slide-root .slide");
      const left = await second.evaluate(() => slides.filter((slide) => slide.speakerNote || JSON.stringify(slide.revealOrder ?? "").includes('"note"')).length);
      if (left) fail("audience-copy", `${left} slides keep their speaker notes`);
      if ((await second.evaluate(readPlace)).count !== job.steps.length) fail("audience-copy", "slides are missing from the copy");
      await second.close();
    },
    async comment() {
      await open("motion=none");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press(target === "html" ? "e" : "c");
      await wait(200);
      const title = target === "html" ? page.locator("#slide-root [data-bind='title']").first() : page.locator(".motion-managed [data-review-target='title']").first();
      await title.click({ position: { x: 12, y: 12 } });
      await page.locator(target === "html" ? "#request-composer textarea" : ".review-panel textarea").fill("Say what the number is compared with");
      await (target === "html" ? page.locator("#request-composer [data-add]") : page.locator(".review-panel .panel-primary-button")).click();
      const list = await page.locator(target === "html" ? "#request-panel" : ".review-panel .review-list").innerText();
      if (!list.includes("Say what the number is compared with")) fail("comment", "the comment is not listed");
      if (target === "html" && !/title/i.test(await page.evaluate(() => requestPrompt()))) fail("comment", "the request does not name the title");
      await page.reload();
      await page.waitForSelector(slideReady, { state: "attached" });
      await page.keyboard.press(target === "html" ? "e" : "c");
      await wait(300);
      if (!(await page.locator("body").innerText()).includes("Say what the number is compared with")) fail("comment", "the comment is gone after a reload");
    },
    async router() {
      await open("motion=none", "#/settings/profile");
      for (let i = 0; i < 2; i++) await press();
      await settled(after(2), "router", "2 presses on a page with its own hash");
      const hash = await page.evaluate(() => location.hash);
      if (hash !== "#/settings/profile") fail("router", `the component changed the page's address to ${hash}`);
    },
  };

  for (const need of job.needs) {
    noise.length = 0;
    const start = performance.now();
    try {
      await needs[need]();
    } catch (error) {
      fail(need, `stopped: ${String(error.message).split("\n")[0].slice(0, 200)}`);
    }
    for (const text of [...new Set(noise)].slice(0, 3)) fail(need, text);
    spent[need] = Math.round(performance.now() - start);
  }
  await context.close();
  return { id: job.id, problems, spent };
}

if (shots) mkdirSync(shots, { recursive: true });
// One browser paints all its pages on one thread, so every two people get their own.
const browsers = await Promise.all(Array.from({ length: Math.ceil(workers / 2) }, () => chromium.launch({ args: ["--force-color-profile=srgb"] })));
const queue = [...jobs], results = [];
await Promise.all(Array.from({ length: workers }, async (_, worker) => {
  const counter = await browsers[worker % browsers.length].newPage();
  for (let job = queue.shift(); job; job = queue.shift()) {
    const start = performance.now();
    // The number of presses on each slide comes from the HTML engine, so the React decks are held to it as well.
    await counter.goto(`${origin}/${job.reference}?motion=none`);
    job.steps = await counter.evaluate(() => slides.map((slide) => getRevealOrder(slide).length));
    const result = await visit(browsers[worker % browsers.length], job).catch((error) => ({ id: job.id, problems: { open: [`stopped: ${error.message.slice(0, 200)}`] } }));
    results.push({ ...result, seconds: Math.round((performance.now() - start) / 100) / 10 });
  }
}));
await Promise.all(browsers.map((browser) => browser.close()));
server.close();
writeFileSync(resultFile, JSON.stringify(results));
