// Pure game types. No DOM, no React — shared by the app, the AI and the server validator.

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: Dir[] = ['up', 'right', 'down', 'left'];

/**
 * n       normal number tile
 * lock    fixed blocker; loses 1 hp each time a merge or blast happens next to it
 * ice     frozen number tile; cannot move or merge until it thaws (c = moves left)
 * bomb    slides; destroys the first tile it hits (and itself)
 * wild    slides; merges with any number tile, doubling it
 * mystery slides but cannot merge until revealed (c = moves left); v is hidden
 */
export type TileKind = 'n' | 'lock' | 'ice' | 'bomb' | 'wild' | 'mystery';

export interface Tile {
  id: number;
  v: number;
  k: TileKind;
  /** counter: lock hp, ice/mystery turns left */
  c?: number;
  /** score multiplier badge: the merge that consumes it scores double */
  x2?: boolean;
}

export type Cell = Tile | null;

export type SpecialKind = 'lock' | 'ice' | 'bomb' | 'wild' | 'mystery' | 'x2';

export interface Rules {
  /** rows (the board height); also the width unless `cols` is set */
  size: number;
  /** columns (the board width) for rectangle boards; defaults to `size` (square) */
  cols?: number;
  /** chance a spawned number is a 4 */
  spawn4: number;
  /** tiles spawned after each move */
  spawnCount: number;
  /** tiles on a new board */
  startTiles: number;
  reverse?: boolean;
  gravity?: boolean;
  /** chance (0..1) per spawn that the tile is special */
  special?: Partial<Record<SpecialKind, number>>;
  /** boss / survival pressure: drop a lock every N moves */
  lockEvery?: number;
  /** survival: spawnCount grows by 1 every N moves (max 3) */
  rampEvery?: number;
  /** clear-out: when a merge makes a new biggest tile of at least this value, every tile
   *  32× smaller is removed (64 → the 2s, 128 → the 4s, …). Repeats for each new record. */
  sweep?: number;
  /** clear-out ratio: the new record ÷ this is the value removed (default 32: 64 → 2s). Classic uses 256: 512 → 2s */
  sweepDiv?: number;
  /** pre-placed tiles: [index, tile-without-id] */
  preset?: Array<[number, Omit<Tile, 'id'>]>;
}

export interface GameState {
  /** rows (board height) */
  size: number;
  /** columns (board width); missing on square boards and saves from before rectangles */
  cols?: number;
  cells: Cell[];
  score: number;
  moves: number;
  merges: number;
  maxTile: number;
  locksBroken: number;
  /** seeded RNG state (uint32) */
  rng: number;
  nextId: number;
  over: boolean;
}

export interface Motion {
  id: number;
  from: number;
  to: number;
  /** tile was consumed by a merge and should vanish after sliding */
  gone?: boolean;
}

export interface MoveResult {
  state: GameState;
  moved: boolean;
  gain: number;
  motions: Motion[];
  /** ids of tiles produced by merges this move */
  mergedIds: number[];
  /** ids of tiles spawned this move */
  spawnedIds: number[];
  /** highest value produced by a merge this move (0 if none) */
  bestMerge: number;
  blasts: number;
  locksBroken: number;
  /** clear-out this move: the removed tiles (where they ended up) and their value */
  swept?: { tiles: Array<{ id: number; v: number; at: number }>; value: number };
}

/** Board width (columns) of a state or rules: `cols`, or `size` on square boards. */
export const colsOf = (b: { size: number; cols?: number }) => b.cols ?? b.size;
/** Board-size key: "5" for a 5×5 board, "4x6" for 4 wide × 6 tall. Keys bests, levels and links. */
export const boardKey = (b: { size: number; cols?: number }) => (colsOf(b) === b.size ? String(b.size) : `${colsOf(b)}x${b.size}`);
/** "5×5", "4×6" (width × height) */
export const boardLabel = (b: { size: number; cols?: number }) => `${colsOf(b)}×${b.size}`;

export const DEFAULT_RULES: Rules = { size: 4, spawn4: 0.1, spawnCount: 1, startTiles: 2 };
/** clear-out threshold, used only in Classic and the 4×4-and-bigger board-size levels */
export const SWEEP_AT = 64;
