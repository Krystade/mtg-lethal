import { useCallback, useEffect, useRef, useState } from "react";

/** Before a held + / − starts repeating, and then between repeats. Were 500 / 300 (and 450 / 200 before that). */
export const HOLD_DELAY_MS = 500;
export const HOLD_STEP_MS = 500;
/** What each repeat of a hold applies, whichever part of the zone was pressed. */
export const HOLD_STEP = 10;

/**
 * Pointer handlers for a +/- control. A tap counts on release and applies
 * `amountFor(event)` as read at the press; holding past HOLD_DELAY_MS
 * instead applies ±HOLD_STEP then repeats it every HOLD_STEP_MS, and the
 * release adds nothing, so a hold never starts with a stray tap's step.
 * A press that leaves or is cancelled applies nothing. `held` is true while
 * pressed. `onDelta` receives the signed amount to apply.
 */
export function useHoldRepeat(
  onDelta: (amount: number) => void,
  amountFor: (e: React.PointerEvent<HTMLElement>) => number,
) {
  const timerRef = useRef<number | null>(null);
  // The tap's amount, pending until release; null once a hold has repeated.
  const tapRef = useRef<number | null>(null);
  const [held, setHeld] = useState(false);

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    tapRef.current = null;
    setHeld(false);
  }, []);

  // Stop any pending repeat if the component unmounts mid-hold.
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const start = useCallback(
    (amount: number) => {
      stop();
      tapRef.current = amount;
      setHeld(true);
      const step = Math.sign(amount) * HOLD_STEP;
      const repeat = () => {
        tapRef.current = null;
        onDelta(step);
        timerRef.current = window.setTimeout(repeat, HOLD_STEP_MS);
      };
      timerRef.current = window.setTimeout(repeat, HOLD_DELAY_MS);
    },
    [onDelta, stop],
  );

  return {
    held,
    handlers: {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        start(amountFor(e));
      },
      onPointerUp: (e: React.PointerEvent) => {
        e.stopPropagation();
        const tap = tapRef.current;
        stop();
        if (tap !== null) onDelta(tap);
      },
      onPointerLeave: stop,
      onPointerCancel: stop,
    },
  };
}
