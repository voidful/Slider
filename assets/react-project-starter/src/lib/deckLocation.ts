import { useEffect } from "react";

/* ── deck location: start ── */
/* The address keeps the place, as in the HTML deck: #/N is slide N with every step shown, #/N/B is step B. A reload returns to it,
   and a link opens there. An address whose hash belongs to something else, such as a router, is left alone. */
type DeckPlace = { index: number; revealed: number };

function readDeckLocation(count: number, stepsOf: (index: number) => number): DeckPlace | null {
  const found = /^#\/?(\d+)(?:\/(\d+))?$/.exec(typeof window === "undefined" ? "" : window.location.hash);
  if (!found || !count) return null;
  const index = Math.max(0, Math.min(Number(found[1]) - 1, count - 1));
  return { index, revealed: Math.min(Number(found[2] ?? Infinity), stepsOf(index)) };
}

function useDeckLocation({ index, revealed, count, stepsOf, onMove, enabled = true }: DeckPlace & { count: number; stepsOf: (index: number) => number; onMove: (place: DeckPlace) => void; enabled?: boolean }) {
  const hash = `#/${index + 1}${revealed < stepsOf(index) ? `/${revealed}` : ""}`;
  useEffect(() => {
    const own = window.location.hash;
    if (!enabled || own === hash || (own && !/^#\/?\d+(?:\/\d+)?$/.test(own)) || (!own && index === 0 && revealed === 0)) return;
    try {
      window.history.replaceState(window.history.state, "", hash);
    } catch {
      // A sandboxed preview can refuse; the deck works without it.
    }
  }, [enabled, hash]);
  useEffect(() => {
    if (!enabled) return;
    const onHash = () => {
      const place = readDeckLocation(count, stepsOf);
      if (place && window.location.hash !== hash) onMove(place);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [enabled, hash]);
}
/* ── deck location: end ── */

export { readDeckLocation, useDeckLocation };
