import { useMemo } from "react";
import { useStore } from "../state/store";
import { computeRecap } from "../game/recap";
import { playerColour } from "../layout/looks";
import { formatClock } from "../util/format";
import { useRecapUi } from "./recapUi";

/**
 * One player's game recap, drawn inside their tile so it faces them.
 * Tap anywhere on it to put the board back.
 */
export function RecapCard({ playerId }: { playerId: string }) {
  const game = useStore((s) => s.game);
  const hide = useRecapUi((s) => s.hide);
  const recap = useMemo(() => computeRecap(game), [game]);
  const me = recap.find((r) => r.playerId === playerId);
  if (!me) return null;
  const others = game.players.filter((p) => p.id !== playerId);
  const avg = me.turns > 0 ? Math.round(me.timeSec / me.turns) : 0;
  const self = me.received[playerId] ?? 0;
  const unknown = me.received["?"] ?? 0;
  const name = game.players.find((p) => p.id === playerId)?.name ?? "";
  return (
    <button
      className="recap"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={hide}
      aria-label={`${name} recap; tap to close`}
    >
      <span className="recap__name">{name}</span>
      <span className="recap__row">
        <span className="recap__stat"><b>{formatClock(me.timeSec)}</b>time</span>
        <span className="recap__stat"><b>{me.turns}</b>turns</span>
        <span className="recap__stat"><b>{formatClock(avg)}</b>avg turn</span>
        <span className="recap__stat recap__stat--heal"><b>+{me.healed}</b>healed</span>
      </span>
      <span className="recap__label">Damage taken on each turn</span>
      <span className="recap__hits">
        {others.map((o) => (
          <span key={o.id} className="recap__hit">
            <i style={{ background: playerColour(o) }} />
            <span className="recap__who">{o.name}</span>
            <b>{me.received[o.id] ?? 0}</b>
          </span>
        ))}
        {self > 0 && (
          <span className="recap__hit">
            <i className="recap__self" />
            <span className="recap__who">own turn</span>
            <b>{self}</b>
          </span>
        )}
        {unknown > 0 && (
          <span className="recap__hit">
            <i className="recap__self" />
            <span className="recap__who">earlier</span>
            <b>{unknown}</b>
          </span>
        )}
      </span>
    </button>
  );
}
