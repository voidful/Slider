#!/usr/bin/env python3
"""Check that the words around the slides exist in English, Traditional Chinese, and Simplified Chinese.

The English sentence is the key of the dictionary (`UI_WORDS`), so a forgotten translation shows English instead of failing.
This test is what notices it:

1. The dictionaries of the HTML deck and of the React targets hold every sentence that the code asks for, and no other. Both
   columns are filled, keep the {placeholders}, and stay in their own script. Taiwan copy rules apply to the Traditional column,
   and both dictionaries translate a sentence they share in the same way.
2. In a browser, the HTML deck picks the right language, every panel opens without leftover English, a switch changes what is
   already open, what the room reads keeps the language of the deck, and an exported deck carries no translated words and nothing from connected phones.

test_react_scenes.py --build opens the two React targets in Chinese.
"""
from __future__ import annotations

import json
import re
from html.parser import HTMLParser
from pathlib import Path

from audit_slide_copy import RULES
from browser_slide_audit import find_browser_executable
from render_slideshow_artifact import render_html
from test_motion import browse, deck

ASSETS = Path(__file__).resolve().parent.parent / "assets"
HTML_DECK = ASSETS / "html-slideshow-starter" / "paper-presentation.html"
REACT_WORDS = ASSETS / "react-project-starter" / "src" / "lib" / "interfaceLanguage.tsx"
SINGLE_FILE = ASSETS / "react-slideshow-starter" / "App.tsx"
CJK = re.compile(r"[\u3400-\u9fff]")
# Said by the page as they are: a name and an example address.
UNTRANSLATED = {"Slider", "https://example.com"}
# English that stands on a slide until someone fills it in. Slides are not translated.
ON_SLIDES = {"Slider", "Insert figure", "Insert comparison table", "Custom HTML", "Input", "Output", "No slides loaded", "Inject slide data at the slide-data marker.", "No slides yet", "Render slide data to populate this deck."}


def dictionary(path: Path) -> tuple[dict[str, list[str]], str]:
    """The words of UI_WORDS, and the rest of the file."""
    text = path.read_text(encoding="utf-8")
    found = re.search(r"const UI_WORDS[^=]*=\s*\{\n(.*?)\n\};", text, re.S)
    if not found:
        raise SystemExit(f"{path} has no UI_WORDS")
    words: dict[str, list[str]] = {}
    for line in found.group(1).splitlines():
        entry = json.loads("{" + line.strip().rstrip(",") + "}")
        for english, pair in entry.items():
            if english in words:
                raise SystemExit(f"{path.name} translates {english!r} twice")
            words[english] = pair
    return words, text[: found.start()] + text[found.end():]


def strings(code: str) -> list[str]:
    return [json.loads(f'"{found}"') for found in re.findall(r'"((?:[^"\\\n]|\\["\\/bfnrtu])*)"', code)]


def asked(code: str, names: str) -> list[str]:
    """The sentences written as the first argument of ui("…"), or as a branch of ui(open ? "…" : "…")."""
    out = []
    for call in re.finditer(rf"(?<![\w.$])(?:{names})\(", code):
        depth, quote, end = 0, "", call.end()
        while end < len(code):
            char = code[end]
            if quote:
                end += char == "\\"
                quote = "" if char == quote else quote
            elif char in "\"'`":
                quote = char
            elif char in "([{":
                depth += 1
            elif char in ")]}":
                if not depth:
                    break
                depth -= 1
            elif char == "," and not depth:
                break
            end += 1
        argument = re.sub(r'[!=]==?\s*"[^"]*"|\["[^"]*"\]|\.\w+\("[^"]*"\)', "", code[call.end():end])
        out += [text for text in strings(argument) if re.search(r"[A-Za-z]{2}", text)]
    return out


def bare(code: str) -> set[str]:
    """English that the code writes into an attribute, an element, or a property without asking ui() for it."""
    words = r"([A-Z][a-z]+(?: [^<>\"'`${}=;]*)?)"
    places = (rf'(?:aria-label|title|placeholder|data-tip|data-empty)="{words}"', rf"(?<![=\w])>\s*{words}\s*<(?=[/a-z$])", rf"(?:textContent|innerText|placeholder|title|ariaLabel)\s*=\s*[\"']{words}[\"']")
    return {text for place in places for text in re.findall(place, code)}


