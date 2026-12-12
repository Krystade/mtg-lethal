import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CenterMenu } from "./CenterMenu";
import { useStore } from "../state/store";

const noop = () => {};
const props = {
  onNewGame: noop,
  onSettings: noop,
  onDice: noop,
  onArcade: noop,
  onRandomFirst: noop,
  onLog: noop,
};

beforeEach(() => {
  useStore.getState().newGame({ playerCount: 4, startingLife: 40 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function openMenu(over: Partial<typeof props> = {}) {
  const utils = render(<CenterMenu {...props} {...over} />);
  fireEvent.click(screen.getByRole("button", { name: "menu" }));
  return utils;
}

const LABELS = [
  "Pause turn",
  "Reset turn",
  "Pause clock",
  "Stickers",
  "First player",
  "Dice",
  "Pass the time",
  "Game log",
  "Layout",
  "Settings",
  "Reset life",
  "New game",
];

describe("CenterMenu", () => {
  it("shows the header, Pass turn and the 12 tiles in order, with no Close row and no emoji", () => {
    openMenu();
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector(".cmenu__head")?.textContent).toMatch(/Turn 1/);
    expect(dialog.querySelector(".cmenu__head")?.textContent).toMatch(/Game 00:00/);
    expect(screen.getByRole("button", { name: /Pass turn/ })).toBeInTheDocument();
    const tiles = [...dialog.querySelectorAll(".cmenu__grid > button")].map((b) => b.textContent);
    expect(tiles).toEqual(LABELS);
    expect(dialog.querySelectorAll(".cmenu__grid svg")).toHaveLength(12);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(dialog.textContent).not.toMatch(/\p{Extended_Pictographic}|[⏭⏸▶↺⇆⬡⚄☰▦⚙✦]/u);
  });

  it("keeps the random first player action", () => {
    const onRandomFirst = vi.fn();
    openMenu({ onRandomFirst });
    fireEvent.click(screen.getByRole("button", { name: "Random first player" }));
    expect(onRandomFirst).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("passes the turn and closes", () => {
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: /Pass turn/ }));
    expect(useStore.getState().game.turn.turnNumber).toBe(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("toggles the turn timer and game clock in place", () => {
    openMenu();
    const before = useStore.getState().game.gameTimerRunning;
    fireEvent.click(screen.getByRole("button", { name: before ? "Pause clock" : "Resume clock" }));
    expect(useStore.getState().game.gameTimerRunning).toBe(!before);
    expect(screen.getByRole("button", { name: before ? "Resume clock" : "Pause clock" })).toBeInTheDocument();
  });

  it("resets life only on the second tap", () => {
    useStore.getState().adjustLife("p0", -5);
    const p0 = () => useStore.getState().game.players[0].life;
    const hurt = p0();
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Reset life" }));
    expect(p0()).toBe(hurt);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tap again to reset life" }));
    expect(p0()).toBe(40);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes on a backdrop tap", () => {
    const { container } = openMenu();
    fireEvent.click(container.ownerDocument.querySelector(".sheet-backdrop")!);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("turns the hexagon into a close button above the sheet (C2)", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("center__hex")
        ? ({ left: 160, top: 324, width: 54, height: 54, right: 214, bottom: 378, x: 160, y: 324 } as DOMRect)
        : ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 } as DOMRect);
    });
    openMenu();
    const x = screen.getByRole("button", { name: "close menu" });
    expect(x.style.left).toBe("160px");
    expect(x.style.top).toBe("324px");
    fireEvent.click(x);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(useStore.getState().game.turn.turnNumber).toBe(1);
  });
});
