# Scenes and charts

A `scene` is a figure you direct: one SVG and a list of beats. Each press plays one beat, so the drawing moves with the speaker's words. A `chart` is the same thing built from numbers: you give the data, and the engine draws, orders, and paces it.

Use them when the change is the explanation: how a query finds a key, how a page becomes a slide, how far one result is past the rest. Use a static figure when the audience only needs to look. Both block types work in the HTML deck and in both [React targets](#in-the-react-targets).

Everything in [motion graphics](motion-graphics.md) still holds. The last frame is the resting layout, Back undoes a beat at once, and print, overview, thumbnails, and the handout show the finished drawing. Reduced motion keeps the beats and removes the movement.

## Direct a scene in five steps

1. **Write the sentence for each press first.** Three to five sentences the speaker would say anyway. Each becomes a beat's `note`. If a beat has no sentence, it is decoration; drop it.
2. **Draw the finished frame.** Make one SVG that already reads as a complete figure. Group what moves together, and give each group an `id` that names the thing (`#encoder`, not `#g7`). The user sees these names too: pressing `E` and clicking a part writes a request that quotes its `id`, or the row label in a chart.
3. **Choose what changes in each beat.** Something arrives, moves, changes value, is singled out, or the camera moves in. One idea per beat.
4. **Write the cues.** Start with bare selectors; the engine picks an entrance from the shape. Add `effect`, `at`, and `to` only where the default is not what you mean.
5. **Look at it.** Run the checks below, then read the film strip frame by frame, and fix what you see.

```json
{"type": "scene", "content": {
  "svg": "<svg viewBox='0 0 1100 440'>…<g id='query'>…</g><g id='keys'>…</g><path id='link' …/></svg>",
  "alt": "A query vector is compared with four keys; the second scores highest.",
  "caption": "Toy vectors with d = 4.", "source": "Vaswani et al. 2017, Eq. 1",
  "beats": [
    {"note": "One word asks a question.", "cues": ["#query"]},
    {"note": "It is compared with every key.", "cues": ["#keys", {"target": "#link", "effect": "draw", "at": "+0"}, {"target": "#link", "effect": "flow"}]},
    {"note": "The second key wins.", "cues": [{"target": "#key2", "effect": "spotlight"}, {"target": "#score2", "to": {"text": "6"}}]}
  ]}}
```

A beat is `{note, cues}`, a list of cues, or one selector string. The first beat plays when the slide (or the block's own reveal) arrives. Every later beat is one press. Beats follow the slide's other steps unless `revealOrder` places them: `{"beat": "contentBlocks.2"}`, with an optional `note`.

A scene that ends zoomed in or dimmed gets one closing beat that restores the whole figure.

## Cues

| Effect | What it does | Options |
|:---|:---|:---|
| `auto` (default) | The part arrives as its shape suggests: strokes are traced, bars grow, boxes pop, text rises | `stagger`, `dur` |
| `draw` | Traces strokes, then fills | `dur` |
| `pop`, `rise`, `fade`, `wipe` | Springs in, lifts in, fades in, or is uncovered left to right | `dur`, `ease` |
| `grow-up`, `grow-down`, `grow-right`, `grow-left` | Grows from one edge; use for bars and spans | `dur` |
| `count` | A number counts up to the text in the SVG | `from`, `ride: [dx, dy]` to travel with a growing bar |
| `to` | The part changes state and keeps it | `to: {x, y, scale, rotate, opacity, fill, stroke, strokeWidth, d, text, over, arc}` |
| `out` | The part leaves | |
| `spotlight` | Everything except the target steps back | |
| `dim`, `undim` | Steps the target back, or brings it (or everything, with no target) forward | |
| `camera` | Moves in on `region: [x, y, w, h]` in viewBox units, or on `target` with `pad`; with neither, returns to the whole | `dur` |
| `pulse` | One beat of attention on the target | |
| `flow` | Dots travel along a line, three dots once by default: how data moves | `count`, `repeat`, `color`, `r` |

In `to`, `x` and `y` are offsets from where the part was drawn, not steps from its last position; `over: "#id"` centers the part on another element; `arc` bends the path. A number in `text` counts to its new value. Two `d` paths with the same commands blend point by point; otherwise the shape swaps halfway.

An element that enters in any beat is hidden until then. Everything else is visible from the start.

**Timing.** `at` is milliseconds from the start of the beat, `"+120"` is after the previous cue ends, and `"<80"` is after the previous cue starts. Without `at`, a cue starts 140 ms after the previous one. `stagger` spaces the parts a selector matches (70 ms by default). `flow` and `pulse` wait until their target has arrived. `ease` takes `out`, `expo`, `inOut`, `in`, `soft`, `spring`, or `pop`; the defaults suit most cues.

**Fixed panels.** A top-level element with `data-hud="1"` stays put while the camera moves: a legend, a step list, a running equation.

## Drawing rules

- Write text at 16 viewBox units or more when the viewBox is about 1100 wide. The check fails text under 14 px on stage.
- Match the viewBox to the space: about `1100 × 440` for a full-width scene under a one-line title, `620 × 470` for half a slide.
- Color with the deck's variables, so the scene follows the theme: `var(--text)`, `var(--muted)`, `var(--border)`, `var(--frame)`, `var(--panel)`, `var(--accent)`. Use the accent for the one thing the title is about.
- Real `<text>` only. `<foreignObject>`, scripts, and SMIL animation are removed.
- Leave room for what arrives later. If the first beats leave half the frame empty, start with the camera on the part in use and pull back as the rest arrives.
- An illustration must not look like data. Quote numbers with their source, compute them from inputs the slide shows, or say in the caption that the values are made up.

## Patterns that explain

| You want to show | Beats |
|:---|:---|
| How a mechanism computes | Inputs arrive → a frame slides from row to row while each result counts in → results change form (`to.text`, `grow-right`) → parts travel into the output (`to.over`) |
| What moves where in an architecture | Boxes pop in reading order → edges `draw` → `flow` along them → `spotlight` the module that is new |
| Before and after | Draw the old state → `to` moves, recolors, or reshapes the same parts → the new part arrives last |
| A detail inside a big figure | Whole figure → `camera` on the part, with its label → back to the whole |
| Where evidence comes from | The source page → `spotlight` one part → that part travels `over` its place in the argument |

`examples/showcase_scenes.py` has four worked scenes: a paper that becomes a talk, one attention step with real arithmetic, a cue list that runs itself, and a phone that controls a screen. Copy its helpers (`rect`, `text`, `line`, `group`) when you write SVG from Python.

## Charts

```json
{"type": "chart", "content": {
  "kind": "hbar", "source": "Vaswani et al., arXiv v7, Table 2, p. 8", "delta": true,
  "sourceUrl": "https://arxiv.org/pdf/1706.03762v7#page=8",
  "sourceNote": "WMT 2014 BLEU. The EN–FR table value is 41.8, while section 6.1 and the conference paper give 41.0.",
  "frames": [
    {"name": "English → German", "data": [{"label": "ConvS2S ensemble", "value": 26.36}, {"label": "Transformer (big)", "value": 28.4, "highlight": true}]},
    {"name": "English → French", "data": [{"label": "ConvS2S ensemble", "value": 41.29}, {"label": "Transformer (big)", "value": 41.8, "highlight": true}]}
  ]}}
```

The [arXiv v7 table](https://arxiv.org/pdf/1706.03762v7#page=8) gives gaps of +2.04 and +0.51 BLEU. The [conference table](https://papers.nips.cc/paper_files/paper/2017/file/3f5ee243547dee91fbd053c1c4a845aa-Paper.pdf#page=8) would give −0.29 for English–French. Name which one you used.

The order of motion is the argument. The baselines arrive first, a dashed line marks the best of them, and the next press sends the highlighted row past it and measures the gap. Another frame changes every bar to the next metric on the same axis.

| Field | Meaning |
|:---|:---|
| `kind` | `hbar` for named methods, `bar` for a few short categories, `dot` when all values are far from zero, `line` for a trend, `scatter` for a trade-off |
| `data` | `[{label, value, highlight}]` for `bar`, `hbar`, `dot`. Pass `value` as a string (`"24.60"`) to keep trailing zeros. A missing value prints "not reported" |
| `frames` | `[{name, data}]`: the same rows on several metrics, one press each |
| `series` | `[{name, highlight, points: [[x, y, "label"?], …]}]` for `line` and `scatter`. A point's label names its line there, for lines that meet at the end |
| `x`, `y` | `{label, unit, scale: "log", min, max, ticks}` for `line` and `scatter` |
| `unit`, `min`, `max` | Unit after each value; axis range for `dot` only. Bars always start at zero |
| `delta`, `lowerIsBetter` | `delta: false` hides the measured gap; `lowerIsBetter` compares with the lowest baseline |
| `pace` | `"once"` plays everything on arrival instead of holding the highlight for the next press |
| `notes` | The line to say at each press, in order |
| `source`, `caption`, `alt` | `source` is required. Without `alt`, the description lists the values |
| `sourceUrl`, `sourceNote` | Optional for HTML charts and scenes. Use an absolute HTTPS link and a short public note with the dataset, comparator or caveat. Both appear in the phone and presenter source panel and in the text handout. Keep private cues in `speakerNote`. |
| `size`, `height` | `"half"` for a column (automatic with `placement` left or right); height in chart units |

Highlight the row the title is about, and only that one. The gap badge is computed from the values you pass and keeps the greater number of decimal places in the two printed values, so check it against the paper's own claim. Keep at most 10 rows or 5 series, and leave the rest to the paper.

## In the React targets

The React project and the single-file component read the same plan and play the same beats, focus steps, and equations as the HTML deck. Scenes and charts keep one difference, because a React slide sets them in its figure slot:

- A `label` block replaces the eyebrow and a `heading` block replaces the title. A slide that also has other blocks is set as a block layout, as in the HTML deck.
- With `bullets`, or with the `split` or `diagram` layout, the scene gets about 60% of the width beside the text. The `metrics` and `table-focus` layouts put their cards or table beside it. Anything else gives it the full width. Draw for the space you get: a full-width scene next to bullets has small text.
- Charts choose their own width from that slot; `size` and `placement` have no effect. Two blocks stand side by side.
- `revealOrder` works as in the HTML deck, `{"beat": "contentBlocks.N"}` and focus steps included.
- Each beat's `note` stands above the speaker notes: in the notes panel (`N`) of both targets, in the presenter window (`P`) of the project, and in the notes window of the single-file component.
- `film_strip.py` films a built React deck too. Give it the project folder after `npm run build`.

## Look before you ship

```bash
python3 scripts/check_scenes.py slide-plan.json
python3 scripts/film_strip.py deck.html --slide 5 --all --output strip.png
python3 scripts/film_strip.py deck.html --slide 5 --step 2 --output step.png
python3 scripts/film_strip.py deck-project --slide 5 --all --output strip.png   # a built React project
```

- `check_scenes.py` names cues whose target does not exist, unknown effects, small text, charts without a source, and bars that would hide a small gap. The renderer prints the same lines.
- `film_strip.py` turns motion into a picture you can open: one row per press with `--all`, or twelve frames of one press. Each frame carries its time, and the last one shows when the press settles. It steps the clock itself, so a frame is exact and the same deck gives the same strip. `--back` films the press undone.

Read the strip as the audience would:

1. Cover the caption. Does each row still say its sentence?
2. In every frame, is one thing moving, or one group moving together?
3. Does anything overlap, jump, or point at a part that is not there yet?
4. Is the last frame of each row a slide you would accept as a still?
5. Is a press done within about two and a half seconds? Split a longer one.
