import { useStore } from "../state/store";
import { playerColour } from "../layout/looks";
import { useHistoryUi } from "./historyUi";
import type { LogEntry } from "../state/types";

/**
 * One player's own history, drawn inside their tile so it faces them while
 * everyone else keeps playing. Newest first; undo removes the entry.
 */
export function HistoryCard({ playerId }: { playerId: string }) {
  const log = useStore((s) => s.game.log);
  const players = useStore((s) => s.game.players);
  const undo = useStore((s) => s.undoLogEntry);
  const close = useHistoryUi((s) => s.close);
  const me = players.find((p) => p.id === playerId);
  if (!me) return null;
  const rows = log.filter((e) => e.playerId === playerId && e.kind !== "sticker").slice().reverse();
  const who = (id?: string) => players.find((p) => p.id === id);

  const what = (e: LogEntry) => {
    if (e.kind === "cmdr") return `⚔ ${who(e.from)?.name ?? "?"} → ${e.value}`;
    if (e.kind === "poison") return `poison → ${e.value}`;
    return `→ ${e.value}`;
  };
  const when = (e: LogEntry) => {
    const by = who(e.by);
    const whose = !by ? "" : by.id === playerId ? " · own turn" : ` · ${by.name}'s turn`;
    return `T${e.turn}${whose}`;
  };
  // Damage is bad news (red), except commander/poison where a rise is bad too.
  const bad = (e: LogEntry) => (e.kind === "life" ? e.delta < 0 : e.delta > 0);

  return (
    <div className="hist" onPointerDown={(e) => e.stopPropagation()}>
      <div className="hist__head">
        <span className="hist__title">History</span>
        <button className="hist__done" onClick={() => close(playerId)}>
          Done
        </button>
      </div>
      {rows.length === 0 ? (
        <div className="hist__empty">No changes yet</div>
      ) : (
        <div className="hist__list">
          {rows.map((e) => {
            const by = who(e.by);
            return (
              <div className="hist__row" key={e.n}>
                <i className="hist__bar" style={{ background: by ? playerColour(by) : "#555" }} />
                <b className={`hist__d ${bad(e) ? "is-bad" : "is-good"}`}>
                  {e.delta > 0 ? `+${e.delta}` : e.delta}
                </b>
                <span className="hist__what">
                  {what(e)}
                  <small>{when(e)}</small>
                </span>
                <button
                  className="hist__undo"
                  onClick={() => undo(e.n)}
                  aria-label={`undo ${e.delta > 0 ? "+" : ""}${e.delta} ${e.kind}`}
                >
                  ↺
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
