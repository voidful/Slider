#!/usr/bin/env python3
"""Render a runnable React, HTML, or multi-file React slideshow artifact from slideData JSON.

This script bridges the final gap in the pipeline:
paper -> evidence -> visuals -> slideData -> runnable slideshow artifact
"""

from __future__ import annotations

import argparse
import html
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_plan import PlanError, bundle_images, deck_language, load_plan, normalize_plan, plan_warnings  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[1]
REACT_TEMPLATE = REPO_ROOT / "assets" / "react-slideshow-starter" / "App.tsx"
HTML_TEMPLATE = REPO_ROOT / "assets" / "html-slideshow-starter" / "paper-presentation.html"
REACT_PROJECT_TEMPLATE = REPO_ROOT / "assets" / "react-project-starter"

# Motion catalog shared with the HTML and React project engines (see references/motion-graphics.md).
# check_skill_health.py verifies that these ids match both templates.
THEMES = ("zinc-editorial", "deep-navy-academic", "monochrome-impeccable")
VENUES = ("neurips", "iclr", "acl", "cvpr")
MOTION_PRESETS = ("none", "subtle", "editorial", "kinetic", "cinematic", "digital")
MOTION_TRANSITIONS = ("none", "fade", "flow", "rise", "push", "wipe", "swell", "curtain", "circle", "doors", "slices", "zoom", "depth", "glitch", "pixel", "morph")
MOTION_TEXT_EFFECTS = ("none", "fade-up", "rise", "blur", "spread", "merge", "scramble", "typewriter", "lines", "soft")
MOTION_CHANNELS = {
    "kicker": MOTION_TEXT_EFFECTS,
    "title": MOTION_TEXT_EFFECTS,
    "hero": MOTION_TEXT_EFFECTS,
    "text": MOTION_TEXT_EFFECTS,
    "media": ("none", "fade-up", "clip", "mask", "zoom", "draw"),
    "data": ("none", "count", "roll", "scramble"),
    "group": ("none", "fade-up", "stagger"),
    "emphasis": ("none", "sweep"),
}
DEFAULT_MOTION_PRESET = "editorial"


def normalize_motion(value: Any) -> dict[str, Any]:
    """Validate a deck motion setting (preset name or object) into the template's config shape."""
    if value is None:
        return {"preset": DEFAULT_MOTION_PRESET}
    if isinstance(value, str):
        value = {"preset": value}
    if not isinstance(value, dict):
        raise ValueError("motion must be a preset name or an object")
    preset = value.get("preset", DEFAULT_MOTION_PRESET)
    if preset not in MOTION_PRESETS:
        raise ValueError(f"Unknown motion preset {preset!r}; choose one of {', '.join(MOTION_PRESETS)}")
    motion: dict[str, Any] = {"preset": preset}
    for key in ("transition", "accent"):
        if key in value:
            if value[key] not in MOTION_TRANSITIONS:
                raise ValueError(f"Unknown motion {key} {value[key]!r}; choose one of {', '.join(MOTION_TRANSITIONS)}")
            motion[key] = value[key]
    for key, allowed in MOTION_CHANNELS.items():
        if key in value:
            if value[key] not in allowed:
                raise ValueError(f"Unknown motion {key} effect {value[key]!r}; choose one of {', '.join(allowed)}")
            motion[key] = value[key]
    if "speed" in value:
        speed = float(value["speed"])
        if not 0.25 <= speed <= 4:
            raise ValueError("motion speed must be between 0.25 and 4")
        motion["speed"] = speed
    return motion


def copy_warnings(slides: list[dict[str, Any]], brief: dict[str, Any] | None = None) -> list[str]:
    """Major and moderate wording findings (references/slide-copy-rules.md); the CLI lists minor ones too."""
    from audit_slide_copy import audit_slides, summarize

    findings = audit_slides(slides, include_notes=False, deck_ignore=(brief or {}).get("guideIgnore", ()))
    return summarize([finding for finding in findings if finding.severity != "minor"])


BRIEF_TEXT_LIMITS = {"audience": 200, "venue": 120, "takeaway": 400, "language": 40}


def normalize_brief(source: Any) -> dict[str, Any]:
    """meta.brief for the HTML Guide: talk length, audience, venue, takeaway (mirrors sanitizeBrief() in the template)."""
    if not isinstance(source, dict):
        return {}
    brief: dict[str, Any] = {}
    try:
        minutes = float(source.get("minutes") or 0)
    except (TypeError, ValueError):
        minutes = 0
    if 0 < minutes <= 240:
        minutes = round(minutes * 2) / 2
        brief["minutes"] = int(minutes) if minutes.is_integer() else minutes
    for key, limit in BRIEF_TEXT_LIMITS.items():
        value = source.get(key)
        if isinstance(value, str) and value.strip():
            brief[key] = value.strip()[:limit]
    ignore = [item for item in source.get("guideIgnore") or [] if isinstance(item, str) and re.fullmatch(r"[A-Z]{2}-[\w-]+", item)]
    if ignore:
        brief["guideIgnore"] = list(dict.fromkeys(ignore))
    return brief


