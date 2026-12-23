# Architecture

## Goal

`slider` turns a paper into a research talk through source selection, structured slide data, rendering, and verification. Default output is a browser-openable HTML file; offline readiness requires the asset/network checks in [output contracts](references/output-contracts.md).

## Instruction structure

`SKILL.md` defines the shared evidence/rendering contract and routes creation, revision, planning, audit, and maintenance tasks. Supporting references are read when relevant. Platform adapters preserve that scope, while `agents/openai.yaml` supplies native skill UI metadata.

The pipeline below describes data dependencies for a new deck. Local revisions reuse existing artifacts; planning and audit-only work do not require rendering.

Two instruction layers sit above the pipeline and need no code. When the user asks to build the talk together, `references/guided-deck-workflow.md` runs the conversation (brief, reframe, three storylines, a prototype, outline approval) and writes its result into `meta.brief` and the outline; its working state follows `assets/guided/session-state.yaml`. `references/explain-clearly.md` shapes the argument and speaker notes for every talk: a thread of questions, one punchline, motivated methods, and a completeness check.

## Pipeline

1. **Ingestion**
   - `scripts/extract_paper_evidence.py`
   - Normalize paper content into an evidence bundle.

2. **Paper type classification**
   - Classify as architecture-heavy / optimization-heavy / benchmark-heavy / theory-heavy / qualitative-heavy.
   - Apply type-specific deck policies from `references/paper-type-policy.md`.

3. **Visual discovery and selection**
   - `scripts/find_visual_evidence.py`
   - `scripts/score_visual_candidates.py`
   - Classify visuals as Priority A / B / C per `references/research-visual-priority.md`.
   - Apply mandatory inclusion from `references/paper-visual-inclusion-policy.md`.

4. **Visual export**
   - `scripts/export_pdf_visuals.py`
   - Crop, inspect, and apply faithful redraw per `references/faithful-redraw-policy.md`.

5. **Deck design compilation**
   - `scripts/compile_deck_design.py`
   - Compile paper type → mood family → theme preset → semantic palette → type scale → motion policy → page-role bindings into `deck_design.json`.
   - Contract defined in `references/deck-design-control-plane.md`.
   - Useful for coordinated React project settings; reuse an existing design for content edits.

6. **Slide planning**
   - `scripts/generate_slide_data.py`
   - Build structured slide plan with evidence bindings, visual references, and density budgets.
   - Schema defined in `references/slide-data-generation.md`.

7. **Binding**
   - `scripts/bind_visual_assets.py`
   - Attach exported visuals to slides with source metadata.
   - Produce visual binding manifest for verification.

8. **Rendering**
   - `scripts/render_slideshow_artifact.py`
   - Produce a single self-contained HTML file (default), React component, or React project.
   - Design rules from `assets/design/DESIGN.md`.
   - Layout patterns from `references/research-slide-patterns.md`.
   - Base64 transport for slide data to avoid LaTeX-JSON collision.

9. **Structured verification** (three-phase pipeline)
   - **Phase 1 (Quick Check):** Structural validity, console errors, template identity marker.
   - **Phase 2 (Static Audit):** Design comfort (`scripts/audit_design_comfort.py`) + evidence fidelity (`scripts/audit_research_slides.py`) + anti-slop check.
   - **Phase 3 (Browser Audit):** Pixel-level layout verification (`scripts/browser_slide_audit.py`) when Chromium is available: stage overflow, content clipped or spilling inside any box, truncation, overlapping text, fit failures, and identical layout at two window sizes. `scripts/test_layout_stress.py` runs it on a worst-case deck.
   - Select checks for the affected scope and reuse results from unchanged output. See `references/verification-workflow.md`.

10. **Health audit**
    - `scripts/check_skill_health.py`
    - Validate syntax, references, and roundtrip integrity.

11. **Platform export**
    - `scripts/export_platform_configs.py`
   - Validate and export for Gemini, OpenAI, ChatGPT, and Claude, preserving the runtime tree and relative paths in separate bundles.

## Post-render capabilities

