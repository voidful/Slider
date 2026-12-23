#!/usr/bin/env python3
"""Read a slide plan, bundle its local images, and name the fields the decks would ignore."""
from __future__ import annotations

import argparse
import base64
import difflib
import json
import mimetypes
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import unquote

LAYOUTS = (
    "cover", "takeaway", "experiment-headline", "problem-framing", "prior-gap", "contribution", "bullets", "objective",
    "split", "diagram", "method-overview", "ablation", "qualitative-evidence",
    "metrics", "hero-stat", "result-table", "result-table-focus", "table-focus", "comparison", "timeline", "limitations",
)
BLOCKS = (
    "label", "heading", "hero-text", "text", "bullets", "figure", "metric", "metric-grid", "table", "equation", "callout",
    "quote", "comparison", "timeline", "scene", "chart", "spacer", "custom-html",
)
ATMOSPHERES = ("warm", "cool", "vibrant", "dramatic", "minimal", "editorial")
PATH_STEP = re.compile(r"[^.]+")


class PlanError(ValueError):
    """The plan cannot be read; the message says where and what to do."""


class Written(float):
    """A number that remembers how the plan wrote it, because a deck must show 92.0 where the paper reports 92.0."""

    def __new__(cls, text: str) -> "Written":
        number = super().__new__(cls, text)
        number.text = text
        return number


def _shown(value: Any) -> Any:
    """A decimal whose last digit is zero as text; JavaScript would print 92.0 as 92."""
    if not isinstance(value, float):
        return value
    text = getattr(value, "text", repr(float(value)))
    return text if re.fullmatch(r"-?\d+\.\d*0", text) else value


def _shown_values(items: Any) -> Any:
    return [{**item, "value": _shown(item["value"])} if isinstance(item, dict) and "value" in item else item for item in items] if isinstance(items, list) else items


def load_plan(path: Path) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Return (payload, slides) for {"meta": …, "slideData": […]} or a bare list of slides."""
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise PlanError(f"Cannot read {path}: {exc.strerror}") from exc
    except UnicodeDecodeError as exc:
        raise PlanError(f"{path} is not UTF-8 text; save it as UTF-8") from exc
    try:
        data = json.loads(text, parse_float=Written)
    except json.JSONDecodeError as exc:
        line = text.splitlines()[exc.lineno - 1].strip() if text.strip() else ""
        hint = " Double every backslash in LaTeX, as in \"\\\\frac{a}{b}\"." if "escape" in exc.msg else ""
        raise PlanError(f"{path} is not valid JSON at line {exc.lineno}, column {exc.colno}: {exc.msg}.{hint} Near: {line[max(0, exc.colno - 40):exc.colno + 40]!r}") from exc
    payload = data if isinstance(data, dict) else {}
    slides = data.get("slideData") if isinstance(data, dict) else data
    if not isinstance(slides, list):
        raise PlanError(f"{path} needs a \"slideData\" array, or to be a JSON array of slides")
    for index, slide in enumerate(slides, 1):
        if not isinstance(slide, dict):
            raise PlanError(f"Slide {index} in {path} is {type(slide).__name__}, not an object")
    return payload, slides


HANS = "们这为对学习训练数据实验结论问题时间图网络层变换优势现进处将来动态么说应该"
HANT = "訓練習數據驗結論問題時間圖網絡層變換優勢現進處將來動態們這為對學實麼說應該"


# The same words as SMALL_WORDS in the HTML deck; the language whose small words appear most wins, English unless another is clear.
SMALL_WORDS = {
    "en": "the of and to in is we for with are that on not from by as",
    "de": "der die das und ist nicht ein eine einen für mit wir von den auf sind wird werden im zu",
    "fr": "le la les des est une et nous pour dans avec du sur que pas sont ce qui au",
    "es": "el los las una es y que para con del se en son lo más no por un",
    "pt": "o os uma é não para com do da em que são mais por um as dos",
    "it": "il gli una è non per con del della che sono di più nel un la",
}


def _latin_language(text: str) -> str:
    words = re.findall(r"[^\W\d_]+", text.lower())
    hits = {tag: sum(word in set(small.split()) for word in words) for tag, small in SMALL_WORDS.items()}
    best = max((tag for tag in hits if tag != "en"), key=lambda tag: hits[tag])
    return best if hits[best] >= 4 and hits[best] > len(words) * 0.08 and hits[best] > hits["en"] * 1.5 else "en"


def deck_language(slides: list[dict[str, Any]], stated: Any = None) -> str:
    """The deck's language tag: the one the plan states, else read from the script of its text (deckLanguage() in the HTML deck)."""
    blocks = lambda slide: " ".join(block["content"] for block in slide.get("contentBlocks") or [] if isinstance(block, dict) and isinstance(block.get("content"), str))
    text = " ".join(f"{slide.get('title') or ''} {slide.get('keyMessage') or ''} {' '.join(item for item in slide.get('bullets') or [] if isinstance(item, str))} {blocks(slide)}" for slide in slides)
    count = lambda pattern: len(re.findall(pattern, text))
    han = "zh-Hans" if count(f"[{HANS}]") > count(f"[{HANT}]") else "zh-Hant"
    stated = str(stated or "").strip()
    if stated:
        for pattern, tag in ((r"简|zh-?(cn|sg|hans)", "zh-Hans"), (r"繁|正體|zh-?(tw|hk|mo|hant)", "zh-Hant"), (r"中文|^zh|chinese", han), (r"日本|^ja|japanese", "ja"), (r"한국|^ko|korean", "ko")):
            if re.search(pattern, stated, re.IGNORECASE):
                return tag
        return stated if re.fullmatch(r"[a-z]{2,3}(-[A-Za-z]+)?", stated) else "en"
    cjk = count("[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]")
    if cjk <= len(text) * 0.12:
        return _latin_language(text)
    if count("[\uac00-\ud7af]") > cjk * 0.4:
        return "ko"
    return "ja" if count("[\u3040-\u30ff]") > cjk * 0.15 else han


