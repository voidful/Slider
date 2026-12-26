#!/usr/bin/env python3
"""The animated figures of the showcase deck: each one is an SVG plus beats (references/scenes-and-charts.md).

Nothing here is a video or a recording. The scenes use the deck's theme variables, so they recolor with the theme, and
every number is either quoted with its source or computed in this file from inputs the slide shows.
"""
from __future__ import annotations

import math

TITLE = 'font-weight="700"'
MONO = 'font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace"'
VASWANI = "Vaswani et al. 2017, “Attention Is All You Need”"


def rect(x: float, y: float, w: float, h: float, r: float = 8, fill: str = "var(--frame)", stroke: str = "var(--border)", sw: float = 2, more: str = "") -> str:
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{r:g}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:g}" {more}/>'


def text(x: float, y: float, value: str, size: float = 16, fill: str = "var(--text)", anchor: str = "start", more: str = "") -> str:
    return f'<text x="{x:g}" y="{y:g}" font-size="{size:g}" fill="{fill}" text-anchor="{anchor}" {more}>{value}</text>'


def line(d: str, stroke: str = "var(--muted)", sw: float = 3, more: str = "") -> str:
    return f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{sw:g}" stroke-linecap="round" stroke-linejoin="round" {more}/>'


def group(ident: str, *parts: str, more: str = "") -> str:
    return f'<g id="{ident}" {more}>{"".join(parts)}</g>'


def scene(body: str, beats: list, alt: str, caption: str, source: str = "", size: tuple[int, int] = (1100, 440)) -> dict:
    content = {"svg": f'<svg viewBox="0 0 {size[0]} {size[1]}">{body}</svg>', "beats": beats, "alt": alt, "caption": caption}
    return {"type": "scene", "content": {**content, **({"source": source} if source else {})}}


# ── 1. A paper becomes a talk ──
def _figure(x: float, y: float) -> str:
    """A thumbnail of Figure 1: two stacks of layers with an arrow between them."""
    stack = lambda sx, n, tone: "".join(rect(sx, y + 62 - 18 * i, 66, 14, 4, tone, "none", 0) for i in range(n))
    soft = "color-mix(in srgb,var(--accent) 34%,var(--frame))"
    return stack(x + 22, 3, soft) + stack(x + 122, 4, "var(--accent)") + line(f"M{x + 94} {y + 42} h20 m-7 -6 l7 6 l-7 6", "var(--muted)", 3)


def _table(x: float, y: float) -> str:
    bar = "color-mix(in srgb,var(--muted) 30%,var(--frame))"
    rows = "".join(rect(x + 14, y + 12 + 20 * i, 78, 9, 4, bar, "none", 0) + rect(x + 150, y + 12 + 20 * i, 42, 9, 4, bar, "none", 0) for i in range(3))
    return rows + rect(x + 14, y + 72, 78, 9, 4, "var(--accent)", "none", 0) + text(x + 192, y + 83, "28.4", 17, "var(--accent)", "end", TITLE)


