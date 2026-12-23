import { useEffect, useRef, type RefObject } from "react";

const MIN_SWIPE_PX = 50;
const MAX_SWIPE_MS = 600;
const WHEEL_PAGE_THRESHOLD_PX = 14;
const WHEEL_NAV_COOLDOWN_MS = 140;
const WHEEL_GESTURE_IDLE_MS = 90;

function shouldIgnoreInputTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [data-wheel-nav-ignore]"),
  );
}

const DIGIT_CHORD_MS = 900;

function normalizeWheelDelta(delta: number, deltaMode: number) {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return delta * 16;
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return delta * 800;
  return delta;
}

function isVisualViewportZoomed() {
  return window.visualViewport != null && window.visualViewport.scale > 1.01;
}

export function useWheelPageNavigation<T extends HTMLElement>({
  ref,
  enabled = true,
  canPrev,
  canNext,
  onPrev,
  onNext,
}: {
  ref: RefObject<T | null>;
  enabled?: boolean;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  const accumulatedDeltaRef = useRef(0);
  const lastWheelAtRef = useRef(0);
  const lastNavigateAtRef = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    const onWheel = (event: WheelEvent) => {
      if (event.defaultPrevented || event.ctrlKey || shouldIgnoreInputTarget(event.target)) return;
      if (isVisualViewportZoomed()) return;

      const deltaY = normalizeWheelDelta(event.deltaY, event.deltaMode);
      const deltaX = normalizeWheelDelta(event.deltaX, event.deltaMode);
      if (Math.abs(deltaY) <= Math.abs(deltaX)) return;

      const now = performance.now();
      if (now - lastWheelAtRef.current > WHEEL_GESTURE_IDLE_MS) accumulatedDeltaRef.current = 0;
      lastWheelAtRef.current = now;

      if (now - lastNavigateAtRef.current < WHEEL_NAV_COOLDOWN_MS) {
        event.preventDefault();
        return;
      }

      accumulatedDeltaRef.current += deltaY;
      if (Math.abs(accumulatedDeltaRef.current) < WHEEL_PAGE_THRESHOLD_PX) {
        event.preventDefault();
        return;
      }

      const direction = Math.sign(accumulatedDeltaRef.current);
      accumulatedDeltaRef.current = 0;
      event.preventDefault();

      if (direction > 0 && canNext) {
        lastNavigateAtRef.current = now;
        onNext();
      }
      if (direction < 0 && canPrev) {
        lastNavigateAtRef.current = now;
        onPrev();
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [canNext, canPrev, enabled, onNext, onPrev, ref]);
}

export function useTouchSwipe<T extends HTMLElement>({
  ref,
  enabled = true,
  onPrev,
  onNext,
}: {
  ref: RefObject<T | null>;
  enabled?: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    const onStart = (event: TouchEvent) => {
      if (shouldIgnoreInputTarget(event.target) || event.touches.length !== 1) {
        startRef.current = null;
        return;
      }
      const touch = event.touches[0];
      startRef.current = { x: touch.clientX, y: touch.clientY, t: event.timeStamp }; // the finger's time, not the page's: a busy phone handles events late
    };

    const onEnd = (event: TouchEvent) => {
      const start = startRef.current;
      startRef.current = null;
      if (!start) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (event.timeStamp - start.t > MAX_SWIPE_MS) return;
      if (Math.abs(dx) < MIN_SWIPE_PX || Math.abs(dx) <= Math.abs(dy)) return;
      if (dx < 0) onNext();
      else onPrev();
    };

    const onCancel = () => {
      startRef.current = null;
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onCancel);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onCancel);
    };
  }, [enabled, onNext, onPrev, ref]);
}

