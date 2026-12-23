#!/usr/bin/env python3
"""Check that both React targets draw and play scenes and charts as the HTML deck does.

The React engine is a port: src/lib/scene.ts in the React project, copied word for word into the single-file component.
Three checks keep the three engines from drifting apart:

1. The copy in App.tsx is identical to scene.ts (--sync writes it).
2. scene.ts runs inside the HTML deck, next to the original. Every block must compile to the same drawing, beats, and
   states, and every beat must start the same animations and end on the same picture.
3. --build renders a test deck with both React targets, type-checks and builds them with npm, then presses through every
   step in Chromium, forward and back. Each step must end on the same picture as the deck with motion off.
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))

from browser_slide_audit import find_browser_executable  # noqa: E402
from render_slideshow_artifact import render_html, render_react, render_react_project  # noqa: E402
from test_motion import SCENE, browse, deck  # noqa: E402

ASSETS = SCRIPTS_DIR.parent / "assets"
PROJECT = ASSETS / "react-project-starter"
ENGINE = PROJECT / "src" / "lib" / "scene.ts"
SINGLE_FILE = ASSETS / "react-slideshow-starter" / "App.tsx"
REGION = re.compile(r"/\* ── scene engine: start ── \*/.*?/\* ── scene engine: end ── \*/", re.S)


def region(path: Path) -> str:
    match = REGION.search(path.read_text(encoding="utf-8"))
    if not match:
        raise SystemExit(f"{path} has lost its scene engine markers")
    return match.group(0)


def sync() -> bool:
    """Copy the engine into the single-file component. Returns whether that changed anything."""
    engine, text = region(ENGINE), SINGLE_FILE.read_text(encoding="utf-8")
    updated = REGION.sub(lambda _: engine, text, count=1)
    if updated != text:
        SINGLE_FILE.write_text(updated, encoding="utf-8")
    return updated != text


def blocks() -> list[dict]:
    """The motion test's scene and charts, plus what they leave out."""
    own = [block for slide in deck() for block in slide.get("contentBlocks") or [] if block["type"] in ("scene", "chart")]
    row = lambda label, value, **more: {"label": label, "value": value, **more}
    chart = lambda **content: {"type": "chart", "content": content}
    styled = '<svg viewBox="0 0 400 200"><style>.k{fill:#dbeafe;stroke:#1e3a8a}</style><defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>' \
             '<g id="row" transform="translate(20 20)"><rect id="k1" class="k" width="80" height="50" fill="url(#g)"/><rect class="k" x="120" width="80" height="50"/></g><text id="t" x="30" y="150">Old</text></svg>'
    return own + [
        {"type": "scene", "content": {"svg": SCENE, "source": "Figure 1"}},
        {"type": "scene", "content": {"svg": styled, "beats": ["#row", ["#t"], {"cues": [{"target": ".k", "effect": "grow-up", "stagger": 120, "ease": "spring"}, {"target": "#t", "to": {"over": "#k1", "text": "New"}, "at": "<80"}]},
                                                               {"cues": [{"effect": "camera", "region": [0, 0, 200, 100]}, {"target": "#t", "effect": "dim"}]}]}},
        {"type": "scene", "content": {"svg": "<svg><rect/></svg>", "beats": ["rect"]}},
        chart(kind="hbar", unit="%", pace="once", lowerIsBetter=True, delta="half", data=[row("一個很長的中文標籤用來測試斷行的行為", "12.50"), row("Ours", "6.25", highlight=True), row("Missing", None)]),
        chart(kind="bar", data=[row("Loss", -3), row("Gain with a long label", 4), row("Even", 0)]),
        chart(kind="dot", min=50, max=100, frames=[{"name": "A", "data": [row("Old", 60), row("New", 88, highlight=True)]}, {"name": "B", "data": [row("Old", 71), row("Late", 75), row("New", 90, highlight=True)]}]),
        chart(kind="line", pace="once", x={"scale": "log", "label": "tokens"}, y={"label": "loss", "unit": "%"}, series=[{"name": "s1", "points": [[10, 3], [100, 2], [1000, 1.5]]}, {"name": "s2", "points": [[10, 3.2], [100, 2.1], [1000, 1.52]]}]),
        chart(kind="line", series=[{"name": "dense", "points": [[k, k * k] for k in range(20)]}, {"name": "ours", "highlight": True, "points": [[0, 0], [19, 100000]]}]),
        chart(kind="pie", data=[row("x", 1)]),
    ]