def paper_to_talk() -> dict:
    px, py = 24, 14
    ink = "color-mix(in srgb,var(--muted) 34%,var(--frame))"
    rule = lambda y, w: rect(px + 24, y, w, 7, 3, ink, "none", 0)
    page = (rect(px, py, 262, 412, 6, "var(--frame)", "var(--border)", 2.5) + rect(px + 24, py + 22, 176, 13, 4, "var(--text)", "none", 0)
            + "".join(rule(py + 50 + 14 * i, w) for i, w in enumerate((212, 204, 150)))
            + "".join(rule(py + 246 + 14 * i, w) for i, w in enumerate((212, 190))))
    at = {"fig": (px + 24, py + 106, 212, 92), "eq": (px + 24, py + 208, 212, 32), "tab": (px + 24, py + 288, 212, 100)}
    draw = {"fig": lambda: _figure(px + 28, py + 109), "tab": lambda: _table(px + 26, py + 290),
            "eq": lambda: text(px + 130, py + 230, "softmax(QKᵀ / √dₖ) V", 18, "var(--text)", "middle", 'font-style="italic"')}
    on_page = group("onpage", *(f() for f in draw.values()))
    slides = [("fig", "Attention, no recurrence", "Figure 1"), ("eq", "One equation does it", "Eq. 1"), ("tab", "28.4 BLEU, a new best", "Table 2")]
    frames, picks, claims = [], [], []
    for i, (key, claim, _source) in enumerate(slides):
        x = 372 + 238 * i
        frames.append(group(f"frame{i}", rect(x, 56, 222, 136, 8, "var(--frame)", "var(--border)", 2.5), group(f"slot{i}", rect(x + 12, 98, 198, 84, 4, "none", "none", 0))))
        claims.append(group(f"claim{i}", text(x + 14, 84, claim, 15.5, "var(--text)", "start", TITLE)))
        claims.append(group(f"tag{i}", text(x + 14, 214, f"from {_source}", 14, "var(--muted)")))
        bx, by, bw, bh = at[key]
        picks.append(group(f"pick{i}", rect(bx, by, bw, bh, 8, "color-mix(in srgb,var(--accent) 7%,var(--frame))", "var(--accent)", 2.5), draw[key]()))
    window = group("window", line("M352 10 h724 a12 12 0 0 1 12 12 v204 a12 12 0 0 1 -12 12 h-724 a12 12 0 0 1 -12 -12 v-204 a12 12 0 0 1 12 -12 z", "var(--text)", 3), line("M340 42 h748", "var(--border)", 2.5)) \
        + group("winname", text(714, 32, "talk.html", 17, "var(--text)", "middle", TITLE), "".join(f'<circle cx="{362 + 18 * i}" cy="26" r="5" fill="{ink}"/>' for i in range(3)))
    phone = group("phone", rect(930, 262, 92, 168, 15, "var(--text)", "var(--text)", 2), rect(937, 272, 78, 148, 8, "var(--frame)", "none", 0),
                  "".join(rect(945, 284 + 13 * i, w, 6, 3, ink, "none", 0) for i, w in enumerate((62, 54, 60, 40))), rect(945, 344, 62, 34, 5, "color-mix(in srgb,var(--accent) 18%,var(--frame))", "none", 0),
                  rect(945, 386, 62, 26, 7, "var(--accent)", "none", 0), text(976, 404, "Next", 14, "var(--frame)", "middle", TITLE))
    link = group("link", line("M930 330 C 800 330 714 320 714 246", "var(--accent)", 3))
    words = group("words", text(684, 372, "Your phone holds the notes,", 18, "var(--muted)", "end"), text(684, 398, "the timer, and the next slide", 18, "var(--muted)", "end"))
    body = group("page", page) + on_page + "".join(frames) + "".join(picks) + "".join(claims) + window + words + link + phone
    beats = [
        {"note": "Start from the paper as it is: prose, one figure, one equation, one table.", "cues": [{"effect": "camera", "target": "#page", "pad": 14, "dur": 1}, {"target": "#page", "at": 0}, {"target": "#onpage", "at": 420}]},
        {"note": "Pick the evidence before writing a single slide. These three pieces carry the argument.",
         "cues": [{"target": "#page,#onpage", "effect": "dim"}, {"effect": "camera", "target": "#pick0,#pick1,#pick2", "pad": 26, "at": 0}, {"target": "#pick0,#pick1,#pick2", "effect": "pop", "stagger": 160, "at": 260}]},
        {"note": "Each piece moves to a slide of its own, under the one claim it supports.",
         "cues": [{"effect": "camera"}, {"target": "#frame0,#frame1,#frame2", "effect": "rise", "stagger": 110, "at": 240},
                  *({"target": f"#pick{i}", "to": {"over": f"#slot{i}", "scale": 0.82 if key != "eq" else 0.92, "arc": -70 + 40 * i}, "dur": 900, "at": 520 + 170 * i} for i, (key, _c, _s) in enumerate(slides)),
                  {"target": "#claim0,#claim1,#claim2", "effect": "wipe", "stagger": 170, "at": 1260}, {"target": "#tag0,#tag1,#tag2", "effect": "rise", "stagger": 170, "at": 1440}]},
        {"note": "Look at one: a claim you can say out loud, the evidence, and where it came from.",
         "cues": [{"effect": "camera", "region": [838, 46, 242, 180]}, {"target": "#frame2,#pick2,#claim2,#tag2", "effect": "spotlight", "at": 0}, {"target": "#pick2", "effect": "pulse", "at": "+0"}]},
        {"note": "The whole talk is one HTML file. The phone is the remote; it holds these notes.",
         "cues": [{"effect": "camera"}, {"effect": "undim", "at": 0}, {"target": "#window", "effect": "draw", "at": "<760", "dur": 1000}, {"target": "#winname", "effect": "fade", "at": "<700"},
                  {"target": "#phone", "effect": "rise", "at": "<120", "dur": 720}, {"target": "#link", "effect": "draw", "at": "<320"}, {"target": "#words", "effect": "rise", "at": "<120"},
                  {"target": "#link", "effect": "flow", "count": 3, "repeat": 1}]},
    ]
    return scene(body, beats, "A paper page; its figure, equation, and results table each move to a slide under one claim; the three slides become one HTML file that a phone controls.",
                 "Drawn live from one SVG and a list of beats.", f"{VASWANI}: Figure 1, Eq. 1, Table 2")


