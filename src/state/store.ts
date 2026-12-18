import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  DEFAULT_SETTINGS,
  COMMANDER_TAX_STEP,
  type ArcadeBests,
  type CounterKey,
  type CounterSet,
  type FreeSeat,
  type FreeTemplate,
  type GameState,
  type GameSetup,
  type LayoutConfig,
  type Player,
  type PlayerProfile,
  type Settings,
  type StickerId,
} from "./types";
import { cleanTimerPos, sanitizeBests, sanitizeCounters, sanitizeSettings } from "./sanitize";
import type { TilePos } from "./types";
import {
  applyLifeDelta,
  clampCounter,
  clampLife,
  clampStartingLife,
} from "../game/life";
import { advanceTurn, tickTurn } from "../game/turn";
import { colorForSeat, freeSeatColour, freeSeatColours } from "../layout/colors";
import { playerColour } from "../layout/looks";
import { clockwiseSeatOrder } from "../layout/order";
import { defaultLayoutFor } from "../layout/presets";
import { layoutCoversSeats } from "../layout/validate";
import { uid } from "../util/id";
import { isBetter } from "../game/arcade/bests";
import { appendLog, diffGame, sanitizeLog } from "../game/log";
import { sanitizeTurns, trackTurns } from "../game/recap";
import { giveSticker, localSpot, placeSticker, remapStickers, sanitizeStickers, tileSpot } from "../game/stickers";
import { gapFree } from "../layout/table";
import { sameGrid } from "../layout/arrange";
import { sanitizeFreeform, sanitizeTemplates, templateKey, toTemplateSeats, BUILTIN_TEMPLATES } from "../layout/freeform";
import type { Rotation } from "./types";
import { STORAGE_KEY, migrateStorageKey } from "./storageKey";

