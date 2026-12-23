# Maintaining Slider instructions

Read this when editing Slider itself, its platform adapters, or its GitHub documentation. It is not part of normal deck generation.

## Why the entrypoint is small

This revision follows Eric Provencher's [Rethinking skills and prompts for GPT-6 Astra](https://x.com/pvncher/status/2095991462416490862), read on 2026-09-07. Its relevant guidance is to keep discovery descriptions focused, reveal supporting material only when needed, and replace elaborate recipes with useful task boundaries.

OpenAI's [GPT-6 Astra model guidance](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6-astra), checked on the same date, supports explicit instruction priority, follow-through, concise communication, and verification proportional to the change.

These are instruction-design sources, not evidence that Slider has been benchmarked on a model. Slider does not select API models, reasoning effort, or delegation policy.

## Local maintenance decisions

- Keep the source/evidence contract, fixed-stage rendering, and serialized data transport explicit.
- Route creation, revision, planning, and audit requests to their relevant resources.
- Treat talk length, slide count, narrative sequence, visual coverage targets, and aesthetic presets as context-dependent defaults.
- Keep detailed fragile rendering constraints beside the renderer documentation. Avoid copying them into every adapter.
- Correct conflicting guidance at its source, including platform prompts, examples, and README claims.
- Keep native skill metadata in `agents/openai.yaml`. The per-platform `config.yaml` files are repository handoff metadata, not an OpenAI API or Agents SDK schema.
- Keep already completed checks and user approvals valid; a first draft is not the endpoint of an implementation request.
- Do not add model-specific API machinery, publication steps, or mandatory multi-agent work to a presentation skill.

## Validation scope

Use the checks in [TEST_MATRIX.md](../TEST_MATRIX.md) that match the change. For instructions, validate frontmatter, links, adapter references, and exported resource paths. For exporter changes, exercise actual exports in temporary directories. For renderer/data changes, run the corresponding artifact checks.

The health check uses synthetic evidence and images. Passing it verifies integration behavior; it does not establish paper fidelity, presentation quality, or independent model performance. Record missing optional dependencies and pre-existing warnings separately from new failures.

## Behavioral scenarios for review

These are representative requests and outcomes to inspect, not text-matching assertions or claims that an independent model evaluation has run.

| Request | Expected behavior |
|:---|:---|
| “Make six slides for a five-minute talk in Traditional Chinese.” | Six main slides in the requested language; no padding to the generator's default length |
| “Fix the typo in slide 4.” | Local change and wrapping check; reuse source assets and theme |
| “Audit this deck without editing.” | Findings with locations; files remain unchanged |
| “Only plan the talk.” | Complete plan and evidence mapping; no renderer prerequisite |
| “Use only this abstract.” | Supported outline/draft with source limits; no invented figures, datasets, or results |
| “Prepare the final offline HTML.” | Embedded assets and math, applicable network behavior checked, limits stated |
| “Can you build the deck and fix any rendering problems?” | Continue through generation, relevant verification, and fixes |
| “Fix the presenter shortcut in Slider.” | Edit the engine within scope; verify affected interaction |
| “Summarize this paper in one paragraph.” | Ordinary summarization; do not automatically invoke deck generation |
| “引導我一步一步完成這份投影片。” | Guided workflow: one main question per turn with brief feedback, an outline approval, a status label from the guided workflow; no questionnaire, no slides before the length and takeaway |
| “Just make the deck, no questions.” | Build from defaults; the guided interview is not a precondition |
| “六個實驗都要放，不然不完整，可是只有十分鐘。” | Guided reframe: separate the fixed slot from the design choice (main table versus backup slides), one question, no cuts made for the user |
| “時間和結論都定了，要怎麼講？” | Three storylines of equal standing that differ in at least two dimensions, each with a sketch, punchline, costs, and scores; no ranking; status `storylines proposed` |
| “我沒有論文，是實驗室進度報告。” | The user's files and answers are the source; ask for actual numbers, mark missing results as gaps, record claim origins in notes |
| “方法那幾張很跳，幫我講清楚。” | Explain clearly: problem, obvious attempt, where it breaks, 怎麼辦, the idea, evidence; thread check written out; numbers unchanged |
| “用李宏毅老師上課的方式寫講稿。” | Teaching voice in `speakerNote` only; slide faces stay claim titles; notes pass the copy rules; no claim to be him |
| “Make the motion fit the slides.” | Static deck first, then per-slide overrides from the content map: calm tables and equations, `morph` for a figure that carries over, strong transitions only on accent slides; no override that delays evidence |
| “Animate how the method works.” | A `scene` with one sentence per beat, drawn as a complete still first; checked with `check_scenes.py` and read as a film strip before handoff; no invented numbers |
| “No animation, please.” | Preset `none` and no per-slide overrides |
| “Clean up the wording on these slides.” | Copy rules: protect numbers, names, and citations; fix the biggest problem first; report `audit only` or `delivery pass / validation not run` honestly |
| “Apply the comments in slide-comments.json.” | Edit each commented field, resolve it, re-render, and list any comment left unapplied with the reason |

When `RULES` in `scripts/audit_slide_copy.py` change, run `python3 scripts/audit_slide_copy.py --sync-template assets/html-slideshow-starter/paper-presentation.html` so the Guide runs the same table; `check_skill_health.py` fails until they match.

[`evals/guided-and-clarity.json`](../evals/guided-and-clarity.json) expands the guided and explain-clearly rows into review cases with expected and must-not behavior. They are prompts for a reviewer or grader model, not a completed benchmark; the `evals/` folder is not part of platform exports.

If a future evaluation exposes a failure, fix the narrow decision boundary or missing invariant that caused it. Do not expand the entrypoint into another universal checklist.