# ── 2. Scaled dot-product attention, one query, real arithmetic ──
QUERY = ("it", [1, 0, 2, 1])
KEYS = [("The", [0, 1, 0, 1], [0, 1, 1]), ("animal", [1, 0, 2, 1], [3, 0, 1]), ("street", [0, 1, 1, 0], [0, 2, 1]), ("tired", [1, 0, 1, 0], [1, 1, 3])]


def attention_numbers() -> dict:
    """The arithmetic on the slide. Kept separate so a reader (or a test) can check it."""
    root = math.sqrt(len(QUERY[1]))
    scores = [sum(q * k for q, k in zip(QUERY[1], key)) for _w, key, _v in KEYS]
    scaled = [s / root for s in scores]
    total = sum(math.exp(s) for s in scaled)
    weights = [math.exp(s) / total for s in scaled]
    output = [sum(w * v[d] for w, (_word, _key, v) in zip(weights, KEYS)) for d in range(3)]
    return {"root": root, "scores": scores, "scaled": scaled, "weights": weights, "output": output}


def attention() -> dict:
    n = attention_numbers()
    cell, row_y = 42, [122, 200, 278, 356]

    def vector(x: float, y: float, values: list, digits: int = 0) -> str:
        """Cells tinted by value; the number stays in text ink so it is readable on every tint."""
        return "".join(rect(x + cell * i, y, cell, cell, 0, f"color-mix(in srgb,var(--accent) {round(min(1, abs(v) / 3) * 52)}%,var(--frame))", "var(--frame)", 2.5)
                       + text(x + cell * i + cell / 2, y + 28, f"{v:.{digits}f}", 18, "var(--text)", "middle") for i, v in enumerate(values)) \
            + rect(x, y, cell * len(values), cell, 5, "none", "var(--border)", 2)

    def chip(x: float, y: float, word: str, strong: bool = False) -> str:
        return rect(x, y + 1, 92, 40, 20, "var(--accent)" if strong else "var(--panel)", "none" if strong else "var(--border)", 2) \
            + text(x + 46, y + 28, word, 19, "var(--frame)" if strong else "var(--text)", "middle", TITLE)

    head = lambda x, value, ident, anchor="middle": group(ident, text(x, 104, value, 16, "var(--muted)", anchor))
    kx, sx, bx, vx, ox, full = 132, 372, 452, 776, 966, 260
    parts = [group("q", chip(18, 26, QUERY[0], True), vector(kx, 26, QUERY[1])), group("qname", text(kx + cell * 4 + 16, 53, "query q", 16, "var(--muted)"))]
    parts += [head(kx + 84, "keys K", "hk"), head(sx, "q · k", "hs"), head(bx, "softmax", "hw", "start"), head(vx + 63, "values V", "hv"), head(ox + 63, "output", "ho")]
    for i, (word, key, value) in enumerate(KEYS):
        y, w = row_y[i], n["weights"][i]
        parts += [group(f"k{i}", chip(18, y, word), vector(kx, y, key)), group(f"s{i}", text(sx, y + 29, str(n["scores"][i]), 24, "var(--text)", "middle", TITLE)),
                  group(f"b{i}", rect(bx, y + 7, max(3, full * w), 28, 5, "var(--accent)", "none", 0)), group(f"p{i}", text(bx + full * w + 10, y + 28, f"{w:.1%}", 18, "var(--text)", "start", TITLE)),
                  group(f"v{i}", vector(vx, y, value))]
    out_y = 239
    parts += [group("ring", rect(ox - 7, out_y - 7, cell * 3 + 14, cell + 14, 10, "none", "var(--accent)", 3))]
    parts += [group(f"c{i}", vector(vx, row_y[i], KEYS[i][2])) for i in range(4)]
    parts += [group("o", vector(ox, out_y, n["output"], 1)), group("oname", text(ox + 63, out_y + 78, "“it” now carries", 16, "var(--muted)", "middle"), text(ox + 63, out_y + 100, "mostly “animal”", 16, "var(--muted)", "middle"))]
    parts += [group("qc", rect(kx - 4, 22, cell * 4 + 8, cell + 8, 8, "none", "var(--accent)", 4))]
    sweep = [cue for i in range(4) for cue in ({"target": "#qc", "to": {"y": row_y[i] - 26}, "dur": 420, "at": 240 + 520 * i},
                                               {"target": f"#s{i}", "effect": "count", "dur": 380, "at": 560 + 520 * i})]
    fmt = lambda v: f"{v:.1f}"
    beats = [
        {"note": "One word asks a question. “it” becomes a query; every word offers a key.",
         "cues": [{"target": "#q", "effect": "rise"}, {"target": "#qname", "effect": "fade"}, {"target": "#hk", "effect": "fade", "at": 420}, {"target": "#k0,#k1,#k2,#k3", "effect": "rise", "at": 460, "stagger": 90}]},
        {"note": "The query is compared with each key: multiply cell by cell and add. “animal” scores 6, the highest.",
         "cues": [{"target": "#qc", "effect": "pop"}, {"target": "#hs", "effect": "fade", "at": 200}, *sweep]},
        {"note": "Divide by the square root of the key size. Here that is 2. It keeps the softmax from saturating.",
         "cues": [{"target": "#qc", "effect": "out", "at": 0}, {"target": "#hs", "to": {"text": "q · k / √dₖ"}, "at": 60, "dur": 460},
                  *({"target": f"#s{i}", "to": {"text": fmt(n["scaled"][i])}, "at": 260 + 70 * i, "dur": 560} for i in range(4))]},
        {"note": "Softmax turns scores into shares that add up to 100 percent. “animal” takes about 69 percent.",
         "cues": [{"target": "#hw", "effect": "fade"}, *({"target": f"#b{i}", "effect": "grow-right", "at": 160 + 90 * i} for i in range(4)),
                  *({"target": f"#p{i}", "effect": "count", "ride": [-full * n["weights"][i], 0], "at": 160 + 90 * i} for i in range(4))]},
        {"note": "The output is the average of the values, weighted by those shares. So “it” is now mostly “animal”.",
         "cues": [{"target": "#hv", "effect": "fade"}, {"target": "#v0,#v1,#v2,#v3", "effect": "rise", "stagger": 70, "at": 60},
                  {"target": "#c0,#c1,#c2,#c3", "effect": "fade", "at": 760, "dur": 1, "stagger": 0}, {"target": "#ring", "effect": "draw", "at": 760, "dur": 800}, {"target": "#ho", "effect": "fade", "at": 760},
                  *({"target": f"#c{i}", "to": {"over": "#o", "opacity": round(max(0.18, n["weights"][i]), 2), "arc": 34 if i < 2 else -34}, "at": 860 + 90 * i, "dur": 900} for i in range(4)),
                  {"target": "#o", "effect": "fade", "at": 1900, "dur": 360}, {"target": "#c0,#c1,#c2,#c3", "effect": "out", "at": 1960, "stagger": 0}, {"target": "#oname", "effect": "rise", "at": 2080}]},
    ]
    shares = ", ".join(f"{word} {w:.1%}" for (word, _k, _v), w in zip(KEYS, n["weights"]))
    return scene("".join(parts), beats, f"One attention step for the query “it”: dot products with four keys, scaling by 2, softmax weights ({shares}), and the weighted sum of the values.",
                 "Toy vectors with dₖ = 4. Every other number is computed from the ones shown.", f"equation from {VASWANI}, Eq. 1")