COMPARE = r"""
<script>
(function(){
  const report={ok:false,failures:[],cases:0},frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  let font='';
  const kit={animate:motionAnimate,job:motionJob,endJob:endMotionJob,after:afterMotion,parseSvg,svgBox,drawVector,vectorEnter,graphemes:motionGraphemes,font:()=>font,ease:MOTION_EASE,number:MOTION_NUMBER,cjk:MOTION_CJK,skip:SVG_SKIP,shapes:SVG_SHAPES};
  const first=(a,b,path='')=>{
    if(Object.is(a,b))return'';
    if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const key of new Set([...Object.keys(a),...Object.keys(b)])){const d=first(a[key],b[key],path+'.'+key);if(d)return d}return''}
    const s=JSON.stringify(a)??'undefined',t=JSON.stringify(b)??'undefined';let n=0;while(n<s.length&&s[n]===t[n])n++;
    return`${path.slice(1)||'value'}: ${t.slice(Math.max(0,n-20),n+60)}, the HTML deck has ${s.slice(Math.max(0,n-20),n+60)}`;
  };
  /* The port writes 0, null, or [] where the deck leaves a cue field out. */
  const unset=(key,value)=>key==='dur'?!value:key==='stagger'?value===null:(key==='dark'||key==='units')&&!value.length;
  const plain=v=>v===undefined?null:JSON.parse(JSON.stringify(v,(key,value)=>unset(key,value)?undefined:value));
  /* What a beat sets in motion: every animation with its element, keyframes, and timing. */
  function moves(stage){
    const all=[...stage.querySelectorAll('*')];
    return document.getAnimations().filter(a=>stage.contains(a.effect.target)&&!(a instanceof CSSTransition)).map(a=>{
      const {duration,delay,easing,iterations,fill}=a.effect.getTiming(),el=a.effect.target;
      return JSON.stringify([all.indexOf(el),el.localName,duration,delay,easing,iterations,fill,a.effect.getKeyframes()]);
    }).sort();
  }
  const look=stage=>[...stage.querySelectorAll('svg *')].map(el=>[el.localName,el.getAttribute('style')||'',el.getAttribute('d')||'',el.children.length?'':el.textContent].join('|'));
  async function run(){
    try{
      font=getComputedStyle(document.body).fontFamily;
      const scenes=createScenes(kit),ctx=motionContext({speed:1});
      const host=document.createElement('div');host.className='scene-frame';host.style.cssText='position:fixed;left:0;top:0;width:900px;height:500px;z-index:99';document.body.appendChild(host);
      for(const [n,block] of __BLOCKS__.entries())for(const narrow of [false,true]){
        const name=`${block.type} ${n+1}${block.content.kind?' ('+block.content.kind+')':''}${narrow?' narrow':''}`;
        const copy=JSON.parse(JSON.stringify({...block,...(narrow?{placement:'right'}:{})})),want=compileScene(copy),got=scenes.compile(JSON.parse(JSON.stringify(copy)),narrow);
        report.cases++;
        const parts=scene=>scene&&{markup:scene.markup,view:scene.view,beats:scene.beats,states:scene.states,units:scene.units};
        const wrong=first(plain(parts(want)),plain(parts(got)));
        if(wrong){report.failures.push(`${name} compiles differently. ${wrong}`);continue}
        const words=[sourceLine(copy.content),block.type==='chart'?chartSummary(copy.content):''].join('|'),said=[scenes.sourceLine(copy.content),block.type==='chart'?scenes.summary(copy.content):''].join('|');
        if(words!==said)report.failures.push(`${name} reads "${said}", expected "${words}"`);
        if(!want||narrow)continue;
        const stage=html=>{host.innerHTML='<div class="scene-stage" style="height:100%">'+html+'</div>';return host.firstElementChild};
        for(let beat=0;beat<Math.max(1,want.beats.length);beat++){
          const results=[];
          for(const port of [false,true]){
            finishMotion();
            const el=stage(want.markup.split('__scene__').join('t-'));
            if(port)scenes.apply(el,got,beat);else applySceneState(el,want,beat);
            const still=look(el);
            if(!want.beats.length){if(port)scenes.arrive(host,0,ctx);else drawVector(el.querySelector('svg'),0,ctx)}
            else if(port)scenes.play(el,beat,ctx);else playSceneBeat(el,want,beat,0,ctx);
            await frame();
            const moving=moves(el).filter(row=>want.beats.length||!row.includes('"div"'));
            finishMotion();await frame();
            const rest=look(el);
            if(port&&JSON.stringify(rest)!==JSON.stringify(still))report.failures.push(`${name} beat ${beat+1} does not end on its resting state`);
            results.push({still,moving,rest});
          }
          report.cases++;
          if(want.beats[beat]?.cues.length&&!results[1].moving.length)report.failures.push(`${name} beat ${beat+1}: nothing moved`);
          const d=first(results[0],results[1]);
          if(d)report.failures.push(`${name} beat ${beat+1} plays differently. ${d}`);
        }
      }
      report.ok=!report.failures.length;
    }catch(error){report.failures.push('test error: '+(error&&error.stack||error))}
    await fetch('/report',{method:'POST',body:JSON.stringify(report)});
  }
  if(document.readyState==='complete')run();else window.addEventListener('load',()=>run(),{once:true});
})();
</script>
"""


