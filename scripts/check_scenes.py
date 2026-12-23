#!/usr/bin/env python3
"""Static checks for `scene` and `chart` blocks, before a browser is involved.

A cue whose target does not exist, an effect the engine does not know, or a chart without a source
fails silently on stage. This names each one. The renderer calls scene_warnings(); run it alone with

    python3 scripts/check_scenes.py slide-data.json
"""
from __future__ import annotations

import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Iterator

# Mirrors SCENE_EFFECTS and CHART_KINDS in the HTML template; check_skill_health.py compares them.
SCENE_ENTER = ("auto", "fade", "rise", "pop", "draw", "grow-up", "grow-down", "grow-right", "grow-left", "wipe", "count")
SCENE_EFFECTS = (*SCENE_ENTER, "to", "out", "dim", "undim", "spotlight", "camera", "pulse", "flow")
CHART_KINDS = ("bar", "hbar", "dot", "line", "scatter")
CUE_KEYS = {"target", "effect", "at", "dur", "stagger", "ease", "to", "from", "ride", "region", "pad", "count", "repeat", "color", "r"}
TO_KEYS = {"x", "y", "over", "arc", "scale", "rotate", "opacity", "fill", "stroke", "strokeWidth", "d", "text"}
MIN_TEXT = 14  # px on the 1200 px stage
SIMPLE = re.compile(r"^([a-zA-Z][\w-]*)?(?:#([\w-]+))?((?:\.[\w-]+)*)$")


def _local(tag: Any) -> str:
    return tag.rsplit("}", 1)[-1] if isinstance(tag, str) else ""


def parse_svg(source: Any) -> ET.Element | None:
    text = str(source or "").strip()
    text = re.sub(r"<svg\b(?![^>]*\sxmlns=)", '<svg xmlns="http://www.w3.org/2000/svg"', text, count=1, flags=re.I)
    if "xlink:" in text and "xmlns:xlink" not in text:
        text = text.replace("<svg", '<svg xmlns:xlink="http://www.w3.org/1999/xlink"', 1)
    try:
        root = ET.fromstring(text)
    except ET.ParseError:
        return None
    return root if _local(root.tag) == "svg" else None


def _matches(selector: str, root: ET.Element) -> bool | None:
    """Whether a plain selector finds anything; None when it is too rich to judge here (the browser decides)."""
    found = []
    for part in selector.split(","):
        last = re.split(r"[\s>+~]+", part.strip())[-1]
        rule = SIMPLE.match(last)
        if not last or not rule:
            return None
        tag, ident, classes = rule.group(1), rule.group(2), [c for c in rule.group(3).split(".") if c]
        found.append(any((not tag or _local(el.tag) == tag) and (not ident or el.get("id") == ident) and all(c in (el.get("class") or "").split() for c in classes)
                         for el in root.iter() if el is not root))
    return all(found)


def _beats(value: Any) -> Iterator[tuple[int, dict[str, Any], str]]:
    """(beat number, cue, beat note) for every cue, with the string and list shorthands expanded."""
    for index, entry in enumerate(value if isinstance(value, list) else [], 1):
        beat = entry if isinstance(entry, dict) else {"cues": entry}
        cues = beat.get("cues") or []
        for cue in cues if isinstance(cues, list) else [cues]:
            yield index, {"target": cue} if isinstance(cue, str) else cue, str(beat.get("note") or "")


def _scene(content: dict[str, Any], where: str) -> Iterator[str]:
    root = parse_svg(content.get("svg"))
    if root is None:
        yield f"{where} svg does not parse; give one valid <svg> element."
        return
    box = re.split(r"[\s,]+", (root.get("viewBox") or "").strip())
    if len(box) != 4 or not all(re.fullmatch(r"-?[\d.]+(?:e-?\d+)?", v) for v in box) or float(box[2]) <= 0:
        yield f"{where} svg needs a viewBox of four numbers; without it nothing is drawn."
        return
    if not str(content.get("alt") or "").strip():
        yield f"{where} has no alt; say what the finished scene shows."
    if any(_local(el.tag) in ("foreignObject", "script", "animate", "animateTransform", "set") for el in root.iter()):
        yield f"{where} uses <foreignObject>, <script>, or SMIL; those are removed. Use <text> and beats."
    sizes = [float(m.group(1)) for el in root.iter() if _local(el.tag) == "text" for m in [re.match(r"([\d.]+)(?:px)?$", el.get("font-size") or "")] if m]
    scale = 1088 / float(box[2])  # a full-width scene; half-width ones are smaller still
    if sizes and min(sizes) * scale < MIN_TEXT - 0.5:
        yield f"{where} has {min(sizes):g}-unit text, about {min(sizes) * scale:.0f} px on stage; use at least {MIN_TEXT / scale:.0f} units."
    beats = content.get("beats") if isinstance(content.get("beats"), list) else []
    if len(beats) > 8:
        yield f"{where} has {len(beats)} beats; more than 8 presses on one slide loses the audience. Split it."
    for index, cue, _note in _beats(beats):
        at = f"{where} beat {index}"
        if not isinstance(cue, dict):
            yield f"{at} has a cue that is neither a selector nor an object."
            continue
        effect = cue.get("effect") or ("to" if cue.get("to") else "auto")
        if effect not in SCENE_EFFECTS:
            yield f"{at} effect {effect!r} is unknown; choose one of {', '.join(SCENE_EFFECTS)}."
            continue
        unknown = sorted(set(cue) - CUE_KEYS)
        if unknown:
            yield f"{at} ignores {', '.join(unknown)}."
        target = cue.get("target")
        if not target and effect not in ("camera", "undim"):
            yield f"{at} {effect} has no target."
        elif isinstance(target, str) and _matches(target, root) is False:
            yield f"{at} target {target!r} matches nothing in the svg."
        when = cue.get("at")
        if when is not None and not isinstance(when, (int, float)) and not re.fullmatch(r"\s*[+<]\s*-?\d*(?:\.\d+)?\s*", str(when)):
            yield f'{at} at {when!r} must be milliseconds, "+N" (after the previous cue ends), or "<N" (after it starts).'
        if effect == "to":
            to = cue.get("to")
            if not isinstance(to, dict) or not to:
                yield f"{at} to needs at least one of {', '.join(sorted(TO_KEYS))}."
            elif set(to) - TO_KEYS:
                yield f"{at} to ignores {', '.join(sorted(set(to) - TO_KEYS))}."


