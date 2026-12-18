export type Rotation = 0 | 90 | 180 | 270;

/** Standard counter keys shown on every player (besides custom). */
export type CounterKey =
  | "tax"
  | "poison"
  | "energy"
  | "experience"
  | "storm"
  | "charge";

export interface CustomCounter {
  id: string;
  name: string;
  value: number;
}

export interface CounterSet {
  tax: number;
  poison: number;
  energy: number;
  experience: number;
  storm: number;
  charge: number;
  custom: CustomCounter[];
}

/** Position of a draggable element within a tile, as % of the tile's own
 *  (pre-rotation) content box. */
export interface TilePos {
  x: number;
  y: number;
  /** This player's own size for the turn timer, times the global setting. */
  scale?: number;
  /** Turn of the timer in the tile's own frame, degrees. Drag placement only. */
  angle?: number;
}

export interface Player {
  id: string;
  name: string;
  color: string;
  life: number;
  counters: CounterSet;
  /** Commander combat damage taken, keyed by the id of the opponent dealing it. */
  commanderDamage: Record<string, number>;
  eliminated: boolean;
  /** Custom turn-timer position for this seat; remembered across turns. */
  timerPos?: TilePos;
  /** Chosen tile look; falls back to the flat seat colour when absent. */
  look?: string;
  /**
   * Counters shown on the tile even at 0, because someone has used them:
   * a CounterKey, "custom:<id>" or "cmdr:<opponent id>". Anything above 0
   * shows regardless.
   */
  pinned?: string[];
}

/** A saved player, reusable across games. Stored on this device only. */
export interface PlayerProfile {
  id: string;
  name: string;
  look: string;
}

export interface Placement {
  playerId: string;
  /** 1-based CSS grid line for the start row/column. */
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  rotation: Rotation;
}

/**
 * A freeform seat's polygon, drawn instead of its grid placement. `poly` is
 * the raw (gap-free) convex cell in unit-square board coordinates; the 8px
 * gaps are cut when the board's size is known.
 */
export interface LayoutCell {
  playerId: string;
  poly: [number, number][];
  rotation: Rotation;
}

/** A freeform seat marker, unit-square board coordinates. Its centre is the
 * cell's site and its area the cell's weight; `rot` null = face the nearest edge. */
export interface FreeSeat {
  playerId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: Rotation | null;
}

export interface LayoutConfig {
  id: string;
  name: string;
  playerCount: number;
  rows: number;
  cols: number;
  /**
   * Always present, also on a freeform layout (where they approximate each
   * cell's face rectangle on a fine grid), so everything keyed on seats --
   * validation, stickers, the custom editor -- keeps working.
   */
  placements: Placement[];
  builtIn: boolean;
  /** Freeform: when present the board draws these polygons, not the grid. */
  cells?: LayoutCell[];
  /** Freeform: the seats the cells were made from, to edit them again. */
  seats?: FreeSeat[];
}

/** A saved freeform arrangement: seats only, cells are recomputed. */
export interface FreeTemplate {
  id: string;
  name: string;
  /** Unit-square seat markers, in seat order; their count is the pod size. */
  seats: Omit<FreeSeat, "playerId">[];
}

export type TurnTimerPlacement = "drag" | "corner";

export interface Settings {
  /** Default per-turn countdown budget, in seconds. */
  defaultTurnBudgetSec: number;
  /**
   * Size of the turn timer pill, relative to the tile it sits in (1 = default,
   * about a third of the most the tile can hold; ~3 fills it).
   */
  turnTimerScale: number;
  /** "drag": wherever each player last dragged it. "corner": the corner of
   * the active tile where the most tiles meet -- the middle of the table. */
  turnTimerPlacement: TurnTimerPlacement;
  soundOn: boolean;
  /** Loudness of the 0:00 chime, 0..1. */
  alertVolume: number;
  /** Soft tick and ring colour change at 0:30 and 0:10. */
  turnWarnOn: boolean;
  vibrateOn: boolean;
  keepAwake: boolean;
  turnTimerEnabled: boolean;
  /** Flashes and kicks on damage, healing and death. */
  effectsOn: boolean;
  /** Motion on animated tile looks. Off freezes them without unmounting. */
  animateLooks: boolean;
  /** Multiplier on look animation speed; 1 is the authored pace. */
  lookSpeed: number;
  /** Multiplier on how much of the tile the damage/heal wash covers. */
  effectStrength: number;
}

export interface TurnState {
  activePlayerId: string;
  turnNumber: number;
  budgetSec: number;
  remainingSec: number;
  running: boolean;
  expired: boolean;
}

export interface GameState {
  players: Player[];
  startingLife: number;
  layout: LayoutConfig;
  turn: TurnState;
  gameElapsedSec: number;
  gameTimerRunning: boolean;
  /** Shared markers (monarch, initiative...) and who holds them. */
  stickers: StickerHold[];
  /** What happened this game, oldest first. */
  log: LogEntry[];
  /** Who became the active player when (game clock); the recap's turn history. */
  turns: TurnMark[];
}

export interface TurnMark {
  playerId: string;
  /** Game clock when their turn began, seconds. */
  at: number;
}

export type StickerId = "monarch" | "initiative" | "blessing" | "ring";

export interface StickerHold {
  id: StickerId;
  /** The seat whose tile it sits over; it faces that seat. */
  holder: string;
  /** Centre, as a fraction of the board (0..1 each way). */
  x: number;
  y: number;
  /** Pinch size; 1 is the default. */
  scale: number;
}

export type LogKind = "life" | "cmdr" | "poison" | "sticker";

export interface LogEntry {
  /** Unique within a game; React key and undo target. */
  n: number;
  kind: LogKind;
  playerId: string;
  /** Change in life / commander damage / poison. 0 for stickers. */
  delta: number;
  /** The value after the change (life, damage from `from`, poison). */
  value: number;
  /** Commander damage source, or the sticker's previous holder. */
  from?: string;
  sticker?: StickerId;
  /** Whose turn it was (the active player); missing on entries from older builds. */
  by?: string;
  turn: number;
  /** Game clock at the time, seconds. */
  at: number;
  /** Wall clock of the last edit, ms; rapid taps merge into one entry. */
  ts: number;
}

/** Lethal thresholds per current Commander rules. */
export const POISON_LETHAL = 10;
export const COMMANDER_DAMAGE_LETHAL = 21;
export const COMMANDER_TAX_STEP = 2;

/** A named snapshot of how a game is set up, reloadable later. */
export interface GameSetup {
  id: string;
  name: string;
  playerCount: number;
  startingLife: number;
  layout: LayoutConfig;
  turnTimerEnabled: boolean;
  defaultTurnBudgetSec: number;
  /** Who sat where, by seat. Absent on setups saved before groups existed. */
  players?: { name: string; look?: string }[];
}


/** Shipped defaults. Lives here so persisted-state repair can reach it
 * without importing the store, which imports the repair. */
export const DEFAULT_SETTINGS: Settings = {
  defaultTurnBudgetSec: 300,
  turnTimerScale: 1,
  turnTimerPlacement: "drag",
  soundOn: true,
  alertVolume: 0.5,
  turnWarnOn: true,
  vibrateOn: true,
  keepAwake: true,
  turnTimerEnabled: true,
  effectsOn: true,
  animateLooks: true,
  lookSpeed: 1,
  effectStrength: 1,
};

/** Best score per pass-the-time game, keyed by game id. Device-local. */
export type ArcadeBests = Record<string, number>;
