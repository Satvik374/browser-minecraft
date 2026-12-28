// Block table and texture atlas. Atlas is a 4 x 4 grid of 32 x 32 pixel tiles.
// Drop-in replacement for src/blocks.js: same exports, same API, richer tiles.

export const TILE = 32;
export const ATLAS_COLS = 4;

export const T = {
  grassTop: 0, grassSide: 1, dirt: 2, stone: 3,
  sand: 4, logSide: 5, logTop: 6, leaves: 7,
  planks: 8, glass: 9, brick: 10, snow: 11,
  cobble: 12, gold: 13, bedrock: 14, glow: 15,
};

// id 0 is air. tiles = [top, bottom, side]
export const BLOCKS = [
  { name: 'air', solid: false, tiles: null },
  { name: 'grass', solid: true, tiles: [T.grassTop, T.dirt, T.grassSide] },
  { name: 'dirt', solid: true, tiles: [T.dirt, T.dirt, T.dirt] },
  { name: 'stone', solid: true, tiles: [T.stone, T.stone, T.stone] },
  { name: 'sand', solid: true, tiles: [T.sand, T.sand, T.sand] },
  { name: 'log', solid: true, tiles: [T.logTop, T.logTop, T.logSide] },
  { name: 'leaves', solid: true, tiles: [T.leaves, T.leaves, T.leaves] },
  { name: 'planks', solid: true, tiles: [T.planks, T.planks, T.planks] },
  { name: 'glass', solid: true, tiles: [T.glass, T.glass, T.glass] },
  { name: 'brick', solid: true, tiles: [T.brick, T.brick, T.brick] },
  { name: 'snow', solid: true, tiles: [T.snow, T.snow, T.snow] },
  { name: 'cobble', solid: true, tiles: [T.cobble, T.cobble, T.cobble] },
  { name: 'gold', solid: true, tiles: [T.gold, T.gold, T.gold] },
  { name: 'glow', solid: true, tiles: [T.glow, T.glow, T.glow] },
];

// blocks the player can pick in the hotbar
export const HOTBAR = [1, 3, 4, 5, 7, 8, 9, 12, 13];

const COLORS = {
  [T.grassTop]: '#5fa03a', [T.grassSide]: '#7a5b3a', [T.dirt]: '#7a5b3a', [T.stone]: '#8a8a8a',
  [T.sand]: '#e0d29a', [T.logSide]: '#6b4b2a', [T.logTop]: '#b08a4e', [T.leaves]: '#2f7d2f',
  [T.planks]: '#b98b4e', [T.glass]: '#9fd4e6', [T.brick]: '#9c4b3b', [T.snow]: '#f2f6fa',
  [T.cobble]: '#6f6f6f', [T.gold]: '#e8c33a', [T.bedrock]: '#3a3a3a', [T.glow]: '#c9f06a',
};

// deterministic hash in 0..1
function rnd(x, y, seed) {
  let n = (x + 1) * 374761393 + (y + 1) * 668265263 + (seed + 1) * 1274126177;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return (n >>> 0) / 4294967295;
}