def _number(value: Any) -> float | None:
    try:
        return float(str(value).replace(",", ""))
    except ValueError:
        return None


def _chart(content: dict[str, Any], where: str) -> Iterator[str]:
    kind = content.get("kind")
    if kind not in CHART_KINDS:
        yield f"{where} kind {kind!r} is unknown; choose one of {', '.join(CHART_KINDS)}."
        return
    if not str(content.get("source") or "").strip():
        yield f"{where} has no source; name the table, figure, or page the numbers come from."
    if kind in ("line", "scatter"):
        series = [s for s in content.get("series") or [] if isinstance(s, dict)]
        if not series:
            yield f"{where} needs series: [{{name, points: [[x, y], …]}}]."
        for item in series:
            bad = [p for p in item.get("points") or [] if not isinstance(p, (list, tuple)) or len(p) < 2 or _number(p[0]) is None or _number(p[1]) is None]
            if bad or not item.get("points"):
                yield f"{where} series {item.get('name')!r} has {len(bad) or 'no'} usable-point problem(s); each point is [x, y]."
        if len(series) > 5:
            yield f"{where} has {len(series)} series; keep the ones the claim needs (at most 5)."
        for key in ("x", "y"):
            if not (isinstance(content.get(key), dict) and content[key].get("label")):
                yield f"{where} {key} axis has no label."
        return
    frames = [f.get("data") or [] for f in content.get("frames") or [] if isinstance(f, dict)] or [content.get("data") or []]
    rows = [row for frame in frames for row in frame if isinstance(row, dict)]
    if not rows:
        yield f"{where} needs data: [{{label, value}}]."
        return
    missing = [str(row.get("label")) for row in rows if row.get("value") is not None and _number(row.get("value")) is None]
    if missing:
        yield f"{where} values are not numbers for {', '.join(missing)}; put units in \"unit\"."
    if max(len(frame) for frame in frames) > 10:
        yield f"{where} has {max(len(frame) for frame in frames)} rows; show at most 10 and leave the rest to the paper."
    if not any(row.get("highlight") for row in rows):
        yield f"{where} highlights no row; mark the result the title is about with \"highlight\": true."
    values = [v for row in rows if (v := _number(row.get("value"))) is not None]
    if kind in ("bar", "hbar") and len(values) > 1 and min(values) > 0 and (max(values) - min(values)) / max(values) < 0.04:
        yield f"{where} bars start at zero and differ by under 4%; \"kind\": \"dot\" shows the gap honestly on its own axis."


def scene_warnings(slides: list[dict[str, Any]]) -> list[str]:
    warnings: list[str] = []
    for number, slide in enumerate(slides, 1):
        for index, block in enumerate((slide.get("contentBlocks") if isinstance(slide, dict) else None) or []):
            if not isinstance(block, dict) or block.get("type") not in ("scene", "chart"):
                continue
            where = f"{block['type']}: s{number:02d} contentBlocks.{index}"
            content = block.get("content")
            if not isinstance(content, dict):
                warnings.append(f"{where} content must be an object.")
                continue
            warnings.extend((_scene if block["type"] == "scene" else _chart)(content, where))
        for entry in (slide.get("revealOrder") if isinstance(slide, dict) else None) or []:
            beat = entry.get("beat") if isinstance(entry, dict) else None
            blocks = slide.get("contentBlocks") or []
            if beat is not None:
                rule = re.fullmatch(r"contentBlocks\.(\d+)", str(beat))
                if not rule or int(rule.group(1)) >= len(blocks) or blocks[int(rule.group(1))].get("type") not in ("scene", "chart"):
                    warnings.append(f"scene: s{number:02d} revealOrder beat {beat!r} is not a scene or chart block.")
    return warnings


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    slides = data.get("slideData") if isinstance(data, dict) else data
    if not isinstance(slides, list):
        print("The plan needs a 'slideData' array.")
        return 2
    found = scene_warnings(slides)
    print("\n".join(found) or "ok: scenes and charts")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
