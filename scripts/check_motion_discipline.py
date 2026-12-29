#!/usr/bin/env python3
"""Check the motion discipline shared by the three engines, and audit a plan's pacing.

The discipline (references/motion-graphics.md): one motion vocabulary declared as
MOTION_TOKENS in every engine, item and line staggers of 50-80 ms, transitions that
overlap instead of leaving an empty frame, a result hold before the next move, exits
and long travels that take long enough to read as smooth, and stillness while the
audience reads. This script verifies the tokens agree across the HTML deck, the React
project, and the single-file component, that the CSS variables mirror them, and that
no engine reintroduces a slow stagger, an endless ambient loop, or `transition: all`.

With --slide-data it also audits a plan: each slide's minimum reading dwell
(0.5 s + CJK characters / 4.5 + English words / 3, after the reveal settles), slides
too dense to hold, and break transitions (wipe, curtain, zoom, glitch, pixel) used
so often or so close together that they stop reading as a break.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENGINES = {
    "HTML engine": "assets/html-slideshow-starter/paper-presentation.html",
    "React engine": "assets/react-project-starter/src/lib/motion.ts",
    "React component": "assets/react-slideshow-starter/App.tsx",
}
STYLES = {
    "HTML engine": "assets/html-slideshow-starter/paper-presentation.html",
    "React engine": "assets/react-project-starter/src/styles.css",
    "React component": "assets/react-slideshow-starter/App.tsx",
}
RANGES = {  # token -> (low, high) in ms, zeta unitless
    "staggerItem": (50, 80), "staggerLine": (50, 80), "overlap": (200, 500),
    "nearStill": (300, 500), "holdResult": (600, 1000), "holdReadBase": (300, 800),
    "exitMin": (400, 900), "travelMin": (600, 1200),
    "springZeta": (0.7, 0.95), "popZeta": (0.45, 0.75),
}
CSS_VARS = {  # css variable -> token it mirrors (ms values)
    "--motion-stagger-item": "staggerItem", "--motion-stagger-line": "staggerLine",
    "--motion-overlap": "overlap", "--motion-near-still": "nearStill",
    "--motion-hold-result": "holdResult", "--motion-exit-min": "exitMin",
    "--motion-travel-min": "travelMin",
}
BREAK_TRANSITIONS = {"wipe", "curtain", "zoom", "glitch", "pixel", "doors", "slices", "circle"}
CJK = re.compile(r"[⺀-鿿豈-﫿︰-﹏＀-￯가-힯]")


def read(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


def parse_tokens(text: str) -> dict[str, float] | None:
    match = re.search(r"MOTION_TOKENS\s*=\s*\{([^}]*)\}", text)
    if not match:
        return None
    return {k: float(v) for k, v in re.findall(r"(\w+):\s*([\d.]+)", match.group(1))}


def engine_failures() -> list[str]:
    failures: list[str] = []
    tokens: dict[str, dict[str, float]] = {}
    for label, rel in ENGINES.items():
        text = read(rel)
        found = parse_tokens(text)
        if found is None:
            failures.append(f"{label} declares no MOTION_TOKENS")
            continue
        tokens[label] = found
        for name, (low, high) in RANGES.items():
            value = found.get(name)
            if value is None:
                failures.append(f"{label} MOTION_TOKENS is missing {name}")
            elif not low <= value <= high:
                failures.append(f"{label} MOTION_TOKENS.{name}={value:g} is outside {low:g}-{high:g}")
        # The spring/pop vocabulary must use the declared damping ratios.
        for name in ("springZeta", "popZeta"):
            zeta = found.get(name)
            if zeta is not None and not re.search(rf"spring\(0?{re.escape(f'{zeta:g}'.lstrip('0'))}\b|motionSpring\(0?{re.escape(f'{zeta:g}'.lstrip('0'))}\b", text):
                failures.append(f"{label} does not build its {name} curve from zeta {zeta:g}")
        # Staggers are declared, not re-typed: a literal delay step above 80 ms
        # makes items trickle in instead of arriving as one gesture.
        for step in re.findall(r"delay:\s*[^,}]*\bi\s*\*\s*(\d+)", text):
            if int(step) > 80:
                failures.append(f"{label} has a literal stagger step of {step} ms; use MOTION_TOKENS")
        # Stillness while reading: no endless ambient loops, no transition: all.
        if re.search(r"animation[^;{}]*\binfinite\b|iterations:\s*Infinity", text):
            failures.append(f"{label} runs an endless animation; holds must be still")
        if re.search(r"transition:\s*all\b", text):
            failures.append(f"{label} uses transition: all")
    labels = list(tokens)
    for other in labels[1:]:
        if tokens[other] != tokens[labels[0]]:
            failures.append(f"MOTION_TOKENS differ: {labels[0]} {tokens[labels[0]]} vs {other} {tokens[other]}")
    reference = tokens.get(labels[0], {}) if labels else {}
    for label, rel in STYLES.items():
        text = read(rel)
        for var, token in CSS_VARS.items():
            match = re.search(rf"{re.escape(var)}:\s*([\d.]+)ms", text)
            if not match:
                failures.append(f"{label} styles are missing {var}")
            elif token in reference and float(match.group(1)) != reference[token]:
                failures.append(f"{label} {var}={match.group(1)}ms differs from MOTION_TOKENS.{token}={reference[token]:g}")
        if re.search(r"transition:\s*all\b", text):
            failures.append(f"{label} styles use transition: all")
    return failures


def slide_text(slide: dict) -> str:
    parts: list[str] = []

    def walk(value: object) -> None:
        if isinstance(value, str):
            parts.append(value)
        elif isinstance(value, list):
            for item in value:
                walk(item)
        elif isinstance(value, dict):
            for key, item in value.items():
                if key not in {"speakerNote", "note", "source", "alt", "id", "layout", "pageRole", "transition", "motion", "morph", "accent"}:
                    walk(item)

    for key in ("title", "subtitle", "keyMessage", "bullets", "contentBlocks", "metrics"):
        if key in slide:
            walk(slide[key])
    return " ".join(parts)


def reading_hold_seconds(text: str) -> float:
    """Seconds a revealed line stays readable: 0.5 + CJK/4.5 + English words/3."""
    cjk = len(CJK.findall(text))
    words = len(re.findall(r"[A-Za-z][A-Za-z'-]*", CJK.sub(" ", text)))
    return 0.5 + cjk / 4.5 + words / 3


def plan_warnings(plan: dict) -> tuple[list[str], list[dict]]:
    warnings: list[str] = []
    dwell: list[dict] = []
    slides = plan.get("slideData") or plan.get("slides") or []
    breaks: list[int] = []
    for index, slide in enumerate(slides, 1):
        if not isinstance(slide, dict):
            continue
        hold = reading_hold_seconds(slide_text(slide))
        dwell.append({"slide": index, "title": str(slide.get("title", ""))[:60], "minDwellSeconds": round(hold, 1)})
        if hold > 14:
            warnings.append(
                f"Slide {index} needs about {hold:.0f} s of reading dwell; split it or move detail to speaker notes instead of speeding motion up"
            )
        transition = slide.get("transition")
        if transition in BREAK_TRANSITIONS and not slide.get("accent"):
            breaks.append(index)
    for first, second in zip(breaks, breaks[1:]):
        if second - first <= 2:
            warnings.append(
                f"Break transitions on slides {first} and {second} sit too close; a break only reads as a break at a section turn"
            )
    if len(breaks) > max(2, len(slides) // 6):
        warnings.append(f"{len(breaks)} break transitions in {len(slides)} slides; reserve them for section turns and accent slides")
    return warnings, dwell


def main() -> None:
    parser = argparse.ArgumentParser(description="Check motion discipline tokens and, optionally, a plan's pacing")
    parser.add_argument("--slide-data", help="slide plan JSON to audit for reading dwell and break transitions")
    parser.add_argument("--fail-on", choices=("failure", "warning"), default="failure")
    args = parser.parse_args()
    failures = engine_failures()
    warnings: list[str] = []
    dwell: list[dict] = []
    if args.slide_data:
        plan = json.loads(Path(args.slide_data).read_text(encoding="utf-8"))
        warnings, dwell = plan_warnings(plan)
    report = {"failures": failures, "warnings": warnings, "ok": not failures}
    if dwell:
        report["dwell"] = dwell
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if failures or (args.fail_on == "warning" and warnings):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