# ── 3. The cues themselves ──
def cue_storyboard() -> dict:
    lines = [("pop", "#layers"), ("draw", "#edges"), ("flow", "#edges"), ("to", "#path {fill}"), ("spotlight", "#head"), ("camera", "#head")]
    code = "".join(text(60, 88 + 52 * i, f'<tspan font-weight="700">{word}</tspan><tspan dx="12" fill="var(--muted)">{target}</tspan>', 20, "var(--text)", "start", MONO) for i, (word, target) in enumerate(lines))
    panel = group("panel", rect(-2, 0, 348, 458, 0, "var(--frame)", "none", 0), rect(16, 34, 316, 350, 14, "var(--panel)", "var(--border)", 2.5), more="data-hud=\"1\"")
    cursor = group("cursor", rect(28, 58, 292, 44, 9, "color-mix(in srgb,var(--accent) 16%,var(--frame))", "var(--accent)", 2.5), more="data-hud=\"1\"")
    cols = [(470, [92, 209, 326]), (680, [60, 159, 258, 358]), (890, [140, 278])]
    edges, nodes = [], []
    for c in range(2):
        for i, y0 in enumerate(cols[c][1]):
            for j, y1 in enumerate(cols[c + 1][1]):
                x0, x1 = cols[c][0] + 30, cols[c + 1][0] - 30
                hot = (c, i, j) in {(0, 1, 1), (1, 1, 0)}
                edges.append(line(f"M{x0} {y0} C {(x0 + x1) / 2} {y0} {(x0 + x1) / 2} {y1} {x1} {y1}", "color-mix(in srgb,var(--muted) 45%,var(--frame))", 2.5, f'class="edge{" hot" if hot else ""}"'))
    for c, (x, ys) in enumerate(cols):
        nodes.append(group(f"l{c}", *(f'<g class="node{" lit" if (c, i) in {(0, 1), (1, 1), (2, 0)} else ""}"><circle cx="{x}" cy="{y}" r="28" fill="var(--frame)" stroke="var(--muted)" stroke-width="3"/></g>' for i, y in enumerate(ys))))
    head = group("head", rect(972, 112, 108, 56, 10, "var(--frame)", "var(--accent)", 3), text(1026, 147, "claim", 20, "var(--text)", "middle", TITLE), line("M920 140 h48", "var(--accent)", 3))
    body = group("edges", *edges) + "".join(nodes) + head + panel + cursor + group("code", code, more="data-hud=\"1\"")
    step = lambda i, *cues, note="": {"note": note, "cues": [{"target": "#cursor", "to": {"y": 52 * i}, "dur": 420, "at": 0}, *cues]}
    beats = [
        {"note": "This list is what the agent writes. Each line names a part of the drawing and what it does.",
         "cues": [{"target": "#panel", "effect": "fade"}, {"target": "#code", "effect": "fade", "at": 80}, {"target": "#cursor", "effect": "grow-right", "at": 260, "dur": 460}, {"target": "#l0,#l1,#l2", "effect": "auto", "stagger": 170, "at": 520}]},
        step(1, {"target": "#edges", "effect": "draw", "at": 160, "dur": 900}, note="Lines are traced at the speed of a hand, not faded in."),
        step(2, {"target": ".edge", "effect": "flow", "at": 200, "count": 2, "repeat": 2, "r": 4.5, "stagger": 24}, note="Dots show which way the data moves."),
        step(3, {"target": ".lit", "to": {"fill": "var(--accent)", "stroke": "var(--accent)"}, "at": 160, "stagger": 260}, {"target": ".hot", "to": {"stroke": "var(--accent)", "strokeWidth": 5}, "at": 420, "stagger": 260},
             {"target": "#head", "effect": "draw", "at": 1180}, note="A change of state is a move, a color, or a new shape. The part stays the same part."),
        step(4, {"target": ".lit,.hot,#head", "effect": "spotlight", "at": 160}, note="Everything else steps back, so the room looks where you point."),
        step(5, {"effect": "camera", "region": [640, 60, 450, 180], "at": 160}, note="The camera moves in, then returns before the slide ends."),
    ]
    return scene(body, beats, "Six cue lines (pop, draw, flow, to, spotlight, camera) next to a small network that performs each one.", "The list on the left is the whole animation. Press Back to undo a step.", size=(1100, 458))


