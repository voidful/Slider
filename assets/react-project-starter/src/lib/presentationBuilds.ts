import type { Slide } from "../types";
import { compileScene, isSceneBlock } from "./motion";

/** One press: reveal a target, or play the next beat of the scene at `target`. */
export type BuildStep = { target: string; beat?: number; note: string };

export const sceneTarget = (index: number) => `contentBlocks.${index}`;

/** Indexes into slide.contentBlocks of the blocks this deck draws: scenes and charts. */
export function sceneIndexes(slide?: Slide) {
  return (slide?.contentBlocks ?? []).flatMap((block, index) => (isSceneBlock(block) ? [index] : []));
}

/** What stands beside the slide's scenes: whatever the same layout shows without a scene. Nothing gives them the full width. */
export function besideScene(slide: Slide): "copy" | "metrics" | "table" | null {
  if (slide.layout === "metrics") return slide.metrics?.length ? "metrics" : null;
  if (slide.layout === "table-focus") return slide.table?.rows.length ? "table" : null;
  return slide.layout === "split" || slide.layout === "diagram" || slide.bullets?.length ? "copy" : null;
}

/** The compiled scene at contentBlocks[index]. A chart that shares the width is laid out for half the slide. */
export function sceneAt(slide: Slide, index: number) {
  const block = slide.contentBlocks?.[index];
  return block ? compileScene(block, besideScene(slide) !== null || sceneIndexes(slide).length > 1) : null;
}

function availableTargets(slide?: Slide) {
  const targets = new Set<string>();
  if (!slide) return targets;
  const scenes = sceneIndexes(slide);
  if (slide.keyMessage) targets.add("keyMessage");
  slide.bullets?.forEach((_, index) => targets.add(`bullets.${index}`));
  slide.metrics?.forEach((_, index) => targets.add(`metrics.${index}`));
  slide.table?.rows.forEach((_, index) => targets.add(`table.rows.${index}`));
  if (scenes.length) scenes.forEach((index) => targets.add(sceneTarget(index)));
  else if (slide.visual?.src || slide.figureLabel) targets.add("visual");
  return targets;
}

/**
 * The slide's presses in order. A scene plays its first beat when it appears; every later beat is a press of its own, placed
 * by { beat: "contentBlocks.N" } in revealOrder or, when left out, at the end.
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
    steps.push({ target, beat: scene.beat, note: note || scene.notes[scene.beat] });
    scene.beat++;
    return true;
  };
  for (const entry of slide.revealOrder ?? []) {
    const item = typeof entry === "string" ? { reveal: entry } : (entry ?? {});
    const note = "note" in item && typeof item.note === "string" ? item.note.trim() : "";
    if ("beat" in item && typeof item.beat === "string") pushBeat(item.beat.trim(), note);
    else if (typeof item.reveal === "string" && available.has(item.reveal) && !steps.some((step) => step.beat === undefined && step.target === item.reveal)) {
      steps.push({ target: item.reveal, note: note || nextBeat.get(item.reveal)?.notes[0] || "" });
    }
  }
  for (const target of nextBeat.keys()) while (pushBeat(target, ""));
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
  const index = getBuildSteps(slide).findIndex((step) => step.beat === undefined && step.target === target);
  return index < 0 || index < revealed;
}

/** The beat the scene at `target` shows after `revealed` presses; undefined means the complete slide. */
export function sceneBeat(slide: Slide, target: string, revealed?: number) {
  return getBuildSteps(slide).slice(0, revealed).filter((step) => step.beat !== undefined && step.target === target).length;
}

/** What to say now: the note of the last press, or of the opening beat of a scene the slide starts with. */
export function currentNote(slide: Slide | undefined, revealed: number) {
  if (!slide) return "";
  const steps = getBuildSteps(slide);
  if (revealed > 0) return steps[Math.min(revealed, steps.length) - 1]?.note ?? "";
  const opening = sceneIndexes(slide).find((index) => isBuildTargetVisible(slide, sceneTarget(index), 0) && sceneAt(slide, index)?.beats[0]?.note);
  return opening === undefined ? "" : (sceneAt(slide, opening)?.beats[0]?.note ?? "");
}