// smooth blotch noise: bilinear mix of hashed grid corners
function blob(x, y, cell, seed) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  const fx = (x / cell) - gx, fy = (y / cell) - gy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = rnd(gx, gy, seed), b = rnd(gx + 1, gy, seed);
  const c = rnd(gx, gy + 1, seed), d = rnd(gx + 1, gy + 1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function scale(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}

// Each painter returns [r, g, b, a] for pixel (x, y) in a TILE x TILE tile.
const PAINTERS = {};

PAINTERS[T.grassTop] = (x, y) => {
  const base = hexToRgb(COLORS[T.grassTop]);
  const b = blob(x, y, 6, 11);
  const g = rnd(x, y, 3);
  let k = 0.82 + b * 0.3 + (g - 0.5) * 0.16;
  if (g > 0.94) k *= 0.78;            // dark tuft
  if (rnd(x, y, 9) > 0.965) k *= 1.25; // bright blade
  return [...scale(base, k), 255];
};

PAINTERS[T.dirt] = (x, y) => {
  const base = hexToRgb(COLORS[T.dirt]);
  const b = blob(x, y, 7, 21);
  const g = rnd(x, y, 5);
  let k = 0.8 + b * 0.32 + (g - 0.5) * 0.18;
  if (g > 0.95) k *= 0.7;   // pebble
  if (g < 0.04) k *= 1.3;   // light grit
  return [...scale(base, k), 255];
};

PAINTERS[T.grassSide] = (x, y) => {
  const grass = hexToRgb(COLORS[T.grassTop]);
  const dirt = hexToRgb(COLORS[T.dirt]);
  const fringe = 7 + Math.floor(rnd(x, 0, 31) * 5); // 7..11 px of grass at the top
  if (y < fringe) {
    const g = rnd(x, y, 3);
    let k = 0.86 + (rnd(x, y, 12) - 0.5) * 0.24;
    if (y >= fringe - 1) k *= 0.72; // dark lip under the grass
    if (g > 0.95) k *= 0.8;
    return [...scale(grass, k), 255];
  }
  const b = blob(x, y, 7, 21);
  const g = rnd(x, y, 5);
  let k = 0.8 + b * 0.32 + (g - 0.5) * 0.18;
  if (y < fringe + 2) k *= 0.86; // dirt shade right under the grass
  if (g > 0.95) k *= 0.7;
  return [...scale(dirt, k), 255];
};

PAINTERS[T.stone] = (x, y) => {
  const base = hexToRgb(COLORS[T.stone]);
  const b = blob(x, y, 9, 41);
  const b2 = blob(x, y, 4, 42);
  const g = rnd(x, y, 7);
  let k = 0.62 + b * 0.5 + (b2 - 0.5) * 0.2 + (g - 0.5) * 0.16;
  if (b > 0.78) k *= 1.12;  // light chunks
  if (b < 0.24) k *= 0.82;  // dark chunks
  if (g > 0.955) k *= 1.2;  // bright grains
  if (g < 0.06) k *= 0.7;   // dark pits
  // a crack running down the tile
  const cx = 12 + Math.round(Math.sin(y / 5) * 3);
  if (y > 3 && y < 29 && Math.abs(x - cx) < 1) k *= 0.68;
  if (y > 3 && y < 29 && Math.abs(x - cx) === 1) k *= 0.86;
  return [...scale(base, k), 255];
};

PAINTERS[T.sand] = (x, y) => {
  const base = hexToRgb(COLORS[T.sand]);
  const b = blob(x, y, 8, 51);
  const g = rnd(x, y, 13);
  let k = 0.9 + b * 0.14 + (g - 0.5) * 0.1;
  // faint ripples
  if ((y + Math.round(Math.sin(x / 4) * 1.5)) % 6 === 0) k *= 0.94;
  if (g > 0.965) k *= 0.82;
  return [...scale(base, k), 255];
};

PAINTERS[T.logSide] = (x, y) => {
  const base = hexToRgb(COLORS[T.logSide]);
  const stripe = blob(x, y * 0.35, 4, 61);       // bark grooves run down the tile
  const fine = rnd(x, y, 62);
  let k = 0.68 + stripe * 0.5 + (fine - 0.5) * 0.14;
  if (x % 8 === 3 || x % 8 === 4) k *= 0.82;      // deep bark line
  if (rnd(x, Math.floor(y / 3), 63) > 0.965) k *= 0.72; // knot
  return [...scale(base, k), 255];
};

PAINTERS[T.logTop] = (x, y) => {
  const light = hexToRgb(COLORS[T.logTop]);
  const dark = hexToRgb('#7a5a30');
  const dx = x - 15.5, dy = y - 15.5;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > 14.2) {
    // bark rim
    const k = 0.8 + rnd(x, y, 71) * 0.25;
    return [...scale(hexToRgb(COLORS[T.logSide]), k), 255];
  }
  const ring = Math.sin(d * 2.1) * 0.5 + 0.5; // 0..1, rings every ~3 px
  let c = mix(dark, light, ring * 0.75 + 0.15);
  const k = 0.9 + rnd(x, y, 72) * 0.18;
  if (d < 1.4) c = mix(c, dark, 0.5); // pith
  return [...scale(c, k), 255];
};

