// Block table and texture atlas. Atlas is a 4 x 4 grid of 16 x 16 pixel tiles.

export const TILE = 16;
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

function rnd(x, y, seed) {
  let n = x * 374761393 + y * 668265263 + seed * 1442695040888963407;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export function makeAtlas() {
  const size = TILE * ATLAS_COLS;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  Object.entries(COLORS).forEach(([tile, color]) => {
    const t = Number(tile);
    const ox = (t % ATLAS_COLS) * TILE;
    const oy = Math.floor(t / ATLAS_COLS) * TILE;
    ctx.fillStyle = color;
    ctx.fillRect(ox, oy, TILE, TILE);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const v = rnd(x, y, t + 1);
        if (v > 0.82) {
          ctx.fillStyle = v > 0.93 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.13)';
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    }
    if (t === T.glass) {
      ctx.clearRect(ox + 1, oy + 1, TILE - 2, TILE - 2);
      ctx.fillStyle = 'rgba(160,220,240,0.35)';
      ctx.fillRect(ox + 1, oy + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#cdeef8';
      ctx.strokeRect(ox + 0.5, oy + 0.5, TILE - 1, TILE - 1);
    }
    if (t === T.grassSide) {
      ctx.fillStyle = COLORS[T.grassTop];
      ctx.fillRect(ox, oy, TILE, 4);
    }
    if (t === T.brick) {
      ctx.strokeStyle = 'rgba(60,20,10,0.5)';
      for (let y = 0; y < TILE; y += 4) {
        ctx.beginPath(); ctx.moveTo(ox, oy + y + 0.5); ctx.lineTo(ox + TILE, oy + y + 0.5); ctx.stroke();
      }
    }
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
