import type { GameState, LogEntry, TurnMark } from "../state/types";

/** Most marks kept; a very long game keeps its latest turns. */
const MAX_MARKS = 2000;

/**
 * The turn history after a change: a mark whenever the active player or the
 * turn number moves. A mark at the same game-clock second as the last one
 * replaces it (choosing a first player at 0:00 is not a turn taken).
 * An action that sets `turns` itself (new game, reset, reseat) is kept as is.
 */
export function trackTurns(prev: GameState, next: GameState): TurnMark[] {
  if (next.turns !== prev.turns) return next.turns;
  const a = prev.turn;
  const b = next.turn;
  if (a.activePlayerId === b.activePlayerId && a.turnNumber === b.turnNumber) return next.turns;
  const mark: TurnMark = { playerId: b.activePlayerId, at: next.gameElapsedSec };
  const last = next.turns[next.turns.length - 1];
  const kept = last && last.at === mark.at ? next.turns.slice(0, -1) : next.turns;
  const out = [...kept, mark];
  return out.length > MAX_MARKS ? out.slice(out.length - MAX_MARKS) : out;
}

export function sanitizeTurns(v: unknown, ids: Set<string>): TurnMark[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter(
    (m): m is TurnMark =>
      !!m &&
      typeof m === "object" &&
      typeof (m as TurnMark).playerId === "string" &&
      ids.has((m as TurnMark).playerId) &&
      Number.isFinite((m as TurnMark).at),
  );
}

export interface PlayerRecap {
  playerId: string;
  /** Game-clock seconds spent as the active player. */
  timeSec: number;
  turns: number;
  /** Life gained over the game. */
  healed: number;
  /** Life lost, by whose turn it happened on ("?" = before this was tracked). */
  received: Record<string, number>;
  /** Life lost on other players' turns. */
  offTurn: number;
}

export function computeRecap(game: GameState): PlayerRecap[] {
  const out = new Map<string, PlayerRecap>(
    game.players.map((p) => [
      p.id,
      { playerId: p.id, timeSec: 0, turns: 0, healed: 0, received: {}, offTurn: 0 },
    ]),
  );
  game.turns.forEach((m, i) => {
    const r = out.get(m.playerId);
    if (!r) return;
    const end = game.turns[i + 1]?.at ?? game.gameElapsedSec;
    r.timeSec += Math.max(0, end - m.at);
    r.turns += 1;
  });
  for (const e of game.log as LogEntry[]) {
    if (e.kind !== "life") continue;
    const r = out.get(e.playerId);
    if (!r) continue;
    if (e.delta > 0) {
      r.healed += e.delta;
      continue;
    }
    const by = e.by ?? "?";
    r.received[by] = (r.received[by] ?? 0) - e.delta;
    if (by !== "?" && by !== e.playerId) r.offTurn -= e.delta;
  }
  return game.players.map((p) => out.get(p.id)!);
}
