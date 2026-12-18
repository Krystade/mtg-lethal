import { isPlayerDead } from "./lethal";
import type { Player, TurnState } from "../state/types";

/**
 * Returns the id of the next player after `currentId`, walking `order` —
 * the clockwise seating order derived from the layout — and skipping players
 * who are out. Wraps around. If nobody else is left, returns the current
 * player.
 *
 * "Out" means the flag OR dead by rule. Nobody has to press "Mark eliminated"
 * for a player to be out: the tile shows a skull as soon as life hits 0,
 * poison reaches 10, or one commander has dealt 21. Checking only the flag
 * meant that in a game that ends the normal way -- by damage, with nobody
 * tidying up afterwards -- the active-turn ring and a fresh countdown kept
 * being handed to corpses, which is exactly when turn tracking matters most.
 *
 * `order` is the source of truth for who sits where; the players array is only
 * consulted for liveness. If the order does not describe the current seat (a
 * partial or corrupt layout), falls back to array order so a turn can always
 * be passed.
 */
export function nextActivePlayerId(
  players: Player[],
  currentId: string,
  order: string[],
): string {
  if (players.length === 0) return currentId;

  // Dedupe: a corrupt layout that places one seat twice would otherwise pin
  // the turn on that seat forever.
  const seated = [...new Set(order)].filter((id) =>
    players.some((p) => p.id === id),
  );
  // A player the layout never placed still has to get turns; append them
  // rather than dropping them out of the rotation entirely.
  const unplaced = players
    .map((p) => p.id)
    .filter((id) => !seated.includes(id));
  const ring = [...seated, ...unplaced];

  const idx = ring.indexOf(currentId);
  const start = idx === -1 ? 0 : idx;
  for (let step = 1; step <= ring.length; step++) {
    const candidate = players.find(
      (p) => p.id === ring[(start + step) % ring.length],
    );
    if (candidate && !candidate.eliminated && !isPlayerDead(candidate))
      return candidate.id;
  }
  return currentId;
}

/**
 * Advance to the next player's turn: pick the next seat clockwise, bump the
 * turn counter, and reset their countdown to the full budget. The countdown
 * only starts if the turn timer is enabled, matching setActivePlayer and
 * resetTurnTimer.
 */
export function advanceTurn(
  turn: TurnState,
  players: Player[],
  budgetSec: number,
  order: string[],
  timerEnabled: boolean,
): TurnState {
  const activePlayerId = nextActivePlayerId(players, turn.activePlayerId, order);
  return {
    activePlayerId,
    turnNumber: turn.turnNumber + 1,
    budgetSec,
    remainingSec: budgetSec,
    running: timerEnabled,
    expired: false,
  };
}

/**
 * Apply one tick of elapsed seconds to the active countdown. Past 0 it keeps
 * counting into overtime (negative) and flags expiry (no auto-advance).
 * Returns an unchanged turn if not running.
 */
export function tickTurn(turn: TurnState, deltaSec: number): TurnState {
  if (!turn.running) return turn;
  const remainingSec = turn.remainingSec - deltaSec;
  const expired = remainingSec <= 0;
  return {
    ...turn,
    remainingSec,
    expired: expired || turn.expired,
  };
}

/** Seconds-left marks that get a warning tick, loudest last. */
export const WARN_AT = [30, 10] as const;

/**
 * The warning mark the clock just ran down past, if any. Only a downward
 * crossing counts, so passing the turn (which refills the clock) or resuming
 * an already-low clock never ticks.
 */
export function warningCrossed(prevSec: number, nextSec: number): number | null {
  let hit: number | null = null;
  for (const mark of WARN_AT) {
    if (prevSec > mark && nextSec <= mark && nextSec > 0) hit = mark;
  }
  return hit;
}

/** "warn" from 0:30, "urgent" from 0:10, for the pill's colour. */
export function warnLevel(remainingSec: number): "warn" | "urgent" | null {
  if (remainingSec <= 0) return null;
  if (remainingSec <= WARN_AT[1]) return "urgent";
  if (remainingSec <= WARN_AT[0]) return "warn";
  return null;
}
