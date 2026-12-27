#!/usr/bin/env python3
"""Exercise one-device practice, the remote state messages and handout in local Chromium."""

import json
import re

from browser_slide_audit import find_browser_executable
from render_slideshow_artifact import render_html
from test_motion import browse


def slides():
    return [
        {"title": "Comparison", "speakerNote": "Private speaker reminder", "contentBlocks": [
            {"type": "heading", "content": "Check the result"},
            {"type": "chart", "content": {
                "kind": "hbar", "source": "Paper <A>, Table 2",
                "sourceUrl": "https://example.org/paper.pdf#page=8",
                "sourceNote": "One version reports 41.0.",
                "frames": [
                    {"name": "DE", "data": [{"label": "A", "value": 26.36},
                                             {"label": "B", "value": 28.4, "highlight": True}]},
                    {"name": "FR", "data": [{"label": "A", "value": 41.29},
                                             {"label": "B", "value": 41.8, "highlight": True}]},
                ],
            }},
        ]},
        {"title": "Closing", "layout": "takeaway", "keyMessage": "No chart on this slide."},
    ]


PROBE = """<!doctype html><meta charset="utf-8"><body>
<script>
(async()=>{
  const report={cases:0,failures:[]};
  const check=(ok,message)=>{report.cases++;if(!ok)report.failures.push(message)};
  async function open(query,w,h){
    const frame=document.body.appendChild(document.createElement("iframe"));
    frame.width=w;frame.height=h;
    await new Promise(done=>{frame.onload=done;frame.src="deck.html?motion=none&"+query});
    return frame.contentWindow;
  }
  try{
    for(const [w,h,lang] of [[320,568,"zh-TW"],[390,844,"en"],[740,350,"zh-CN"]]){
      const win=await open("practice&ui="+lang+"#/1/0",w,h),doc=win.document;
      const id=key=>doc.getElementById(key);
      const canTap=el=>{
        const r=el.getBoundingClientRect();
        return r.y>=0&&r.bottom<=h&&el.contains(doc.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      };
      check(!win.eval("remoteState.started")&&!win.eval("mobileState.peer"),"practice started pairing");
      check(doc.body.classList.contains("phone-practice")&&canTap(id("practice-exit")),w+" practice frame");
      check(canTap(id("mp-forward"))&&canTap(id("mp-back")),w+" navigation covered");
      const panel=doc.querySelector("#mp-notes details");
      check(panel&&panel.textContent.includes("Paper <A>")&&panel.textContent.includes("41.0"),w+" missing citation");
      check(panel.querySelector("a").href.endsWith("paper.pdf#page=8"),"citation link");
      panel.querySelector("summary").click();
      id("mp-forward").click();
      check(win.eval("state.currentBuild")===1&&doc.querySelector("#mp-notes details").open,"step closes source");
      id("mp-forward").click();id("mp-forward").click();
      check(win.eval("state.currentSlide")===1&&!doc.querySelector("#mp-notes details"),"stale source");
      id("mp-back").click();
      check(win.eval("state.currentSlide")===0&&id("practice-exit").href.endsWith("#/1"),"return to slide");
      check(!win.eval('sourceDetails({sourceUrl:"invalid"})'),"invalid source became a link");
      const jump=id("practice-jump");
      check(canTap(jump)&&jump.options[1].text.includes("Closing"),w+" slide picker");
      jump.value="2";
      jump.dispatchEvent(new win.Event("change"));
      check(win.eval("state.currentSlide")===1&&id("practice-exit").href.endsWith("#/2"),"jump by title");
      const key=k=>doc.body.dispatchEvent(new win.KeyboardEvent("keydown",{key:k,bubbles:true,cancelable:true}));
      key("1");key("Escape");key("Enter");
      check(win.eval("state.currentSlide")===1,w+" cancel jump");
      key("1");key("Enter");
      check(win.eval("state.currentSlide===0&&state.currentBuild===0")&&jump.value==="1","jump to first build");
      key("9");key("Enter");
      check(win.eval("state.currentSlide===0&&state.currentBuild===0"),"ignore missing page");
      win.frameElement.remove();
    }
    const desktop=await open("ui=en#/1/0",1200,675);
    const numbers=desktop.document.getElementById("slide-root").textContent;
    check(numbers.includes("+2.04")&&numbers.includes("+0.51"),"mixed decimal precision");
    desktop.eval("toggleNotesDrawer(true)");
    check(desktop.document.querySelector("#notes-drawer .source-panel"),"missing desktop source");
    const mobile=await open("token=test&ui=en",390,844);
    // Use the deck's actual message handlers on two pages, with an in-memory transport.
    desktop.eval("remoteState").connections.push({open:true,send:data=>mobile.updateMobileUI(structuredClone(data))});
    const client={peer:"test",open:true};
    Object.assign(mobile.eval("mobileState"),{connected:true,phase:"connected",
      conn:{open:true,send:data=>desktop.handleRemoteData(structuredClone(data),client)}});
    desktop.syncRemoteState();
    check(mobile.document.querySelector("#mp-notes .source-panel a"),"source missing from phone message");
    mobile.document.getElementById("mp-forward").click();
    check(desktop.eval("state.currentBuild")===1&&mobile.eval("mobilePresent.build")===1,"remote step");
    mobile.document.getElementById("mp-back").click();
    check(desktop.eval("state.currentBuild")===0&&mobile.eval("mobilePresent.build")===0,"remote back");
    const publicCopy=JSON.stringify(desktop.audienceSlides());
    check(!publicCopy.includes("Private speaker reminder")&&publicCopy.includes("sourceNote"),"audience export");
    const handout=await open("handout&practice",320,740);
    const text=handout.document.querySelector(".handout");
    check(!text.textContent.includes("Private speaker reminder")&&text.textContent.includes("41.0"),"handout content");
    check(text.querySelector("a[href^='https://example.org/']"),"handout citation link");
  }catch(e){report.failures.push(String(e.stack||e))}
  report.ok=report.failures.length===0;
  await fetch("/report",{method:"POST",body:JSON.stringify(report)});
})();
</script>"""


def run():
    browser = find_browser_executable()
    if not browser:
        return {"ok": False, "cases": 0, "failures": ["A Chromium browser is required."]}
    html = render_html(slides(), "paper-light", "general", "Practice", {"preset": "none"})
    html = re.sub(r'<script[^>]+src="https://[^>]+></script>|<link[^>]+href="https://[^>]+>', "", html)
    pages = {"/": PROBE, "/deck.html": html}
    return browse(browser, lambda path: (pages[path].encode(), "text/html; charset=utf-8")
                  if path in pages else None, 60)


if __name__ == "__main__":
    result = run()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit(0 if result["ok"] else 1)