PALETTE_KEYS = ("bg", "frame", "text", "muted", "border", "accent", "positive", "negative", "neutral", "panel")


def normalize_palette(value: Any) -> dict[str, str]:
    """Validate meta.palette, the HTML Theme panel colors layered on the theme preset (sanitizePalette() in the template)."""
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError("palette must be an object of color overrides")
    palette: dict[str, str] = {}
    for key, color in value.items():
        if key == "toolbar" and color in ("light", "dark"):
            palette[key] = color
        elif key in PALETTE_KEYS and isinstance(color, str) and re.fullmatch(r"#(?:[0-9a-fA-F]{3}){1,2}", color):
            palette[key] = re.sub(r"^#(.)(.)(.)$", r"#\1\1\2\2\3\3", color).lower()
        else:
            raise ValueError(f"Invalid palette entry {key!r}: {color!r}; use hex colors for {', '.join(PALETTE_KEYS)} and toolbar light/dark")
    return palette


def motion_warnings(slides: list[dict[str, Any]]) -> list[str]:
    """Flag per-slide motion fields the engines would ignore, and scenes or charts that would not play."""
    from check_scenes import scene_warnings

    warnings = scene_warnings(slides)
    for idx, slide in enumerate(slides, 1):
        transition = slide.get("transition")
        if transition is not None and transition not in MOTION_TRANSITIONS:
            warnings.append(f"motion: s{idx:02d} transition {transition!r} is unknown; the deck default plays instead.")
        morph = slide.get("morph")
        if morph is not None and not (isinstance(morph, dict) and all(isinstance(k, str) and isinstance(v, str) and v for k, v in morph.items())):
            warnings.append(f"motion: s{idx:02d} morph must map build targets to id strings, e.g. {{\"visual\": \"fig-2\"}}; it is ignored.")
        own = slide.get("motion")
        if own is None:
            continue
        try:
            normalize_motion(own)
        except (TypeError, ValueError) as exc:
            warnings.append(f"motion: s{idx:02d} {exc}; the deck motion applies instead.")
    return warnings


STRONG_TRANSITIONS = {"swell", "curtain", "circle", "doors", "slices", "zoom", "depth", "glitch", "pixel"}
ACCENT_LAYOUTS = {"cover", "takeaway", "experiment-headline", "limitations"}
ACCENT_ROLES = {"title", "main-result", "limitation", "takeaway"}


def _figure_keys(slide: dict[str, Any]) -> set[str]:
    """Image sources and figure references; consecutive slides that share one are morph candidates."""
    visual = slide.get("visual") if isinstance(slide.get("visual"), dict) else {}
    keys = {visual.get("src"), slide.get("visualBinding") if isinstance(slide.get("visualBinding"), str) else None}
    for block in slide.get("contentBlocks") or []:
        if isinstance(block, dict) and block.get("type") == "figure" and isinstance(block.get("content"), dict):
            keys.add(block["content"].get("src"))
    return {key for key in keys if key}


def motion_suggestions(slides: list[dict[str, Any]], motion: dict[str, Any] | None) -> list[str]:
    """Advisory content-fit hints from references/motion-graphics.md ("Match motion to content")."""
    deck = motion or {}
    if deck.get("preset", DEFAULT_MOTION_PRESET) == "none":
        return []
    hints, strong, tuned, tables = [], [], 0, []
    for idx, slide in enumerate(slides, 1):
        if not isinstance(slide, dict):
            continue
        own = slide.get("motion")
        tuned += bool(own or slide.get("transition") or slide.get("morph"))
        blocks = [block for block in slide.get("contentBlocks") or [] if isinstance(block, dict)]
        rows = max([len((block.get("content") or {}).get("rows") or []) for block in blocks if block.get("type") == "table"] + [0])
        tables += [idx] if any(block.get("type") == "table" and any(isinstance(row, dict) and row.get("best") for row in (block.get("content") or {}).get("rows") or []) for block in blocks) else []
        tuned += any(block.get("type") in ("scene", "chart") for block in blocks)
        numbers = len(slide.get("metrics") or []) + sum(len(block.get("content") or []) if block.get("type") == "metric-grid" else int(block.get("type") == "metric") for block in blocks)
        if own is None and rows >= 6 and deck.get("preset") != "subtle":
            hints.append(f'motion: s{idx:02d} has a {rows}-row table; consider "motion": "subtle" so rows arrive together and read at once.')
        if own is None and numbers >= 5 and deck.get("data") != "none" and deck.get("preset") != "subtle":
            hints.append(f'motion: s{idx:02d} shows {numbers} numbers; consider "motion": {{"data": "none"}} so values read at once.')
        accent = slide.get("accent") is True or slide.get("layout") in ACCENT_LAYOUTS or slide.get("pageRole") in ACCENT_ROLES
        if slide.get("transition") in STRONG_TRANSITIONS and not accent:
            strong.append(idx)
        previous = slides[idx - 2] if idx > 1 and isinstance(slides[idx - 2], dict) else None
        if previous and slide.get("transition") is None and _figure_keys(previous) & _figure_keys(slide):
            hints.append(f'motion: s{idx:02d} shows the same figure as s{idx - 1:02d}; "transition": "morph" carries it across.')
    if tables and not any(isinstance(block, dict) and block.get("type") == "chart" for slide in slides if isinstance(slide, dict) for block in slide.get("contentBlocks") or []):
        hints.append(f"motion: s{tables[0]:02d} has a results table with a best row; a chart block of the same numbers shows the gap (references/scenes-and-charts.md).")
    if len(strong) > 2:
        hints.append(f"motion: strong transitions on non-accent slides {strong}; keep them for the opener, main result, limitations turn, and close.")
    if len(slides) >= 8 and not tuned:
        hints.append('motion: every slide uses the deck preset; match motion to content where it helps (references/motion-graphics.md, "Match motion to content").')
    return hints