class Markup(HTMLParser):
    """The sentences in the deck's own markup, outside icons, keys, and the names of the languages."""

    VOID = {"br", "input", "img", "meta", "link", "hr"}

    def __init__(self) -> None:
        super().__init__()
        self.open: list[tuple[str, bool]] = []
        self.sentences: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag not in self.VOID:
            self.open.append((tag, tag in ("svg", "kbd", "script", "style") or "data-ui-language" in values))
        if not any(skip for _, skip in self.open):
            self.sentences += [values[name] or "" for name in ("aria-label", "title", "data-tip", "placeholder", "data-empty") if name in values]

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        pass

    def handle_endtag(self, tag: str) -> None:
        while self.open and self.open.pop()[0] != tag:
            pass

    def handle_data(self, data: str) -> None:
        if not any(skip for _, skip in self.open):
            self.sentences.append(data.strip())


def check_words(name: str, words: dict[str, list[str]]) -> list[str]:
    failures = []
    taiwan = [(rule[0], re.compile(rule[4])) for rule in RULES if rule[2] == "zh" and not rule[0].endswith("spacing")]
    for english, pair in words.items():
        if len(pair) != 2 or not all(text.strip() for text in pair):
            failures.append(f"{name}: {english!r} needs a Traditional and a Simplified translation")
            continue
        holes = sorted(re.findall(r"\{\w+\}", english))
        for script, text in zip(("Traditional", "Simplified"), pair):
            if sorted(re.findall(r"\{\w+\}", text)) != holes:
                failures.append(f"{name}: the {script} text of {english!r} has other placeholders")
            if ('"' in text and '"' not in english) or ("<" in text and "<" not in english):
                failures.append(f"{name}: the {script} text of {english!r} holds a quote or a tag, which breaks attributes and markup")
            if re.search(r"[\u3400-\u9fff][,;:!?]|——|—", text):
                failures.append(f"{name}: the {script} text of {english!r} has half-width punctuation or a dash")
        if CJK.search(english) or "中文" in pair[0]:
            continue  # it quotes words of the other script
        for script, text, codec in (("Traditional", pair[0], "big5"), ("Simplified", pair[1], "gb2312")):
            wrong = [char for char in CJK.findall(text) if not char.encode(codec, "ignore")]
            if wrong:
                failures.append(f"{name}: the {script} text of {english!r} holds {''.join(wrong)}")
        failures += [f"{name}: the Traditional text of {english!r} breaks {rule}" for rule, pattern in taiwan if pattern.search(re.sub("「[^」]*」", "", pair[0]))]
    return failures