### Audience follow-along and handout
`U` projects a second, read-only pairing (`?follow=aud-…`): followers get the slide position only and render the slide and an accessible text version from their own copy of the deck. `?handout` (and `?handout=notes`) turns the same text renderer into a document for screen readers and later reading, and the audience copy export strips notes from the shared file. See [presenter UX](references/presenter-ux.md#audience-follow-along-and-accessible-handout).

### Request changes and the full editor
Most people revise a deck by prompting their agent, so the deck's `E` key opens request mode: click what should change, describe it, and copy one prompt that names each slide, field, and current text. A typo fixed on screen with a double-click is recorded as a request, so the agent's slide data gets the same change. Requests are stored as slide comments and survive a reload.

The full editor, reached from the command menu or `?edit=full`, is a Google Slides-style filmstrip and inspector around the fixed stage. It supports inline and structured content editing, layouts and blocks, slide reordering and clipboard actions, undo/redo, themes, browser drafts, and JSON or self-contained HTML interchange. Editor chrome may collapse or adapt to the viewport; slide content never reflows.

### Live tweaks
The rendered HTML includes a customization panel (`references/live-tweaks-protocol.md`) for post-generation adjustments to accent colors, font sizes, mood family, and transition speed. Values persist via `localStorage` and can be exported as `deck_tweaks.json`.

### Speaker notes protocol
Speaker notes are stored as a structured JSON `<script>` block. The template emits `postMessage({slideIndexChanged})` on every slide change for external tool integration.

### Motion graphics

The HTML deck, React project, and single-file React component share a Web Animations engine for slide transitions and text, figure, card, and number entrances. Deck presets come from `meta.motion`, `--motion`, or `motion_policy.preset`; per-slide `transition`, `motion`, and `accent` fields override them, and `morph` ids pair elements for the `morph` transition. Effects end on the static layout, navigation finishes running motion first, and audits measure the final frame through `finishMotion()`. See `references/motion-graphics.md`.

All three targets also play authored motion. `compileScene()` parses a `scene` block's SVG, wraps each cued part in its own group, and folds the cues into one resting state per beat; `compileChart()` turns numbers into the same structure. Rendering a slide at any step applies a state directly, so jumps, Back, print, thumbnails, and the handout never replay motion; `playSceneBeat()` only animates between two states. `scripts/check_scenes.py` validates the blocks before rendering, `scripts/film_strip.py` renders one press as a strip of frames on a stepped clock, and `scripts/test_motion.py` proves that every effect lands on its static state. See `references/scenes-and-charts.md`.

The React targets run a port of that engine, `src/lib/scene.ts`. It borrows the animation bookkeeping and the SVG entrances of `motion.ts` through a small kit, so it imports nothing at run time and can be repeated word for word in the single-file component. `SceneFrame` sets the state after the current step in a layout effect; `MotionStage` commits after its children, so it then plays the beat on top of that state. `scripts/test_react_scenes.py` runs the port inside the HTML deck and compares every drawing, state, and animation with the original.

Focus steps, math, content blocks, slide labels, the interface language, and deck links work the same way: the project holds the source (`focus.ts`, `math.tsx`, `ContentBlocks.tsx`, `labels.ts`, `interfaceLanguage.tsx`, `deckLocation.ts`), and `--sync` copies the marked regions into the single-file component. `scripts/check_plan.py` reads a plan once for all targets, so they receive the same slides.

`scripts/simulated_users.py` describes 200 people and writes their plans. `scripts/simulate_users.py` renders them, `scripts/simulate_users.mjs` uses each deck in a browser, and the report lists what each person could not do.

### Interface language

The English sentence is the key: `ui("Next slide")` returns the entry of `UI_WORDS` in the chosen language, and an entry that is missing shows English. `{name}` marks a value to fill in. The HTML deck holds the dictionary in the template; `translateMarkup()` remembers the English of its static markup, so a switch can go both ways. The React targets share `src/lib/interfaceLanguage.tsx`, where `useUiLanguage()` renders the app again. `labels.ts` is separate on purpose: it names things on the slides in the language of the deck.

To add a control, write its English inside `ui()`, add one line with the Traditional and Simplified text to `UI_WORDS`, and run `python3 scripts/test_interface_language.py`. It names every sentence without a translation and every translation that nothing says. A sentence that both dictionaries hold must read the same in both.

### Presenting tools and guided finishing

The HTML deck adds a presenter window that receives pre-rendered beats as HTML (so the popup runs no deck code), an overview of real thumbnails, a command menu, deep links, and a print root built on `beforeprint`. Its editor adds a Guide whose checks combine offscreen probe renders (overflow and figure slots), structural research-talk checks, the talk brief in `meta.brief`, review comments in `slide.comments`, and the wording table from `scripts/audit_slide_copy.py`, embedded as `COPY_RULESET`. See `references/presenter-ux.md` and `references/guided-deck-workflow.md`.

### Progressive builds

Slides may declare semantic `revealOrder` targets. Navigation consumes pending builds before changing slides, keeps layout geometry fixed, mirrors the current build to presenter and phone views, and renders direct jumps in their complete state. See `references/progressive-builds.md`.

## Data contracts

### Evidence bundle
Normalized paper content: claims, contributions, method, experiments, visuals.

### Visual candidates
Captions, page numbers, roles, priority tier (A/B/C), multi-panel hints, scores.

### Deck design (v24)
Compiled design decisions: paper type, mood family, theme preset, semantic palette, type scale, spacing scale, motion policy, content handling, cohesion rules, page-role bindings, anti-patterns enforced, comfort targets.

### Slide data (expanded v24)
Structured slide plan with: id, title, contentBlocks/layout, claim, evidenceType, evidenceSource, mustIncludeVisual, visualBinding, visualRequirement, visualSourceType, visualFallbackStrategy, densityBudget, audienceGoal, pageRole, whyThisVisual, whyNow, appendixCandidate, fidelityRisk, and optional revealOrder.

## Render targets

- **Built HTML** (default): single file, minified, opens directly in browser.
- **React single-file**: when user requests React.
- **React project**: when user wants multi-file scaffold.

## Design system

`assets/design/DESIGN.md` is the single source of truth for all visual rules. Both the generator and auditor read this file. External design references are merged but cannot override research readability rules.

Key v24 additions:
- **Content discipline:** every element earns its place; no filler content or data slop.
- **Anti-AI-slop:** explicit ban on generic AI-generated aesthetics.
- **CSS modernization:** `text-wrap: pretty`, `font-variant-numeric: tabular-nums`.

## Platform adapter layer

Adapted instructions in `agents/`: Gemini CLI, ChatGPT, Claude, OpenAI. See `references/platform-adaptation-guide.md`.

## Design principles

1. **Evidence first.** Paper visuals are first-class content. Design serves communication.
2. **Content discipline.** Every element earns its place. One thousand no's for every yes.
3. **Researcher-authored feel.** No AI-slop aesthetics. The deck must look authored, not generated.
4. **Audits enforce quality.** Three-phase verification pipeline gates delivery.
5. **Output is ready to open.** Single self-contained HTML file, no dependencies.
