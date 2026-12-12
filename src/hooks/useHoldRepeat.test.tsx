import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOLD_DELAY_MS, HOLD_STEP_MS, useHoldRepeat } from "./useHoldRepeat";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeEach(() => vi.useFakeTimers());

/** A zone whose press asks for `step` (as lifeStep would: 1 on the glyph, 10 in the band). */
function Zone({ step, onDelta }: { step: number; onDelta: (n: number) => void }) {
  const z = useHoldRepeat(onDelta, () => step);
  return <button data-held={String(z.held)} {...z.handlers}>zone</button>;
}

function setup(step: number) {
  const got: number[] = [];
  render(<Zone step={step} onDelta={(n) => got.push(n)} />);
  return { got, btn: screen.getByRole("button") };
}

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("+ / − zone: taps count on release, holds step by 10", () => {
  it("a tap in the 1-zone gives +1, and only on release", () => {
    const { got, btn } = setup(1);
    fireEvent.pointerDown(btn);
    expect(got).toEqual([]);
    fireEvent.pointerUp(btn);
    expect(got).toEqual([1]);
  });

  it("a tap in the 10-band gives the band's -10", () => {
    const { got, btn } = setup(-10);
    fireEvent.pointerDown(btn);
    fireEvent.pointerUp(btn);
    expect(got).toEqual([-10]);
  });

  it("holding the 1-zone steps 10 after 0.5 s, then every 0.5 s, with no stray 1", () => {
    expect(HOLD_DELAY_MS).toBe(500);
    expect(HOLD_STEP_MS).toBe(500);
    const { got, btn } = setup(-1);
    fireEvent.pointerDown(btn);
    wait(499);
    expect(got).toEqual([]);
    wait(1);
    expect(got).toEqual([-10]);
    wait(500);
    expect(got).toEqual([-10, -10]);
    wait(500);
    fireEvent.pointerUp(btn);
    expect(got).toEqual([-10, -10, -10]); // the release adds nothing
    wait(2000);
    expect(got).toEqual([-10, -10, -10]);
  });

  it("holding the 10-band steps 10 too", () => {
    const { got, btn } = setup(10);
    fireEvent.pointerDown(btn);
    wait(1000);
    fireEvent.pointerUp(btn);
    expect(got).toEqual([10, 10]);
  });

  it("a press that slides off or is cancelled applies nothing", () => {
    const { got, btn } = setup(1);
    fireEvent.pointerDown(btn);
    fireEvent.pointerLeave(btn);
    fireEvent.pointerUp(btn);
    fireEvent.pointerDown(btn);
    fireEvent.pointerCancel(btn);
    wait(2000);
    expect(got).toEqual([]);
  });

  it("reports held while pressed", () => {
    const { btn } = setup(1);
    expect(btn.dataset.held).toBe("false");
    fireEvent.pointerDown(btn);
    expect(btn.dataset.held).toBe("true");
    fireEvent.pointerUp(btn);
    expect(btn.dataset.held).toBe("false");
  });
});
