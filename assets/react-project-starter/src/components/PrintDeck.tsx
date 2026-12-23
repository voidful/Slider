import { useLayoutEffect, useRef } from "react";
import { fitSlide } from "../lib/fitSlide";
import type { Slide, Theme } from "../types";
import { SlideRenderer } from "./SlideRenderer";

/** Every slide with all its steps shown, one per page. It exists only while the browser prints, or for the whole visit with ?print. */
export function PrintDeck({ slides, theme }: { slides: Slide[]; theme: Theme }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    root.current?.querySelectorAll<HTMLElement>(".slide-stage").forEach(fitSlide);
    document.documentElement.dataset.printReady = "true";
    return () => {
      delete document.documentElement.dataset.printReady;
    };
  }, []);
  return (
    <div ref={root} className="print-deck">
      <style>{"@page { size: 1200px 675px; margin: 0; }"}</style>
      {slides.map((slide, index) => (
        <div key={index} className="deck-frame print-page">
          <div className="slide-stage motion-managed">
            <SlideRenderer slide={slide} theme={theme} />
          </div>
        </div>
      ))}
    </div>
  );
}