def _closest(value: Any, known: tuple[str, ...]) -> str:
    match = difflib.get_close_matches(str(value), known, 1)
    return f"; did you mean {match[0]!r}?" if match else ""


TEXT_BLOCKS = {"label", "heading", "hero-text", "text", "callout", "quote"}
SPREAD_BLOCKS = {"metric", "table", "figure", "comparison", "scene", "chart"}
BLOCK_KEYS = {"type", "content", "placement", "style", "emphasis", "explanation", "attribution", "size", "morph", "id"}


def _camel(name: str) -> str:
    return re.sub(r"_([a-z0-9])", lambda match: match[1].upper(), name) if re.fullmatch(r"[a-z]+(?:_[a-z0-9]+)+", name) else name


def _text(value: Any) -> Any:
    """The words of a value written as text, as { text }, or as { label, detail }."""
    if isinstance(value, dict):
        for key in ("text", "quote", "content", "body"):
            if isinstance(value.get(key), (str, int, float)):
                return value[key]
        words = [str(value[key]) for key in ("label", "title", "name", "value", "detail", "description") if value.get(key) not in (None, "")]
        return ": ".join(words[:2]) if words else ""
    return " ".join(str(_text(item)) for item in value) if isinstance(value, list) else value


def _items(value: Any) -> list[Any]:
    return value if isinstance(value, list) else [] if value in (None, "") else [value]


def _bullets(value: Any) -> list[Any]:
    return [item if isinstance(item, str) or isinstance(item, dict) and isinstance(item.get("text"), str) else str(_text(item)) for item in _items(value)]


def _table(table: dict[str, Any]) -> dict[str, Any]:
    """Rows keyed by column name become lists of cells."""
    headers = table.get("headers") or table.get("columns") or []
    rows = _items(table.get("rows"))
    if not headers and rows and isinstance(rows[0], dict) and "cells" not in rows[0]:
        headers = [key for key in rows[0] if key not in {"best", "highlight"}]
    headers = [_text(head) for head in headers]
    table = {**table, "headers": headers, "rows": [row if not isinstance(row, dict) or "cells" in row else {"cells": [row.get(head, "") for head in headers], **{key: row[key] for key in ("best", "highlight") if key in row}} for row in rows]}
    table["rows"] = [{**row, "cells": [_shown(cell) for cell in row["cells"]]} if isinstance(row, dict) and isinstance(row.get("cells"), list) else [_shown(cell) for cell in row] if isinstance(row, list) else row for row in table["rows"]]
    table.pop("columns", None)
    return table