# ── 4. Two screens ──
def two_screens() -> dict:
    ink = "color-mix(in srgb,var(--muted) 34%,var(--frame))"
    bars = lambda x, y, widths, h=8, gap=17, tone=ink: "".join(rect(x, y + gap * i, w, h, h / 2, tone, "none", 0) for i, w in enumerate(widths))
    phone = group("phone", rect(40, 8, 214, 424, 28, "var(--text)", "none", 0), rect(52, 26, 190, 388, 16, "var(--frame)", "none", 0))
    top = group("clock", text(68, 62, "4:10", 26, "var(--text)", "start", TITLE), "") + group("place", text(226, 60, "slide 2", 15, "var(--muted)", "end"))
    now = lambda k, title, widths: group(f"notes{k}", text(68, 100, title, 16, "var(--text)", "start", TITLE), bars(68, 116, widths))
    nxt = group("next", rect(68, 282, 158, 52, 13, "var(--accent)", "none", 0), text(147, 315, "Next", 20, "var(--frame)", "middle", TITLE))
    black = group("black", rect(68, 346, 158, 46, 13, "var(--panel)", "var(--border)", 2), text(147, 375, "Black", 18, "var(--text)", "middle", TITLE))
    room = group("room", rect(500, 24, 576, 330, 12, "var(--text)", "none", 0)) + group("canvas", rect(510, 34, 556, 310, 6, "var(--frame)", "none", 0)) + group("stand", line("M788 356 v52 M716 412 h144", "var(--text)", 6))
    claim = group("s1", text(548, 96, "Earlier results stall", 28, "var(--text)", "start", TITLE), "".join(rect(556 + 92 * i, 300 - h, 60, h, 5, ink, "none", 0) for i, h in enumerate((96, 104, 112, 116))))
    wins = group("s2", text(548, 96, "One model passes them", 28, "var(--text)", "start", TITLE), "".join(rect(556 + 92 * i, 300 - h, 60, h, 5, ink, "none", 0) for i, h in enumerate((96, 104, 112, 116))))
    hero = group("hero", rect(924, 140, 60, 160, 5, "var(--accent)", "none", 0))
    link = group("link", line("M262 308 C 350 308 400 190 492 190", "var(--border)", 3))
    blackout = group("off", rect(510, 34, 556, 310, 6, "#0b0f19", "none", 0))
    body = link + phone + top + now(1, "Set up the gap", (150, 138, 146, 96)) + now(2, "Name the winner", (146, 120, 152, 70)) + nxt + black + room + claim + wins + hero + blackout
    tap = lambda ident: {"target": ident, "effect": "pulse", "at": 0, "dur": 420}
    send = {"target": "#link", "effect": "flow", "at": 160, "count": 2, "repeat": 1, "dur": 520}
    beats = [
        {"note": "The room sees one claim and its evidence. Your phone shows the notes and the clock.",
         "cues": [{"target": "#phone", "effect": "rise"}, {"target": "#room,#canvas,#stand", "effect": "fade", "at": 120, "stagger": 0}, {"target": "#clock,#place,#notes1,#next,#black", "effect": "rise", "at": 340, "stagger": 80},
                  {"target": "#link", "effect": "draw", "at": 620}, {"target": "#s1", "effect": "auto", "at": 560}]},
        {"note": "Tap Next. The slide changes in the room, and the notes change in your hand.",
         "cues": [tap("#next"), send, {"target": "#s1", "effect": "out", "at": 640, "dur": 160}, {"target": "#s2", "effect": "fade", "at": 800, "dur": 220}, {"target": "#hero", "effect": "grow-up", "at": 900},
                  {"target": "#notes1", "effect": "out", "at": 420}, {"target": "#notes2", "effect": "rise", "at": 720}, {"target": "#place", "to": {"text": "slide 3"}, "at": 420, "dur": 500}]},
        {"note": "Tap Black when you want their eyes on you. Tap it again to go on.",
         "cues": [tap("#black"), send, {"target": "#off", "effect": "fade", "at": 640, "dur": 240}, {"target": "#black", "to": {"fill": "color-mix(in srgb,var(--accent) 30%,var(--frame))"}, "at": 0, "dur": 260}]},
        {"note": "The slide is back where you left it.", "cues": [tap("#black"), send, {"target": "#off", "effect": "out", "at": 640, "dur": 240}, {"target": "#black", "to": {"fill": "var(--panel)"}, "at": 0, "dur": 260}]},
    ]
    return scene(body, beats, "A phone with notes, a clock, Next and Black beside a projector screen. Next changes the slide in the room; Black turns the room's screen off.",
                 "An illustration of the phone remote. Press R to pair your own phone with this deck.")