def replace_regex(text: str, pattern: str, replacement: str) -> str:
    updated, count = re.subn(pattern, lambda m: replacement, text, count=1, flags=re.DOTALL)
    if count != 1:
        raise ValueError(f"Template replacement failed for pattern: {pattern}")
    return updated


def replace_regex_optional(text: str, pattern: str, replacement: str) -> str:
    updated, _count = re.subn(pattern, lambda m: replacement, text, count=1, flags=re.DOTALL)
    return updated


def strip_render_markers(text: str) -> str:
    return re.sub(r"\s*//\s*@render-[\w-]+", "", text)


REMOTE_KEYS = ("iceServers", "iceServersUrl", "controllerUrl")
ICE_URL_PATTERN = re.compile(r"(?:stuns?|turns?):\S+", re.IGNORECASE)


def normalize_remote(value: Any) -> dict[str, Any]:
    """Validate meta.remote, the HTML phone remote's network settings (sanitizeIceServers() in the template).

    iceServers lists STUN/TURN servers; iceServersUrl returns that list as JSON at pairing time (for short-lived
    credentials); controllerUrl replaces the deck URL in the QR code. See references/artifact-rendering.md.
    """
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError(f"remote must be an object with {', '.join(REMOTE_KEYS)}")
    unknown = sorted(set(value) - set(REMOTE_KEYS))
    if unknown:
        raise ValueError(f"Unknown remote setting(s) {', '.join(unknown)}; use {', '.join(REMOTE_KEYS)}")
    remote: dict[str, Any] = {}
    servers = value.get("iceServers")
    if servers is not None:
        if not isinstance(servers, list):
            raise ValueError("remote.iceServers must be a list of ICE server objects")
        cleaned = []
        for server in servers:
            urls = server.get("urls") if isinstance(server, dict) else None
            urls = [urls] if isinstance(urls, str) else urls
            if not urls or not isinstance(urls, list) or not all(isinstance(url, str) and ICE_URL_PATTERN.fullmatch(url.strip()) for url in urls):
                raise ValueError(f"Invalid remote.iceServers entry {server!r}; urls must start with stun:, stuns:, turn:, or turns:")
            entry: dict[str, Any] = {"urls": [url.strip() for url in urls]}
            for key in ("username", "credential"):
                if key in server:
                    if not isinstance(server[key], str):
                        raise ValueError(f"remote.iceServers {key} must be a string")
                    entry[key] = server[key]
            cleaned.append(entry)
        if cleaned:
            remote["iceServers"] = cleaned
    for key in ("iceServersUrl", "controllerUrl"):
        url = value.get(key)
        if url is None:
            continue
        if not isinstance(url, str) or not re.fullmatch(r"https?://\S+", url.strip()):
            raise ValueError(f"remote.{key} must be an http(s) URL")
        remote[key] = url.strip()
    return remote


def remote_warnings(remote: dict[str, Any]) -> list[str]:
    """Advisory notes on meta.remote: a deck without a relay pairs only over direct routes, and inline credentials are public."""
    servers = remote.get("iceServers", [])
    has_relay = bool(remote.get("iceServersUrl")) or any(url.lower().startswith("turn") for server in servers for url in server["urls"])
    if not has_relay:
        return ["remote: no TURN relay configured; phones pair only when they can reach this computer directly (same Wi-Fi without client isolation). Set meta.remote.iceServers or iceServersUrl for mobile data or venue Wi-Fi."]
    if any("credential" in server for server in servers):
        return ["remote: meta.remote.iceServers credentials are readable by anyone who opens the deck; prefer iceServersUrl with short-lived credentials, or a TURN account with a low quota."]
    return []


def apply_remote_attributes(html_text: str, remote: dict[str, Any]) -> str:
    """Write meta.remote onto <html> as the data-remote-* attributes the template reads."""
    from html import escape

    attrs = {
        "data-remote-ice-servers": json.dumps(remote["iceServers"], ensure_ascii=False) if remote.get("iceServers") else None,
        "data-remote-ice-servers-url": remote.get("iceServersUrl"),
        "data-remote-controller-url": remote.get("controllerUrl"),
    }
    rendered = "".join(f' {name}="{escape(value, quote=True)}"' for name, value in attrs.items() if value)
    if not rendered:
        return html_text
    updated, count = re.subn(r"<html\b([^>]*)>", lambda m: f"<html{m.group(1)}{rendered}>", html_text, count=1)
    if count != 1:
        raise ValueError("Template replacement failed: no <html> tag for meta.remote")
    return updated