def _block(block: Any) -> Any:
    if isinstance(block, str):
        return {"type": "text", "content": block}
    if not isinstance(block, dict):
        return block
    kind = block.get("type")
    own = {key: value for key, value in block.items() if key not in BLOCK_KEYS}
    if "content" not in block and own:
        if kind in SPREAD_BLOCKS:  # its fields were written next to `type`
            block = {**{key: value for key, value in block.items() if key in BLOCK_KEYS}, "content": own}
        else:
            for key in ("text", "items", "bullets", "steps", "metrics", "equation", "latex", "html"):
                if key in own:
                    block = {**{name: value for name, value in block.items() if name != key}, "content": own[key]}
                    break
    content = block.get("content")
    if kind == "text" and isinstance(content, list):
        return {**block, "type": "bullets", "content": _bullets(content)}
    if kind in TEXT_BLOCKS and isinstance(content, (dict, list)):
        block = {**block, "content": _text(content)}
        if isinstance(content, dict):
            by = content.get("attribution") or content.get("author") or content.get("source")
            if kind == "quote" and by:
                block.setdefault("attribution", _text(by))
            if content.get("style") or content.get("tone"):
                block.setdefault("style", content.get("style") or content.get("tone"))
    elif kind == "bullets":
        block = {**block, "content": _bullets(content)}
    elif kind == "timeline":
        block = {**block, "content": [_text(step) for step in _items(content.get("steps") if isinstance(content, dict) else content)]}
    elif kind == "equation" and isinstance(content, dict):
        block = {**block, "content": next((content[key] for key in ("tex", "latex", "equation", "content") if content.get(key)), "")}
        if content.get("explanation") or content.get("caption"):
            block.setdefault("explanation", content.get("explanation") or content.get("caption"))
    elif kind == "metric-grid" and isinstance(content, dict):
        block = {**block, "content": _items(content.get("metrics") or content.get("items"))}
    elif kind == "figure" and isinstance(content, str):
        block = {**block, "content": {"src": content}}
    elif kind == "table" and isinstance(content, dict):
        block = {**block, "content": _table(content)}
    elif kind == "chart" and isinstance(content, dict):
        shown = {key: _shown_values(value) if key == "data" else value for key, value in content.items()}
        if isinstance(content.get("frames"), list):
            shown["frames"] = [{**frame, "data": _shown_values(frame["data"])} if isinstance(frame, dict) and "data" in frame else frame for frame in content["frames"]]
        block = {**block, "content": shown}
    if kind in {"metric", "metric-grid"}:
        value = block.get("content")
        block = {**block, "content": _shown_values(value) if isinstance(value, list) else _shown_values([value])[0]}
    return block


MATH = re.compile(r"(\$\$.+?\$\$|(?<!\\)\$[^$\n]+\$|\\\(.+?\\\)|\\\[.+?\\\])", re.S)
MARKDOWN = (
    re.compile(r"(?<![A-Za-z0-9*])\*{3}(?=[^\s*])([^*\n]+?)(?<=[^\s*])\*{3}(?![A-Za-z0-9*])"),
    re.compile(r"(?<![A-Za-z0-9*])\*\*(?=[^\s*])([^*\n]+?)(?<=[^\s*])\*\*(?![A-Za-z0-9*])"),
    re.compile(r"(?<![\w*])\*(?=[^\s*])([^*\n]+?)(?<=[^\s*])\*(?![\w*])"),
    re.compile(r"(?<!`)`(?!`)([^`\n]+)`(?!`)"),
)
NOT_TEXT = {"id", "src", "svg", "equation", "tex", "latex", "customCSS", "gridTemplate", "revealOrder", "motion", "morph", "transition", "mood", "layout", "type", "atmosphere"}


def _without_markdown(value: Any, key: str = "") -> Any:
    """Slides are plain text, so **bold**, *italic*, and `code` would show their markers. The words stay, and math is left alone."""
    if key in NOT_TEXT:
        return value
    if isinstance(value, str):
        if "*" not in value and "`" not in value:
            return value
        parts = MATH.split(value)
        for number in range(0, len(parts), 2):
            for pattern in MARKDOWN:
                parts[number] = pattern.sub(r"\1", parts[number])
        return "".join(parts)
    if isinstance(value, list):
        return [_without_markdown(item) for item in value]
    if isinstance(value, dict):
        if value.get("type") in ("equation", "custom-html", "scene"):
            return value
        return {name: _without_markdown(item, name) for name, item in value.items()}
    return value