def check_sources() -> list[str]:
    failures = []
    html_words, page = dictionary(HTML_DECK)
    script_at = page.index("<script>", page.index("<body"))
    markup, code = Markup(), page[script_at:]
    markup.feed(page[page.index("<body"):script_at])
    wanted = {text for text in markup.sentences if re.search(r"[A-Za-z]{2}", text)} | set(asked(code, "ui|roomWords|say"))
    # The Guide's findings and the rules are data: title, why, and move are said later.
    literals = set(strings(code)) | set(re.findall(r"'([^'\\\n]*)'", code)) | {json.loads(f'"{text}"') for text in re.findall(r'\\"((?:[^"\\]|\\\\.)*)\\"', code)}
    failures += check_words("The HTML deck", html_words)
    failures += [f"The HTML deck says {text!r} without a translation" for text in sorted(wanted - html_words.keys() - UNTRANSLATED)]
    failures += [f"The HTML deck writes {text!r} without ui()" for text in sorted(bare(code) - ON_SLIDES)]
    failures += [f"The HTML deck never says {text!r}" for text in sorted(html_words.keys() - wanted - literals)]

    react_words, _ = dictionary(REACT_WORDS)
    sources = {path: path.read_text(encoding="utf-8") for path in sorted((ASSETS / "react-project-starter" / "src").rglob("*.ts*")) if path != REACT_WORDS}
    sources[SINGLE_FILE] = dictionary(SINGLE_FILE)[1]
    everything = "\n".join(sources.values())
    # The switch names itself inside the shared module. Buttons of the project name themselves through a prop.
    wanted = {"Interface language"} | set(asked(everything, "ui"))
    for path, prop in (("ControlDock.tsx", "label"), ("PresenterPanel.tsx", "title"), ("TweaksPanel.tsx", "label")):
        wanted |= set(re.findall(rf'<(?:DockButton|PresenterButton|ColorRow)\b[^>]*?\b{prop}="([^"]+)"', next(text for file, text in sources.items() if file.name == path)))
    template = [re.sub(r"\$\{[^}]*\}", "{m}", re.sub(r"\$\{[^}]*\}", "{n}", text, count=1)) for text in re.findall(r"`([^`\n]*)`", everything)]
    literals = set(strings(everything)) | set(template) | set(re.findall(r'data-review-label="([^"]+)"', everything))
    failures += check_words("React", react_words)
    failures += [f"React says {text!r} without a translation" for text in sorted(wanted - react_words.keys())]
    failures += [f"{file.name} writes {text!r} without ui()" for file, text in sorted((file, text) for file, source in sources.items() for text in bare(source) - wanted - ON_SLIDES)]
    failures += [f"React never says {text!r}" for text in sorted(react_words.keys() - wanted - literals)]
    failures += [f"{text!r} reads {react_words[text]} in React and {html_words[text]} in the HTML deck" for text in sorted(react_words.keys() & html_words.keys()) if react_words[text] != html_words[text]]
    return failures