def compare_engines(browser: str) -> dict:
    """Run scene.ts inside the HTML deck and compare it with the engine it was ported from."""
    source = "import{stripTypeScriptTypes}from'node:module';let s='';for await(const c of process.stdin)s+=c;process.stdout.write(stripTypeScriptTypes(s))"
    node = shutil.which("node")
    strip = subprocess.run([node, "--no-warnings", "--input-type=module", "-e", source], input=region(ENGINE), capture_output=True, text=True, encoding="utf-8") if node else None
    if strip is None or strip.returncode:
        return {"cases": 0, "failures": [], "warnings": ["Node 22.13 or newer is missing; skipped the comparison of the React and HTML scene engines"]}
    page = render_html([{"layout": "cover", "title": "Scene engines"}], "paper-light", "general", "Scene engines", {"preset": "none"})
    data = json.dumps(blocks(), ensure_ascii=False).replace("</", "<\\/")
    # Inside a function: the port reuses names that the deck already has.
    port = "<script>const createScenes=(()=>{" + strip.stdout + "\nreturn createScenes})();</script>"
    body = page.replace("</body>", port + COMPARE.replace("__BLOCKS__", data) + "</body>", 1).encode()
    return browse(browser, lambda path: (body, "text/html; charset=utf-8") if path == "/" else None, 120)


def react_deck() -> list[dict]:
    """Slides that use scenes in every React composition: alone, beside copy, metrics, or a table, in pairs, and revealed."""
    by_title = {slide["title"]: slide for slide in deck()}
    scene = by_title["Scene"]["contentBlocks"][1]
    bars, columns, dots, lines = (by_title[name]["contentBlocks"][1] for name in ("Bars", "Columns", "Dots", "Lines"))
    base = {"purpose": "test", "speakerNote": "A note."}
    table = {"headers": ["Method", "Score"], "rows": [["Baseline", "24.6"], ["Ours", "28.4"]]}
    slides = [
        {"layout": "cover", "title": "Scenes in React", "keyMessage": "A cover before the first scene.", "mood": "cinematic"},
        {"layout": "bullets", "title": "A scene alone", "contentBlocks": [{"type": "label", "content": "Label"}, {"type": "heading", "content": "The heading block wins"}, scene]},
        {"layout": "split", "title": "A scene beside copy", "keyMessage": "Copy and beats take turns.", "bullets": ["First", "Second", "第三點"], "mood": "navy", "contentBlocks": [scene],
         "revealOrder": ["bullets.0", {"beat": "contentBlocks.0", "note": "Say this now."}, "bullets.1", {"beat": "contentBlocks.0"}, {"focus": "visual"}, "bullets.2"]},
        {"layout": "metrics", "title": "A chart beside numbers", "keyMessage": "Numbers first.", "metrics": [{"label": "BLEU", "value": "28.4", "detail": "EN-DE"}, {"label": "Steps", "value": "+4,000", "detail": "warmup"}], "mood": "celebration",
         "contentBlocks": [bars], "revealOrder": ["metrics.0", "contentBlocks.0"]},
        {"layout": "table-focus", "title": "A chart beside a table", "keyMessage": "Rows and marks agree.", "table": table, "tableHeaders": table["headers"], "tableRows": [{"cells": row} for row in table["rows"]], "contentBlocks": [dots]},
        {"layout": "bullets", "title": "Two charts", "contentBlocks": [columns, lines], "revealOrder": [{"beat": "contentBlocks.1"}]},
        {"layout": "bullets", "title": "No scene here", "keyMessage": "An ordinary slide still works.", "bullets": ["One", "Two"], "revealOrder": ["bullets.0", "bullets.1"]},
    ]
    return [{**base, "id": n, **slide} for n, slide in enumerate(slides, 1)]