def normalize_plan(slides: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Read the common ways to write a field and give every deck the one it knows. Nothing is dropped."""
    result = []
    for source in slides:
        slide = {(_camel(key) if _camel(key) not in source else key): value for key, value in source.items()}
        slide["title"] = str(_text(slide.get("title")) or "")
        blocks = slide.get("contentBlocks")
        if blocks:
            slide["contentBlocks"] = [_block(block) for block in _items(blocks)]
        elif not slide.get("layout"):
            slide["layout"] = "bullets"
        for key in ("subtitle", "keyMessage", "speakerNote", "callout", "equationExplain", "figureLabel", "label"):
            if key in slide and not isinstance(slide[key], str):
                slide[key] = "" if slide[key] is None else str(_text(slide[key]))
        if "bullets" in slide:
            slide["bullets"] = _bullets(slide["bullets"])
            if slide["bullets"] and all(re.match(r"[-*•]\s+\S", str(item)) for item in slide["bullets"]):
                slide["bullets"] = [re.sub(r"^[-*•]\s+", "", item) for item in slide["bullets"]]  # the slide draws its own bullets
        if isinstance(slide.get("metrics"), dict):
            slide["metrics"] = [{"label": key, "value": value} for key, value in slide["metrics"].items()] if "value" not in slide["metrics"] else [slide["metrics"]]
        if "metrics" in slide:
            slide["metrics"] = _shown_values(slide["metrics"])
        if isinstance(slide.get("visual"), str):
            slide["visual"] = {"src": slide["visual"]}
        if isinstance(slide.get("table"), dict):
            slide["table"] = _table(slide["table"])
        if isinstance(slide.get("equation"), dict):
            block = _block({"type": "equation", "content": slide["equation"]})
            slide["equation"] = block["content"]
            slide.setdefault("equationExplain", block.get("explanation", ""))
        if "timelineSteps" in slide:
            slide["timelineSteps"] = [_text(step) for step in _items(slide["timelineSteps"])]
        for key in ("comparisonLeft", "comparisonRight"):
            if key in slide and (not isinstance(slide[key], dict) or not isinstance(slide[key].get("items", []), list)):
                side = slide[key] if isinstance(slide[key], dict) else {"items": slide[key]}
                slide[key] = {**side, "items": [_text(item) for item in _items(side.get("items"))]}
        result.append(_without_markdown(slide))
    return result


def reveal_targets(slide: dict[str, Any]) -> list[str]:
    """What revealOrder can reveal on this slide (availableRevealTargets() in the HTML deck)."""
    blocks = slide.get("contentBlocks") or []
    if blocks:
        return [f"contentBlocks.{index}" for index in range(len(blocks))]
    targets = ["keyMessage"] if slide.get("keyMessage") else []
    targets += [f"{name}.{index}" for name in ("bullets", "metrics") for index in range(len(slide.get(name) or []))]
    rows = (slide.get("table") or {}).get("rows") or slide.get("tableRows") or []
    targets += [f"table.rows.{index}" for index in range(len(rows))]
    fields = {"visual": (slide.get("visual") or {}).get("src") or slide.get("figureLabel"), "comparison": slide.get("comparisonLeft") or slide.get("comparisonRight"), "timeline": slide.get("timelineSteps"), "equation": slide.get("equation"), "callout": slide.get("callout")}
    return targets + [name for name, value in fields.items() if value]


def _has_path(slide: dict[str, Any], path: str) -> bool:
    if path in {"visual", "title", "visual.image"}:
        return True
    value: Any = slide
    for step in PATH_STEP.findall(path):
        if isinstance(value, list) and step.isdigit() and int(step) < len(value):
            value = value[int(step)]
        elif isinstance(value, dict) and step in value:
            value = value[step]
        else:
            return False
    return True


def plan_warnings(slides: list[dict[str, Any]]) -> list[str]:
    """Fields a deck would skip without a word: unknown layouts and blocks, and presenter steps that point at nothing."""
    warnings: list[str] = []
    for index, slide in enumerate(slides, 1):
        say = lambda text, n=index: warnings.append(f"plan: s{n:02d} {text}")
        blocks = slide.get("contentBlocks") or []
        layout = slide.get("layout")
        if not blocks and layout and layout not in LAYOUTS:
            say(f"layout {layout!r} is unknown, so the slide is set as plain text{_closest(layout, LAYOUTS)}")
        atmosphere = slide.get("atmosphere")
        if atmosphere and atmosphere not in ATMOSPHERES:
            say(f"atmosphere {atmosphere!r} is unknown and has no effect{_closest(atmosphere, ATMOSPHERES)}")
        for number, block in enumerate(blocks):
            kind = block.get("type") if isinstance(block, dict) else None
            if kind not in BLOCKS:
                say(f"contentBlocks.{number} has the unknown type {kind!r} and is shown as text{_closest(kind, BLOCKS)}")
        targets = reveal_targets(slide)
        for step in slide.get("revealOrder") or []:
            item = step if isinstance(step, dict) else {"reveal": step}
            if "beat" in item:
                match = re.fullmatch(r"contentBlocks\.(\d+)", str(item["beat"]).strip())
                if not match or int(match[1]) >= len(blocks) or blocks[int(match[1])].get("type") not in ("scene", "chart"):
                    say(f"revealOrder plays a beat of {item['beat']!r}, which is not a scene or chart; the step is skipped")
            elif "focus" in item:
                region = item.get("region")
                if not _has_path(slide, str(item["focus"]).strip()):
                    say(f"revealOrder focuses on {item['focus']!r}, which is not on the slide; the step would dim everything")
                if region is not None and not (isinstance(region, list) and len(region) == 4 and all(isinstance(value, (int, float)) and 0 <= value <= 1 for value in region)):
                    say(f"revealOrder has the focus region {region!r}; write [x, y, width, height] as fractions of the figure, each from 0 to 1")
            elif item.get("reveal") not in targets:
                say(f"revealOrder reveals {item.get('reveal')!r}, which is not on the slide, so the step is skipped. Available: {', '.join(targets) or 'nothing'}")
    return warnings


def _image_holders(slide: dict[str, Any]) -> list[dict[str, Any]]:
    holders = [slide.get("visual")] + [block.get("content") for block in slide.get("contentBlocks") or [] if isinstance(block, dict) and block.get("type") == "figure"]
    return [holder for holder in holders if isinstance(holder, dict) and isinstance(holder.get("src"), str)]


def bundle_images(slides: list[dict[str, Any]], folders: list[Path]) -> list[str]:
    """Replace every image path that names a local file with its data URI, in place, so the deck is one portable file.

    Paths are looked up from each folder in turn. Web addresses and data URIs stay. Returns warnings for files that are missing.
    """
    warnings: list[str] = []
    cache: dict[Path, str] = {}
    for index, slide in enumerate(slides, 1):
        for holder in _image_holders(slide):
            source = holder["src"].strip()
            if not source or re.match(r"(?:[a-z][a-z0-9+.-]+:|//)", source, re.IGNORECASE):
                continue
            name = unquote(source.split("?")[0].split("#")[0])
            found = next((path for folder in folders if (path := (folder / name).resolve()).is_file()), None)
            if found is None:
                warnings.append(f"image: s{index:02d} {source!r} was not found next to the plan or in {Path.cwd()}, so the figure will be broken")
                continue
            if found not in cache:
                kind = mimetypes.guess_type(found.name)[0] or ""
                if not kind.startswith("image/"):
                    warnings.append(f"image: s{index:02d} {source!r} is not an image a browser can show; export it as PNG, JPEG, WebP, or SVG")
                    continue
                cache[found] = f"data:{kind};base64,{base64.b64encode(found.read_bytes()).decode('ascii')}"
                if len(cache[found]) > 6_000_000:
                    warnings.append(f"image: s{index:02d} {source!r} is {found.stat().st_size / 1e6:.0f} MB; a figure of about 2400 pixels across is sharp on any projector and loads faster")
            holder["src"] = cache[found]
    return warnings


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("plan", type=Path, help="Slide plan JSON")
    args = parser.parse_args()
    try:
        _, slides = load_plan(args.plan)
        slides = normalize_plan(slides)
    except PlanError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    warnings = plan_warnings(slides) + bundle_images(slides, [args.plan.resolve().parent, Path.cwd()])
    print("\n".join(warnings) or f"{len(slides)} slides, nothing ignored")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
