#!/usr/bin/env python3
"""Play every motion effect in Chromium and check that it ends on the static slide.

The engine promises three things: an effect plays, its last frame is the resting layout, and nothing it added stays
behind. This test plays each transition (both directions), each text, media, number, group, and emphasis effect, and
every scene beat, chart frame, and focus step forward and backward. Each one runs once to its natural end and once
interrupted. The result must match the same slide with motion off: same boxes, text, and paint, no leftover nodes,
no running animation. A last pass checks that reduced motion plays nothing.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import queue
import subprocess
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Callable

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))

from browser_slide_audit import find_browser_executable  # noqa: E402
from film_strip import film_strip  # noqa: E402
from render_slideshow_artifact import render_html  # noqa: E402

PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAKUlEQVR4nGP8//8/AzbAhFUUhwQLnMXIyAhh/P//H7tRDFRwFSNWowBtRQkJgwpjswAAAABJRU5ErkJggg=="
FIGURE = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><style>.b{fill:#dbeafe;stroke:#1e3a8a}</style>'
    '<rect class="b" x="20" y="100" width="160" height="90" rx="10" stroke-width="3"/><text x="100" y="150" text-anchor="middle" font-size="22">Input</text>'
    '<path d="M190 145 H 390" stroke="#334155" stroke-width="4" fill="none"/><g transform="translate(400 100)"><rect class="b" width="160" height="90"/>'
    '<text x="80" y="50" text-anchor="middle" font-size="22">Output</text></g></svg>'
)
SCENE = (
    '<svg viewBox="0 0 800 300"><rect id="a" x="20" y="90" width="150" height="100" rx="12" fill="var(--panel)" stroke="var(--accent)" stroke-width="3"/>'
    '<path id="edge" d="M180 140 C 300 60 420 220 560 140" fill="none" stroke="var(--muted)" stroke-width="4"/>'
    '<g id="b"><circle cx="630" cy="140" r="56" fill="var(--frame)" stroke="var(--muted)" stroke-width="3"/><text x="630" y="147" font-size="24" text-anchor="middle">B</text></g>'
    '<text id="n" x="95" y="150" font-size="28" text-anchor="middle">12.5</text><path id="shape" d="M300 240 L 380 240 L 380 280 L 300 280 Z" fill="var(--accent)"/>'
    '<rect id="bar" x="430" y="250" width="180" height="24" fill="var(--accent)"/><text id="hud" data-hud="1" x="20" y="28" font-size="20">fixed</text></svg>'
)


def deck() -> list[dict]:
    figure = "data:image/svg+xml;base64," + base64.b64encode(FIGURE.encode()).decode()
    beats = [
        {"note": "one", "cues": [{"target": "#a", "effect": "rise"}, {"target": "#hud", "effect": "fade"}, {"target": "#n", "effect": "count", "from": 0, "ride": [0, 20]}]},
        {"note": "two", "cues": [{"target": "#edge", "effect": "draw"}, {"target": "#b", "effect": "pop", "at": "+0"}, {"target": "#edge", "effect": "flow", "count": 2, "repeat": 1}]},
        {"cues": [{"target": "#shape", "effect": "wipe"}, {"target": "#bar", "effect": "grow-right"}, {"target": "#a", "to": {"x": 60, "y": -20, "scale": 1.1, "rotate": 8, "fill": "var(--accent)", "arc": 30}, "at": "+50"},
                  {"target": "#n", "to": {"text": "20.75"}}, {"target": "#shape", "to": {"d": "M300 220 L 420 240 L 380 290 L 290 280 Z"}}]},
        {"cues": [{"target": "#b", "effect": "spotlight"}, {"effect": "camera", "target": "#b", "pad": 40}, {"target": "#b", "effect": "pulse"}]},
        {"cues": [{"effect": "undim"}, {"effect": "camera"}, {"target": "#bar", "effect": "out"}, {"target": "#edge", "effect": "dim"}]},
    ]
    chart = lambda content, **more: {"type": "chart", "content": {"source": "test data", **content}, **more}
    heading = lambda text: {"type": "heading", "content": text}
    return [
        {"layout": "cover", "title": "A model that reads 混合語言 titles", "subtitle": "One subtitle line", "keyMessage": "Every effect must land on this text.", "morph": {"title": "t"}},
        {"layout": "split", "title": "The figure draws itself", "keyMessage": "One line of explanation for the figure.", "bullets": ["First point", "Second point with more words", "第三點是中文"],
         "visual": {"src": figure, "alt": "Input to output", "caption": "Two boxes"}, "morph": {"title": "t"},
         "revealOrder": ["bullets.2", {"focus": "visual", "region": [0, 0.2, 0.4, 0.5]}, {"focus": "bullets.0"}]},
        {"layout": "split", "title": "A bitmap figure", "keyMessage": "Pixels cannot be traced.", "bullets": ["One", "Two"], "visual": {"src": PNG, "alt": "Colors", "caption": "A bitmap"}},
        {"layout": "metrics", "title": "Numbers roll", "keyMessage": "Values keep their format.", "metrics": [{"label": "BLEU", "value": "28.4", "detail": "EN-DE"}, {"label": "Steps", "value": "+4,000", "detail": "warmup"}, {"label": "Share", "value": "69.4%", "detail": "weight"}]},
        {"title": "Table", "contentBlocks": [{"type": "label", "content": "Result"}, heading("The best row lights up last"), {"type": "table", "content": {"headers": ["Method", "Score"], "rows": [{"cells": ["Baseline", "24.6"]}, {"cells": ["Ours", "28.4"], "highlight": True}]}},
                                             {"type": "quote", "content": "A quoted claim", "attribution": "A reader"}, {"type": "callout", "content": "A key point to keep"}]},
        {"title": "Cards", "contentBlocks": [heading("Two sides and a pipeline"), {"type": "comparison", "content": {"left": "Ours keeps the text", "right": "The baseline drops it", "leftLabel": "Ours", "rightLabel": "Baseline"}},
                                             {"type": "timeline", "content": ["Read", "Plan", "Render"]}, {"type": "hero-text", "content": "28.4 BLEU"}, {"type": "equation", "content": "$$a=b$$", "explanation": "An equation"}]},
        {"title": "Scene", "contentBlocks": [heading("Every cue ends where it says"), {"type": "scene", "content": {"svg": SCENE, "alt": "Two shapes and a link", "caption": "A test scene", "beats": beats}}]},
        {"title": "Bars", "contentBlocks": [heading("Bars change between frames"), chart({"kind": "hbar", "unit": "BLEU", "delta": True, "frames": [
            {"name": "EN-DE", "data": [{"label": "Old", "value": 26.3}, {"label": "Ours", "value": 28.4, "highlight": True}]}, {"name": "EN-FR", "data": [{"label": "Old", "value": 41.16}, {"label": "Ours", "value": 41.8, "highlight": True}]}]})]},
        {"title": "Columns", "contentBlocks": [heading("Bars and dots"), chart({"kind": "bar", "data": [{"label": "Old", "value": 60}, {"label": "Ours", "value": 72, "highlight": True}]})]},
        {"title": "Dots", "contentBlocks": [heading("A dot plot"), chart({"kind": "dot", "data": [{"label": "Old", "value": 90.1}, {"label": "Ours", "value": 92.4, "highlight": True}]})]},
        {"title": "Lines", "contentBlocks": [heading("Lines grow from the left"), chart({"kind": "line", "x": {"label": "step"}, "y": {"label": "loss"}, "series": [
            {"name": "Old", "points": [[0, 4], [1, 3], [2, 2.6]]}, {"name": "Ours", "highlight": True, "points": [[0, 4], [1, 2.4, "faster"], [2, 1.9]]}]})]},
        {"title": "Scatter", "contentBlocks": [heading("Points land"), chart({"kind": "scatter", "x": {"label": "cost"}, "y": {"label": "score"}, "series": [{"name": "Old", "points": [[1, 2], [2, 3]]}, {"name": "Ours", "highlight": True, "points": [[1.5, 4]]}]})]},
        {"layout": "takeaway", "title": "The last frame is the slide", "keyMessage": "Motion ends where the layout is."},
    ]


PROBE = r"""
<script>
(function(){
  const CONFIG=__CONFIG__,report={ok:false,failures:[],cases:0};
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  const round=v=>Math.round(v*2)/2;
  /* The visible slide as rows: box, paint, and text of every element. */
  function picture(){
    const slide=root.querySelector('.slide'),box=slide.getBoundingClientRect();
    return[slide,...slide.querySelectorAll('*')].filter(el=>!el.closest('.focus-spot')&&!el.closest('defs,style,title,clipPath')).map(el=>{
      const r=el.getBoundingClientRect(),c=getComputedStyle(el),leaf=!el.children.length;
      return[el.tagName.toLowerCase()+(typeof el.className==='string'&&el.className?'.'+el.className.trim().split(/\s+/).sort().join('.'):el.id?'#'+el.id.replace(/^sc\d+-/,''):''),
        [r.left-box.left,r.top-box.top,r.width,r.height].map(round).join(','),c.opacity,c.transform,c.translate,c.scale,c.rotate,c.clipPath.replace(/sc\d+-/g,''),c.filter,c.maskImage,c.color,c.fill,c.stroke,c.strokeDasharray,c.visibility,el.getAttribute('d')||'',leaf?el.textContent:''].join('|');
    });
  }
  function leftovers(){
    const out=[...deckEl.querySelectorAll('.motion-layer>*')].map(el=>'layer '+el.className);
    for(const el of root.querySelectorAll('*'))for(const c of el.classList)if(c.startsWith('mo-'))out.push(c);
    if(motionActive())out.push('motion still registered');
    const running=document.getAnimations().filter(a=>!(a instanceof CSSTransition)&&!(a instanceof CSSAnimation)&&deckEl.contains(a.effect&&a.effect.target));
    if(running.length)out.push(running.length+' animations');
    return[...new Set(out)];
  }
  const still=new Map();
  const steps=i=>getRevealOrder(slides[i]).length;
  /* A focus step also fades the other elements with a CSS transition; that is part of the resting state. */
  const veil=()=>revealSteps(slides[state.currentSlide]).some(step=>step.kind==='focus')?sleep(520):sleep(0);
  /* The slide with motion off. */
  async function resting(i,k){
    const key=i+'.'+k;
    if(!still.has(key)){setDeckMotion('none');goTo(i,'jump',k);finishMotion();await veil();await frame();still.set(key,picture())}
    return still.get(key);
  }
  function check(name,i,k){
    const want=still.get(i+'.'+k),got=picture(),left=leftovers();
    if(state.currentSlide!==i||state.currentBuild!==k)report.failures.push(`${name}: landed on ${state.currentSlide+1}.${state.currentBuild}, expected ${i+1}.${k}`);
    if(left.length)report.failures.push(`${name}: left behind ${left.slice(0,4).join(', ')}`);
    if(want.length!==got.length)report.failures.push(`${name}: ${got.length} elements, expected ${want.length}`);
    else{const n=got.findIndex((row,j)=>row!==want[j]);if(n>=0){const a=want[n].split('|'),b=got[n].split('|'),d=a.findIndex((v,j)=>v!==b[j]);report.failures.push(`${name}: ${b[0]} ends at ${b[d].slice(0,60)}, expected ${a[d].slice(0,60)}`)}}
  }
  async function settle(natural){
    if(natural){for(let t=0;t<200&&motionActive();t++)await sleep(30)}
    else{await sleep(60);finishMotion()}
    await veil();await frame();await frame();
  }
  async function play(name,motionSpec,from,to,move,mustPlay=true){
    await resting(to[0],to[1]);
    for(const natural of [true,false]){
      setDeckMotion('none');goTo(from[0],'jump',from[1]);finishMotion();
      setDeckMotion({...motionSpec,speed:4});motion.lastNavAt=-1e9;// a quick second press would skip the transition
      move();
      const played=motionActive();
      await settle(natural);
      report.cases++;
      const label=`${name} (${natural?'played through':'interrupted'})`;
      if(mustPlay&&!played&&natural)report.failures.push(`${label}: nothing moved`);
      check(label,to[0],to[1]);
    }
  }
  const quiet={preset:'none'};
  const cases=[];
  for(const t of MOTION_TRANSITIONS)if(t!=='none'){
    cases.push([`transition ${t} forward`,{...quiet,transition:t,accent:t},[2,steps(2)],[3,0],()=>advance()]);
    cases.push([`transition ${t} back`,{...quiet,transition:t,accent:t},[3,0],[2,steps(2)],()=>retreat()]);
  }
  cases.push(['morph with a shared title',{...quiet,transition:'morph',accent:'morph'},[0,0],[1,0],()=>advance()]);
  const enter=(channel,effect,at)=>cases.push([`${channel} ${effect} on slide ${at+1}`,{...quiet,[channel]:effect},[0,0],[at,0],()=>goTo(at,'forward')]);
  for(const [channel,at] of [['title',1],['hero',12],['kicker',4],['text',1],['hero',5]])for(const effect of MOTION_CHANNELS[channel])if(effect!=='none')enter(channel,effect,at);
  for(const effect of MOTION_CHANNELS.media)if(effect!=='none')for(const at of [1,2,5,6,7,10])enter('media',effect,at);
  for(const effect of MOTION_CHANNELS.data)if(effect!=='none')enter('data',effect,3);
  for(const effect of MOTION_CHANNELS.group)if(effect!=='none')for(const at of [3,4,5])enter('group',effect,at);
  enter('emphasis','sweep',4);
  /* Every slide and every step of it, forward and backward, under each preset's own choices. */
  slides.forEach((slide,i)=>{
    for(const preset of Object.keys(MOTION_PRESETS))if(preset!=='none'&&(preset==='editorial'||!steps(i)))cases.push([`${preset} into slide ${i+1}`,{preset},[(i+slides.length-1)%slides.length,0],[i,0],()=>goTo(i,'forward')]);
    for(let k=1;k<=steps(i);k++){
      cases.push([`slide ${i+1} step ${k}`,{preset:'editorial'},[i,k-1],[i,k],()=>advance(),!['focus','clear'].includes(revealSteps(slide)[k-1].kind)]);
      cases.push([`slide ${i+1} step ${k} undone`,{preset:'editorial'},[i,k],[i,k-1],()=>retreat(),false]);
    }
  });
  async function run(){
    try{
      await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})));
      for(let i=0;i<slides.length;i++){goTo(i,'jump',0);finishMotion();await sleep(30)}
      if(CONFIG.reduced){
        if(!prefersReducedMotion())report.failures.push('the browser did not report reduced motion');
        setDeckMotion('editorial');
        for(let i=0;i<slides.length;i++){goTo(i,'forward');for(let k=0;k<=steps(i);k++){report.cases++;if(motionActive())report.failures.push(`reduced motion: slide ${i+1}.${k} still moves`);if(k<steps(i))advance()}}
      }
      else for(let n=CONFIG.shard;n<cases.length;n+=CONFIG.shards)await play(...cases[n]);
      report.ok=!report.failures.length;
    }catch(error){report.failures.push('test error: '+(error&&error.stack||error))}
    await fetch(CONFIG.reply,{method:'POST',body:JSON.stringify(report)});
  }
  if(document.readyState==='complete')run();else window.addEventListener('load',()=>run(),{once:true});
})();
</script>
"""


def browse(browser: str, serve: Callable[[str], tuple[bytes, str] | None], timeout_s: int, flags: tuple[str, ...] = ()) -> dict:
    """Open / in one real-time browser (animations need real frames) and wait for the page to post its report.

    serve(path) returns the body and content type of a request, or None for a 404."""
    inbox: queue.Queue[dict] = queue.Queue()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            body, kind = serve(self.path.split("?")[0]) or (b"", "text/plain")
            self.send_response(200 if body else 404)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self) -> None:
            report = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            self.send_response(204)
            self.end_headers()
            inbox.put(report)

        def log_message(self, *_args: object) -> None:
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(prefix="slider-motion-", ignore_cleanup_errors=True) as profile:
        base = ["--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--no-first-run", "--disable-background-networking", "--no-proxy-server",
                 "--remote-debugging-port=0", f"--user-data-dir={profile}", "--window-size=1280,760"]
        process = subprocess.Popen([browser, *base, *flags, f"http://127.0.0.1:{server.server_port}/"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            return inbox.get(timeout=timeout_s)
        except queue.Empty:
            return {"ok": False, "cases": 0, "failures": [f"no report after {timeout_s}s"]}
        finally:
            process.terminate()
            try:
                process.wait(10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
            server.shutdown()
            server.server_close()


def play(browser: str, page: str, config: dict, timeout_s: int) -> dict:
    """Run one share of the cases on the deck."""
    body = page.replace("</body>", PROBE.replace("__CONFIG__", json.dumps({**config, "reply": "/report"})) + "</body>", 1).encode()
    report = browse(browser, lambda path: (body, "text/html; charset=utf-8") if path == "/" else None, timeout_s, ("--force-prefers-reduced-motion",) if config.get("reduced") else ())
    if not report["cases"]:
        report["failures"] = [f"{failure} from {config}" for failure in report["failures"]]
    return report


def film_failures(page: str) -> list[str]:
    """film_strip.py must film a press of the scene slide, and say so when a press does not exist."""
    number = next(n for n, slide in enumerate(deck(), 1) if any(block.get("type") == "scene" for block in slide.get("contentBlocks") or []))
    with tempfile.TemporaryDirectory(prefix="slider-film-test-") as folder:
        source, picture = Path(folder) / "deck.html", Path(folder) / "strip.png"
        source.write_text(page, encoding="utf-8")
        try:
            film_strip(source, picture, number, step=1, frames=2)
        except SystemExit as error:
            return [f"film strip: {error}"]
        try:
            film_strip(source, picture, number, step=99)
        except SystemExit:
            return [] if picture.stat().st_size > 5000 else ["film strip: the picture is empty"]
        return ["film strip: a press that does not exist was filmed"]


def run_motion_test(shards: int | None = None) -> dict:
    browser = find_browser_executable()
    if not browser:
        return {"ok": True, "cases": 0, "failures": [], "warnings": ["No Chromium-family browser found; skipped the motion test"]}
    # Most of the time is spent waiting for animations, so more browsers than CPUs is fine.
    shards = shards or max(4, min(10, 2 * (os.cpu_count() or 4)))
    page = render_html(deck(), "paper-light", "general", "Motion test", {"preset": "editorial"})
    configs = [{"shard": n, "shards": shards} for n in range(shards)] + [{"reduced": True}]
    with ThreadPoolExecutor(max_workers=len(configs) + 1) as pool:
        film = pool.submit(film_failures, page)
        reports = list(pool.map(lambda config: play(browser, page, config, 240), configs))
    failures = [failure for report in reports for failure in report["failures"]] + film.result()
    return {"ok": not failures, "cases": sum(report["cases"] for report in reports), "failures": failures, "warnings": []}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--shards", type=int, help="Browsers to run at the same time (default: two per CPU, 4 to 10)")
    result = run_motion_test(parser.parse_args().shards)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
