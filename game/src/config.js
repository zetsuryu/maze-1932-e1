// Lanternwick Hollow — shared tuning, palette and level table.
// One place for every number the other modules agree on, so balancing
// a level never means hunting through the renderer.

export const VIEW = { width: 1280, height: 480 };

export const MAZE_BOX = { x: 22, y: 62, width: 894, height: 396 };
export const PANEL_BOX = { x: 930, y: 62, width: 328, height: 396 };
export const TOP_BAR = { x: 0, y: 0, width: 1280, height: 52 };

export const TUNING = {
  walkSpeed: 4.8,           // cells per second
  sprintSpeed: 7.0,         // cells per second while Shift is held
  playerRadius: 0.31,       // in cell units, for wall collision
  wallThickness: 0.24,      // hedge thickness in cell units
  oilStart: 100,
  oilDrainPerSecond: 0.5,  // a slow burn: oil is pressure, not a fail state
  oilSprintExtra: 1.15,
  oilFlaskRefill: 38,
  hintCost: 75,             // score paid for one compass hint
  hintSeconds: 3.6,
  maxChalkMarks: 14,
  pickupRadius: 0.52,       // cells from an item centre that collect it
  exitRadius: 0.46,
};

export const SCORE = {
  firefly: 50,
  brassKey: 150,
  oilFlask: 25,
  levelClear: 300,
  parBonusPerSecond: 4,
  fullMapBonus: 200,
};

// Five hedges, each larger and meaner than the last: more keys to hunt,
// more loops braided in (so a wrong turn is a real choice, not a wall),
// and a tighter par time for the speed bonus.
export const LEVELS = [
  { name: "The First Hedge",   cols: 21, rows: 11, keys: 1, fireflies: 6,  flasks: 1, braid: 0.22, par: 60 },
  { name: "Mothwing Rows",     cols: 23, rows: 13, keys: 2, fireflies: 8,  flasks: 2, braid: 0.25, par: 85 },
  { name: "The Sunken Archive", cols: 27, rows: 13, keys: 2, fireflies: 10, flasks: 2, braid: 0.28, par: 110 },
  { name: "Bramble Deep",      cols: 29, rows: 15, keys: 3, fireflies: 12, flasks: 3, braid: 0.31, par: 140 },
  { name: "The Hollow Heart",  cols: 33, rows: 17, keys: 3, fireflies: 14, flasks: 3, braid: 0.34, par: 175 },
];

export const PALETTE = {
  ink: "#0b1620",
  nightTop: "#10222e",
  nightBottom: "#08131c",
  panel: "#12262f",
  panelEdge: "#2a4a52",
  parchment: "#f3e5c3",
  parchmentDim: "#c9b98f",
  amber: "#ffb84d",
  amberBright: "#ffd98a",
  lanternCore: "#fff3cf",
  hedgeDark: "#173d33",
  hedge: "#1f5747",
  hedgeLight: "#2e7d63",
  hedgeLeaf: "#57a67e",
  mossA: "#16303a",
  mossB: "#132a35",
  mossLit: "#274b46",
  trail: "#ffcf7d",
  keyBrass: "#f2c14e",
  firefly: "#ffe98a",
  danger: "#ff7a5c",
  chalk: "#e8f4ff",
  stone: "#5d7a80",
  stoneLight: "#8fb0b2",
};

export const FONT_DISPLAY = "Georgia, 'Times New Roman', serif";
export const FONT_UI = "'Segoe UI', system-ui, -apple-system, sans-serif";
