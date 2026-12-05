import { useEffect, type RefObject } from "react";

/** Finger travel (px) before a press becomes a scroll and its tap is dropped. */
const SLOP = 8;

/**
 * Scroll element turned 90/270deg with whatever swipe the person makes.
 *
 * Native scrolling follows the element's own axis, so a rotated panel only
 * scrolls with a sideways swipe on screen. Someone holding the phone upright
 * swipes up/down, nothing moves, and the menu feels stuck. This takes over
 * panning (touch-action: none) and maps either on-screen axis onto scrollTop:
 * a swipe along the panel's own axis scrolls as it would natively, and a
 * swipe up/down the screen scrolls like an ordinary page.
 *
 * Sliders keep their own drag. A press that turns into a scroll swallows the
 * click that follows, so a swipe starting on a colour dot doesn't pick it.
 */
export function useRotatedScroll(
  ref: RefObject<HTMLElement | null>,
  rotation: number,
  enabled = true,
) {
  useEffect(() => {
    const el = ref.current;
    const rotated = rotation === 90 || rotation === 270;
    if (!el || !rotated || !enabled) return;

    const sign = rotation === 90 ? 1 : -1;
    let id: number | null = null;
    let lastX = 0;
    let lastY = 0;
    let startX = 0;
    let startY = 0;
    let dragging = false;
    let swallowClick = false;
    let vel = 0;
    let lastT = 0;
    let raf = 0;

    const prevTouchAction = el.style.touchAction;
    el.style.touchAction = "none";

    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input[type="range"]')) return;
      cancelAnimationFrame(raf);
      id = e.pointerId;
      startX = lastX = e.clientX;
      startY = lastY = e.clientY;
      lastT = e.timeStamp;
      vel = 0;
      dragging = false;
      swallowClick = false;
    };

    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) < SLOP) return;
      dragging = true;
      const sx = e.clientX - lastX;
      const sy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      // Along the panel's own axis (screen-horizontal here) use its local
      // direction; up/down the screen behave like a normal page.
      const delta = Math.abs(sx) > Math.abs(sy) ? -sign * sx : sy;
      el.scrollTop -= delta;
      const dt = Math.max(1, e.timeStamp - lastT);
      vel = 0.8 * (delta / dt) + 0.2 * vel;
      lastT = e.timeStamp;
    };

    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!dragging) return;
      swallowClick = true;
      dragging = false;
      // Short glide so a flick carries like native momentum.
      let v = e.timeStamp - lastT > 80 ? 0 : vel * 16;
      const step = () => {
        if (Math.abs(v) < 0.5) return;
        el.scrollTop -= v;
        v *= 0.93;
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const click = (e: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    return () => {
      cancelAnimationFrame(raf);
      el.style.touchAction = prevTouchAction;
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
    };
  }, [ref, rotation, enabled]);
}
