#!/usr/bin/env python3
"""Let 200 simulated people use Slider, and report what each of them could not do.

Each person (scripts/simulated_users.py) brings a plan in their own language and writing style, gets one of the three outputs, and
uses it in a real Chromium with their own window, input, and settings. A person is satisfied only when everything they need works.
This finds defects. It does not measure how much real people like the result.

    python3 scripts/simulate_users.py                 # all 200, about three minutes on four cores
    python3 scripts/simulate_users.py --only 57 --shots /tmp/shots
    python3 scripts/simulate_users.py --sample 25     # one of each kind

Needs Node with Playwright, npm once for the React build, and pypdf to read the printed pages.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))

from check_plan import _shown, bundle_images, deck_language, normalize_plan, plan_warnings  # noqa: E402
from offline_katex import inline_katex  # noqa: E402
from render_slideshow_artifact import normalize_latex_in_slides, render_html, render_react, render_react_project  # noqa: E402
from simulated_users import ARCHETYPES, _svg, person, plan  # noqa: E402

MATH = re.compile(r"\$\$.+?\$\$|(?<!\\)\$(?=\S)(?:(?!\$).)*?\S\$(?!\d)|\\\(.+?\\\)", re.S)
NEED_NAMES = {
    "open": "opens cleanly", "read": "every slide is complete and legible", "walk": "forward and back with their own input", "fast": "presses faster than the motion", "jump": "jumps by number", "link": "opens a link to a slide",
    "reload": "keeps the place after a reload", "notes": "speaker notes", "presenter": "presenter window", "blank": "black screen", "overview": "overview", "speed": "long decks stay quick", "motion": "motion plays and settles", "still": "reduced motion is respected",
    "pointer": "the toolbar leaves the slide", "fits": "fits the window", "names": "controls have names", "announce": "slide changes are announced", "handout": "text handout", "tab": "works from the keyboard alone", "font": "large browser font", "disk": "opens with a double click",
    "print": "prints every slide", "edit": "edits and saves", "audience-copy": "shares a copy without notes", "comment": "asks for changes", "router": "leaves the host page alone",
}


def words(value: Any) -> list[str]:
    """The pieces of a text that must be readable: what is left around its math."""
    value = _shown(value)
    return [part.strip() for part in MATH.split(str(value if value is not None else "").replace("\\$", "$")) if len(part.strip()) > 1]


def expected(slide: dict[str, Any]) -> list[str]:
    """Everything the plan puts on this slide, to be found on screen."""
    found: list[Any] = []

    def table(source: dict[str, Any]) -> None:
        found.extend(source.get("headers") or [])
        for row in source.get("rows") or []:
            found.extend(row["cells"] if isinstance(row, dict) else row)
        found.append(source.get("caption"))

    def metrics(items: Any) -> None:
        for item in items or []:
            found.extend([item.get("label"), item.get("value"), item.get("detail")])

    blocks = slide.get("contentBlocks") or []
    for block in blocks:
        content, kind = block.get("content"), block["type"]
        if kind in {"label", "heading", "hero-text", "text", "callout", "quote"}:
            found += [content, block.get("attribution")]
        elif kind in {"bullets", "timeline"}:
            found += [item.get("text") if isinstance(item, dict) else item for item in content]
        elif kind in {"metric-grid", "metric"}:
            metrics(content if isinstance(content, list) else [content])
        elif kind == "table":
            table(content)
        elif kind == "equation":
            found.append(block.get("explanation"))
        elif kind == "figure":
            found.append(content.get("caption"))
        elif kind == "scene":
            found += re.findall(r"<text[^>]*>([^<]+)</text>", content["svg"])
        elif kind == "chart":
            rows = (content.get("frames") or [content])[-1].get("data") or []
            found += [row["label"] for row in rows] + [row["value"] for row in rows] + [series["name"] for series in content.get("series") or []]
    if not blocks:
        found += [slide.get("title"), slide.get("subtitle"), slide.get("keyMessage"), slide.get("equationExplain"), slide.get("callout")]
        found += [item.get("text") if isinstance(item, dict) else item for item in slide.get("bullets") or []] + list(slide.get("timelineSteps") or [])
        metrics(slide.get("metrics"))
        table(slide.get("table") or {})
        for side in ("comparisonLeft", "comparisonRight"):
            found += [(slide.get(side) or {}).get("label"), *((slide.get(side) or {}).get("items") or [])]
        found.append((slide.get("visual") or {}).get("caption"))
    return [word for item in found for word in words(item)]


def build_react(root: Path, modules: Path | None) -> Path:
    """Both React outputs, built once; the page of each person hands its deck to the bundle. Returns node_modules."""
    project, single = root / "build-project", root / "build-single"
    render_react_project([], theme="zinc-editorial", venue="iclr", title="Deck", output_dir=project)
    given = "(window as any).__DECK__"
    (project / "src/data/slideData.ts").write_text(f'import type {{ Slide }} from "../types";\nexport const slideData: Slide[] = {given}.slides;\n', encoding="utf-8")
    config = project / "src/lib/presentationConfig.ts"
    text = config.read_text(encoding="utf-8")
    for name, key in (("themePreset", "theme"), ("venuePreset", "venue"), ("deckLanguage", "language"), ("deckTitle", "title"), ("deckMotion", "motion")):
        text, count = re.subn(rf"(export const {name}(?:: \w+)? = ).*?;\n", rf"\g<1>{given}.{key};\n", text, count=1)
        assert count == 1, name
    config.write_text(text, encoding="utf-8")
    source = render_react([], theme="zinc-editorial", venue="iclr")
    for pattern, key in ((r"const slideData: Slide\[\] = \[.*?\] as unknown as Slide\[\];", "slides"), (r"const venuePreset: Venue = .*?;", "venue"), (r"const deckLanguage: string = .*?;", "language"), (r"const deckMotion: DeckMotion = .*?;", "motion"), (r"const defaultMood: Mood = .*?;", "mood")):
        source, count = re.subn(pattern, lambda match: f"{match[0].split(' = ')[0]} = {given}.{key};", source, count=1, flags=re.S)
        assert count == 1, key
    (single / "src").mkdir(parents=True, exist_ok=True)
    (single / "src/App.tsx").write_text(source, encoding="utf-8")
    (single / "src/main.tsx").write_text('import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport App from "./App";\ncreateRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);\n', encoding="utf-8")
    for name in ("package.json", "package-lock.json", "vite.config.ts", "tsconfig.json", "index.html"):
        shutil.copy(project / name, single / name)
    if modules is None:
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund", "--loglevel=error"], cwd=project, check=True)
        modules = project / "node_modules"
    for folder in (project, single):
        if not (folder / "node_modules").exists():
            (folder / "node_modules").symlink_to(modules.resolve(), target_is_directory=True)
    with ThreadPoolExecutor(2) as pool:
        for run in pool.map(lambda folder: subprocess.run(["npx", "vite", "build", "--logLevel", "error"], cwd=folder, capture_output=True, text=True), (project, single)):
            if run.returncode:
                raise SystemExit(run.stdout + run.stderr)
    return modules


def prepare(who: dict[str, Any], root: Path, katex: Path) -> dict[str, Any]:
    """Render this person's plan the way the renderer does, and list what they should find."""
    slides = normalize_latex_in_slides(normalize_plan(plan(who)))
    warnings = plan_warnings(slides) + bundle_images(slides, [root])
    title, language, motion = slides[0]["title"], deck_language(slides), {"preset": who["motion"]}
    html = render_html(slides, theme=who["theme"], venue=who["venue"], title=title, motion=motion)
    if who["offline"]:
        html = inline_katex(html, katex)
    reference = f"{who['id']}.html"
    (root / reference).write_text(html, encoding="utf-8")
    page = reference
    if who["target"] != "html":
        deck = {"slides": slides, "theme": who["theme"], "mood": who["mood"], "venue": who["venue"], "language": language, "title": title, "motion": motion}
        index = (root / f"build-{who['target']}" / "dist" / "index.html").read_text(encoding="utf-8").replace('"./assets/', f'"./build-{who["target"]}/dist/assets/')
        own = f"<script>window.__DECK__={json.dumps(deck, ensure_ascii=False).replace('<', chr(92) + 'u003c')}</script>"
        if who["offline"] and who["target"] == "single":  # an offline page brings KaTeX itself, as the single file's docs say
            own += inline_katex('<link rel="stylesheet" href="katex.min.css"><script defer src="katex.min.js"></script>', katex)
        page = f"{who['id']}-{who['target']}.html"
        (root / page).write_text(re.sub(r'<html lang="[^"]*">', f'<html lang="{language}">', index).replace("<head>", f"<head>{own}", 1), encoding="utf-8")
    return {**who, "page": page, "reference": reference, "expected": [expected(slide) for slide in slides], "titles": [slide["title"] for slide in slides], "note": words(slides[0].get("speakerNote"))[0], "warnings": warnings}


