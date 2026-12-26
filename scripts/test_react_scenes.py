#!/usr/bin/env python3
"""Check that both React targets draw and play a slide as the HTML deck does.

The React code is a port: the marked regions in the React project, copied word for word into the single-file component.
Three checks keep the three engines from drifting apart:

1. Every shared region in App.tsx is identical to the project's (--sync writes them).
2. scene.ts runs inside the HTML deck, next to the original. Every block must compile to the same drawing, beats, and
   states, and every beat must start the same animations and end on the same picture. The slide labels and the rule that
   tells math from text must agree as well.
3. --build renders a test deck with both React targets, type-checks and builds them with npm, then presses through every
   step in Chromium, forward and back. Each step must end on the same picture as the deck with motion off. film_strip.py
   must be able to film both. Their controls must also open in Chinese.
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
from urllib.parse import quote

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))

from browser_slide_audit import find_browser_executable  # noqa: E402
from render_slideshow_artifact import render_html, render_react, render_react_project  # noqa: E402
from test_motion import SCENE, browse, deck  # noqa: E402

ASSETS = SCRIPTS_DIR.parent / "assets"
PROJECT = ASSETS / "react-project-starter"
SINGLE_FILE = ASSETS / "react-slideshow-starter" / "App.tsx"
# What both React targets share, kept in the project and copied into the single file. The styles land in a template literal.
SHARED = {
    "scene engine": PROJECT / "src" / "lib" / "scene.ts",
    "focus steps": PROJECT / "src" / "lib" / "focus.ts",
    "slide labels": PROJECT / "src" / "lib" / "labels.ts",
    "interface language": PROJECT / "src" / "lib" / "interfaceLanguage.tsx",
    "deck location": PROJECT / "src" / "lib" / "deckLocation.ts",
    "math": PROJECT / "src" / "lib" / "math.tsx",
    "content blocks": PROJECT / "src" / "components" / "ContentBlocks.tsx",
    "block styles": PROJECT / "src" / "styles.css",
}
ENGINE = SHARED["scene engine"]


def region(path: Path, name: str = "scene engine") -> str:
    found = re.findall(rf"/\* ── {name}: start ── \*/.*?/\* ── {name}: end ── \*/", path.read_text(encoding="utf-8"), re.S)
    if len(found) != 1:
        raise SystemExit(f"{path} needs exactly one pair of '{name}' markers, found {len(found)}")
    return found[0]


def drifted() -> list[str]:
    return [name for name, path in SHARED.items() if region(path, name) != region(SINGLE_FILE, name)]


def sync() -> list[str]:
    """Copy the shared regions into the single-file component. Returns the ones that changed."""
    if re.search(r"[`\\]|\$\{", region(SHARED["block styles"], "block styles")):
        raise SystemExit("The block styles are copied into a template literal: they cannot hold backticks, backslashes, or ${")
    changed, text = drifted(), SINGLE_FILE.read_text(encoding="utf-8")
    for name in changed:
        text = text.replace(region(SINGLE_FILE, name), region(SHARED[name], name))
    if changed:
        SINGLE_FILE.write_text(text, encoding="utf-8")
    return changed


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
        chart(kind="hbar", data=[row("A", "26.36"), row("B", "28.4", highlight=True)]),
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
      const same=(what,want,got)=>{report.cases++;if(JSON.stringify(want)!==JSON.stringify(got))report.failures.push(`${what}: React gives ${JSON.stringify(got)}, the HTML deck ${JSON.stringify(want)}`)};
      for(const name of Object.keys({...LAYOUT_LABELS,...REACT_LABELS}))same(`label of ${name}`,LAYOUT_LABELS[name],REACT_LABELS[name]);
      for(const lang of Object.keys({...LABEL_WORDS,...REACT_WORDS}))same(`labels in ${lang}`,LABEL_WORDS[lang],REACT_WORDS[lang]);
      for(const text of __TEXTS__)same(`math in "${text}"`,[splitMath(text).map(part=>part.tex??part),equationSource(text)],[reactSplit(text).map(part=>part.tex??part),reactEquation(text)]);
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


TEXTS = ["$5M to $10M", "$x_t$ and $y$", "costs \\$5", "$$a+b$$ tail", "\\(p < 0.05\\)", "\\[x\\]", "E = mc^2", "loss_total = task_loss + 1", "\\frac{1}{2}", "$ a $", "$ a^2 $", "a $ b", "10^{18}", "", "x_t = 3", "語音 $\\alpha$，$5"]


def compare_engines(browser: str) -> dict:
    """Run scene.ts inside the HTML deck and compare it with the engine it was ported from."""
    # Decode the input as a single stream, even when a CJK character spans two pipe reads.
    source = "import{stripTypeScriptTypes}from'node:module';import{readFileSync}from'node:fs';const s=readFileSync(0,'utf8');process.stdout.write(stripTypeScriptTypes(s))"
    node = shutil.which("node")
    math = region(SHARED["math"], "math").split("function hasMath")[0].replace("splitMath", "reactSplit").replace("equationSource", "reactEquation").replace("MATH_CLOSE", "REACT_CLOSE")
    labels = "\n".join(re.findall(r"^const (?:LAYOUT_LABELS|LABEL_WORDS).*?;$", region(SHARED["slide labels"], "slide labels"), re.S | re.M)).replace("const LAYOUT_LABELS", "const REACT_LABELS").replace("const LABEL_WORDS", "const REACT_WORDS")
    strip = subprocess.run([node, "--no-warnings", "--input-type=module", "-e", source], input="\n".join([region(ENGINE), math, labels]), capture_output=True, text=True, encoding="utf-8") if node else None
    if strip is None or strip.returncode:
        return {"cases": 0, "failures": [], "warnings": ["Node 22.13 or newer is missing; skipped the comparison of the React and HTML scene engines"]}
    page = render_html([{"layout": "cover", "title": "Scene engines"}], "paper-light", "general", "Scene engines", {"preset": "none"})
    data = json.dumps(blocks(), ensure_ascii=False).replace("</", "<\\/")
    # Inside a function: the port reuses names that the deck already has.
    port = "<script>const createScenes=(()=>{" + strip.stdout + "\nObject.assign(window,{reactSplit,reactEquation,REACT_LABELS,REACT_WORDS});return createScenes})();</script>"
    body = page.replace("</body>", port + COMPARE.replace("__BLOCKS__", data).replace("__TEXTS__", json.dumps(TEXTS, ensure_ascii=False)) + "</body>", 1).encode()
    return browse(browser, lambda path: (body, "text/html; charset=utf-8") if path == "/" else None, 120)


FIGURE = "data:image/svg+xml;utf8," + quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" width="400" height="200"><rect x="10" y="20" width="180" height="160" fill="#dbeafe"/><rect x="210" y="20" width="180" height="160" fill="#fee2e2"/></svg>')


def react_deck() -> list[dict]:
    """Slides that use every React composition: scenes alone, beside copy, metrics, or a table, and in pairs; every other block; focus steps, equations, and builds."""
    by_title = {slide["title"]: slide for slide in deck()}
    scene = by_title["Scene"]["contentBlocks"][1]
    bars, columns, dots, lines = (by_title[name]["contentBlocks"][1] for name in ("Bars", "Columns", "Dots", "Lines"))
    base = {"purpose": "test", "speakerNote": "A note."}
    table = {"headers": ["Method", "Score"], "rows": [["Baseline", "24.6"], ["Ours", "28.4"]]}
    slides = [
        {"layout": "cover", "title": "Scenes in React", "keyMessage": "A cover before the first scene.", "mood": "cinematic"},
        {"layout": "bullets", "title": "A scene alone", "contentBlocks": [{"type": "label", "content": "Label"}, {"type": "heading", "content": "The heading block wins"}, scene]},
        {"layout": "split", "title": "A scene beside copy", "keyMessage": "Copy and beats take turns.", "bullets": ["First", "Second", "第三點"], "mood": "navy", "contentBlocks": [scene],
         "revealOrder": ["bullets.0", {"beat": "contentBlocks.0", "note": "Say this now."}, "bullets.1", {"beat": "contentBlocks.0"}, {"focus": "contentBlocks.0"}, "bullets.2"]},
        {"layout": "metrics", "title": "A chart beside numbers", "keyMessage": "Numbers first.", "metrics": [{"label": "BLEU", "value": "28.4", "detail": "EN-DE"}, {"label": "Steps", "value": "+4,000", "detail": "warmup"}], "mood": "celebration",
         "contentBlocks": [bars], "revealOrder": ["metrics.0", "contentBlocks.0"]},
        {"layout": "table-focus", "title": "A chart beside a table", "keyMessage": "Rows and marks agree.", "table": table, "tableHeaders": table["headers"], "tableRows": [{"cells": row} for row in table["rows"]], "contentBlocks": [dots]},
        {"layout": "bullets", "title": "Two charts", "contentBlocks": [columns, lines], "revealOrder": [{"beat": "contentBlocks.1"}]},
        {"title": "blocks", "contentBlocks": [{"type": "heading", "content": "Every block has its place"}, {"type": "comparison", "content": {"leftLabel": "Before", "left": ["One", "Two"], "rightLabel": "After", "right": "Three"}},
                                              {"type": "timeline", "content": ["Collect", "Mask", "Predict"]}, {"type": "callout", "content": "Costs fall from $5M to $2M."}],
         "revealOrder": ["contentBlocks.1", {"focus": "contentBlocks.2", "note": "Point at the steps."}, "contentBlocks.3"]},
        {"title": "table", "contentBlocks": [{"type": "heading", "content": "Numbers and a quote"}, {"type": "metric-grid", "content": [{"label": "BLEU", "value": "28.4", "delta": "positive"}, {"label": "Cost", "value": "−40%", "delta": "positive"}]},
                                             {"type": "table", "content": {"headers": ["Method", "$F_1$"], "rows": [["Baseline", "92.0"], {"cells": ["Ours", "93.5"], "best": True}]}}, {"type": "quote", "content": "It works.", "attribution": "A reader"}],
         "revealOrder": [{"focus": "contentBlocks.2.content.rows.1"}]},
        {"layout": "objective", "title": "An equation written term by term", "equation": r"\hat\theta = \arg\min_\theta \mathbb{E}\left[\|y - f_\theta(x)\|^2\right]", "equationExplain": r"$\theta$: the weights", "keyMessage": "One objective.", "revealOrder": ["equation", {"focus": "equation"}]},
        {"layout": "split", "title": "A figure, one part at a time", "bullets": ["Encoder", "Head"], "visual": {"src": FIGURE, "alt": "Two parts", "caption": "Figure 1"},
         "revealOrder": [{"focus": "visual", "region": [0, 0, 0.5, 1], "note": "Start here."}, {"focus": "visual", "region": [0.5, 0, 0.5, 1]}, "bullets.0", "bullets.1"]},
        {"layout": "bullets", "title": "입력의 일부를 가리고 다시 예측하는 모델은 라벨이 적을수록 더 크게 앞선다", "bullets": ["표본 하나에 5분이 걸린다"], "metrics": [{"label": "정확도", "value": "88.0%"}], "revealOrder": ["bullets.0"]},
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
  const running=f=>f.contentDocument.getAnimations().filter(a=>a.constructor.name!=='CSSAnimation'&&a.playState!=='finished'&&a.effect?.target?.closest('.motion-managed,.motion-layer')).length;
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
    /* Back: a step inside a slide shows at once, without motion. Only the veil and the zoom of a focus step travel. */
    last='';
    for(let n=0;n<80&&at()!==last;n++){
      last=at();const slide=last.split('/')[0];press(still,'ArrowLeft');press(live,'ArrowLeft');await sleep(30);
      if(at()===last)break;
      const inside=at().split('/')[0]===slide,d=inside&&!stage(live).querySelector('.focus-spot')?difference():await settled(6000);
      report.cases++;if(d)report.failures.push(`back to ${at()} ${d}`);
    }
    /* Forward again with every step cut short by the next one. */
    last='';
    for(let n=0;n<80&&at()!==last;n++){last=at();press(still,'ArrowRight');press(live,'ArrowRight');await sleep(240);report.cases++}
    const d=await settled(6000);if(d||at()!==end)report.failures.push(`cut short, ends at ${at()}: ${d||'expected '+end}`);
    /* The words around the slide: Chinese when asked for, and English again at the press of a button, without touching the slide. */
    const zh=document.body.appendChild(document.createElement('iframe'));zh.src='deck.html?motion=none&ui=zh-Hant';await new Promise(r=>zh.onload=r);
    for(let t=0;t<100&&!stage(zh);t++)await sleep(50);
    const words=()=>[...zh.contentDocument.querySelectorAll('.control-dock button,.controls-bar button,.help-panel dd,.help-list li')].map(el=>el.getAttribute('aria-label')||el.textContent),chinese=text=>/[\u4e00-\u9fff]/.test(text);
    press(zh,'?');await sleep(100);
    const list=words(),slide=stage(zh).innerHTML;
    report.cases++;if(list.length<12||!list.every(chinese))report.failures.push(`in Chinese, the controls still say ${JSON.stringify(list.filter(text=>!chinese(text)).slice(0,3))}`);
    zh.contentDocument.querySelector('[data-ui-language="en"]').click();await sleep(100);
    report.cases++;if(words().some(chinese))report.failures.push(`back in English, the controls still say ${JSON.stringify(words().filter(chinese).slice(0,3))}`);
    report.cases++;if(stage(zh).innerHTML!==slide)report.failures.push('changing the interface language changed the slide');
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
        (folder / "index.html").write_text('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>', encoding="utf-8")
        (folder / "src" / "main.tsx").write_text('import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport katex from "katex";\nimport "katex/dist/katex.min.css";\nimport Deck from "./App";\nObject.assign(window, { katex });\ncreateRoot(document.getElementById("root")!).render(<StrictMode><Deck /></StrictMode>);\n', encoding="utf-8")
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

        strip = Path(root) / "strip.png"
        film = subprocess.run([sys.executable, str(SCRIPTS_DIR / "film_strip.py"), str(folder), "--slide", "2", "--step", "1", "--frames", "4", "--output", str(strip)], capture_output=True, text=True, encoding="utf-8")
        report = browse(browser, serve, 240)
    if film.returncode:
        report["failures"].append(f"film_strip.py cannot film it: {(film.stderr or film.stdout).strip()[-300:]}")
    return {"cases": report["cases"] + 1, "failures": [f"{kind}: {failure}" for failure in report["failures"]]}


def run(build: bool = False, modules: Path | None = None) -> dict:
    failures = [f"The {name} region in App.tsx differs from {SHARED[name].name}; run scripts/test_react_scenes.py --sync" for name in drifted()]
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
    parser.add_argument("--sync", action="store_true", help="Copy the shared regions from the React project into App.tsx, then test")
    parser.add_argument("--build", action="store_true", help="Also build both React targets with npm and press through them")
    parser.add_argument("--node-modules", type=Path, help="Use this installed node_modules folder for --build instead of running npm ci")
    args = parser.parse_args()
    if args.sync and (changed := sync()):
        print(f"Copied into App.tsx: {', '.join(changed)}", file=sys.stderr)
    result = run(args.build, args.node_modules)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