def render_react(slides: list[dict[str, Any]], theme: str, venue: str, motion: dict[str, Any] | None = None, language: str | None = None) -> str:
    template = REACT_TEMPLATE.read_text(encoding="utf-8")
    rendered = json.dumps(slides, indent=2, ensure_ascii=False)
    template = replace_regex_optional(
        template,
        r'const themePreset: Theme = "[^"]+";\s*// @render-theme',
        f'const themePreset: Theme = "{theme}";',
    )
    template = replace_regex(
        template,
        r'const venuePreset: Venue = "[^"]+";\s*// @render-venue',
        f'const venuePreset: Venue = {json.dumps(venue, ensure_ascii=False)};',
    )
    template = replace_regex(
        template,
        r'const deckLanguage: string = "[^"]+";\s*// @render-language',
        f'const deckLanguage: string = "{deck_language(slides, language)}";',
    )
    template = replace_regex(
        template,
        r"const deckMotion: DeckMotion = \{.*?\};\s*// @render-motion",
        f"const deckMotion: DeckMotion = {json.dumps(normalize_motion(motion), ensure_ascii=False)};",
    )
    template = replace_regex(
        template,
        r'const slideData: Slide\[\] = \[.*?\];\s*// @render-slide-data',
        f"const slideData: Slide[] = {rendered} as unknown as Slide[];",
    )
    return strip_render_markers(template)


def repair_latex_json_collisions(s: str) -> str:
    """Repair LaTeX commands corrupted by JSON escape sequence collisions.

    When a previous JSON.parse interpreted \\beta as \\b (backspace) + "eta",
    the string contains chr(8)+"eta" instead of "\\beta". This function
    detects those control-character + suffix patterns and restores the
    original LaTeX command with a proper backslash.

    The repaired string can then be safely re-serialized via json.dumps(),
    which will double-escape the backslash (\\\\beta), so that the next
    JSON.parse produces the correct \\beta.
    """
    import re as _re
    COLLISION_REPAIRS = [
        # (control_char, consumed_letter, suffixes)
        ('\x07', 'a', ['rg']),
        ('\x08', 'b', ['eta', 'ar', 'inom', 'f', 'ig', 'ot', 'ullet', 'oxed', 'ackslash']),
        ('\x0b', 'v', ['arphi', 'ec', 'ert', 'dots']),
        ('\x0c', 'f', ['rac', 'orall', 'lat', 'loor']),
        ('\x0a', 'n', ['u', 'abla', 'eq', 'ot', 'i']),
        ('\x0d', 'r', ['ho', 'ightarrow', 'angle', 'ceil', 'floor']),
        ('\x09', 't', ['au', 'heta', 'imes', 'ext', 'ilde', 'o', 'riangle', 'ag']),
    ]
    for ctrl, letter, suffixes in COLLISION_REPAIRS:
        # Sort suffixes longest-first to avoid partial matches
        for suffix in sorted(suffixes, key=len, reverse=True):
            s = s.replace(ctrl + suffix, '\\' + letter + suffix)
            
    # Hard fail: If any C0 control chars remain, they will break the payload
    # or silently corrupt equations.
    if any(ord(ch) < 32 and ch not in '\n\r\t' for ch in s):
        raise ValueError("Fatal: Unresolved control character found in LaTeX string. "
                         "You likely forgot to use a raw string (r'...') or double-escape "
                         "a LaTeX backslash in your python string.")
                         
    return s


def _walk_repair_latex(obj: Any) -> Any:
    """Recursively walk a slide data structure and repair LaTeX collisions."""
    if isinstance(obj, str):
        return repair_latex_json_collisions(obj)
    if isinstance(obj, list):
        return [_walk_repair_latex(item) for item in obj]
    if isinstance(obj, dict):
        return {k: _walk_repair_latex(v) for k, v in obj.items()}
    return obj


