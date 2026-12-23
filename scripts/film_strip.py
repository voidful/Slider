#!/usr/bin/env python3
"""Turn one moment of a deck's motion into a single picture, so an agent can look at what it animated.

    python3 scripts/film_strip.py deck.html --slide 5                 # the slide arriving
    python3 scripts/film_strip.py deck.html --slide 5 --step 2        # its second press
    python3 scripts/film_strip.py deck.html --slide 5 --all           # one row of frames per press
    python3 scripts/film_strip.py deck.html --slide 5 --step 2 --back # the same press undone

The deck is an HTML deck, or the built page of a React deck: its folder, or dist/index.html after `npm run build`.

Every frame is computed on a stepped clock, not captured live, so the same deck always gives the same strip.
Needs only a Chromium-family browser.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))

from browser_slide_audit import find_browser_executable  # noqa: E402

# Replaces the page's clock before the deck runs: timers of the motion engine only move when film() steps them.
CLOCK = """<script>
(function(){
  let now=0,id=0,queue=new Map();
  window.__shot=JSON.parse(decodeURIComponent(location.hash.slice(1)||'null'));
  history.replaceState(null,'',location.pathname+location.search);// the deck reads its slide number from the hash
  const later=window.setTimeout.bind(window),forget=window.clearTimeout.bind(window),timers=new Map();
  window.__film={rolling:false,wait:later,get now(){return now},get busy(){return [...timers.values()].filter(timer=>timer.ms<2500).length+queue.size},step(ms){
    now+=ms;
    for(const [key,timer] of [...timers])if(timer.at<=now&&timers.delete(key))timer.run();
    const due=[...queue.values()];queue=new Map();for(const run of due)run(now);
  }};
  window.setTimeout=(run,ms=0,...rest)=>{if(!__film.rolling||typeof run!=='function')return later(run,ms,...rest);const key=1e9+ ++id;timers.set(key,{ms,at:now+Math.max(0,Number(ms)||0),run:()=>run(...rest)});return key};
  window.clearTimeout=key=>{if(!timers.delete(key))forget(key)};
  performance.now=()=>now;
  window.requestAnimationFrame=run=>{queue.set(++id,run);return id};
  window.cancelAnimationFrame=key=>{queue.delete(key)};
})();
</script>"""

FILM = """<style>.controls,.hint,.toast,.slider-toast,.controls-bar,.control-dock,.motion-panel,.tweaks-panel,.floating-panel{display:none!important}
/* A React deck fills the frame. */
.app-shell{padding:0!important;--deck-scale:1!important}.deck-frame,.deck-container{border:0!important;border-radius:0!important}.deck-container{margin:0!important;transform:none!important}</style><script>
(function(){
  const shot=window.__shot;
  if(!shot)return;
  const rest=()=>new Promise(done=>__film.wait(done,0)),TICK=16;
  const ending=anim=>Number(anim.effect?.getComputedTiming().endTime);
  /* How to drive each kind of deck: how many presses a slide takes, put it somewhere without motion, press, and whether it still moves. */
  const html={
    steps:n=>getRevealOrder(slides[n]).length,
    anims:()=>[...document.getAnimations(),...motion.anims],
    active:()=>motionActive(),
    async rest(n,step){goTo(n,'jump',step);finishMotion()},
    press(){motion.lastNavAt=-1e9;if(shot.back)retreat();else if(!shot.slide&&!shot.step)render({from:null,dir:1,entrance:true});else advance()},
    ready(){document.getElementById('deck-wrapper').classList.add('simulated-fs');document.body.classList.add('fs-active');if(typeof scaleDeck==='function')scaleDeck()},
  };
  const key=name=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true}));
  const said=()=>(document.querySelector('.deck-live')||document.querySelector('.sr-only[role="status"]'))?.textContent||'';
  const react={
    steps:()=>Number(/(?:step|build) \\d+ of (\\d+)$/.exec(said())?.[1]||0),
    anims:()=>document.getAnimations(),
    active:()=>__film.busy>0||document.getAnimations().some(anim=>anim.playState!=='finished'&&Number.isFinite(ending(anim))),
    async rest(n,step){
      __film.rolling=true;location.hash='#/'+(n+1)+(step===undefined?'':'/'+step);await rest();await rest();
      for(let i=0;i<200&&(i<3||react.active());i++){__film.step(200);document.getAnimations().forEach(anim=>{if(Number.isFinite(ending(anim)))anim.finish()});await rest();await rest()}
      __film.step(1000);__film.rolling=false;
    },
    press(){if(shot.back)key('ArrowLeft');else if(shot.slide||shot.step)key('ArrowRight');else [...document.querySelectorAll('button')].find(button=>/replay/i.test(button.textContent)).click()},
    ready(){if(!shot.slide&&!shot.step&&!shot.back){key('m');key('t')}},// one of them opens the panel whose Replay button plays the first slide's entrance
  };
  const deck=typeof getRevealOrder==='function'?html:react;
  /* Animations are held still and placed by hand at the time they would have reached. */
  function place(born){
    for(const anim of new Set(deck.anims())){
      if(anim instanceof CSSTransition||anim instanceof CSSAnimation){if(Number.isFinite(ending(anim)))anim.finish();continue}
      if(!born.has(anim)){born.set(anim,__film.now);anim.pause()}
      const at=__film.now-born.get(anim);
      if(at>=ending(anim))anim.finish();else anim.currentTime=at;
    }
  }
  async function play(until){
    const born=new Map();let t=0;
    __film.rolling=true;deck.press();if(deck===react)await rest();
    place(born);
    await Promise.all([...document.querySelectorAll('#slide-root img,.motion-managed img')].map(img=>img.decode().catch(()=>{})));await rest();
    while(t<until&&deck.active()&&t<15000){__film.step(TICK);t+=TICK;place(born);await rest();await rest()}
    __film.rolling=false;
    return t;
  }
  async function start(){
    if(shot.back)await deck.rest(shot.slide,shot.step);
    else if(shot.step>0)await deck.rest(shot.slide,shot.step-1);
    else if(shot.slide>0)await deck.rest(shot.slide-1,shot.before);
    else await deck.rest(0,0);
    await rest();
  }
  async function film(){
    if(document.fonts)await document.fonts.ready;
    for(let i=0;i<200&&!document.querySelector('#slide-root .slide,.motion-managed');i++)await rest();
    await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})));
    for(const near of [Math.max(0,shot.slide-1),shot.slide]){await deck.rest(near);if(near<shot.slide)shot.before=deck.steps(near);await rest()}
    if(shot.count){document.documentElement.dataset.steps=deck.steps(shot.slide);document.documentElement.dataset.slides=deck===html?slides.length:Number(/of (\\d+):/.exec(said())?.[1]);return}
    deck.ready();
    const label=text=>{const tag=document.createElement('div');tag.textContent=text;tag.style.cssText='position:fixed;left:0;bottom:0;z-index:99999;padding:6px 14px;background:#111;color:#ffe14d;font:700 26px/1.2 ui-monospace,Menlo,monospace';document.body.appendChild(tag)};
    await start();
    const total=shot.every?0:await play(1e9);
    if(!shot.every)await start();
    const at=shot.every?shot.every*shot.frame:Math.round(total*shot.frame/Math.max(1,shot.frames-1));
    await play(at);
    label((shot.slide+1)+'.'+shot.step+(shot.back?' back':'')+'  '+at+' ms');
  }
  if(document.readyState==='complete')film();else window.addEventListener('load',()=>film(),{once:true});
})();
</script>"""


def strip_page(deck_name: str, shots: list[dict], columns: int, width: int, motion: str | None) -> tuple[str, int, int]:
    height = round(width * 675 / 1200)
    query = f"?motion={motion}" if motion else ""
    cells = "".join(
        f'<div class="f"><iframe src="{deck_name}{query}#{json.dumps(shot, separators=(",", ":")).replace(chr(34), "%22")}"></iframe></div>' for shot in shots
    )
    rows = -(-len(shots) // columns)
    page = (
        f"<!doctype html><meta charset=utf-8><style>*{{box-sizing:border-box}}html,body{{margin:0;background:#26282c}}body{{display:grid;grid-template-columns:repeat({columns},{width}px);gap:6px;padding:6px}}"
        f".f{{width:{width}px;height:{height}px;overflow:hidden;background:#fff}}iframe{{width:1200px;height:675px;border:0;transform:scale({width / 1200:.5f});transform-origin:0 0}}</style>{cells}"
    )
    return page, columns * (width + 6) + 6, rows * (height + 6) + 6


def film_strip(deck: Path, output: Path, slide: int, steps: int | None = None, step: int = 0, back: bool = False, frames: int = 0, every: int = 0, motion: str | None = None) -> None:
    """Film one press (`step`), or the arrival and the first `steps` presses, one row each."""
    browser = find_browser_executable()
    if not browser:
        raise SystemExit("No Chromium-family browser found.")
    html = deck.read_text(encoding="utf-8")
    if "function finishMotion()" not in html and '<div id="root">' not in html:
        raise SystemExit(f"{deck} is neither a Slider HTML deck nor the built page of a React deck.")
    html = re.sub(r"<head[^>]*>|(?=<body|<script)", lambda m: m.group(0) + CLOCK, html, count=1)
    html = html.replace("</body>", FILM + "</body>", 1) if "</body>" in html else html + FILM
    # Beside the deck, so figures it links by relative path still load.
    with tempfile.TemporaryDirectory(prefix=".slider-film-", dir=deck.resolve().parent) as folder:
        copy = deck.resolve().parent / f"{Path(folder).name}.html"
        try:
            copy.write_text(html, encoding="utf-8")
            flags = ["--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars", "--allow-file-access-from-files", f"--user-data-dir={folder}/profile"]
            probe = json.dumps({"slide": slide - 1, "count": True}, separators=(",", ":")).replace('"', "%22")
            dom = subprocess.run([browser, *flags, "--virtual-time-budget=5000", "--dump-dom", f"{copy.as_uri()}#{probe}"], capture_output=True, text=True, timeout=60, check=False).stdout
            found, total = re.search(r'<html[^>]*data-steps="(\d+)"', dom), re.search(r'<html[^>]*data-slides="(\d+)"', dom)
            if not found or not total:
                raise SystemExit("The deck did not load in the browser.")
            presses, count = int(found.group(1)), int(total.group(1))
            if slide > count:
                raise SystemExit(f"The deck has {count} slides; --slide {slide} does not exist.")
            if steps is None and step > presses:
                raise SystemExit(f"Slide {slide} has {presses} presses; --step {step} does not exist.")
            rows = [step] if steps is None else list(range(min(steps, presses) + 1))
            frames = frames or (12 if steps is None else 6)
            columns, width = (min(4, frames), 480) if steps is None else (frames, 320)
            shots = [{"slide": slide - 1, "step": row, "back": back, "frame": frame, "frames": frames, "every": every} for row in rows for frame in range(frames)]
            page, page_width, page_height = strip_page(f"../{copy.name}", shots, columns, width, motion)
            sheet, picture = Path(folder) / "strip.html", Path(folder) / "strip.png"
            sheet.write_text(page, encoding="utf-8")
            command = [browser, *flags, f"--window-size={page_width},{page_height}", "--virtual-time-budget=60000", f"--screenshot={picture}", sheet.as_uri()]
            result = subprocess.run(command, capture_output=True, text=True, timeout=180, check=False)
            if result.returncode or not picture.exists():
                raise SystemExit(f"The browser wrote no picture: {(result.stderr or '').strip().splitlines()[-1:]}")
            output.write_bytes(picture.read_bytes())
        finally:
            copy.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("deck", type=Path, help="An HTML deck, a React project that has been built, or its dist/index.html")
    parser.add_argument("--slide", type=int, required=True, help="Slide number, starting at 1")
    parser.add_argument("--step", type=int, default=0, help="Which press on that slide; 0 is the slide arriving (default)")
    parser.add_argument("--all", type=int, nargs="?", const=8, metavar="STEPS", help="One row for the arrival and one for each press, up to STEPS (default 8), six frames each")
    parser.add_argument("--back", action="store_true", help="Film the press being undone")
    parser.add_argument("--frames", type=int, help="Frames per press (default 12, or 6 with --all)")
    parser.add_argument("--every", type=int, default=0, metavar="MS", help="Fixed spacing in ms; by default the frames cover the whole motion")
    parser.add_argument("--motion", help="Preview another motion preset, as ?motion= does")
    parser.add_argument("--output", type=Path, default=Path("film-strip.png"))
    args = parser.parse_args()
    deck = args.deck
    if deck.is_dir():
        deck = next((page for page in (deck / "dist" / "index.html", deck / "index.html") if page.is_file() and "/src/" not in page.read_text(encoding="utf-8")), deck / "dist" / "index.html")
    if not deck.is_file():
        parser.error(f"{deck} was not found" + ("; run `npm run build` in the project first" if args.deck.is_dir() else ""))
    if args.slide < 1:
        parser.error("slides are numbered from 1")
    film_strip(deck, args.output, args.slide, args.all, args.step, args.back, args.frames or 0, args.every, args.motion)
    print(args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
