import { useEffect, useRef, useState } from "react";
import { useStore } from "../state/store";
import { clockwiseSeatOrder, sortBySeatOrder } from "../layout/order";
import { playerColour } from "../layout/looks";
import { textOn } from "../layout/colors";

/** Steps before the spin can stop (about 2.5 s at the easing below). */
const MIN_STEPS = 17;

/** Uniform integer in [0, n) from the OS RNG, with rejection so no seat is favoured. */
export function randomIndex(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % n;
}

export function RandomFirstOverlay({ onClose }: { onClose: () => void }) {
  // Select the stable players array, then filter in-render (a filtered selector
  // returns a new array each call and would loop).
  const allPlayers = useStore((s) => s.game.players);
  const layout = useStore((s) => s.game.layout);
  const setFirstPlayer = useStore((s) => s.setFirstPlayer);
  // Seats shown the way turns run, so the spin reads round the table.
  const players = sortBySeatOrder(
    allPlayers.filter((p) => !p.eliminated),
    clockwiseSeatOrder(layout),
  );

  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (players.length === 0) {
      onClose();
      return;
    }
    if (players.length === 1) {
      // No spin needed for a single eligible seat.
      setHighlightId(players[0].id);
      setChosenId(players[0].id);
      return;
    }
    // Random start AND a random number of steps. With a fixed step count the
    // winner was always the same offset from the first lit seat (with 2 or 4
    // players, the seat it started on) -- still fair, but it looked rigged.
    // Now start and length are independent, so the first lit seat says nothing.
    let i = randomIndex(players.length);
    let left = MIN_STEPS + randomIndex(players.length);
    let delay = 55;
    const step = () => {
      const cur = players[i % players.length];
      setHighlightId(cur.id);
      i++;
      left--;
      delay += 14;
      if (left > 0) {
        timer.current = window.setTimeout(step, delay);
      } else {
        setChosenId(cur.id);
      }
    };
    timer.current = window.setTimeout(step, delay);
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chosen = players.find((p) => p.id === chosenId);

  return (
    <div className="overlay" onClick={chosenId ? onClose : undefined}>
      <div className="panel panel--center" onClick={(e) => e.stopPropagation()}>
        <div className="panel__head panel__head--dark">
          <span>Who goes first?</span>
          <button className="panel__x" onClick={onClose} aria-label="close">
            ✕
          </button>
        </div>
        <div className="panel__body">
          <div className="rand__grid">
            {players.map((p) => (
              <div
                key={p.id}
                data-player-id={p.id}
                className={`rand__seat${
                  highlightId === p.id ? " rand__seat--on" : ""
                }${chosenId === p.id ? " rand__seat--won" : ""}`}
                style={{
                  background: playerColour(p),
                  color: textOn(playerColour(p)),
                }}
              >
                {p.name}
              </div>
            ))}
          </div>
          <div className="rand__result" aria-live="polite">
            {chosen ? `🏁 ${chosen.name} goes first` : "Rolling…"}
          </div>
          {chosen && (
            <button
              className="bigbtn"
              onClick={() => {
                setFirstPlayer(chosen.id);
                onClose();
              }}
            >
              Start
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