PRESS = r"""<!doctype html><meta charset="utf-8"><style>body{margin:0}iframe{width:1240px;height:740px;border:0;display:block}</style>
<iframe id="still" src="deck.html?motion=none"></iframe><iframe id="live" src="deck.html"></iframe>
<script>
(async()=>{
  const report={ok:false,failures:[],cases:0},sleep=ms=>new Promise(r=>setTimeout(r,ms)),round=v=>Math.round(v*2)/2;
  const still=document.getElementById('still'),live=document.getElementById('live');
  const stage=f=>f.contentDocument.querySelector('.motion-managed');
  const counter=f=>(f.contentDocument.querySelector('.slide-counter,.control-counter')?.textContent||'').trim();
  const press=(f,key)=>f.contentDocument.body.dispatchEvent(new f.contentWindow.KeyboardEvent('keydown',{key,bubbles:true}));
  const running=f=>f.contentDocument.getAnimations().filter(a=>a.constructor.name==='Animation'&&a.playState!=='finished'&&a.effect?.target?.closest('.motion-managed,.motion-layer')).length;
  function picture(f){
    const root=stage(f),box=root.getBoundingClientRect(),css=f.contentWindow.getComputedStyle.bind(f.contentWindow);
    return[root,...root.querySelectorAll('*')].filter(el=>!el.closest('defs,style,title,clipPath')).map(el=>{
      const r=el.getBoundingClientRect(),c=css(el);
      return[el.tagName.toLowerCase()+(el.id?'#'+el.id.replace(/^sc\d+-/,''):typeof el.className==='string'?'.'+el.className:''),[r.left-box.left,r.top-box.top,r.width,r.height].map(round).join(','),
        c.opacity,c.transform,c.translate,c.scale,c.rotate,c.clipPath.replace(/sc\d+-/g,''),c.color,c.fill,c.stroke,c.strokeDasharray,c.visibility,el.getAttribute('d')||'',el.children.length?'':el.textContent].join('|');
    });
  }
  function difference(){
    const a=picture(still),b=picture(live);
    if(counter(still)!==counter(live))return`is at ${counter(live)}, expected ${counter(still)}`;
    if(a.length!==b.length)return`has ${b.length} elements, expected ${a.length}`;
    const n=a.findIndex((row,i)=>row!==b[i]);
    if(n<0){const left=live.contentDocument.querySelectorAll('.motion-layer>*').length;return left?`left ${left} nodes in the motion layers`:''}
    const x=a[n].split('|'),y=b[n].split('|'),d=x.findIndex((v,i)=>v!==y[i]);
    return`${y[0]} shows ${y[d].slice(0,70)}, expected ${x[d].slice(0,70)}`;
  }
  async function settled(limit){let d='';for(let t=0;t<limit;t+=40){d=running(live)?'still moves':difference();if(!d)return'';await sleep(40)}return d||difference()}
  try{
    await Promise.all([still,live].map(f=>new Promise(r=>f.contentDocument?.readyState==='complete'&&f.contentWindow.location.href!=='about:blank'?r():f.addEventListener('load',r,{once:true}))));
    for(let t=0;t<100&&!(stage(still)&&stage(live));t++)await sleep(50);
    const at=()=>counter(still).replace(/\s+/g,' ');
    const first=await settled(6000);if(first)report.failures.push(`opening slide ${first}`);
    /* Forward, each step played to its end. */
    let last='',scenes=0;
    for(let n=0;n<80&&at()!==last;n++){
      const was=picture(still).join();last=at();press(still,'ArrowRight');press(live,'ArrowRight');await sleep(30);
      if(at()===last)break;
      if(picture(still).join()===was)report.failures.push(`${at()}: the press changed nothing`);
      const beat=stage(live).querySelector('.scene-stage'),moved=running(live);if(beat)scenes++;
      if(!moved)report.failures.push(`${at()}: nothing moved`);
      const d=await settled(6000);report.cases++;if(d)report.failures.push(`${at()} ${d}`);
    }
    if(scenes<12)report.failures.push(`only ${scenes} steps showed a scene`);
    const end=at();
    /* Back: a step inside a slide shows at once, without motion. */
    last='';
    for(let n=0;n<80&&at()!==last;n++){
      last=at();const slide=last.split('/')[0];press(still,'ArrowLeft');press(live,'ArrowLeft');await sleep(30);
      if(at()===last)break;
      const inside=at().split('/')[0]===slide,d=inside?difference():await settled(6000);
      report.cases++;if(d)report.failures.push(`back to ${at()} ${d}`);
    }
    /* Forward again with every step cut short by the next one. */
    last='';
    for(let n=0;n<80&&at()!==last;n++){last=at();press(still,'ArrowRight');press(live,'ArrowRight');await sleep(240);report.cases++}
    const d=await settled(6000);if(d||at()!==end)report.failures.push(`cut short, ends at ${at()}: ${d||'expected '+end}`);
    report.ok=!report.failures.length;
  }catch(error){report.failures.push('test error: '+(error&&error.stack||error))}
  await fetch('/report',{method:'POST',body:JSON.stringify(report)});
})();
</script>"""


