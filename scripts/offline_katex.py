#!/usr/bin/env python3
"""Put KaTeX inside an HTML deck, so its equations are typeset without a network.

    python3 scripts/offline_katex.py deck.html            # writes deck_offline.html
    python3 scripts/render_slideshow_artifact.py ... --mode html --offline

KaTeX comes from --katex (its dist folder), from an installed node_modules, from jsDelivr, or from the npm registry, in that order.
"""
from __future__ import annotations

import argparse
import base64
import io
import re
import sys
import tarfile
import urllib.request
from pathlib import Path

VERSION = "0.16.11"
CDN = f"https://cdn.jsdelivr.net/npm/katex@{VERSION}/dist/"
REGISTRY = f"https://registry.npmjs.org/katex/-/katex-{VERSION}.tgz"
INSTALLED = Path("node_modules") / "katex" / "dist"


def _download(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "slider"}), timeout=30) as response:
        return response.read()


def _read_katex(dist: Path | None) -> dict[str, bytes]:
    """katex.min.css, katex.min.js, and the woff2 fonts, by path under dist."""
    folders = [dist] if dist else [Path.cwd() / INSTALLED, Path(__file__).resolve().parents[1] / "assets" / "react-project-starter" / INSTALLED]
    for folder in folders:
        if folder and (folder / "katex.min.js").is_file():
            return {path.relative_to(folder).as_posix(): path.read_bytes() for path in [folder / "katex.min.css", folder / "katex.min.js", *folder.glob("fonts/*.woff2")]}
    if dist:
        raise OSError(f"{dist} has no katex.min.js")
    try:
        files = {name: _download(CDN + name) for name in ("katex.min.css", "katex.min.js")}
        return {**files, **{name: _download(CDN + name) for name in set(re.findall(r"fonts/[\w-]+\.woff2", files["katex.min.css"].decode()))}}
    except OSError as first:
        try:
            with tarfile.open(fileobj=io.BytesIO(_download(REGISTRY))) as archive:
                return {member.name.removeprefix("package/dist/"): archive.extractfile(member).read() for member in archive if re.fullmatch(r"package/dist/(katex\.min\.(css|js)|fonts/[\w-]+\.woff2)", member.name)}
        except OSError as second:
            raise OSError(f"KaTeX could not be downloaded from jsDelivr ({first}) or npm ({second}). Install it with `npm install katex@{VERSION}` and pass --katex node_modules/katex/dist") from second


def inline_katex(html: str, dist: Path | None = None) -> str:
    """The deck with KaTeX's script, styles, and fonts inside it. Decks that already carry them come back unchanged."""
    link = re.compile(r'<link rel="stylesheet"[^>]+katex[^>]*>')
    script = re.compile(r'<script defer src="[^"]*katex\.min\.js"[^>]*></script>')
    if not (link.search(html) and script.search(html)):
        return html
    files = _read_katex(dist)
    fonts = lambda match: f"src:url(data:font/woff2;base64,{base64.b64encode(files[match[1]]).decode()}) format(\"woff2\")"
    css = re.sub(r'src:url\((fonts/[\w-]+\.woff2)\) format\("woff2"\)[^;}]*', fonts, files["katex.min.css"].decode("utf-8"))
    js = files["katex.min.js"].decode("utf-8")
    # A function as the replacement keeps the backslashes in KaTeX's source as they are.
    return script.sub(lambda _: f"<script>{js}</script>", link.sub(lambda _: f"<style>{css}</style>", html, count=1), count=1)


def make_offline(html_path: str | Path, dist: Path | None = None) -> Path:
    path = Path(html_path)
    out = path.with_name(f"{path.stem}_offline.html")
    out.write_text(inline_katex(path.read_text(encoding="utf-8"), dist), encoding="utf-8")
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Put KaTeX inside an HTML deck, so its equations are typeset without a network")
    parser.add_argument("deck", type=Path, help="HTML deck")
    parser.add_argument("--katex", type=Path, help="KaTeX dist folder to use instead of downloading it")
    args = parser.parse_args()
    if not args.deck.is_file():
        parser.error(f"{args.deck} was not found")
    try:
        print(f"Offline HTML written to {make_offline(args.deck, args.katex)}")
    except OSError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