def check_pdf(path: Path, count: int) -> list[str]:
    from pypdf import PdfReader

    pages = PdfReader(path).pages
    found = [] if len(pages) == count else [f"{len(pages)} pages for {count} slides"]
    for number, page in enumerate(pages, 1):
        if abs(float(page.mediabox.width) / float(page.mediabox.height) - 1200 / 675) > 0.02:
            found.append(f"page {number} is {page.mediabox.width}×{page.mediabox.height}")
        elif len((page.extract_text() or "").strip()) < 2:
            found.append(f"page {number} is empty")
    return found[:3]


def find_playwright() -> str:
    roots = [os.environ.get("NODE_PATH"), subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip()]
    for name in ["playwright", *[str(Path(root) / "playwright") for root in roots if root]]:
        if subprocess.run(["node", "-e", f"require({json.dumps(name)})"], capture_output=True, cwd=SCRIPTS_DIR).returncode == 0:
            return name
    raise SystemExit("Playwright for Node was not found; run `npm install -g playwright` and `npx playwright install chromium`")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--only", help="Numbers of the people to run, such as 57 or 1,26,51-60")
    parser.add_argument("--sample", type=int, help="Run only the first N people; 25 covers every kind once")
    parser.add_argument("--kind", help="Run only people of this kind")
    parser.add_argument("--shots", type=Path, help="Save a screenshot of every slide in this folder")
    parser.add_argument("--node-modules", type=Path, help="Installed node_modules of the React project, instead of npm ci")
    parser.add_argument("--keep", type=Path, help="Leave the rendered decks in this folder")
    parser.add_argument("--workers", type=int, default=max(2, min(8, (os.cpu_count() or 2) * 2)))
    parser.add_argument("--json", type=Path, help="Write the full result here")
    args = parser.parse_args()
    numbers = list(range(1, 201))
    if args.only:
        numbers = [n for part in args.only.split(",") for n in range(int(part.split("-")[0]), int(part.split("-")[-1]) + 1)]
    people = [person(number) for number in numbers[: args.sample]]
    people = [who for who in people if args.kind in (None, who["kind"])]

    with tempfile.TemporaryDirectory(prefix="slider-people-", ignore_cleanup_errors=True) as folder:
        root = args.keep.resolve() if args.keep else Path(folder)
        (root / "figures").mkdir(parents=True, exist_ok=True)
        for index in range(3):
            (root / "figures" / f"panel {index}.svg").write_bytes(_svg(index))
        modules = build_react(root, args.node_modules)
        katex = modules / "katex" / "dist"
        jobs = [prepare(who, root, katex) for who in people]
        job_file, result_file = root / "jobs.json", root / "results.json"
        job_file.write_text(json.dumps({"jobs": jobs, "root": str(root), "katex": str(katex.resolve()), "workers": args.workers, "playwright": find_playwright(), "shots": str(args.shots.resolve()) if args.shots else None}, ensure_ascii=False), encoding="utf-8")
        subprocess.run(["node", str(SCRIPTS_DIR / "simulate_users.mjs"), str(job_file), str(result_file)], check=True)
        results = {result["id"]: result for result in json.loads(result_file.read_text(encoding="utf-8"))}
        for job in jobs:
            problems = results[job["id"]]["problems"]
            if "print" in job["needs"] and (root / f"{job['id']}.pdf").exists() and (wrong := check_pdf(root / f"{job['id']}.pdf", len(job["titles"]))):
                problems.setdefault("print", []).extend(wrong)
            if job["warnings"]:
                problems.setdefault("open", []).extend(job["warnings"])

    by_kind: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    by_need: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for job in jobs:
        problems = results[job["id"]]["problems"]
        by_kind[job["kind"]][0] += not problems
        by_kind[job["kind"]][1] += 1
        for need in job["needs"]:
            by_need[need][0] += need not in problems
            by_need[need][1] += 1
        if problems:
            print(f"\n#{job['id']} {job['kind']}: {job['who']} ({job['target']}, {job['language']}, {'×'.join(map(str, job['viewport']))}, {job['theme'] if job['target'] != 'single' else job['mood']})")
            for need, texts in problems.items():
                for text in texts[:6]:
                    print(f"   {need}: {text}")
    print("\nSatisfied, by kind of person")
    for kind, (good, count) in by_kind.items():
        print(f"  {good}/{count}  {kind}: {ARCHETYPES[kind]['who']}")
    print("\nMet, by need")
    for need, (good, count) in by_need.items():
        print(f"  {good}/{count}  {NEED_NAMES[need]}")
    happy = sum(not results[job["id"]]["problems"] for job in jobs)
    checks = sum(count for _, count in by_need.values())
    print(f"\n{happy} of {len(jobs)} simulated people got everything they need ({checks} needs, slowest person {max(result['seconds'] for result in results.values())} s)")
    if args.json:
        args.json.write_text(json.dumps([{**{key: job[key] for key in ("id", "kind", "target", "language", "needs")}, **results[job["id"]]} for job in jobs], ensure_ascii=False, indent=1), encoding="utf-8")
    return 0 if happy == len(jobs) else 1


if __name__ == "__main__":
    raise SystemExit(main())
