import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Slide } from "../types";
import { applySceneState, chartSummary, nextSceneId, sceneMarkup, sourceLine } from "../lib/motion";
import { isBuildTargetVisible, sceneAt, sceneBeat, sceneTarget } from "../lib/presentationBuilds";

type SceneContent = { alt?: string; caption?: string; source?: string };

/**
 * One scene or chart block (references/scenes-and-charts.md). React owns the frame and the caption; the drawing inside
 * .scene-stage belongs to the scene engine (lib/scene.ts). The layout effect sets the state after the current beat, and
 * MotionStage, which commits after its children, then plays the beat on top of it.
 */
export function SceneFrame({ slide, index, revealedBuilds }: { slide: Slide; index: number; revealedBuilds?: number }) {
  const block = slide.contentBlocks?.[index];
  const scene = sceneAt(slide, index);
  const stage = useRef<HTMLDivElement>(null);
  const [id] = useState(nextSceneId);
  const markup = useMemo(() => ({ __html: scene ? sceneMarkup(scene, id) : "" }), [scene, id]);
  const target = sceneTarget(index);
  const beat = scene?.beats.length ? sceneBeat(slide, target, revealedBuilds) : -1;

  useLayoutEffect(() => {
    if (stage.current && scene) applySceneState(stage.current, scene, beat);
  }, [beat, scene]);

  if (!block) return null;
  const chart = block.type === "chart";
  if (!scene) return <div className="figure-placeholder">{chart ? "Chart needs a kind and data" : "Scene needs an SVG with a viewBox"}</div>;
  const content = block.content as SceneContent;
  const visible = isBuildTargetVisible(slide, target, revealedBuilds);
  const source = sourceLine(content);
  return (
    <figure
      className="scene-frame"
      data-build-target={target}
      data-build-state={visible ? "revealed" : "pending"}
      data-morph={slide.morph?.[target] || undefined}
      aria-hidden={visible ? undefined : true}
    >
      <div
        ref={stage}
        className="scene-stage"
        data-scene={target}
        data-review-target={target}
        data-review-label={chart ? "Chart" : "Scene"}
        role="img"
        aria-label={content.alt || (chart ? chartSummary(content) : content.caption) || "Animated figure"}
        dangerouslySetInnerHTML={markup}
      />
      {content.caption || source ? (
        <figcaption className="scene-caption" data-review-target={`${target}.caption`} data-review-label="Figure caption">
          {content.caption}
          {source}
        </figcaption>
      ) : null}
    </figure>
  );
}