PAGE = r"""<!doctype html><meta charset="utf-8"><style>body{margin:0}iframe{width:1280px;height:740px;border:0;display:block}</style><body>
<script>
(async()=>{
  const report={ok:false,failures:[],cases:0},wait=ms=>new Promise(r=>setTimeout(r,ms));
  const check=(ok,text)=>{report.cases++;if(!ok)report.failures.push(text)};
  const CJK=/[\u3400-\u9fff]/;
  async function open(query,page='deck.html'){
    const frame=document.body.appendChild(document.createElement('iframe'));
    await new Promise(r=>{frame.onload=r;frame.src=page+'?motion=none'+query});
    return frame.contentWindow;
  }
  /* Sentences on screen, outside slides, that hold no Chinese. The names of effects and layouts are code. */
  function english(win,selector){
    const out=new Set(),said=text=>/[A-Za-z]{3}/.test(text)&&!CJK.test(text)&&!/^(?:Slider|JSON|HTML|PDF|ID)$/.test(text);
    for(const root of win.document.querySelectorAll(selector)){
      for(const el of[root,...root.querySelectorAll('*')]){
        if(el.closest('.thumb-stage,kbd,option,textarea,style,svg,[data-ui-language],[data-own]'))continue;
        for(const name of['aria-label','title','data-tip','placeholder'])if(said(el.getAttribute(name)||''))out.add(`${name}="${el.getAttribute(name)}"`);
        for(const node of el.childNodes)if(node.nodeType===3&&said(node.data.trim()))out.add(node.data.trim());
      }
    }
    return[...out].slice(0,4);
  }
  try{
    /* Which language opens. */
    let win=await open('');
    const pick=(languages,saved,deckTag)=>{
      Object.defineProperty(win.navigator,'languages',{value:languages,configurable:true});
      saved?localStorage.setItem('slider-ui-language',saved):localStorage.removeItem('slider-ui-language');
      win.deckLanguage=()=>deckTag;
      return win.startUiLanguage();
    };
    for(const [languages,saved,deckTag,expected]of[
      [['en-US'],'','en','en'],[['zh-TW','en'],'','en','zh-Hant'],[['zh-HK'],'','en','zh-Hant'],[['zh-Hant-TW'],'','en','zh-Hant'],[['zh-CN'],'','en','zh-Hans'],[['zh'],'','en','zh-Hans'],
      [['ja-JP','zh-TW'],'','ja','en'],[['en-US'],'','zh-Hant','zh-Hant'],[['fr-FR'],'','zh-Hans','zh-Hans'],[['zh-TW'],'en','zh-Hant','en'],[['en-US'],'zh-Hans','en','zh-Hans'],[['en-US'],'nonsense','en','en'],
    ]){const got=pick(languages,saved,deckTag);check(got===expected,`browser ${languages}, saved "${saved}", deck ${deckTag}: ${got}, expected ${expected}`)}
    localStorage.setItem('slider-ui-language','en');
    win.frameElement.remove();
    win=await open('&ui=zh-TW');check(win.eval('uiLanguage')==='zh-Hant','?ui= must win over the saved choice');win.frameElement.remove();
    win=await open('&handout=1&ui=');check(win.eval('uiLanguage')==='en'&&/Contents/.test(win.document.querySelector('.handout')?.textContent),'the handout of an English deck must be English');win.frameElement.remove();
    localStorage.removeItem('slider-ui-language');

    /* Every sentence that code looks up later. */
    win=await open('&ui=zh-Hant');
    const table=win.eval(`({
      rules:COPY_RULESET.rules.flatMap(r=>[r.why,r.move]),guide:[...GUIDE_CHECKS.map(c=>c[1]),...GUIDE_AUDIENCES.flat(),...Object.keys(GUIDE_SEVERITY),GUIDE_DEFAULT_NOTE],
      motion:[...Object.values(MOTION_PRESETS).flatMap(p=>[p.name,p.note]),...Object.values(MOTION_FIELD_LABELS)],
      theme:[...PALETTES.map(p=>p.name),...COLOR_FIELDS.map(f=>f.label)],layouts:AVAILABLE_LAYOUTS.map(l=>l.label),blocks:BLOCK_TYPES})`);
    const has=win.eval('text=>Object.hasOwn(UI_WORDS,text)');
    for(const [name,list]of Object.entries(table)){const missing=list.filter(text=>typeof text!=='string'||!has(text));check(list.length&&!missing.length,`${name}: no translation for ${JSON.stringify(missing.slice(0,3))}`)}

    /* Every panel, in Chinese. */
    const doc=win.document,missed=new Set(),real=win.ui;
    win.ui=(text,...rest)=>{if(/[A-Za-z]{3}/.test(text||'')&&!has(text)&&!CJK.test(text)&&!/^Ctrl /.test(text))missed.add(text);return real(text,...rest)};
    const key=(name,more)=>doc.body.dispatchEvent(new win.KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true,...more}));
    const seen=(name,selector)=>{const nodes=doc.querySelectorAll(selector),left=english(win,selector);check(nodes.length&&!left.length,nodes.length?`${name} still says ${JSON.stringify(left)}`:`${name} did not open`)};
    seen('the toolbar','#controls-bar');
    check(CJK.test(doc.getElementById('deck-live').textContent),'the screen-reader line is not Chinese');
    const press=async(name,letter,selector,more)=>{key(letter,more);await wait(60);seen(name,selector)};
    await press('help','?','#help.show');key('Escape');
    await press('the motion panel','m','.motion-panel.show');key('Escape');
    await press('the notes','n','#notes-drawer.show .notes-head');key('n');
    key('o');await wait(120);doc.querySelectorAll('.gallery-card-title').forEach(el=>{el.dataset.own=''});seen('the overview','#gallery-overlay.show');key('Escape');
    key('k',{ctrlKey:true});await wait(60);doc.querySelectorAll('.command-item').forEach((el,i)=>{if(/^\d+\. /.test(el.textContent))el.dataset.own=''});seen('the command menu','#command-menu');key('Escape');
    await press('the change requests','e','#request-panel.show');
    check(CJK.test(win.getComputedStyle(doc.getElementById('request-list'),'::before').content),'the empty request list is not Chinese');
    key('e');
    win.eval('enterEditMode()');await wait(120);
    seen('the editor','.editor-toolbar');
    for(let n=0;n<win.eval('slides.length');n++){win.eval(`state.currentSlide=${n};editorRender()`);seen(`the inspector of slide ${n+1}`,'#editor-inspector')}
    for(const [name,button,panel]of[['the file menu','tb-file','#tb-file-menu'],['themes','tb-theme','#theme-panel'],['shortcuts','tb-shortcuts','#editor-shortcuts'],['layouts','tb-add-slide','#layout-picker'],['the editor motion panel','tb-motion','#editor-motion-panel']]){
      doc.getElementById(button).click();await wait(40);seen(name,panel);key('Escape')}
    doc.getElementById('tb-guide').click();await wait(900);seen('the Guide','#guide-panel');

    /* A switch changes what is open now, and English comes back to the letter. */
    const tip=()=>doc.getElementById('next').dataset.tip,guide=()=>doc.getElementById('guide-panel').innerText;
    const hant=[tip(),guide()];win.setUiLanguage('zh-Hans');const hans=[tip(),guide()];
    check(CJK.test(hans.join())&&hans[0]!==hant[0]&&hans[1]!==hant[1],'Simplified Chinese does not replace Traditional');
    check(localStorage.getItem('slider-ui-language')==='zh-Hans'&&doc.querySelector('[data-ui-language="zh-Hans"]').getAttribute('aria-pressed')==='true','the switch does not remember or show the choice');
    win.setUiLanguage('en');
    const stuck=[...win.eval('uiEntries')].filter(entry=>(entry.node?entry.node.data.trim():entry.el.getAttribute(entry.name))!==entry.english&&CJK.test(entry.node?entry.node.data:entry.el.getAttribute(entry.name))).map(entry=>entry.english);
    check(!stuck.length&&!CJK.test(guide()),`back in English, still translated: ${JSON.stringify(stuck.slice(0,3))}`);
    win.setUiLanguage('zh-Hant');

    /* The room reads the language of the deck, and an exported file starts from English. */
    check(!CJK.test(doc.getElementById('audience-overlay').textContent),'the audience card of an English deck is not English');
    for(const [id,text]of[['collab-strip','訪客的手機'],['remote-note','手機上的筆記']]){const el=doc.getElementById(id);el.textContent=text;el.classList.add('show')}// a phone is connected
    let blob=null;const url=win.URL.createObjectURL;win.URL.createObjectURL=data=>{blob=data;return url.call(win.URL,data)};
    win.HTMLAnchorElement.prototype.click=()=>{};win.exportHTML();
    const file=new DOMParser().parseFromString(await blob.text(),'text/html');file.querySelectorAll('script,style,[data-ui-language],#slide-root').forEach(el=>el.remove());
    const leaked=file.body.outerHTML.match(/[^<>"]*[\u3400-\u9fff][^<>"]*/g);
    check(!leaked,`the exported deck carries ${JSON.stringify((leaked||[]).slice(0,3))}`);
    check(!missed.size,`no translation for ${JSON.stringify([...missed].slice(0,5))}`);

    /* A Chinese deck in an English browser: its card is Chinese, whatever the speaker chose. */
    win=await open('&ui=en','chinese.html');
    check(win.eval('uiLanguage')==='en'&&!CJK.test(win.document.getElementById('next').dataset.tip),'an English interface must stay possible on a Chinese deck');
    check(CJK.test(win.document.getElementById('audience-overlay').textContent),'the audience card of a Chinese deck is not Chinese');
    report.ok=!report.failures.length;
  }catch(error){report.failures.push('test error: '+(error&&error.stack||error))}
  await fetch('/report',{method:'POST',body:JSON.stringify(report)});
})();
</script>"""


def run() -> dict:
    failures = check_sources()
    browser = find_browser_executable()
    if not browser:
        return {"ok": not failures, "cases": 0, "failures": failures, "warnings": ["No Chromium-family browser found; skipped the interface language test in a browser"]}
    slides = deck()
    chinese = [{"id": 1, "layout": "cover", "title": "用遮罩預測學語音", "keyMessage": "少一點標註，也能學得好。"}]
    pages = {
        "/": PAGE,
        "/deck.html": render_html(slides, "paper-light", "general", "Interface language", {"preset": "none"}),
        "/chinese.html": render_html(chinese, "paper-light", "general", "用遮罩預測學語音", {"preset": "none"}),
    }
    report = browse(browser, lambda path: (pages[path].encode(), "text/html; charset=utf-8") if path in pages else None, 90)
    failures += report["failures"]
    return {"ok": not failures, "cases": report["cases"], "failures": failures, "warnings": []}


def main() -> int:
    result = run()
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
