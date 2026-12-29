# Motion graphics

Slider decks can animate slide transitions and the entrance of text, figures, cards, and numbers. The effects follow patterns collected in the [Motion Library](https://kittenjam-motion-library.vercel.app) (curated by Hannah; reviewed 2026-10-29) and are re-implemented for the fixed 1200×675 stage with the Web Animations API. The HTML deck, the React project, and the single-file React component share the same ids, presets, and timings.

Motion shapes how content appears; it does not change what the slide says. Build the static slide first, then pick a preset.

Presets animate what is already on the slide. To author an animation, a drawing that computes, moves, or zooms with the speaker, use a [scene or chart block](scenes-and-charts.md).

## Engine contract

- **The final frame is the static layout.** No transform, filter, clip, mask, or split span remains after an effect ends.
- **Text is split only when line breaks stay identical.** Word, character, and line splits are measured against the original text; on any difference the effect falls back to a line- or block-level version. Math, images, and mixed markup animate as blocks; tables animate row by row. CJK punctuation stays attached to its neighbor (`（括`, `號）`).
- **Navigation wins.** Next, previous, jump, and build inputs finish running motion before acting. Presses less than 220 ms apart cut without motion.
- **Back navigation** plays the reversed transition and shows the previous slide complete. Forward moves and direct jumps replay the entrance; direct jumps show the final build state.
- **Builds** animate only the newly revealed target, with that target's channel effect.
- **Attention moves on one camera path.** A focus step pulls back while it travels and moves in as it lands, so the audience keeps its place. Text never changes size while the camera is on a figure.
- **Static surfaces:** thumbnails, overview, presenter and phone previews, printing (`beforeprint`), and React PDF export.
- **Reduced motion:** `prefers-reduced-motion: reduce` gives instant cuts and no entrance motion.

## Motion discipline

Presets choose which effects play; this discipline decides whether they feel smooth. It is declared once as `MOTION_TOKENS` in all three engines (mirrored as `--motion-*` CSS variables) and checked by `scripts/check_motion_discipline.py`, which the health check runs. Change a token in every engine or not at all.

**One vocabulary.** Entrances land on one spring curve (damping ratio 0.82, a small overshoot), cards, steps, and chart parts on one pop spring (0.6), exits on one ease-in, and a move through several poses on one continuous curve — never separately eased segments chained together, which stop dead at every join. Related parts share a curve. Item and line staggers step 50–80 ms (`staggerItem` 65, `staggerLine` 80); a slower step makes content trickle instead of arriving as one gesture. A move across more than half the stage takes at least 600 ms and an exit at least 400 ms; a few-frame whip reads as a stutter.

**Rhythm and holds.** Builds set the pacing, and pacing is mostly stillness. After a reveal settles, the line stays readable for about 0.5 s + CJK characters ÷ 4.5, or 0.5 s + English words ÷ 3 (12 CJK characters ≈ 3.2 s, 9 English words ≈ 3.5 s) before the speaker is expected to move on; write speaker notes and build steps to that dwell, and cut copy rather than the hold. After a result lands — a number stops, a bar reaches its value, a check draws — hold 0.6–1.0 s (`holdResult`) before the next move, and keep a near-still of 0.3–0.5 s (`nearStill`) before a reveal and before the moment it lands. One slide, one lead action: everything else waits or supports it. To fit a talk length, change holds and slide count, never speed an action up; `speed` above 1 is for rehearsal, not for cramming. `check_motion_discipline.py --slide-data plan.json` reports each slide's minimum dwell and flags slides too dense to hold.

**Continuity at every cut.** Hand something over: the object a slide ends on is what the next starts from. Carry a shared figure, metric, or title with `morph`; let `flow` move shared elements to their new place; or author the handoff (a title underline extends into the chart axis, the headline number becomes the next slide's subject). Incoming motion starts 0.2–0.5 s (`overlap`) before the outgoing exit ends, so no frame is bare background, and every in-between frame is clean: the old layout is gone, or plainly fading under the new one, before new type rises — no half-grown word over a ghost. A break (hard cut, `wipe`, `curtain`, `zoom`, `glitch`, `pixel`) reads as a break only at a section turn or an accent slide; stacked breaks, or a break hiding a jump between unrelated layouts, read as noise.

**Stillness and weight.** While the audience reads, nothing drifts, bobs, breathes, or slowly zooms; ambient motion belongs to at most one or two accent slides and is named as such. Every motion has a visible cause (a press, a line arriving, a beat) and settles completely. Weight follows material: rigid type, logos, and numbers take at most the spring's small overshoot and never squash; soft shapes may squash around their contact point; a trailing part (an arrow, a ribbon, a highlight sweep) settles after the body it follows. Add a small anticipation or an arc instead of a straight path only where it makes the action easier to follow.

**One camera.** The deck has one stage path, not a fresh push-in per slide. Focus steps travel it: the camera starts moving just before the action it serves, is still while the speaker clicks and while the audience reads, and pulls back as it travels so the audience keeps its place. Cards and figures move locally; they do not each bring their own camera.

## Presets

| Preset | Transition | Accent transition | Titles | Hero titles | Body | Figures | Numbers | Use for |
|:---|:---|:---|:---|:---|:---|:---|:---|:---|
| `none` | none | none | none | none | none | none | none | Static decks, recordings that need cuts |
| `subtle` | fade | rise | fade-up | fade-up | fade-up | fade-up | none | Equation-dense or formal talks |
| `editorial` (default) | flow | swell | rise | rise | soft | draw | roll | Most conference talks |
| `kinetic` | wipe | circle | blur | merge | lines | draw | roll | Keynotes, demos, energetic openers |
| `cinematic` | depth | doors | spread | spread | soft | zoom | count | Visual or qualitative papers |
| `digital` | glitch | pixel | scramble | scramble | blur | clip | scramble | Short informal or systems talks |

Labels, cards/rows, and callouts also have channels (`kicker`, `group`, `emphasis`); see the catalog.

**Accent slides** receive the accent transition: `cover`, `takeaway`, `experiment-headline`, and `limitations` layouts; `title`, `main-result`, `limitation`, and `takeaway` page roles; and the first appendix slide. The single-file component also treats its `hero-stat` layout and `headline result` and `close` page roles as accents. Set `accent: true` or `false` on a slide to override.

`compile_deck_design.py` derives a default from the mood family (`technical-minimal` → `subtle`, `cinematic-evidence` → `cinematic`, otherwise `editorial`). The renderer uses that preset when the slide plan gives no motion.

## Catalog

Transitions (`transition`, `accent`):

| Id | Motion | Library reference |
|:---|:---|:---|
| `none` | Instant cut | — |
| `fade` | Crossfade | — |
| `flow` | Elements move, not slides: shared ones travel to their new place, the rest leave in reading order, and the new ones arrive on the same current | Slider |
| `rise` | Old slide lifts away, new slide rises in | Gentle Fade Up |
| `push` | New slide pushes in with an edge shadow; old slide slides 30% and dims | Push Navigation |
| `wipe` | Diagonal reveal led by an accent edge | Split Invert |
| `swell` | Two curved accent bands rise ahead of the new slide | Slider |
| `curtain` | Three accent panels drop, then retract | Curtain Page Transition |
| `circle` | Circular reveal from the center with an accent ring | Circle Reveal Transition |
| `doors` | Old slide splits into two doors that slide apart | Split Doors Reveal |
| `slices` | Old slide leaves as six alternating vertical strips | Slice Transition |
| `zoom` | Camera flies through the old slide into the new one | Text Zoom Through |
| `depth` | The old slide swings past the camera, and the new one comes up from behind it | Slider |
| `glitch` | Horizontal slices jitter with RGB split | Glitch Slices |
| `pixel` | Random grid cells cover, then uncover | Pixel Dissolve |
| `morph` | Elements on both slides fly from their old box to the new one; the rest crossfades. Falls back to `fade` when nothing pairs | Keynote Magic Move, open-slide MorphElement |

Text effects (`kicker`, `title`, `hero`, `text`):

| Id | Motion | Library reference |
|:---|:---|:---|
| `fade-up` | Block rises 18px and fades in | Gentle Fade Up |
| `rise` | Words (CJK: characters) rise out of masks | Split Rise |
| `blur` | Characters (long text: words) sharpen from blur | Blur In Letters |
| `spread` | Characters spread out from the line center | Spread |
| `merge` | Top halves slide from the left, bottom halves from the right | Merge |
| `scramble` | Accent glyphs decode left to right (≤64 characters) | Scramble Reveal |
| `typewriter` | Characters type on behind a caret (≤160 characters) | Typewriter |
| `lines` | Lines rise from masks with a slight tilt | Line Reveal |
| `soft` | Lines sharpen from blur at reading pace | Soft Line Fade |

Other channels: `media` (figures, placeholders, equations): `fade-up`, `clip` (Image Clip Reveal), `mask` (Soft Mask Reveal), `zoom`, `draw` (below). `data` (metric values, hero numbers): `count` (Number Counter; keeps prefix, suffix, decimals, and thousands separators), `roll` (each digit turns on its own reel and stops left to right), `scramble`. `group` (metric cards, comparison panels, timeline steps, table rows): `fade-up`, `stagger` (Staggered Card Reveal). `emphasis` (callouts, limitation blocks): `sweep` (Highlight Text).

### Figures that draw themselves

`draw` reads the figure and picks the motion its content calls for. The original image is untouched and takes over when the drawing ends.

| Figure | Motion |
|:---|:---|
| SVG diagram or plot | Boxes pop, arrows and curves are traced, bars grow from their axis, text rises, in the order the SVG lists them |
| Bitmap with white gutters | Panels assemble one by one along the gutters |
| Other bitmaps, and SVGs with too many parts | A reveal from left to right |
| Equation (HTML deck) | Terms are written in reading order, with the fraction bar before its parts |

An SVG figure can steer its own drawing. `data-motion` on an element sets `draw`, `pop`, `grow-up`, `grow-right`, `wipe`, `fade`, or `none`, and `data-motion-order` sets its place in line. Prefer SVG for redraws: it stays sharp under a focus zoom, and it can draw itself.

## Slide-plan fields

Set deck motion in the plan's `meta`, or pass `--motion` to `render_slideshow_artifact.py`. Either can be a preset name or an object:

```json
{
  "meta": {"motion": {"preset": "editorial", "accent": "circle", "data": "none", "speed": 1.2}},
  "slideData": [
    {"id": 1, "layout": "cover", "title": "…"},
    {"id": 7, "pageRole": "main-result", "transition": "curtain", "motion": {"title": "scramble"}},
    {"id": 9, "layout": "result-table", "motion": "subtle"},
    {"id": 12, "accent": false}
  ]
}
```

- `transition`: transition into this slide; overrides the deck default and accent rule.
- `motion`: a preset name, or an object with `preset` plus channel overrides (`kicker`, `title`, `hero`, `text`, `media`, `data`, `group`, `emphasis`, `speed`).
- `accent`: forces or suppresses the accent transition.
- `speed`: 0.25–4; durations are divided by it.
- `morph`: ids by build target for the `morph` transition, e.g. `{"visual": "fig-overview"}` on two consecutive slides. Without ids, morph pairs the same image, the same metric label, the same label, title, or equation text, and finally the two titles (which crossfade if their text differs). Matched elements skip their entrance; nothing else changes.

The renderer rejects unknown deck-level ids and warns about unknown per-slide ids, which the engines ignore.

## Match motion to content

The deck preset is a baseline, not the whole plan. Once the static slides read well, walk the deck once and give a slide its own `transition`, `motion`, or `morph` where its content calls for one. Most slides keep the preset; a quarter of them or fewer usually need an override. When the brief asks for no motion, use preset `none` and add no overrides.

| Slide content | Set | Why |
|:---|:---|:---|
| Opener, main result, limitations turn, close | Nothing; the accent rule plays the stronger transition | Strong motion marks the talk's turns |
| One headline number | Keep the preset's number effect (`roll` in `editorial` and `kinetic`, `count` in `cinematic`) | The number ends on the exact reported value and draws the eye |
| One result against its baselines | A [`chart` block](scenes-and-charts.md#charts) | Baselines first, then the result passes them and the gap is measured |
| A mechanism, a data flow, or a state that changes | A [`scene` block](scenes-and-charts.md) with one beat per sentence | The change itself is the explanation |
| Five or more numbers, or a table of six or more rows | `"motion": "subtle"` or `{"data": "none"}` | Values must read at once, not tick or trickle in |
| The figure that carries the claim | The preset's `media` reveal (an SVG draws itself); `{"media": "zoom"}` for a photo-like qualitative result | The reveal directs attention without moving the data |
| The same figure on consecutive slides (overview, then detail) | `"transition": "morph"`, with `morph` ids when the crop differs | The audience keeps their place in the figure |
| Same title, next part ("continued") | `"transition": "morph"` | Only the new content seems to change |
| Method pipeline, timeline, numbered steps | `revealOrder` for pacing and `{"group": "stagger"}` | Appearance order mirrors the method's order |
| A figure or table the speaker walks through | Focus steps in `revealOrder` (see below) | The zoom or spotlight follows the words, one part at a time |
| Before and after, or baseline against ours | `"transition": "wipe"` | The sweep reads as a change |
| Long equation or derivation | `"motion": "none"` or `"subtle"` | Symbols should not move while being read |
| Definition, quotation, or one-sentence claim | `{"text": "soft", "emphasis": "sweep"}` | Reading pace, then emphasis on the callout |
| Section divider | `"transition": "curtain"` or `"zoom"`, once or twice per talk | Signals a new part without becoming a pattern |
| Systems, demo, or code slide | `{"title": "typewriter"}` for a short command; `"scramble"` only for short labels (64 characters or fewer) | Fits terminal-like content; long text would make people wait |
| Appendix and backup slides | `"motion": "none"` | Fast lookup during questions |

The renderer prints advisory `motion:` hints for the clearest mismatches: a large table or many numbers with animated values, the same figure on consecutive slides without `morph`, strong transitions stacked on ordinary slides, and a long deck with no per-slide choices at all. Treat them as prompts to look, not rules; the brief and the content decide.

## Explain with motion

Entrances and transitions decide how things appear. Explanation needs a different kind of motion: it tells the audience where to look now, and it moves with the speaker's words. Use focus steps in `revealOrder` ([progressive builds](progressive-builds.md#focus-steps)) for this.

| The speaker is… | Use | Note to write |
|:---|:---|:---|
| Walking through a multi-panel figure or a method diagram | One `{"focus": "visual", "region": …}` per panel, in reading order | What this panel shows and why it matters, one sentence each |
| Comparing a row of a results table against the baseline | `{"focus": "contentBlocks.N.content.rows.R"}` for the baseline row, then ours | The number to say out loud and what it is compared with |
| Landing one headline number among several | `{"focus": "metrics.N"}` | The number, its unit, and the comparison target |
| Explaining how something works | A [`scene`](scenes-and-charts.md), one beat per sentence | What changes in this beat, and why |
| Showing how far a result is ahead | A [`chart`](scenes-and-charts.md#charts) with one `highlight` | The baseline to beat, then the gap |
| Defining a term the rest of the slide depends on | `{"focus": "keyMessage"}` or the definition block | The definition in plain words |

Rules:

- One path for the eye per slide. Two to four focus steps are usually enough; a slide that needs more should be split.
- Every step carries information. If the note would be empty, the step is decoration; drop it.
- Keep the evidence readable: zoom regions should frame whole labels and axes, and the complete slide (shown on jumps, print, and overviews) must still make the claim on its own.
- Reduced motion keeps the focus and zoom but removes the movement.

## Controls

- **HTML deck:** press `M` or ✦ while presenting to open the motion panel: presets, per-channel overrides, speed, and replay. In the editor, **Motion** opens the same panel. The inspector's **Motion** section sets the slide's transition, preset, and accent flag, and **Preview** plays it in present mode. Changes are undoable and saved in drafts, JSON export (`meta.motion`), and HTML export.
- **React project:** the Tweaks panel (`T`) has preset, transition, speed, and **Replay slide** controls, saved in the browser. Rendered settings live in `src/lib/presentationConfig.ts` (`deckMotion`).
- **Single-file React component:** `M` or ✦ opens a motion panel with presets, transition, speed, and **Replay slide**. Changes last for the session; the rendered default is the `deckMotion` constant. Each slide keeps its own mood during a transition.
- **Any deck:** `?motion=<preset>` previews or disables motion for one page load without saving, e.g. `deck.html?motion=none` for screenshots.

## Authoring guidance

- Pick the deck preset from the venue and audience. Use `editorial` for most talks and `subtle` or `none` for formal or equation-heavy talks. Reserve `digital` and `kinetic` for briefs that ask for energy. Then tune individual slides with the content map above.
- Use `morph` where consecutive slides share an object: zooming from an overview figure into one panel, a metric that carries over, or a title that stays while the content changes. Give the shared element a `morph` id when automatic pairing would miss it.
- Builds (`revealOrder`) control pacing. Motion controls only how revealed content appears. Text is readable within the first second. A figure that draws itself settles in about 2–2.5 s including the transition, and an early press finishes it immediately.
- Avoid stacking strong transitions. The accent rule already highlights the opener, main result, limitation turn, and close.

## Verification

- Call `finishMotion()` before measuring a rendered HTML deck. `browser_slide_audit.py` does this in every settle step and therefore audits the final layout.
- `film_strip.py deck.html --slide N` turns an entrance or a press into a strip of frames; look at it before you call a slide done ([how to read one](scenes-and-charts.md#look-before-you-ship)).
- `test_motion.py` plays every effect, scene beat, chart frame, and focus step in a real browser, to the end and interrupted, forward and backward, and compares the result with motion off. `check_skill_health.py` runs it.
- Use `?motion=none` for static captures. Printing and React `npm run export:pdf` show every slide at its last step without it.
- `check_skill_health.py` verifies that the Python catalog matches all three engines and that the motion hooks remain.
- `check_motion_discipline.py` verifies that `MOTION_TOKENS` and the `--motion-*` variables agree across the three engines, staggers stay within 50–80 ms, and no endless ambient loop or `transition: all` returns. With `--slide-data` it audits a plan's reading dwell and break transitions.
- Check motion itself in a visible browser window. Hidden or background tabs pause the animation timeline until they become visible.

## Maintenance

The engines live in the HTML template's `MOTION GRAPHICS` section, in `assets/react-project-starter/src/lib/motion.ts` with `src/components/MotionStage.tsx`, and in `assets/react-slideshow-starter/App.tsx` (a `Motion` IIFE with `MotionStage` and `MotionPanel`; it mirrors `motion.ts` with that file's selectors). The renderer's catalog is in `scripts/render_slideshow_artifact.py`. To add an effect, implement it in all three engines, add the id to every catalog, and document it here. To change timing feel, edit `MOTION_TOKENS` and the `--motion-*` variables in all three engines together; `check_motion_discipline.py` fails when they drift. Focus steps have a second engine in `src/lib/focus.ts` for both React targets.

Scenes and charts have two engines: the HTML template, and `assets/react-project-starter/src/lib/scene.ts` for React. The code between the `start` and `end` markers in `scene.ts`, `focus.ts`, `math.tsx`, `labels.ts`, `interfaceLanguage.tsx`, `deckLocation.ts`, `ContentBlocks.tsx`, and the block styles is repeated word for word in the single-file component. Edit it in the project, then run `python3 scripts/test_react_scenes.py --sync`: it copies every region and checks that both engines compile and play every block the same way. `scripts/check_scenes.py` mirrors the effect names and chart kinds.

The single-file `MotionStage` also copies the deck's mood variables onto the outgoing clone so it keeps its palette while the deck switches. `MotionStage` clones the outgoing slide in `getSnapshotBeforeUpdate`, before React mutates the DOM, and finishes motion there so split text is restored before reconciliation. Keep effects compositor-friendly: transform, opacity, filter, clip-path, and mask.
