import { useRecapUi } from "./recapUi";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useStore } from "../state/store";
import { formatClock, formatGameClock } from "../util/format";
import { STICKERS } from "../game/stickers";
import { boardHub, gapShift } from "../layout/junction";
import { useLayoutEdit } from "./layoutEdit";
import { freeStickerSpot } from "./stickerSpot";
import { Icon, type IconName } from "./menuIcons";
import { placeMenu, type MenuPlacement, type Rect } from "./menuPlacement";

interface Props {
  onNewGame: () => void;
  onSettings: () => void;
  onDice: () => void;
  onArcade: () => void;
  onRandomFirst: () => void;
  onLog: () => void;
}

/** Center hexagon button + total game timer, and the pop-up action sheet. */
export function CenterMenu({
  onNewGame,
  onSettings,
  onDice,
  onArcade,
  onRandomFirst,
  onLog,
}: Props) {
  const [open, setOpen] = useState(false);
  // The sheet shows either the main actions or the sticker list.
  const [stickerView, setStickerView] = useState(false);
  const stickers = useStore((s) => s.game.stickers);
  const players = useStore((s) => s.game.players);
  const activeId = useStore((s) => s.game.turn.activePlayerId);
  const turnNumber = useStore((s) => s.game.turn.turnNumber);
  const remaining = useStore((s) => s.game.turn.remainingSec);
  const timerOn = useStore((s) => s.settings.turnTimerEnabled);
  const giveSticker = useStore((s) => s.giveSticker);
  const [confirmReset, setConfirmReset] = useState(false);
  const elapsed = useStore((s) => s.game.gameElapsedSec);
  const gameRunning = useStore((s) => s.game.gameTimerRunning);
  const turnRunning = useStore((s) => s.game.turn.running);
  const passTurn = useStore((s) => s.passTurn);
  const showRecap = useRecapUi((s) => s.show);
  const resetLife = useStore((s) => s.resetLife);
  const toggleGameTimer = useStore((s) => s.toggleGameTimer);
  const toggleTurnRunning = useStore((s) => s.toggleTurnRunning);
  const resetTurnTimer = useStore((s) => s.resetTurnTimer);
  const layout = useStore((s) => s.game.layout);
  const hub = useMemo(() => boardHub(layout), [layout]);
  const startEdit = useLayoutEdit((s) => s.start);
  const hubStyle = {
    "--hub-x": String(hub.x),
    "--hub-y": String(hub.y),
    // A freeform hub is a cell corner already centred in its gaps.
    "--hub-gx": layout.cells ? "0" : String(gapShift(hub.x)),
    "--hub-gy": layout.cells ? "0" : String(gapShift(hub.y)),
  } as CSSProperties;

  const hexRef = useRef<HTMLButtonElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const [hexRect, setHexRect] = useState<Rect | null>(null);
  const [place, setPlace] = useState<MenuPlacement | null>(null);

  const close = () => {
    setOpen(false);
    setConfirmReset(false);
    setStickerView(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Measure before paint so the sheet never flashes over the hexagon.
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const hex = hexRef.current?.getBoundingClientRect();
      const back = backdropRef.current;
      if (!hex || !back) return;
      const cs = getComputedStyle(back);
      const px = (v: string) => parseFloat(v) || 0;
      const r = { left: hex.left, top: hex.top, width: hex.width, height: hex.height };
      setHexRect(r);
      setPlace(
        placeMenu(
          window.innerWidth,
          window.innerHeight,
          { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) },
          r,
        ),
      );
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open]);

  const act = (fn: () => void) => () => {
    fn();
    close();
  };

  const active = players.find((p) => p.id === activeId);
  const mode = place?.mode ?? "free";
  const sheetStyle: CSSProperties | undefined = place
    ? { position: "fixed", left: place.left, top: place.top, width: place.width, height: place.height }
    : undefined;

  const tile = (icon: IconName, label: string, onClick: () => void, extra = "", aria?: string) => (
    <button className={`cmenu__tile${extra}`} onClick={onClick} aria-label={aria}>
      <Icon name={icon} size={24} />
      <span>{label}</span>
    </button>
  );

  return (
    <>
      <div className="center" style={hubStyle}>
        <button
          ref={hexRef}
          className="center__hex"
          onClick={() => setOpen(true)}
          aria-label="menu"
        >
          <span className="center__hex-lines" />
        </button>
        <div className="center__clock">{formatGameClock(elapsed)}</div>
      </div>

      {open && (
        <div className="sheet-backdrop" ref={backdropRef} onClick={close}>
          <div
            className={`sheet cmenu cmenu--${mode}`}
            style={sheetStyle}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            {mode !== "side" && <div className="sheet__grip" />}
            {stickerView ? (
              <>
                <div className="cmenu__head">
                  <span className="cmenu__turn">
                    <b>Stickers</b>
                  </span>
                  <button className="cmenu__back" onClick={() => setStickerView(false)}>
                    <Icon name="back" size={18} />
                    Back
                  </button>
                </div>
                <div className="cmenu__scroll">
                  <p className="sheet__note">
                    Added to whoever's turn it is. Drag a sticker anywhere on
                    the board -- whoever's tile it sits on holds it. Pinch with
                    two fingers to resize.
                  </p>
                  <div className="sheet__group">
                    {STICKERS.map((st) => {
                      const held = stickers.find((h) => h.id === st.id);
                      const who = players.find((p) => p.id === held?.holder);
                      return (
                        <button
                          key={st.id}
                          className="sheet__row"
                          onClick={act(() =>
                            giveSticker(
                              st.id,
                              held ? null : activeId,
                              // A freeform seat: a spot inside its actual cell.
                              held || !activeId ? null : freeStickerSpot(useStore.getState().game.layout, activeId),
                            ),
                          )}
                        >
                          {st.icon}{" "}
                          {held
                            ? `Remove ${st.name}${who ? ` (${who.name})` : ""}`
                            : `Add ${st.name}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="cmenu__head">
                  <span className="cmenu__turn">
                    <b>Turn {turnNumber}</b>{" "}
                    <span className="cmenu__sub">
                      {[active?.name, timerOn ? formatClock(remaining) : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="cmenu__game">
                    <span className="cmenu__sub">Game</span> {formatGameClock(elapsed)}
                  </span>
                </div>
                <div className="cmenu__passrow">
                  <button className="cmenu__pass" onClick={act(passTurn)}>
                    <Icon name="pass" size={22} />
                    Pass turn
                  </button>
                  <button className="cmenu__recap" onClick={act(showRecap)} aria-label="Game recap">
                    <Icon name="recap" size={20} />
                    Recap
                  </button>
                </div>
                <div className="cmenu__grid">
                  {tile(turnRunning ? "pause" : "play", turnRunning ? "Pause turn" : "Resume turn", () =>
                    toggleTurnRunning(),
                  )}
                  {tile("reset", "Reset turn", act(resetTurnTimer))}
                  {tile(gameRunning ? "clock" : "play", gameRunning ? "Pause clock" : "Resume clock", () =>
                    toggleGameTimer(),
                  )}
                  {tile("crown", "Stickers", () => setStickerView(true))}
                  {tile("shuffle", "First player", act(onRandomFirst), "", "Random first player")}
                  {tile("dice", "Dice", act(onDice))}
                  {tile("game", "Pass the time", act(onArcade))}
                  {tile("log", "Game log", act(onLog))}
                  {tile("layout", "Layout", act(startEdit))}
                  {tile("settings", "Settings", act(onSettings))}
                  {tile(
                    "heart",
                    confirmReset ? "Tap again" : "Reset life",
                    () => {
                      if (confirmReset) {
                        resetLife();
                        close();
                      } else {
                        setConfirmReset(true);
                        window.setTimeout(() => setConfirmReset(false), 3000);
                      }
                    },
                    confirmReset ? " cmenu__tile--danger cmenu__tile--confirm" : " cmenu__tile--danger",
                    confirmReset ? "Tap again to reset life" : "Reset life",
                  )}
                  {tile("newgame", "New game", act(onNewGame))}
                </div>
              </>
            )}
          </div>
          {hexRect && hexRect.width > 0 && (
            <button
              className="cmenu__hexclose"
              style={{ left: hexRect.left, top: hexRect.top, width: hexRect.width, height: hexRect.height }}
              onClick={(e) => {
                e.stopPropagation();
                close();
              }}
              aria-label="close menu"
            >
              <Icon name="x" size={22} />
            </button>
          )}
        </div>
      )}
    </>
  );
}
