import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerTile, SWING_MS } from "./PlayerTile";
import { figureRange } from "./Digits";
import { useStore } from "../state/store";

beforeEach(() => {
  vi.useFakeTimers();
  useStore.getState().newGame({ playerCount: 4, startingLife: 40 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const life = (pid: string) => useStore.getState().game.players.find((p) => p.id === pid)!.life;

/** p1's tile (not the active seat). In jsdom every press lands on the glyph's centre: the ±1 part. */
function tile(pid = "p1") {
  const placement = useStore.getState().game.layout.placements.find((p) => p.playerId === pid)!;
  const { container } = render(<PlayerTile placement={placement} onOpenDetail={() => {}} arcadeOpen={false} onCloseArcade={() => {}} />);
  const q = (sel: string) => container.querySelector<HTMLElement>(sel);
  const tap = (sel: string) => {
    fireEvent.pointerDown(q(sel)!);
    fireEvent.pointerUp(q(sel)!);
  };
  return { q, tap, plus: ".tile__adj--plus", minus: ".tile__adj--minus" };
}

describe("life-change feedback: a plain +N beside the number", () => {
  it("shows the running total as bare text inside the number's box, no ring or undo glyph", () => {
    const t = tile();
    t.tap(t.plus);
    t.tap(t.plus);
    t.tap(t.plus);
    expect(life("p1")).toBe(43);
    const swing = t.q(".tile__num .tile__swing");
    expect(swing?.textContent).toBe("+3");
    expect(swing?.className).toBe("tile__swing");
    // The figures alone still measure as the number (the swing is left out).
    expect(figureRange(t.q(".tile__life")!).toString()).toBe("43");
  });

  it("goes 1.5 s after the last change, not before", () => {
    expect(SWING_MS).toBe(1500);
    const t = tile();
    t.tap(t.plus);
    wait(1000);
    t.tap(t.plus); // restarts the clock
    wait(1499);
    expect(t.q(".tile__swing")?.textContent).toBe("+2");
    wait(1);
    expect(t.q(".tile__swing")).toBeNull();
    expect(life("p1")).toBe(42);
  });

  it("hides when the running total nets to 0", () => {
    const t = tile();
    t.tap(t.plus);
    t.tap(t.minus);
    expect(t.q(".tile__swing")).toBeNull();
  });

  it("tapping it undoes the whole swing", () => {
    const t = tile();
    t.tap(t.minus);
    t.tap(t.minus);
    expect(t.q(".tile__swing")?.textContent).toBe("-2");
    fireEvent.click(t.q(".tile__swing")!);
    expect(life("p1")).toBe(40);
    expect(t.q(".tile__swing")).toBeNull();
  });
});

describe("pressing a ± zone shades its half, drawing only", () => {
  it("adds the shade on press and drops it on release; the zones stay as they are", () => {
    const t = tile();
    expect(t.q(".tile__press")).toBeNull();
    fireEvent.pointerDown(t.q(t.minus)!);
    const shade = t.q(".tile__press");
    expect(shade?.classList.contains("tile__press--minus")).toBe(true);
    expect(shade?.tagName).toBe("DIV"); // not a control
    expect(t.q(t.minus)!.getAttribute("style")).toBeNull(); // zone size untouched
    fireEvent.pointerUp(t.q(t.minus)!);
    expect(t.q(".tile__press")).toBeNull();
    fireEvent.pointerDown(t.q(t.plus)!);
    expect(t.q(".tile__press--plus")).not.toBeNull();
  });
});

describe("holding a ± zone", () => {
  it("steps 10 every 0.5 s after 0.5 s, with no stray 1 first", () => {
    const t = tile();
    fireEvent.pointerDown(t.q(t.plus)!);
    wait(499);
    expect(life("p1")).toBe(40);
    wait(1);
    expect(life("p1")).toBe(50);
    wait(500);
    expect(life("p1")).toBe(60);
    fireEvent.pointerUp(t.q(t.plus)!);
    expect(life("p1")).toBe(60);
    expect(t.q(".tile__swing")?.textContent).toBe("+20");
  });

  it("a tap still gives 1, on release", () => {
    const t = tile();
    fireEvent.pointerDown(t.q(t.minus)!);
    expect(life("p1")).toBe(40);
    fireEvent.pointerUp(t.q(t.minus)!);
    expect(life("p1")).toBe(39);
  });

  it("long-pressing the tile body still makes that seat active, and a zone hold does not", () => {
    const t = tile("p2");
    fireEvent.pointerDown(t.q(t.plus)!);
    wait(700);
    fireEvent.pointerUp(t.q(t.plus)!);
    expect(useStore.getState().game.turn.activePlayerId).toBe("p0");
    fireEvent.pointerDown(t.q(".tile__content")!, { clientX: 10, clientY: 10 });
    wait(600);
    expect(useStore.getState().game.turn.activePlayerId).toBe("p2");
  });
});