PAINTERS[T.leaves] = (x, y) => {
  const base = hexToRgb(COLORS[T.leaves]);
  const dark = hexToRgb('#143d16');
  const light = hexToRgb('#7fbf4f');
  const cell = blob(x, y, 4, 81);
  const fine = rnd(x, y, 82);
  let c = mix(dark, base, Math.min(1, cell * 1.5));
  if (cell > 0.68) c = mix(c, light, (cell - 0.68) * 1.6);
  if (fine > 0.93) c = mix(c, dark, 0.55); // gap between leaves
  const k = 0.92 + rnd(x, y, 83) * 0.2;
  return [...scale(c, k), 255];
};

PAINTERS[T.planks] = (x, y) => {
  const base = hexToRgb(COLORS[T.planks]);
  const board = Math.floor(y / 8);
  const inBoard = y % 8;
  let k = 0.86 + rnd(board + 3, inBoard, 91) * 0.08; // each board a little different
  k += (blob(x * 0.5, y * 2, 5, 92) - 0.5) * 0.16;   // grain runs along x
  if (inBoard === 0 || inBoard === 7) k *= 0.7;      // dark seam between boards
  // nail heads near one end of each board, staggered
  const nx = 4 + board * 7;
  if (inBoard === 3 && (x === nx || x === nx + 1)) k *= 0.62;
  return [...scale(base, k), 255];
};

PAINTERS[T.glass] = (x, y) => {
  const frame = hexToRgb('#cdeef8');
  const onFrame = x < 2 || y < 2 || x > TILE - 3 || y > TILE - 3;
  if (onFrame) {
    const k = 0.88 + rnd(x, y, 101) * 0.14;
    return [...scale(frame, k), 235];
  }
  // diagonal glints
  if ((x + y) % 16 === 4 || (x + y) % 16 === 5) return [235, 250, 255, 190];
  if ((x - y + 64) % 23 === 9) return [225, 245, 255, 150];
  // pane: light sky blue, faint enough to read as glass, bright enough to read on its own
  const k = 0.9 + rnd(x, y, 102) * 0.12;
  return [...scale(hexToRgb('#cbeaf6'), k), 120];
};

PAINTERS[T.brick] = (x, y) => {
  const brick = hexToRgb(COLORS[T.brick]);
  const mortar = hexToRgb('#c7beb2');
  const row = Math.floor(y / 8);
  const inRow = y % 8;
  const off = row % 2 === 0 ? 0 : 8;
  const bx = (x + off) % 16;
  const inBrickX = bx % 16;
  const isMortar = inRow < 2 || inBrickX < 2;
  if (isMortar) {
    const k = 0.9 + rnd(x, y, 111) * 0.16;
    return [...scale(mortar, k), 255];
  }
  // vary each brick's tone
  const id = row * 5 + Math.floor((x + off) / 16);
  let k = 0.82 + rnd(id, 0, 112) * 0.3 + (rnd(x, y, 113) - 0.5) * 0.12;
  if (inRow === 2) k *= 1.1;  // lit top edge of each brick
  if (inRow === 7) k *= 0.84; // shaded bottom edge
  return [...scale(brick, k), 255];
};

PAINTERS[T.snow] = (x, y) => {
  const base = hexToRgb(COLORS[T.snow]);
  const b = blob(x, y, 6, 121);
  const b2 = blob(x, y, 3, 123);
  const g = rnd(x, y, 122);
  // soft blue shadow hollows, so the tile is not one flat white
  let c = mix(base, [158, 186, 220], Math.max(0, 0.42 - b) * 1.5);
  c = mix(c, [186, 208, 236], Math.max(0, b2 - 0.72) * 1.2);
  if (g > 0.955) c = [255, 255, 255]; // sparkle
  if (g < 0.05) c = mix(c, [214, 228, 244], 0.8); // grain
  const k = 0.97 + (g - 0.5) * 0.05;
  return [...scale(c, k), 255];
};

PAINTERS[T.cobble] = (x, y) => {
  const base = hexToRgb(COLORS[T.cobble]);
  // offset grid of rounded stones, 9 px cells
  const cell = 9;
  const row = Math.floor(y / cell);
  const ox = row % 2 === 0 ? 0 : 4;
  const cxx = Math.floor((x + ox) / cell);
  const lx = (x + ox) % cell;
  const ly = y % cell;
  const dx = lx - 4, dy = ly - 4;
  const d = Math.max(Math.abs(dx), Math.abs(dy)) * 0.65 + Math.sqrt(dx * dx + dy * dy) * 0.35;
  if (d > 4.1) {
    // dark mortar gap
    return [...scale(base, 0.36 + rnd(x, y, 131) * 0.12), 255];
  }
  const id = row * 11 + cxx;
  let k = 0.78 + rnd(id, 0, 132) * 0.36 + (rnd(x, y, 133) - 0.5) * 0.14;
  if (ly <= 1) k *= 1.12;      // lit top of stone
  if (ly >= cell - 2) k *= 0.8; // shaded bottom of stone
  if (d > 3.4) k *= 0.86;      // rim
  return [...scale(base, k), 255];
};