// localStorage can throw in private mode / at quota. Degrade to a no-op so a
// failed write never breaks the in-memory game (which is the source of truth).
const safeStorage = {
  getItem: (name: string): string | null => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      localStorage.setItem(name, value);
    } catch {
      /* ignore quota / private-mode errors */
    }
  },
  removeItem: (name: string): void => {
    try {
      localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};


function emptyCounters(): CounterSet {
  return {
    tax: 0,
    poison: 0,
    energy: 0,
    experience: 0,
    storm: 0,
    charge: 0,
    custom: [],
  };
}

function createPlayer(seat: number, startingLife: number): Player {
  return {
    id: `p${seat}`,
    name: `P${seat + 1}`,
    color: colorForSeat(seat),
    life: startingLife,
    counters: emptyCounters(),
    commanderDamage: {},
    eliminated: false,
  };
}

/** Mark a counter as in use, so the tile keeps showing it at 0. */
function pin(p: Player, key: string): Player {
  const pinned = p.pinned ?? [];
  return pinned.includes(key) ? p : { ...p, pinned: [...pinned, key] };
}

function createPlayers(count: number, startingLife: number): Player[] {
  return Array.from({ length: count }, (_, i) => createPlayer(i, startingLife));
}

function reconcilePlayers(
  existing: Player[],
  count: number,
  startingLife: number,
): Player[] {
  const validIds = new Set(
    Array.from({ length: count }, (_, i) => `p${i}`),
  );
  // New seats take the first presets no remaining player shows (playerColour,
  // not seat defaults, so nobody copies a recoloured player), and differ from
  // each other. The Customize painter previews the same colours.
  const keptCount = Math.min(existing.length, count);
  const fresh = freeSeatColours(
    existing.slice(0, keptCount).map(playerColour),
    keptCount,
    count - keptCount,
  );
  const next: Player[] = [];
  for (let i = 0; i < count; i++) {
    const p = existing[i] ?? { ...createPlayer(i, startingLife), color: fresh[i - keptCount] };
    // Drop commander damage from opponents who no longer exist, else their
    // stale (possibly lethal) value would haunt the player unclearable.
    const commanderDamage: Record<string, number> = {};
    for (const [k, v] of Object.entries(p.commanderDamage)) {
      if (validIds.has(k) && k !== p.id) commanderDamage[k] = v;
    }
    next.push({ ...p, commanderDamage });
  }
  return next;
}

function newGameState(
  playerCount: number,
  startingLife: number,
  settings: Settings,
  layout?: LayoutConfig,
): GameState {
  const count = Math.max(1, Math.min(6, Math.round(playerCount) || 4));
  const life = clampStartingLife(startingLife);
  const players = createPlayers(count, life);
  const budget = settings.defaultTurnBudgetSec;
  return {
    players,
    startingLife: life,
    layout: layout ?? defaultLayoutFor(count),
    turn: {
      activePlayerId: players[0].id,
      turnNumber: 1,
      budgetSec: budget,
      remainingSec: budget,
      running: settings.turnTimerEnabled,
      expired: false,
    },
    gameElapsedSec: 0,
    gameTimerRunning: true,
    stickers: [],
    log: [],
    turns: [{ playerId: players[0].id, at: 0 }],
  };
}

/**
 * Every game change passes through here, so the log sees all of them without
 * each action having to remember to write one. An action that sets its own
 * `log` (a new game, a reset) is starting over and is not diffed. Stickers
 * held by a seat that no longer exists are dropped.
 */
function finishGame(prev: GameState, next: GameState): GameState {
  const seats = new Set(next.players.map((p) => p.id));
  const stickers = next.stickers.every((st) => seats.has(st.holder))
    ? next.stickers
    : next.stickers.filter((st) => seats.has(st.holder));
  const withStickers = stickers === next.stickers ? next : { ...next, stickers };
  const turns = trackTurns(prev, withStickers);
  const settled = turns === withStickers.turns ? withStickers : { ...withStickers, turns };
  if (settled.log !== prev.log) return settled;
  const changes = diffGame(prev, settled);
  if (changes.length === 0) return settled;
  return {
    ...settled,
    log: appendLog(prev.log, changes, {
      turn: settled.turn.turnNumber,
      at: settled.gameElapsedSec,
      now: Date.now(),
      by: prev.turn.activePlayerId,
    }),
  };
}

export interface StoreState {
  game: GameState;
  settings: Settings;
  customLayouts: LayoutConfig[];
  /** Saved freeform arrangements (the built-ins X and Grid live in code). */
  freeTemplates: FreeTemplate[];

  // lifecycle
  profiles: PlayerProfile[];
  setups: GameSetup[];
  /** Pass-the-time game records; survives new games, cleared only with storage. */
  arcadeBests: ArcadeBests;

  newGame: (opts: {
    playerCount: number;
    startingLife: number;
    layout?: LayoutConfig;
    /** Seat these saved players; their count wins over playerCount. */
    profileIds?: string[];
  }) => void;

  // saved players & setups
  addProfile: (name: string, look: string) => void;
  updateProfile: (id: string, patch: Partial<Omit<PlayerProfile, "id">>) => void;
  deleteProfile: (id: string) => void;
  saveSetup: (name: string) => void;
  applySetup: (id: string) => void;
  deleteSetup: (id: string) => void;
  resetLife: () => void;

  // life & counters
  adjustLife: (playerId: string, delta: number) => void;
  /** Reverse one log entry and remove it, so it can never be undone twice. */
  undoLogEntry: (n: number) => void;
  setLife: (playerId: string, value: number) => void;
  adjustCounter: (playerId: string, key: CounterKey, delta: number) => void;
  bumpTax: (playerId: string, direction: 1 | -1) => void;
  addCustomCounter: (playerId: string, name: string) => void;
  adjustCustomCounter: (
    playerId: string,
    counterId: string,
    delta: number,
  ) => void;
  removeCustomCounter: (playerId: string, counterId: string) => void;
  adjustCommanderDamage: (
    playerId: string,
    fromId: string,
    delta: number,
  ) => void;
  toggleEliminated: (playerId: string) => void;
  setTimerPos: (playerId: string, pos: TilePos) => void;
  setPlayerName: (playerId: string, name: string) => void;
  setPlayerLook: (playerId: string, look: string) => void;
  setFirstPlayer: (playerId: string) => void;
  /** Hand a sticker to a seat, or take it off the table with null. `at`: a measured start spot, board fractions. */
  giveSticker: (id: StickerId, holder: string | null, at?: { x: number; y: number } | null) => void;
  /** Stop showing a counter on the tile (it shows again once used). */
  unpinCounter: (playerId: string, key: string) => void;
  /** Move / resize a sticker on the board (fractions of the board). */
  placeSticker: (id: StickerId, pos: { x: number; y: number; scale: number }) => void;

  // turns & timers
  passTurn: () => void;
  setActivePlayer: (playerId: string) => void;
  toggleTurnRunning: () => void;
  resetTurnTimer: () => void;
  toggleGameTimer: () => void;
  tick: (deltaSec: number) => void;

  // layout
  applyLayout: (layout: LayoutConfig) => void;
  /**
   * Save a grid from the Layout screen to "your layouts"; returns the name it
   * was saved under, or the name of the identical one already there.
   */
  saveCustomLayout: (layout: LayoutConfig) => { name: string; fresh: boolean };
  /** Move seats on the board mid-game: players, counters and turn stay. */
  rearrangeSeats: (layout: LayoutConfig) => void;
  /** Turn one seat to face another edge of the table. */
  setSeatRotation: (playerId: string, rotation: Rotation) => void;
  /** Put the layout and stickers back exactly as they were. */
  restoreSeats: (layout: LayoutConfig, stickers: GameState["stickers"]) => void;
  deleteCustomLayout: (id: string) => void;
  /**
   * Confirm a freeform edit. `keep[i]` is the existing player who takes seat
   * i, or null for a new player; anyone left out is removed. Players keep
   * their life, counters and colour; ids are renumbered to the seats.
   */
  applyFreeform: (layout: LayoutConfig, keep: (string | null)[]) => void;
  /** Save seats as a template; returns the name it was saved under, or the
   * name of the identical template already there. */
  saveFreeTemplate: (seats: FreeSeat[]) => { name: string; fresh: boolean };
  deleteFreeTemplate: (id: string) => void;

  // settings
  updateSettings: (patch: Partial<Settings>) => void;

  // pass-the-time games
  recordArcadeScore: (gameId: string, value: number) => void;
}

function updatePlayer(
  players: Player[],
  playerId: string,
  fn: (p: Player) => Player,
): Player[] {
  return players.map((p) => (p.id === playerId ? fn(p) : p));
}

// Before create(): persist reads storage synchronously as the store is built.
migrateStorageKey();

export const useStore = create<StoreState>()(
  persist(
    (rawSet, get) => {
      type Next = Partial<StoreState> | ((s: StoreState) => Partial<StoreState>);
      const set = (next: Next) =>
        rawSet((s) => {
          const out = typeof next === "function" ? next(s) : next;
          return out.game && out.game !== s.game
            ? { ...out, game: finishGame(s.game, out.game) }
            : out;
        });
      return {
      game: newGameState(4, 40, DEFAULT_SETTINGS),
      settings: DEFAULT_SETTINGS,
      customLayouts: [],
      freeTemplates: [],
      profiles: [],
      setups: [],
      arcadeBests: {},

      newGame: ({ playerCount, startingLife, layout, profileIds }) =>
        set((s) => {
          // Seating saved players decides the pod size; ids that no longer
          // exist are simply skipped.
          const seated = (profileIds ?? [])
            .map((id) => s.profiles.find((p) => p.id === id))
            .filter((p): p is PlayerProfile => !!p);
          const count = seated.length > 0 ? seated.length : playerCount;
          // Keep the current (possibly custom) arrangement if the pod size is
          // unchanged, instead of always snapping back to the default preset.
          // As a fresh object: a new game never shares the last game's layout,
          // so nothing tied to it (a seat move's undo) carries across.
          const keep =
            layout ??
            (s.game.layout.playerCount === count ? { ...s.game.layout } : undefined);
          const game = newGameState(count, startingLife, s.settings, keep);
          if (seated.length > 0) {
            game.players = game.players.map((p, i) =>
              seated[i] ? { ...p, name: seated[i].name, look: seated[i].look } : p,
            );
          }
          return { game };
        }),

      addProfile: (name, look) =>
        set((s) => {
          const trimmed = name.trim().slice(0, 16);
          if (!trimmed) return {};
          return {
            profiles: [
              ...s.profiles,
              { id: `pr-${uid()}`, name: trimmed, look },
            ],
          };
        }),

      updateProfile: (id, patch) =>
        set((s) => ({
          profiles: s.profiles.map((p) =>
            p.id === id
              ? {
                  ...p,
                  ...patch,
                  name: (patch.name ?? p.name).trim().slice(0, 16) || p.name,
                }
              : p,
          ),
        })),

      deleteProfile: (id) =>
        set((s) => ({ profiles: s.profiles.filter((p) => p.id !== id) })),

      saveSetup: (name) =>
        set((s) => {
          const trimmed = name.trim().slice(0, 24);
          if (!trimmed) return {};
          return {
            setups: [
              ...s.setups,
              {
                id: `setup-${uid()}`,
                name: trimmed,
                playerCount: s.game.players.length,
                startingLife: s.game.startingLife,
                layout: {
                  ...s.game.layout,
                  placements: s.game.layout.placements.map((p) => ({ ...p })),
                },
                turnTimerEnabled: s.settings.turnTimerEnabled,
                defaultTurnBudgetSec: s.settings.defaultTurnBudgetSec,
                players: s.game.players.map((p) => ({
                  name: p.name,
                  ...(p.look ? { look: p.look } : {}),
                })),
              },
            ],
          };
        }),

      applySetup: (id) =>
        set((s) => {
          const setup = s.setups.find((x) => x.id === id);
          if (!setup) return {};
          const settings = {
            ...s.settings,
            turnTimerEnabled: setup.turnTimerEnabled,
            defaultTurnBudgetSec: setup.defaultTurnBudgetSec,
          };
          const game = newGameState(
            setup.playerCount,
            setup.startingLife,
            settings,
            setup.layout,
          );
          // A saved group: put everyone back in their seat, as they looked.
          const seated = Array.isArray(setup.players) ? setup.players : [];
          return {
            settings,
            game: {
              ...game,
              players: game.players.map((p, i) => {
                const who = seated[i];
                if (!who || typeof who.name !== "string") return p;
                return {
                  ...p,
                  name: who.name.slice(0, 16) || p.name,
                  ...(typeof who.look === "string" ? { look: who.look } : {}),
                };
              }),
            },
          };
        }),

      deleteSetup: (id) =>
        set((s) => ({ setups: s.setups.filter((x) => x.id !== id) })),

      resetLife: () =>
        set((s) => {
          const players = s.game.players.map((p) => ({
            ...p,
            life: s.game.startingLife,
            counters: emptyCounters(),
            commanderDamage: {},
            eliminated: false,
            pinned: [],
          }));
          const budget = s.settings.defaultTurnBudgetSec;
          return {
            game: {
              ...s.game,
              players,
              turn: {
                activePlayerId: players[0].id,
                turnNumber: 1,
                budgetSec: budget,
                remainingSec: budget,
                running: s.settings.turnTimerEnabled,
                expired: false,
              },
              gameElapsedSec: 0,
              gameTimerRunning: true,
              stickers: [],
              log: [],
              turns: [{ playerId: players[0].id, at: 0 }],
            },
          };
        }),

      adjustLife: (playerId, delta) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...p,
              life: applyLifeDelta(p.life, delta),
            })),
          },
        })),

      undoLogEntry: (n) =>
        set((s) => {
          const e = s.game.log.find((x) => x.n === n);
          if (!e || e.kind === "sticker") return {};
          const players = updatePlayer(s.game.players, e.playerId, (p) => {
            if (e.kind === "life") return { ...p, life: applyLifeDelta(p.life, -e.delta) };
            if (e.kind === "poison")
              return { ...p, counters: { ...p.counters, poison: clampCounter(p.counters.poison - e.delta) } };
            if (e.kind === "cmdr" && e.from) {
              const v = clampCounter((p.commanderDamage[e.from] ?? 0) - e.delta);
              return { ...p, commanderDamage: { ...p.commanderDamage, [e.from]: v } };
            }
            return p;
          });
          // Setting log ourselves tells finishGame not to diff this as a new change.
          return { game: { ...s.game, players, log: s.game.log.filter((x) => x.n !== n) } };
        }),

      setLife: (playerId, value) => {
        if (!Number.isFinite(value)) return; // ignore NaN / bad input
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...p,
              life: clampLife(Math.round(value)),
            })),
          },
        }));
      },

      adjustCounter: (playerId, key, delta) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...pin(p, key),
              counters: {
                ...p.counters,
                [key]: clampCounter(p.counters[key] + delta),
              },
            })),
          },
        })),

      bumpTax: (playerId, direction) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...pin(p, "tax"),
              counters: {
                ...p.counters,
                tax: clampCounter(
                  p.counters.tax + direction * COMMANDER_TAX_STEP,
                ),
              },
            })),
          },
        })),

      addCustomCounter: (playerId, name) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => {
              // Adding one is using it: it goes on the tile straight away.
              const id = uid();
              return {
                ...pin(p, `custom:${id}`),
                counters: {
                  ...p.counters,
                  custom: [
                    ...p.counters.custom,
                    { id, name: name || "Counter", value: 0 },
                  ],
                },
              };
            }),
          },
        })),

      adjustCustomCounter: (playerId, counterId, delta) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...pin(p, `custom:${counterId}`),
              counters: {
                ...p.counters,
                custom: p.counters.custom.map((c) =>
                  c.id === counterId
                    ? { ...c, value: clampCounter(c.value + delta) }
                    : c,
                ),
              },
            })),
          },
        })),

      removeCustomCounter: (playerId, counterId) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...p,
              pinned: (p.pinned ?? []).filter((k) => k !== `custom:${counterId}`),
              counters: {
                ...p.counters,
                custom: p.counters.custom.filter((c) => c.id !== counterId),
              },
            })),
          },
        })),

      // Commander damage is a standalone counter; life is tracked separately.
      adjustCommanderDamage: (playerId, fromId, delta) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => {
              const current = p.commanderDamage[fromId] ?? 0;
              const nextVal = clampCounter(current + delta);
              return {
                ...pin(p, `cmdr:${fromId}`),
                commanderDamage: { ...p.commanderDamage, [fromId]: nextVal },
              };
            }),
          },
        })),

      toggleEliminated: (playerId) =>
        set((s) => {
          const players = updatePlayer(s.game.players, playerId, (p) => ({
            ...p,
            eliminated: !p.eliminated,
          }));
          const toggled = players.find((p) => p.id === playerId);
          // If we just eliminated the active player, hand off the turn.
          const turn =
            toggled?.eliminated && s.game.turn.activePlayerId === playerId
              ? advanceTurn(
                  s.game.turn,
                  players,
                  s.settings.defaultTurnBudgetSec,
                  clockwiseSeatOrder(s.game.layout),
                  s.settings.turnTimerEnabled,
                )
              : s.game.turn;
          return { game: { ...s.game, players, turn } };
        }),

      setTimerPos: (playerId, pos) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...p,
              timerPos: cleanTimerPos(pos),
            })),
          },
        })),

      setPlayerName: (playerId, name) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => {
              const trimmed = name.trim().slice(0, 16);
              const seat = Number(playerId.slice(1)) + 1;
              return { ...p, name: trimmed || `P${seat}` };
            }),
          },
        })),

      // Changes this seat for this game only. The profile it came from is a
      // template, not a live link -- same as renaming a seat mid-game.
      setPlayerLook: (playerId, look) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...p,
              look,
            })),
          },
        })),

      giveSticker: (id, holder, at) =>
        set((s) => ({
          game: {
            ...s.game,
            stickers: giveSticker(s.game.stickers, s.game.layout, id, holder, at),
          },
        })),

      unpinCounter: (playerId, key) =>
        set((s) => ({
          game: {
            ...s.game,
            players: updatePlayer(s.game.players, playerId, (p) => ({
              ...p,
              pinned: (p.pinned ?? []).filter((k) => k !== key),
            })),
          },
        })),

      placeSticker: (id, pos) =>
        set((s) => ({
          game: {
            ...s.game,
            stickers: placeSticker(s.game.stickers, s.game.layout, id, pos),
          },
        })),

      // Choose who takes the first turn (used by "random first player").
      setFirstPlayer: (playerId) =>
        set((s) => {
          const target = s.game.players.find((p) => p.id === playerId);
          if (!target || target.eliminated) return {}; // ignore invalid/dead
          return {
            game: {
              ...s.game,
              turn: {
                ...s.game.turn,
                activePlayerId: playerId,
                turnNumber: 1,
                remainingSec: s.settings.defaultTurnBudgetSec,
                budgetSec: s.settings.defaultTurnBudgetSec,
                running: s.settings.turnTimerEnabled,
                expired: false,
              },
            },
          };
        }),

      passTurn: () =>
        set((s) => ({
          game: {
            ...s.game,
            turn: advanceTurn(
              s.game.turn,
              s.game.players,
              s.settings.defaultTurnBudgetSec,
              clockwiseSeatOrder(s.game.layout),
              s.settings.turnTimerEnabled,
            ),
          },
        })),

      setActivePlayer: (playerId) =>
        set((s) => ({
          game: {
            ...s.game,
            turn: {
              ...s.game.turn,
              activePlayerId: playerId,
              remainingSec: s.settings.defaultTurnBudgetSec,
              budgetSec: s.settings.defaultTurnBudgetSec,
              running: s.settings.turnTimerEnabled,
              expired: false,
            },
          },
        })),

      toggleTurnRunning: () =>
        set((s) => ({
          game: {
            ...s.game,
            turn: { ...s.game.turn, running: !s.game.turn.running },
          },
        })),

      resetTurnTimer: () =>
        set((s) => ({
          game: {
            ...s.game,
            turn: {
              ...s.game.turn,
              remainingSec: s.settings.defaultTurnBudgetSec,
              budgetSec: s.settings.defaultTurnBudgetSec,
              expired: false,
              running: s.settings.turnTimerEnabled,
            },
          },
        })),

      toggleGameTimer: () =>
        set((s) => ({
          game: { ...s.game, gameTimerRunning: !s.game.gameTimerRunning },
        })),

      tick: (deltaSec) =>
        set((s) => {
          const gameElapsedSec = s.game.gameTimerRunning
            ? s.game.gameElapsedSec + deltaSec
            : s.game.gameElapsedSec;
          const turn = s.settings.turnTimerEnabled
            ? tickTurn(s.game.turn, deltaSec)
            : s.game.turn;
          return { game: { ...s.game, gameElapsedSec, turn } };
        }),

      applyLayout: (layout) =>
        set((s) => {
          const players = reconcilePlayers(
            s.game.players,
            layout.playerCount,
            s.game.startingLife,
          );
          // A layout that does not place every seat exactly once cannot
          // describe the table — fall back to the preset rather than seat
          // players at coordinates that do not exist.
          const safeLayout = layoutCoversSeats(
            layout,
            players.map((p) => p.id),
          )
            ? layout
            : defaultLayoutFor(players.length);
          const activeExists = players.some(
            (p) => p.id === s.game.turn.activePlayerId,
          );
          return {
            game: {
              ...s.game,
              players,
              layout: safeLayout,
              turn: activeExists
                ? s.game.turn
                : { ...s.game.turn, activePlayerId: players[0].id },
            },
          };
        }),

      rearrangeSeats: (layout) =>
        set((s) => {
          const ids = s.game.players.map((p) => p.id);
          if (!layoutCoversSeats(layout, ids) || !gapFree(layout)) return {};
          return {
            game: {
              ...s.game,
              layout,
              stickers: remapStickers(s.game.stickers, s.game.layout, layout),
            },
          };
        }),

      setSeatRotation: (playerId, rotation) =>
        set((s) => {
          const old = s.game.layout;
          const seat = old.placements.find((p) => p.playerId === playerId);
          if (!seat || seat.rotation === rotation) return {};
          const layout: LayoutConfig = {
            ...old,
            id: old.builtIn ? `arranged-${old.playerCount}` : old.id,
            builtIn: false,
            placements: old.placements.map((p) => (p.playerId === playerId ? { ...p, rotation } : p)),
            // A freeform cell draws from its own rotation: keep the two in step.
            ...(old.cells
              ? { cells: old.cells.map((c) => (c.playerId === playerId ? { ...c, rotation } : c)) }
              : {}),
          };
          return {
            game: { ...s.game, layout, stickers: remapStickers(s.game.stickers, old, layout) },
          };
        }),

      restoreSeats: (layout, stickers) =>
        set((s) => {
          const ids = s.game.players.map((p) => p.id);
          if (!layoutCoversSeats(layout, ids)) return {};
          return { game: { ...s.game, layout, stickers } };
        }),

      saveCustomLayout: (layout) => {
        const s = get();
        const n = layout.placements.length;
        const same = s.customLayouts.find((l) => !l.cells && l.placements.length === n && sameGrid(l, layout));
        if (same) return { name: same.name, fresh: false };
        const names = new Set(s.customLayouts.map((l) => l.name));
        let k = 1;
        while (names.has(`${n}P grid · #${k}`)) k++;
        const name = `${n}P grid · #${k}`;
        const { cells: _c, seats: _s, ...grid } = layout;
        const snapshot: LayoutConfig = {
          ...grid,
          id: `custom-${uid()}`,
          name,
          builtIn: false,
          placements: layout.placements.map((p) => ({ ...p })),
        };
        set((st) => ({ customLayouts: [...st.customLayouts, snapshot] }));
        return { name, fresh: true };
      },

      deleteCustomLayout: (id) =>
        set((s) => ({
          customLayouts: s.customLayouts.filter((l) => l.id !== id),
        })),

      applyFreeform: (layout, keep) =>
        set((s) => {
          const n = keep.length;
          if (n < 1 || n > 6) return {};
          const ids = keep.map((_, i) => `p${i}`);
          if (!layoutCoversSeats(layout, ids)) return {};
          const old = new Map(s.game.players.map((p) => [p.id, p]));
          const idMap = new Map<string, string>();
          keep.forEach((k, i) => {
            if (k && old.has(k) && !idMap.has(k)) idMap.set(k, ids[i]);
          });
          const kept = [...idMap.keys()].map((k) => old.get(k)!);
          // The colours kept players show, not their seat defaults, so a new
          // seat never copies a recoloured player. Edit layout previews the
          // same choice.
          const usedColors = new Set(kept.map(playerColour));
          const usedNames = new Set(kept.map((p) => p.name));
          const players: Player[] = keep.map((k, i) => {
            const id = ids[i];
            const src = k && idMap.get(k) === id ? old.get(k) : undefined;
            if (src) {
              const commanderDamage: Record<string, number> = {};
              for (const [from, v] of Object.entries(src.commanderDamage)) {
                const to = idMap.get(from);
                if (to && to !== id) commanderDamage[to] = v;
              }
              const pinned = (src.pinned ?? []).flatMap((key) => {
                if (!key.startsWith("cmdr:")) return [key];
                const to = idMap.get(key.slice(5));
                return to ? [`cmdr:${to}`] : [];
              });
              return { ...src, id, commanderDamage, pinned };
            }
            const fresh = createPlayer(i, s.game.startingLife);
            fresh.color = freeSeatColour(usedColors, i);
            usedColors.add(fresh.color);
            let nm = 1;
            while (usedNames.has(`P${nm}`)) nm++;
            fresh.name = `P${nm}`;
            usedNames.add(fresh.name);
            return fresh;
          });
          const idSet = new Set(ids);
          // Each sticker keeps its spot on its holder's tile, wherever that went.
          const stickers = sanitizeStickers(
            s.game.stickers
              .filter((st) => idMap.has(st.holder))
              .map((st) => {
                const to = idMap.get(st.holder)!;
                const { lx, ly } = localSpot(s.game.layout, st.holder, st.x, st.y);
                const at = tileSpot(layout, to, Math.max(0, Math.min(1, lx)), Math.max(0, Math.min(1, ly)));
                return { ...st, holder: to, x: at.x, y: at.y };
              }),
            idSet,
            layout,
          );
          const log = s.game.log.flatMap((e) => {
            const pid = idMap.get(e.playerId);
            if (!pid) return [];
            const next = { ...e, playerId: pid };
            if (e.from !== undefined) {
              const from = idMap.get(e.from);
              if (from) next.from = from;
              else delete next.from;
            }
            if (e.by !== undefined) {
              const by = idMap.get(e.by);
              if (by) next.by = by;
              else delete next.by;
            }
            return [next];
          });
          const turns = s.game.turns.flatMap((m) => {
            const to = idMap.get(m.playerId);
            return to ? [{ ...m, playerId: to }] : [];
          });
          const active = idMap.get(s.game.turn.activePlayerId) ?? ids[0];
          return {
            game: {
              ...s.game,
              players,
              layout,
              stickers,
              log,
              turns,
              turn: { ...s.game.turn, activePlayerId: active },
            },
          };
        }),

      saveFreeTemplate: (seats) => {
        const tpl = toTemplateSeats(seats);
        const key = templateKey(tpl);
        const s = get();
        const same = [...BUILTIN_TEMPLATES, ...s.freeTemplates].find((t) => templateKey(t.seats) === key);
        if (same) return { name: same.name, fresh: false };
        let n = 1;
        const names = new Set(s.freeTemplates.map((t) => t.name));
        while (names.has(`${tpl.length}P · #${n}`)) n++;
        const name = `${tpl.length}P · #${n}`;
        set((st) => ({ freeTemplates: [{ id: `ft-${uid()}`, name, seats: tpl }, ...st.freeTemplates] }));
        return { name, fresh: true };
      },

      deleteFreeTemplate: (id) =>
        set((s) => ({ freeTemplates: s.freeTemplates.filter((t) => t.id !== id) })),

      updateSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ...patch } })),

      // Which way is "better" belongs to the game, not to the caller, so a
      // losing score can be handed over without the UI having to compare.
      recordArcadeScore: (gameId, value) =>
        set((s) =>
          isBetter(gameId, value, s.arcadeBests[gameId])
            ? { arcadeBests: { ...s.arcadeBests, [gameId]: value } }
            : {},
        ),
      };
    },
    {
      name: STORAGE_KEY,
      version: 2,
      storage: createJSONStorage(() => safeStorage),
      migrate: (state) => state as StoreState,
      // Deep-fill from defaults so a persisted object from an older build (or
      // hand-edited/corrupt storage) can't leave a field `undefined` — the
      // default zustand merge is a shallow top-level spread.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<StoreState>;
        const players =
          p.game && Array.isArray(p.game.players)
            ? p.game.players.map((pl, i) => ({
                ...createPlayer(i, current.game.startingLife),
                ...pl,
                id: `p${i}`, // normalize even if a persisted id is corrupt
                counters: sanitizeCounters(pl?.counters),
                commanderDamage: pl?.commanderDamage ?? {},
                pinned: Array.isArray(pl?.pinned)
                  ? pl.pinned.filter((k): k is string => typeof k === "string")
                  : [],
                timerPos: pl?.timerPos ? cleanTimerPos(pl.timerPos) : undefined,
              }))
            : current.game.players;
        const rawGame = p.game
          ? {
              ...current.game,
              ...p.game,
              turn: { ...current.game.turn, ...(p.game.turn ?? {}) },
              players,
            }
          : current.game;
        // Guard against a persisted layout / active turn that no longer matches
        // the players (corrupt storage): fall back to sane defaults.
        const layoutOk =
          rawGame.layout?.playerCount === players.length &&
          layoutCoversSeats(
            rawGame.layout,
            players.map((pl) => pl.id),
          );
        const ids = new Set(players.map((pl) => pl.id));
        // A freeform layout whose cells are damaged falls back to its grid.
        const layout = layoutOk ? sanitizeFreeform(rawGame.layout) : defaultLayoutFor(players.length);
        const turn = ids.has(rawGame.turn.activePlayerId)
          ? rawGame.turn
          : { ...rawGame.turn, activePlayerId: players[0]?.id ?? "p0" };
        const game = {
          ...rawGame,
          stickers: sanitizeStickers(rawGame.stickers, ids, layout),
          log: sanitizeLog(rawGame.log),
          // A game saved before the recap existed starts its history now.
          turns: ((t) => (t && t.length ? t : [{ playerId: turn.activePlayerId, at: rawGame.gameElapsedSec }]))(
            p.game ? sanitizeTurns(p.game.turns, ids) : null,
          ),
          layout,
          turn,
        };
        return {
          ...current,
          ...p,
          settings: sanitizeSettings(
            { ...current.settings, ...(p.settings ?? {}) },
            current.settings,
          ),
          customLayouts: p.customLayouts ?? current.customLayouts,
          freeTemplates: sanitizeTemplates(p.freeTemplates),
          profiles: Array.isArray(p.profiles) ? p.profiles : current.profiles,
          setups: Array.isArray(p.setups) ? p.setups : current.setups,
          arcadeBests: sanitizeBests(p.arcadeBests),
          game,
        };
      },
    },
  ),
);

// Dev-only: expose the store so the Playwright harness can set up scenarios.
if (import.meta.env.DEV && typeof window !== "undefined") {
  (window as unknown as { __store: typeof useStore }).__store = useStore;
}
