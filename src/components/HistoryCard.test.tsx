import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useStore } from "../state/store";
import { HistoryCard } from "./HistoryCard";
import { useHistoryUi } from "./historyUi";

const s = () => useStore.getState();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  s().newGame({ playerCount: 4, startingLife: 40 });
  useHistoryUi.setState({ seats: ["p1"] });
});

describe("HistoryCard", () => {
  it("shows only this player's changes, newest first, with whose turn it was", () => {
    s().adjustLife("p1", -7);
    s().adjustLife("p2", -3);
    vi.advanceTimersByTime(5000);
    s().adjustLife("p1", 2);
    render(<HistoryCard playerId="p1" />);
    const rows = [...document.querySelectorAll(".hist__row")].map((r) => r.textContent);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatch(/^\+2→ 35/);
    expect(rows[1]).toMatch(/^-7→ 33T1 · P1's turn/);
  });

  it("undo reverses the change once and the row goes away", () => {
    s().adjustLife("p1", -7);
    vi.advanceTimersByTime(20_000);
    render(<HistoryCard playerId="p1" />);
    fireEvent.click(screen.getByRole("button", { name: /undo -7 life/ }));
    expect(s().game.players[1].life).toBe(40);
    expect(screen.queryByRole("button", { name: /undo/ })).toBeNull();
  });

  it("Done closes only this seat", () => {
    useHistoryUi.setState({ seats: ["p1", "p2"] });
    render(<HistoryCard playerId="p1" />);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(useHistoryUi.getState().seats).toEqual(["p2"]);
  });
});
