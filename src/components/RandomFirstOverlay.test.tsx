import { render, cleanup, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RandomFirstOverlay, randomIndex } from "./RandomFirstOverlay";
import { useStore } from "../state/store";
import { colorForSeat } from "../layout/colors";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** jsdom normalises a hex background to rgb(); compare in that form. */
function rgb(hex: string): string {
  const n = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `rgb(${n(1)}, ${n(3)}, ${n(5)})`;
}

describe("RandomFirstOverlay", () => {
  it("paints each seat in the colour its tile shows after a recolour", () => {
    vi.useFakeTimers();
    useStore.getState().newGame({ playerCount: 4, startingLife: 40 });
    // p0 picks a named hue and p1 a custom colour with an animated style; the
    // tile paints each from its look's base, not the seat's default colour.
    useStore.getState().setPlayerLook("p0", "green");
    useStore.getState().setPlayerLook("p1", "#123456-lava");

    const { container } = render(<RandomFirstOverlay onClose={() => {}} />);
    const seat = (id: string) =>
      container.querySelector<HTMLElement>(`[data-player-id="${id}"]`)!;

    expect(seat("p0").style.background).toBe(rgb(colorForSeat(4)));
    expect(seat("p1").style.background).toBe(rgb("#123456"));
    // Untouched seats keep their default colour.
    expect(seat("p2").style.background).toBe(rgb(colorForSeat(2)));
    // Ink follows the new colour: green takes white, so does dark navy.
    expect(seat("p1").style.color).toBe(rgb("#ffffff"));
  });

  it("follows a light custom colour with dark ink", () => {
    vi.useFakeTimers();
    useStore.getState().newGame({ playerCount: 2, startingLife: 40 });
    useStore.getState().setPlayerLook("p0", "#f0f0a0");
    const { container } = render(<RandomFirstOverlay onClose={() => {}} />);
    const p0 = container.querySelector<HTMLElement>('[data-player-id="p0"]')!;
    expect(p0.style.background).toBe(rgb("#f0f0a0"));
    expect(p0.style.color).toBe(rgb("#0d0d0d"));
  });
});

describe("RandomFirstOverlay fairness", () => {
  afterEach(() => vi.restoreAllMocks());

  /** Drive the OS RNG with a fixed queue of 32-bit values. */
  function feed(values: number[]) {
    const q = values.slice();
    vi.spyOn(crypto, "getRandomValues").mockImplementation(((buf: Uint32Array) => {
      buf[0] = q.shift()!;
      return buf;
    }) as typeof crypto.getRandomValues);
  }

  /** One spin: returns the first lit seat and the winner. */
  function spin(start: number, extra: number, n: number) {
    // randomIndex(n) returns v % n for v below the rejection limit.
    feed([start, extra]);
    const { container } = render(<RandomFirstOverlay onClose={() => {}} />);
    const attr = (sel: string) =>
      container.querySelector(sel)?.getAttribute("data-player-id") ?? "";
    act(() => void vi.advanceTimersByTime(56));
    const first = attr(".rand__seat--on");
    act(() => void vi.advanceTimersByTime(30000));
    const won = attr(".rand__seat--won");
    cleanup();
    return { first, won, n };
  }

  for (const n of [2, 3, 4, 5, 6]) {
    it(`with ${n} players the first lit seat doesn't decide the winner`, () => {
      vi.useFakeTimers();
      useStore.getState().newGame({ playerCount: n, startingLife: 40 });
      for (let start = 0; start < n; start++) {
        // Same start, every possible spin length: each seat must win exactly once.
        const winners = new Set<string>();
        let first = "";
        for (let extra = 0; extra < n; extra++) {
          const r = spin(start, extra, n);
          first ||= r.first;
          expect(r.first).toBe(first);
          winners.add(r.won);
        }
        expect(winners.size).toBe(n);
      }
    });
  }

  it("randomIndex rejects the biased tail so every seat is equally likely", () => {
    // 2^32 is not a multiple of 3, so the limit is 4294967295: that one value
    // (which would fold onto seat 0) must be redrawn.
    feed([4294967295, 7]);
    expect(randomIndex(3)).toBe(1);
  });
});
