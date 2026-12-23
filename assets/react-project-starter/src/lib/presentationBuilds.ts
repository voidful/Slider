import { fieldTargets, tableOf } from "../components/ContentBlocks";
import type { Slide } from "../types";
import { readRegion, type FocusTarget } from "./focus";
import { compileScene, isSceneBlock } from "./motion";

/** One press: reveal a target, play the next beat of the scene at `target`, look at one place, or show the whole slide again. */
export type BuildStep = { kind: "reveal" | "beat" | "focus" | "clear"; target: string; beat?: number; region?: number[]; note: string };

export const sceneTarget = (index: number) => `contentBlocks.${index}`;

/** Indexes into slide.contentBlocks of the scene and chart blocks. */
export function sceneIndexes(slide?: Slide) {
  return (slide?.contentBlocks ?? []).flatMap((block, index) => (isSceneBlock(block) ? [index] : []));
}

/** Whether contentBlocks compose the slide. Scenes with at most a label and a heading use the slide's layout instead. */
export function drawsBlocks(slide?: Slide) {
  const blocks = slide?.contentBlocks ?? [];
  return blocks.length > 0 && (!sceneIndexes(slide).length || blocks.some((block) => !["scene", "chart", "label", "heading"].includes(block?.type)));
}

/** What stands beside the slide's scenes: whatever the same layout shows without a scene. Nothing gives them the full width. */
export function besideScene(slide: Slide): "copy" | "metrics" | "table" | null {
  if (["metrics", "hero-stat", "result-table", "result-table-focus"].includes(slide.layout)) return slide.metrics?.length ? "metrics" : null;
  if (slide.layout === "table-focus") return tableOf(slide) ? "table" : null;
  return isSplitLayout(slide.layout) || slide.bullets?.length ? "copy" : null;
}

export function isSplitLayout(layout: string) {
  return ["split", "diagram", "method-overview", "ablation", "qualitative-evidence"].includes(layout);
}

/** The compiled scene at contentBlocks[index]. A chart that shares the width is laid out for half the slide. */
export function sceneAt(slide: Slide, index: number) {
  const block = slide.contentBlocks?.[index];
  const narrow = drawsBlocks(slide) ? ["left", "right"].includes(block?.placement ?? "") : besideScene(slide) !== null || sceneIndexes(slide).length > 1;
  return block ? compileScene(block, narrow) : null;
}

function availableTargets(slide: Slide) {
  const targets = new Set<string>();
  if (drawsBlocks(slide)) {
    slide.contentBlocks?.forEach((_, index) => targets.add(sceneTarget(index)));
    return targets;
  }
  const scenes = sceneIndexes(slide);
  if (slide.keyMessage) targets.add("keyMessage");
  scenes.forEach((index) => targets.add(sceneTarget(index)));
  const beside = scenes.length ? { copy: "bullets.", metrics: "metrics.", table: "table." }[besideScene(slide) ?? "copy"] : "";
  fieldTargets(slide).forEach((target) => target.startsWith(beside) && targets.add(target));
  if (!scenes.length && slide.figureLabel) targets.add("visual");
  return targets;
}

/**
 * The slide's presses in order. A scene plays its first beat when it appears; every later beat is a press of its own, placed
 * by { beat: "contentBlocks.N" } in revealOrder or, when left out, at the end. A slide that ends on a focus step gets a last
 * press that shows it whole, so the complete slide is never dimmed.
 */
export function getBuildSteps(slide?: Slide): BuildStep[] {
  if (!slide) return [];
  const available = availableTargets(slide);
  const steps: BuildStep[] = [];
  const nextBeat = new Map<string, { beat: number; notes: string[] }>();
  for (const index of sceneIndexes(slide)) {
    const notes = sceneAt(slide, index)?.beats.map((beat) => beat.note) ?? [];
    nextBeat.set(sceneTarget(index), { beat: 1, notes });
  }
  const pushBeat = (target: string, note: string) => {
    const scene = nextBeat.get(target);
    if (!scene || scene.beat >= scene.notes.length) return false;
    steps.push({ kind: "beat", target, beat: scene.beat, note: note || scene.notes[scene.beat] });
    scene.beat++;
    return true;
  };
  for (const entry of slide.revealOrder ?? []) {
    const item = typeof entry === "string" ? { reveal: entry } : (entry ?? {});
    const note = "note" in item && typeof item.note === "string" ? item.note.trim() : "";
    if ("beat" in item && typeof item.beat === "string") pushBeat(item.beat.trim(), note);
    else if ("focus" in item && typeof item.focus === "string" && item.focus.trim()) {
      steps.push({ kind: "focus", target: item.focus.trim(), region: readRegion(item.region), note });
    } else if (typeof item.reveal === "string" && available.has(item.reveal) && !steps.some((step) => step.kind === "reveal" && step.target === item.reveal)) {
      steps.push({ kind: "reveal", target: item.reveal, note: note || nextBeat.get(item.reveal)?.notes[0] || "" });
    }
  }
  for (const target of nextBeat.keys()) while (pushBeat(target, ""));
  if (steps[steps.length - 1]?.kind === "focus") steps.push({ kind: "clear", target: "", note: "" });
  return steps;
}

export function getBuildCount(slide?: Slide) {
  return getBuildSteps(slide).length;
}

export function clampRevealed(slide: Slide | undefined, revealed: number) {
  return Math.max(0, Math.min(Math.trunc(revealed), getBuildCount(slide)));
}

export function isBuildTargetVisible(slide: Slide, target: string, revealed?: number) {
  if (revealed === undefined) return true;
  const index = getBuildSteps(slide).findIndex((step) => step.kind === "reveal" && step.target === target);
  return index < 0 || index < revealed;
}

/** The beat the scene at `target` shows after `revealed` presses; undefined means the complete slide. */
export function sceneBeat(slide: Slide, target: string, revealed?: number) {
  return getBuildSteps(slide).slice(0, revealed).filter((step) => step.kind === "beat" && step.target === target).length;
}

/** Where the slide looks after `revealed` presses, or null when it shows whole. */
export function currentFocus(slide: Slide | undefined, revealed: number): FocusTarget | null {
  const step = revealed > 0 ? getBuildSteps(slide)[revealed - 1] : undefined;
  return step?.kind === "focus" ? step : null;
}

/** What to say now: the note of the last press, or of the opening beat of a scene the slide starts with. */
export function currentNote(slide: Slide | undefined, revealed: number) {
  if (!slide) return "";
  const steps = getBuildSteps(slide);
  if (revealed > 0) return steps[Math.min(revealed, steps.length) - 1]?.note ?? "";
  const opening = sceneIndexes(slide).find((index) => isBuildTargetVisible(slide, sceneTarget(index), 0) && sceneAt(slide, index)?.beats[0]?.note);
  return opening === undefined ? "" : (sceneAt(slide, opening)?.beats[0]?.note ?? "");
}