# ── Charts ──
def bleu_chart() -> dict:
    """Table 2 of the paper, both language pairs; ByteNet reports no English–French score."""
    rows = [("ByteNet", 23.75, None), ("GNMT + RL", 24.6, 39.92), ("ConvS2S", 25.16, 40.46), ("MoE", 26.03, 40.56), ("GNMT + RL ensemble", 26.30, 41.16), ("ConvS2S ensemble", 26.36, 41.29), ("Transformer (big)", 28.4, 41.8)]
    printed = {26.30: "26.30"}
    frame = lambda col: [{"label": row[0], "value": printed.get(row[col], str(row[col])), "highlight": row[0].startswith("Transformer")} for row in rows if row[col] is not None]
    return {"type": "chart", "content": {
        "kind": "hbar", "x": {"label": "BLEU on newstest2014 (higher is better)"}, "frames": [{"name": "English → German", "data": frame(1)}, {"name": "English → French · Table 2 reports 41.8, §6.1 reports 41.0", "data": frame(2)}],
        "source": "arXiv:1706.03762v7 · Table 2, p. 8",
        "sourceUrl": "https://arxiv.org/pdf/1706.03762v7#page=8",
        "sourceNote": "Vaswani et al. Selected WMT 2014 results in BLEU, higher is better. Transformer (big) vs ConvS2S ensemble. "
                      "EN–DE 28.4 − 26.36 = +2.04. EN–FR 41.8 − 41.29 = +0.51 in this table. "
                      "Section 6.1 and the NeurIPS 2017 table give 41.0, a gap of −0.29 instead.",
        "notes": ["Everything before the Transformer first. The best is an ensemble, at 26.36.", "One Transformer, not an ensemble, reaches 28.4.", "Read EN–FR from arXiv v7 Table 2. Its prose and the conference table disagree. ByteNet reports no EN–FR result."]}}


def warmup_chart() -> dict:
    """Eq. 3 of the paper, evaluated: lrate = d^-0.5 · min(step^-0.5, step · warmup^-1.5)."""
    rate = lambda step, warmup: 512 ** -0.5 * min(step ** -0.5, step * warmup ** -1.5) * 1e4
    steps = [1, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 6000, 7000, 8000, 9000, 10000, 12000, 14000, 16000, 18000, 20000]
    # The three curves share one tail, so each is named at its peak.
    series = lambda warmup, name, hot=False: {"name": name, "highlight": hot, "points": [[s, round(rate(s, warmup), 3), *([name] if s == warmup else [])] for s in steps]}
    return {"type": "chart", "content": {
        "kind": "line", "series": [series(2000, "warmup 2,000"), series(8000, "warmup 8,000"), series(4000, "warmup 4,000 (paper)", True)],
        "x": {"label": "training step"}, "y": {"label": "learning rate × 10⁻⁴", "min": 0, "max": 12.5}, "caption": "Curves evaluated from the formula for d = 512, not training logs.", "source": f"{VASWANI}, Eq. 3",
        "notes": ["Shorter and longer warmups, for comparison.", "The paper uses 4,000 steps: the rate climbs in a straight line, then falls with the square root of the step."]}}