def build_target(kind: str, folder: Path, modules: Path | None) -> None:
    """Render the test deck as one React target and run its production build, type check included."""
    motion = {"preset": "editorial", "speed": 3}
    if kind == "React project":
        render_react_project(react_deck(), "deep-navy-academic", "iclr", "React scenes", folder, None, motion)
    else:
        # The single file needs a host: the project's build setup around a two-line entry.
        (folder / "src").mkdir(parents=True)
        for name in ("package.json", "package-lock.json", "tsconfig.json", "vite.config.ts", "src/vite-env.d.ts"):
            if (PROJECT / name).exists():
                shutil.copy(PROJECT / name, folder / name)
        (folder / "index.html").write_text('<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>', encoding="utf-8")
        (folder / "src" / "main.tsx").write_text('import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport Deck from "./App";\ncreateRoot(document.getElementById("root")!).render(<StrictMode><Deck /></StrictMode>);\n', encoding="utf-8")
        (folder / "src" / "App.tsx").write_text(render_react(react_deck(), "zinc-editorial", "iclr", motion), encoding="utf-8")
    if modules:
        (folder / "node_modules").symlink_to(modules.resolve(), target_is_directory=True)
    else:
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund", "--loglevel=error"], cwd=folder, check=True, capture_output=True, text=True)
    subprocess.run(["npm", "run", "build", "--", "--base", "./"], cwd=folder, check=True, capture_output=True, text=True)


def press_through(browser: str, kind: str, modules: Path | None) -> dict:
    with tempfile.TemporaryDirectory(prefix="slider-react-") as root:
        folder = Path(root) / "deck"
        try:
            build_target(kind, folder, modules)
        except (subprocess.CalledProcessError, FileNotFoundError) as error:
            output = f"{getattr(error, 'stdout', '') or ''}\n{getattr(error, 'stderr', '') or error}".strip()
            return {"cases": 0, "failures": [f"{kind} does not build: {output[-1500:]}"]}
        dist = folder / "dist"

        def serve(path: str) -> tuple[bytes, str] | None:
            if path == "/":
                return PRESS.encode(), "text/html; charset=utf-8"
            file = dist / ("index.html" if path == "/deck.html" else path.lstrip("/"))
            return (file.read_bytes(), mimetypes.guess_type(file.name)[0] or "application/octet-stream") if file.is_file() else None

        report = browse(browser, serve, 240)
    return {"cases": report["cases"], "failures": [f"{kind}: {failure}" for failure in report["failures"]]}


def run(build: bool = False, modules: Path | None = None) -> dict:
    failures = [] if region(ENGINE) == region(SINGLE_FILE) else ["The scene engine in App.tsx differs from scene.ts; run scripts/test_react_scenes.py --sync"]
    browser = find_browser_executable()
    if not browser:
        return {"ok": not failures, "cases": 0, "failures": failures, "warnings": ["No Chromium-family browser found; skipped the React scene test"]}
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs = [pool.submit(compare_engines, browser)]
        if build:
            jobs += [pool.submit(press_through, browser, kind, modules) for kind in ("React project", "React component")]
        reports = [job.result() for job in jobs]
    failures += [failure for report in reports for failure in report["failures"]]
    warnings = [warning for report in reports for warning in report.get("warnings", [])]
    return {"ok": not failures, "cases": sum(report["cases"] for report in reports), "failures": failures, "warnings": warnings}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--sync", action="store_true", help="Copy the scene engine from scene.ts into App.tsx, then test")
    parser.add_argument("--build", action="store_true", help="Also build both React targets with npm and press through them")
    parser.add_argument("--node-modules", type=Path, help="Use this installed node_modules folder for --build instead of running npm ci")
    args = parser.parse_args()
    if args.sync and sync():
        print("Copied the scene engine into App.tsx", file=sys.stderr)
    result = run(args.build, args.node_modules)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
