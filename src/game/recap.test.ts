import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "../state/store";
import { computeRecap } from "./recap";

const s = () => useStore.getState();
const recap = (id: string) => computeRecap(s().game).find((r) => r.playerId === id)!;
const active = () => s().game.turn.activePlayerId;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  s().newGame({ playerCount: 4, startingLife: 40 });
});
afterEach(() => vi.useRealTimers());

describe("game recap", () => {
  it("adds up each player's time and turns from the game clock", () => {
    const first = active();
    s().tick(30);
    s().passTurn();
    const second = active();
    s().tick(50);
    s().passTurn();
    expect(recap(first).timeSec).toBe(30);
    expect(recap(second).timeSec).toBe(50);
    expect(recap(second).turns).toBe(1);
  });

  it("does not count a first-player pick at 0:00 as a turn", () => {
    const other = s().game.players.find((p) => p.id !== active())!.id;
    const was = active();
    s().setFirstPlayer(other);
    expect(recap(was).turns).toBe(0);
    expect(recap(other).turns).toBe(1);
  });

  it("splits damage taken by whose turn it was, and totals healing", () => {
    const a = active();
    const victim = s().game.players.find((p) => p.id !== a)!.id;
    s().adjustLife(victim, -5); // on a's turn
    s().adjustLife(victim, 2);
    vi.advanceTimersByTime(5000);
    s().tick(10);
    s().setActivePlayer(victim);
    s().adjustLife(victim, -3); // own turn
    const r = recap(victim);
    expect(r.received[a]).toBe(3); // -5 then +2 inside the merge window nets -3
    expect(r.received[victim]).toBe(3);
    expect(r.offTurn).toBe(3);
  });

  it("counts healing as healed, not as negative damage", () => {
    const p = active();
    s().adjustLife(p, 4);
    expect(recap(p).healed).toBe(4);
    expect(recap(p).received).toEqual({});
  });

  it("commander damage stays out of life damage", () => {
    const [x, y] = s().game.players;
    s().adjustCommanderDamage(y.id, x.id, 6);
    expect(recap(y.id).received).toEqual({});
  });

  it("starts over on reset life", () => {
    s().tick(20);
    s().adjustLife("p1", -4);
    s().resetLife();
    expect(computeRecap(s().game).every((r) => r.timeSec === 0 && r.offTurn === 0)).toBe(true);
  });
});