def normalize_latex_in_slides(slides: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Pre-process LaTeX in slide data:
    1. Repair LaTeX-JSON collision damage (\\b+eta → \\beta, etc.)
    2. Collapse newlines in equation strings to spaces
    3. Mark long equations with _compact variant hint
    """
    COMPACT_THRESHOLD = 60
    TIGHT_THRESHOLD = 120

    # First: repair any LaTeX commands corrupted by JSON escape collisions
    slides = _walk_repair_latex(slides)

    for slide in slides:
        # Classic objective layout
        eq = slide.get("equation")
        if isinstance(eq, str):
            eq = " ".join(eq.split())  # collapse newlines/whitespace
            slide["equation"] = eq

        # contentBlocks equation blocks
        for block in slide.get("contentBlocks", []):
            if block.get("type") == "equation":
                content = block.get("content", "")
                if isinstance(content, str):
                    content = " ".join(content.split())
                    block["content"] = content

    return slides


def render_html(slides: list[dict[str, Any]], theme: str, venue: str, title: str | None, motion: dict[str, Any] | None = None, brief: dict[str, Any] | None = None, palette: dict[str, str] | None = None) -> str:
    import base64
    template = HTML_TEMPLATE.read_text(encoding="utf-8")
    safe_title = title or (slides[0].get("title") if slides else "Paper Presentation") or "Paper Presentation"
    template = replace_regex(template, r"<title>.*?</title>", f"<title>{html.escape(safe_title, quote=False)}</title>")
    template = replace_regex(
        template,
        r'const themePreset\s*=\s*"[^"]+";\s*// @render-theme',
        f'const themePreset="{theme}";',
    )
    venue_json = json.dumps(venue, ensure_ascii=False).replace("<", chr(92) + "u003c")
    template = replace_regex(
        template,
        r'const venuePreset\s*=\s*"[^"]+";\s*// @render-venue',
        f'const venuePreset={venue_json};',
    )
    template = replace_regex(
        template,
        r"let deckMotion\s*=\s*\{.*?\};\s*// @render-motion",
        f"let deckMotion={json.dumps(normalize_motion(motion), ensure_ascii=False)};",
    )
    # meta.palette layers Theme panel colors on the --theme preset; null keeps the preset. exportHTML() writes edits back.
    palette = normalize_palette(palette)
    template = replace_regex(
        template,
        r"const deckPalette\s*=\s*(?:null|\{.*?\});\s*// @render-palette",
        f"const deckPalette={json.dumps(palette) if palette else 'null'};",
    )
    brief_json = json.dumps(normalize_brief(brief), ensure_ascii=False).replace("<", chr(92) + "u003c")
    template = replace_regex(template, r"let deckBrief\s*=\s*\{.*?\};\s*// @render-brief", f"let deckBrief={brief_json};")

    # Base64 transport (primary) — eliminates ALL escaping issues.
    # json.dumps produces clean JSON, base64 encodes it to [A-Za-z0-9+/=].
    # The template decodes with atob() then JSON.parse().
    json_payload = json.dumps(slides, ensure_ascii=False)
    b64_payload = base64.b64encode(json_payload.encode("utf-8")).decode("ascii")

    template = replace_regex(
        template,
        r'const SLIDE_DATA_B64\s*=\s*"[^"]*";\s*// @render-slide-data-b64',
        f'const SLIDE_DATA_B64 = "{b64_payload}";',
    )
    # Fallbacks and string.raw are fully dismantled. Base64 is the sole transport.

    rendered_html = strip_render_markers(template)

    # Post-render validation: extract the base64 payload from the final HTML
    # and verify it can be decoded and parsed. This catches corruption.
    b64_match = re.search(r'const SLIDE_DATA_B64\s*=\s*"([^"]+)"', rendered_html)
    if b64_match:
        try:
            decoded = base64.b64decode(b64_match.group(1)).decode("utf-8")
            parsed = json.loads(decoded)
            assert isinstance(parsed, list), "Decoded slide data is not a list"
        except Exception as e:
            raise RuntimeError(
                f"Post-render validation FAILED: base64 slide payload in final HTML "
                f"cannot be decoded/parsed. This is a BLOCKING failure. Error: {e}"
            )

    return rendered_html


def to_ts_module(slides: list[dict[str, Any]]) -> str:
    rendered = json.dumps(slides, indent=2, ensure_ascii=False)
    # A plan also carries fields for the HTML deck and the audits; the cast keeps `tsc` from rejecting them.
    return 'import type { Slide } from "../types";\n\nexport const slideData: Slide[] = ' + rendered + ' as unknown as Slide[];\n'


def to_deck_design_module(deck_design: dict[str, Any] | None) -> str:
    if not deck_design:
        return (REACT_PROJECT_TEMPLATE / "src" / "lib" / "deckDesign.ts").read_text(encoding="utf-8")
    rendered = json.dumps(deck_design, indent=2, ensure_ascii=False)
    return (
        'import type { Theme } from "../types";\n\n'
        'export type DeckDesign = {\n'
        '  version?: string;\n'
        '  deck_mood_family?: string;\n'
        '  theme_preset?: string;\n'
        '  semantic_palette?: { accent?: string; positive?: string; negative?: string; neutral?: string };\n'
        '  motion_policy?: { mode?: string; preset?: string; transition_ms?: number; respect_reduced_motion?: boolean };\n'
        '};\n\n'
        f"export const deckDesign: DeckDesign | null = {rendered};\n\n"
        'export function resolveThemePreset(fallback: Theme): Theme {\n'
        '  const preset = deckDesign?.theme_preset;\n'
        '  if (preset === "deep-navy-academic" || preset === "monochrome-impeccable" || preset === "zinc-editorial") return preset;\n'
        '  return fallback;\n'
        '}\n'
    )


def render_react_project(slides: list[dict[str, Any]], theme: str, venue: str, title: str | None, output_dir: Path, deck_design: dict[str, Any] | None = None, motion: dict[str, Any] | None = None, language: str | None = None) -> list[Path]:
    if output_dir.exists() and output_dir.is_file():
        raise ValueError("react-project output must be a directory path")
    shutil.copytree(
        REACT_PROJECT_TEMPLATE,
        output_dir,
        dirs_exist_ok=True,
        ignore=shutil.ignore_patterns("node_modules", "dist", "build", ".DS_Store"),
    )

    slide_data_path = output_dir / "src" / "data" / "slideData.ts"
    slide_data_path.write_text(to_ts_module(slides), encoding="utf-8")

    deck_design_path = output_dir / "src" / "lib" / "deckDesign.ts"
    deck_design_path.write_text(strip_render_markers(to_deck_design_module(deck_design)), encoding="utf-8")

    config_path = output_dir / "src" / "lib" / "presentationConfig.ts"
    config_text = config_path.read_text(encoding="utf-8")
    config_text = replace_regex(
        config_text,
        r'export const themePreset: Theme = "[^"]+";\s*// @render-theme',
        f'export const themePreset: Theme = "{theme}";',
    )
    config_text = replace_regex(
        config_text,
        r'export const venuePreset: Venue = "[^"]+";\s*// @render-venue',
        f'export const venuePreset: Venue = {json.dumps(venue, ensure_ascii=False)};',
    )
    config_text = replace_regex(
        config_text,
        r'export const deckLanguage: string = "[^"]+";\s*// @render-language',
        f'export const deckLanguage: string = "{deck_language(slides, language)}";',
    )
    safe_title = title or (slides[0].get("title") if slides else "Paper Slideshow Project") or "Paper Slideshow Project"
    config_text = replace_regex(
        config_text,
        r'export const deckTitle = ".*?";\s*// @render-title',
        f'export const deckTitle = {json.dumps(safe_title)};',
    )
    config_text = replace_regex(
        config_text,
        r"export const deckMotion: DeckMotion = \{.*?\};\s*// @render-motion",
        f"export const deckMotion: DeckMotion = {json.dumps(normalize_motion(motion), ensure_ascii=False)};",
    )
    config_path.write_text(strip_render_markers(config_text), encoding="utf-8")

    index_path = output_dir / "index.html"
    index_text = index_path.read_text(encoding="utf-8")
    index_text = replace_regex(index_text, r"<title>.*?</title>", f"<title>{html.escape(safe_title, quote=False)}</title>")
    index_text = replace_regex(index_text, r'<html lang="[^"]*">', f'<html lang="{deck_language(slides, language)}">')
    index_path.write_text(strip_render_markers(index_text), encoding="utf-8")

    return [slide_data_path, deck_design_path, config_path, index_path]


def main() -> None:
    parser = argparse.ArgumentParser(description="Render a runnable slideshow artifact from slideData JSON")
    parser.add_argument("--slide-data", type=Path, required=True, help="Path to a slideData JSON file or a payload with slideData")
    parser.add_argument("--mode", choices=["react", "html", "react-project"], required=True, help="Artifact type to render")
    parser.add_argument("--theme", help=f"Override the theme preset: {', '.join(THEMES)}")
    parser.add_argument("--venue", help=f"Name on the cover: {', '.join(VENUES)}, or any text such as \"ICASSP 2026\"")
    parser.add_argument("--title", help="Override title for HTML or project output")
    parser.add_argument("--deck-design", type=Path, help="Optional deck_design.json to embed in React project output")
    parser.add_argument(
        "--motion",
        help=f"Deck motion preset ({', '.join(MOTION_PRESETS)}) or a JSON object such as "
        '\'{"preset":"kinetic","transition":"push","speed":1.2}\'; overrides meta.motion',
    )
    parser.add_argument("--output", type=Path, required=True, help="Output file path for react/html or output directory for react-project")
    parser.add_argument("--offline", action="store_true", help="HTML only: put KaTeX inside the file, so equations need no network")
    args = parser.parse_args()

    try:
        payload, slide_data = load_plan(args.slide_data)
    except PlanError as exc:
        parser.error(str(exc))
    slide_data = normalize_latex_in_slides(normalize_plan(slide_data))
    plan_notes = plan_warnings(slide_data) + bundle_images(slide_data, [args.slide_data.resolve().parent, Path.cwd()])
    meta = payload.get("meta", {}) if isinstance(payload, dict) else {}
    theme = args.theme or meta.get("themePreset") or "zinc-editorial"
    if theme not in THEMES:
        parser.error(f"unknown theme {theme!r}; choose one of {', '.join(THEMES)}")
    venue = str(args.venue or meta.get("venuePreset") or "iclr").strip()
    venue = venue.lower() if venue.lower() in VENUES else venue
    language = (meta.get("brief") or {}).get("language") or meta.get("language")
    title = args.title or meta.get("title")
    deck_design = None
    if args.deck_design:
        deck_design = json.loads(args.deck_design.read_text(encoding="utf-8"))
    elif isinstance(meta.get("deckDesign"), dict):
        deck_design = meta["deckDesign"]
    elif isinstance(meta.get("deck_design"), dict):
        deck_design = meta["deck_design"]
    motion_source: Any = meta.get("motion")
    if args.motion:
        motion_source = json.loads(args.motion) if args.motion.lstrip().startswith("{") else args.motion
    elif motion_source is None and isinstance(deck_design, dict):
        motion_source = (deck_design.get("motion_policy") or {}).get("preset")
    try:
        remote = normalize_remote(meta.get("remote"))
        motion = normalize_motion(motion_source)
        palette = normalize_palette(meta.get("palette"))
    except (TypeError, ValueError) as exc:
        parser.error(str(exc))

    if args.mode == "react":
        rendered = render_react(slide_data, theme=theme, venue=venue, motion=motion, language=language)
        for warning in plan_notes + motion_warnings(slide_data) + motion_suggestions(slide_data, motion) + copy_warnings(slide_data):
            print(f"[WARN] {warning}", file=sys.stderr)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(rendered, encoding="utf-8")
        print(str(args.output))
        return

    if args.mode == "html":
        rendered = render_html(slide_data, theme=theme, venue=venue, title=title, motion=motion, brief=meta.get("brief") if not language else {**(meta.get("brief") or {}), "language": language}, palette=palette)
        if args.offline:
            from offline_katex import inline_katex

            try:
                rendered = inline_katex(rendered)
            except OSError as exc:
                parser.error(str(exc))
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(apply_remote_attributes(rendered, remote), encoding="utf-8")

        # Post-render audit gate
        from audit_research_slides import AuditResult, audit_svg_text, audit_rendered_html
        from browser_slide_audit import run_browser_slide_audit

        post_result = AuditResult()
        post_result.warnings.extend(plan_notes + motion_warnings(slide_data) + motion_suggestions(slide_data, motion))
        post_result.warnings.extend(copy_warnings(slide_data, meta.get("brief")))
        if remote:
            post_result.warnings.extend(remote_warnings(remote))
        audit_svg_text(slide_data, post_result)
        audit_rendered_html(args.output, post_result)
        browser_report = run_browser_slide_audit(
            args.output,
            expected_slide_count=len(slide_data),
        )
        post_result.errors.extend(browser_report.errors)
        post_result.warnings.extend(browser_report.warnings)

        # ── Density budget enforcement (BLOCKING) ──
        for idx, s in enumerate(slide_data, 1):
            budget = s.get("densityBudget")
            if not budget or not isinstance(budget, (int, float)):
                continue
            # Count display-facing words (title, keyMessage, bullets, contentBlocks text)
            word_parts = []
            if s.get("title"):
                word_parts.append(s["title"])
            if s.get("keyMessage"):
                word_parts.append(s["keyMessage"])
            if s.get("subtitle"):
                word_parts.append(s["subtitle"])
            for b in s.get("bullets", []):
                text = b if isinstance(b, str) else (b.get("text", "") if isinstance(b, dict) else "")
                word_parts.append(text)
            for b in s.get("contentBlocks", []):
                if b.get("type") in ("label", "spacer"):
                    continue
                content = b.get("content", "")
                if isinstance(content, str):
                    word_parts.append(content)
                elif isinstance(content, dict):
                    for k in ("label", "value", "detail", "caption", "alt"):
                        if content.get(k):
                            word_parts.append(str(content[k]))
            display_words = len(" ".join(word_parts).split())
            ceiling = budget * 1.2
            if display_words > ceiling:
                post_result.warnings.append(
                    f"density-budget: s{idx:02d} has {display_words} display words "
                    f"but densityBudget={budget} (ceiling={ceiling:.0f}). "
                    f"Rewrite or split this slide."
                )

        # ── Stack block cap enforcement (BLOCKING) ──
        for idx, s in enumerate(slide_data, 1):
            blocks = s.get("contentBlocks", [])
            if not blocks or s.get("gridTemplate"):
                continue
            visible = [b for b in blocks if b.get("type") not in ("label", "spacer")]
            if len(visible) > 4:
                post_result.warnings.append(
                    f"block-cap: s{idx:02d} has {len(visible)} visible blocks "
                    f"(max 4 for vertical stack). Split this slide."
                )
            types = {b.get("type") for b in visible}
            has_table = "table" in types
            has_text = "text" in types
            metric_count = sum(1 for b in visible if b.get("type") == "metric")
            has_figure = bool(types & {"figure", "scene", "chart"})
            if has_table and metric_count > 0 and has_text:
                post_result.warnings.append(
                    f"block-cap: s{idx:02d} has forbidden combo: "
                    f"table + metric + text on one slide."
                )
            if has_figure and metric_count >= 3 and has_text:
                post_result.warnings.append(
                    f"block-cap: s{idx:02d} has forbidden combo: "
                    f"figure + metric(×{metric_count}) + text on one slide."
                )

        # Visual coverage floor check
        exempt_layouts = {"cover", "takeaway"}
        total_content_slides = 0
        slides_with_visual = 0
        for s in slide_data:
            layout = s.get("layout", "")
            if layout in exempt_layouts:
                continue
            total_content_slides += 1
            if s.get("visual", {}).get("src") or any(b.get("type") in ("scene", "chart") for b in s.get("contentBlocks", [])):
                slides_with_visual += 1
            elif any(
                b.get("type") in ("figure", "table")
                and (
                    (isinstance(b.get("content"), dict) and (b["content"].get("src") or b["content"].get("rows")))
                    or (isinstance(b.get("content"), str) and b["content"].strip())
                )
                for b in s.get("contentBlocks", [])
            ):
                slides_with_visual += 1

        if total_content_slides > 0:
            ratio = slides_with_visual / total_content_slides
            if ratio < 0.5:
                post_result.warnings.append(
                    f"visual-coverage: Only {slides_with_visual}/{total_content_slides} "
                    f"non-cover/takeaway slides have bound visuals ({ratio:.0%}). "
                    f"Target is ≥50%."
                )

        # Edit-mode body tag check — only flag if the actual <body> tag has the class,
        # not JS code that references the class name (e.g., the exportHTML function).
        rendered_html = args.output.read_text(encoding="utf-8")
        if re.search(r'<body[^>]*\bclass\s*=\s*["\'][^"\']*\bedit-mode\b', rendered_html):
            post_result.warnings.append(
                "edit-mode: <body> tag has class=\"edit-mode\". "
                "The deck will open in editor mode instead of presentation mode. "
                "Remove the class so the deck loads in viewer mode by default."
            )

        # Data URI images should use loading="eager", not "lazy"
        lazy_data_imgs = re.findall(
            r'<img[^>]*src="data:[^"]*"[^>]*loading="lazy"', rendered_html
        )
        if lazy_data_imgs:
            post_result.warnings.append(
                f"loading-lazy: {len(lazy_data_imgs)} data URI image(s) use loading=\"lazy\". "
                "For self-contained decks, use loading=\"eager\" to avoid unpredictable render timing."
            )

        # prefers-reduced-motion must be present
        compact_html = rendered_html.replace(" ", "")
        if "@media(prefers-reduced-motion" not in compact_html:
            post_result.warnings.append(
                "reduced-motion: Missing @media(prefers-reduced-motion) rule. "
                "All non-essential animations must respect this media query."
            )

        # LaTeX-JSON collision check — detect corrupted LaTeX commands
        # When LMs write JSON by hand, \beta becomes \b (backspace) + eta, etc.
        import re as _re
        LATEX_COLLISION_PATTERNS = [
            # (regex pattern on rendered HTML, description)
            (r'\x08eta', r'\beta corrupted: \b interpreted as backspace'),
            (r'\x08ar', r'\bar corrupted: \b interpreted as backspace'),
            (r'\x08inom', r'\binom corrupted: \b interpreted as backspace'),
            (r'\x0crac', r'\frac corrupted: \f interpreted as form feed'),
            (r'\x0corall', r'\forall corrupted: \f interpreted as form feed'),
            (r'\x0au\b', r'\nu corrupted: \n interpreted as newline'),
            (r'\x0aabla', r'\nabla corrupted: \n interpreted as newline'),
            (r'\x0dho', r'\rho corrupted: \r interpreted as carriage return'),
            (r'\x0dightarrow', r'\rightarrow corrupted: \r interpreted as CR'),
            (r'\x09au\b', r'\tau corrupted: \t interpreted as tab'),
            (r'\x09heta', r'\theta corrupted: \t interpreted as tab'),
            (r'\x09imes', r'\times corrupted: \t interpreted as tab'),
            (r'\x09ext', r'\text corrupted: \t interpreted as tab'),
        ]
        for pattern, desc in LATEX_COLLISION_PATTERNS:
            if _re.search(pattern, rendered_html):
                post_result.errors.append(
                    f"latex-json-collision: {desc}. "
                    "LaTeX backslashes must be double-escaped (\\\\beta) in the JSON "
                    "slides array because JSON.parse interprets \\b, \\f, \\n, \\r, \\t "
                    "as control characters."
                )

        # Template identity check — the output HTML must be built from the canonical template
        TEMPLATE_MARKERS = [
            ("slider/paper-presentation", "generator meta tag"),
            ("fitRenderedSlide", "density guard function"),
            ('id="prev"', "prev navigation button"),
            ('id="fullscreen"', "fullscreen button"),
        ]
        for marker, label in TEMPLATE_MARKERS:
            if marker not in rendered_html:
                post_result.errors.append(
                    f"template-identity: Output HTML is missing '{label}' ({marker}). "
                    "The deck was NOT built from the canonical template. "
                    "Never generate HTML from scratch — always inject slide data into "
                    "assets/html-slideshow-starter/paper-presentation.html."
                )
                break  # One missing marker is enough to flag

        if not post_result.passed:
            print("\n" + post_result.dump(), file=sys.stderr)
            print(
                f"\nERROR: Post-render audit FAILED for {args.output}. "
                "The output file was written but contains layout regressions. "
                "Fix the issues above before delivering.",
                file=sys.stderr,
            )
            sys.exit(1)

        if post_result.warnings:
            print("\n" + post_result.dump(), file=sys.stderr)

        print(str(args.output))
        return

    touched = render_react_project(slide_data, theme=theme, venue=venue, title=title, output_dir=args.output, deck_design=deck_design, motion=motion, language=language)
    for warning in plan_notes + motion_warnings(slide_data) + motion_suggestions(slide_data, motion) + copy_warnings(slide_data):
        print(f"[WARN] {warning}", file=sys.stderr)
    print(json.dumps({"output_dir": str(args.output), "files": [str(path) for path in touched]}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