PAINTERS[T.gold] = (x, y) => {
  const base = hexToRgb(COLORS[T.gold]);
  const hi = hexToRgb('#fff3a8');
  const lo = hexToRgb('#a37c12');
  const band = Math.sin((x + y) * 0.28) * 0.5 + 0.5;
  const b = blob(x, y, 7, 141);
  let c = mix(lo, base, 0.35 + b * 0.6);
  if (band > 0.78) c = mix(c, hi, (band - 0.78) * 2.2);
  // shiny corner glints
  if ((x < 3 || x > TILE - 4) && (y < 3 || y > TILE - 4)) c = mix(c, lo, 0.55);
  const k = 0.94 + rnd(x, y, 142) * 0.12;
  return [...scale(c, k), 255];
};

PAINTERS[T.bedrock] = (x, y) => {
  const base = hexToRgb(COLORS[T.bedrock]);
  // hard edged blocks: nearest cell tone, no soft blend, so it reads as broken rock
  const cell = 6;
  const cx2 = Math.floor(x / cell), cy2 = Math.floor(y / cell);
  const id = cx2 * 37 + cy2 * 91;
  const tone = rnd(id, 0, 151);
  let k = 0.45 + tone * 1.15;
  const lx = x % cell, ly = y % cell;
  if (lx === 0 || ly === 0) k *= 0.7;   // dark edge between chunks
  if (ly === 1) k *= 1.14;              // lit top of each chunk
  if (rnd(x, y, 152) > 0.94) k *= 1.2;  // grit
  return [...scale(base, k), 255];
};

PAINTERS[T.glow] = (x, y) => {
  const base = hexToRgb(COLORS[T.glow]);
  const hot = hexToRgb('#f6ffd0');
  const b = blob(x, y, 6, 161);
  let c = mix(base, hot, Math.max(0, b - 0.45) * 1.6);
  let k = 0.9 + rnd(x, y, 162) * 0.25;
  const dx = x - 15.5, dy = y - 15.5;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 4) c = mix(c, hot, 1 - d / 4); // bright core
  if (d > 13) k *= 0.78;                 // darker rim
  return [...scale(c, k), 255];
};

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

// Draw the whole atlas into a 2D canvas context starting at (ox, oy) for tile t.
function paintTile(ctx, t, ox, oy) {
  const painter = PAINTERS[t];
  const img = ctx.createImageData(TILE, TILE);
  const data = img.data;
  const fallback = hexToRgb(COLORS[t] || '#ff00ff');
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const px = painter ? painter(x, y) : [...fallback, 255];
      const i = (y * TILE + x) * 4;
      data[i] = clamp255(px[0]);
      data[i + 1] = clamp255(px[1]);
      data[i + 2] = clamp255(px[2]);
      data[i + 3] = clamp255(px[3]);
    }
  }
  ctx.putImageData(img, ox, oy);
}

export function makeAtlas() {
  const size = TILE * ATLAS_COLS;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  Object.keys(COLORS).forEach((tile) => {
    const t = Number(tile);
    const ox = (t % ATLAS_COLS) * TILE;
    const oy = Math.floor(t / ATLAS_COLS) * TILE;
    paintTile(ctx, t, ox, oy);
  });

  return canvas;
}

// uv rectangle for a tile, inset a little to stop texture bleeding
export function tileUV(tile) {
  const e = 0.4 / (TILE * ATLAS_COLS);
  const col = tile % ATLAS_COLS;
  const row = Math.floor(tile / ATLAS_COLS);
  const u0 = col / ATLAS_COLS + e;
  const u1 = (col + 1) / ATLAS_COLS - e;
  const v1 = 1 - row / ATLAS_COLS - e;
  const v0 = 1 - (row + 1) / ATLAS_COLS + e;
  return [u0, v0, u1, v1];
}