export function usePresentationKeyboard({
  blackout,
  slideCount,
  presenterMode,
  anyOverlayOpen,
  onPrev,
  onNext,
  onGoTo,
  onFullscreen,
  onPresenter,
  onLaser,
  onBlackout,
  onToggleHelp,
  onToggleNotes,
  onToggleOverview,
  onToggleReview,
  onToggleVisualAssets,
  onToggleDesignLock,
  onToggleTweaks,
  onCloseOverlays,
}: {
  blackout: "black" | "white" | null;
  slideCount: number;
  presenterMode: boolean;
  anyOverlayOpen: boolean;
  onPrev: () => void;
  onNext: () => void;
  onGoTo: (index: number) => void;
  onFullscreen: () => void;
  onPresenter: () => void;
  onLaser: () => void;
  onBlackout: (mode: "black" | "white" | null) => void;
  onToggleHelp: () => void;
  onToggleNotes: () => void;
  onToggleOverview: () => void;
  onToggleReview: () => void;
  onToggleVisualAssets: () => void;
  onToggleDesignLock: () => void;
  onToggleTweaks: () => void;
  onCloseOverlays: () => void;
}) {
  const digitBufferRef = useRef("");
  const digitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearDigitTimer = () => {
      if (digitTimerRef.current !== null) {
        window.clearTimeout(digitTimerRef.current);
        digitTimerRef.current = null;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreInputTarget(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();

      // Multi-digit slide jump: buffer keystrokes so decks with 10+ slides
      // are reachable (e.g. "1" then "2" -> slide 12). Commit early when no
      // longer slide number could start with the current buffer.
      if (/^[0-9]$/.test(event.key)) {
        const buffer = digitBufferRef.current + event.key;
        digitBufferRef.current = buffer;
        clearDigitTimer();
        const commit = () => {
          const value = Number(digitBufferRef.current);
          digitBufferRef.current = "";
          digitTimerRef.current = null;
          if (Number.isFinite(value) && value >= 1 && value <= slideCount) onGoTo(value - 1);
        };
        const maxDigits = String(slideCount).length;
        if (buffer.length >= maxDigits || Number(`${buffer}0`) > slideCount) commit();
        else digitTimerRef.current = window.setTimeout(commit, DIGIT_CHORD_MS);
        return;
      }

      // A control reached with Tab answers Space and Enter itself. One that was clicked does not, so the talk goes on.
      if ((key === " " || key === "enter") && event.target instanceof Element && event.target.closest("button, a[href]")?.matches(":focus-visible")) return;
      const next = ["arrowright", "arrowdown", "pagedown", "enter"].includes(key) || (key === " " && !event.shiftKey);
      const previous = ["arrowleft", "arrowup", "pageup", "backspace"].includes(key) || (key === " " && event.shiftKey);
      if (next || previous || key === "home" || key === "end") event.preventDefault();
      if (next) onNext();
      if (previous) onPrev();
      if (key === "home") onGoTo(0);
      if (key === "end") onGoTo(slideCount - 1);
      if (key === "f" && !presenterMode) onFullscreen();
      if (key === "p" && !presenterMode) onPresenter();
      if (key === "l" && !presenterMode) onLaser();
      if (key === "b" || key === ".") onBlackout(blackout === "black" ? null : "black");
      if (key === "w") onBlackout(blackout === "white" ? null : "white");
      if (key === "c" && !presenterMode) onToggleReview();
      if (key === "v" && !presenterMode) onToggleVisualAssets();
      if (key === "d" && !presenterMode) onToggleDesignLock();
      if (key === "t" && !presenterMode) onToggleTweaks();
      if (key === "o") onToggleOverview();
      if (key === "n") onToggleNotes();
      // One action per Escape: dismiss an open overlay first, then blackout.
      // (Focused modal panels handle their own Escape and stop propagation.)
      if (key === "escape") {
        if (anyOverlayOpen) onCloseOverlays();
        else if (blackout) onBlackout(null);
      }
      if (key === "?") onToggleHelp();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearDigitTimer();
    };
  }, [
    anyOverlayOpen,
    blackout,
    onBlackout,
    onCloseOverlays,
    onFullscreen,
    onGoTo,
    onLaser,
    onNext,
    onPresenter,
    onPrev,
    onToggleHelp,
    onToggleNotes,
    onToggleOverview,
    onToggleReview,
    onToggleVisualAssets,
    onToggleDesignLock,
    onToggleTweaks,
    presenterMode,
    slideCount,
  ]);
}

/** Once the talk starts, the toolbar and the pointer hide 2.6 s after the last move; moving or Tab brings them back (`data-pointer` in the CSS). */
export function usePointerRest() {
  useEffect(() => {
    const root = document.documentElement;
    let timer = 0;
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { root.dataset.pointer = "rest"; }, 2600);
    };
    const wake = () => {
      delete root.dataset.pointer;
      settle();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Tab") wake();
      else if (!root.dataset.pointer) settle();
    };
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      delete root.dataset.pointer;
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
}
