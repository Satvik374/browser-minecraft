// Voxel world: a 96 x 48 x 96 box of blocks, generated from smooth noise.
// Iris: hills, a river, caves, a village at spawn and one flat area to build on.
// Block ids stay as they are in src/blocks.js. New ids are only used if blocks.js has them.

import { BLOCKS } from './blocks.js';

export const SX = 96;
export const SY = 48;
export const SZ = 96;
export const REACH = 6;

export const ID = {
  air: 0, grass: 1, dirt: 2, stone: 3, sand: 4, log: 5, leaves: 6,
  planks: 7, glass: 8, brick: 9, snow: 10, cobble: 11, gold: 12, glow: 13,
};

// Water: id 14 when Magie adds it to blocks.js, otherwise the river is a dry sand bed.
const WATER_ID = BLOCKS.length > 14 && BLOCKS[14] && BLOCKS[14].solid === false ? 14 : 0;

// Spawn village and the flat building ground.
export const SPAWN = { x: 48, z: 48 };
export const VILLAGE = { x: 48, z: 48, radius: 13, y: 14 };
export const FLAT = { x0: 64, x1: 84, z0: 62, z1: 82, y: 15 };
export const RIVER_Y = 10;

const SOLID = [false, true, true, true, true, true, true, true, true, true, true, true, true, true];

function hash(x, z, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 144665);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function hash3(x, y, z, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 1000003) + Math.imul(z, 668265263) + Math.imul(seed, 144665);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t) { return t * t * (3 - 2 * t); }

function valueNoise(x, z, scale, seed) {
  const fx = x / scale, fz = z / scale;
  const x0 = Math.floor(fx), z0 = Math.floor(fz);
  const tx = smooth(fx - x0), tz = smooth(fz - z0);
  const a = hash(x0, z0, seed), b = hash(x0 + 1, z0, seed);
  const c = hash(x0, z0 + 1, seed), d = hash(x0 + 1, z0 + 1, seed);
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

function noise3(x, y, z, scale, seed) {
  const fx = x / scale, fy = y / scale, fz = z / scale;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
  const tx = smooth(fx - x0), ty = smooth(fy - y0), tz = smooth(fz - z0);
  function c(ix, iy, iz) { return hash3(ix, iy, iz, seed); }
  const x00 = c(x0, y0, z0) * (1 - tx) + c(x0 + 1, y0, z0) * tx;
  const x10 = c(x0, y0 + 1, z0) * (1 - tx) + c(x0 + 1, y0 + 1, z0) * tx;
  const x01 = c(x0, y0, z0 + 1) * (1 - tx) + c(x0 + 1, y0, z0 + 1) * tx;
  const x11 = c(x0, y0 + 1, z0 + 1) * (1 - tx) + c(x0 + 1, y0 + 1, z0 + 1) * tx;
  const a = x00 * (1 - ty) + x10 * ty;
  const b = x01 * (1 - ty) + x11 * ty;
  return a * (1 - tz) + b * tz;
}

// The river runs across the north part of the map, so it never cuts the village.
export function riverCenter(x) {
  return 18 + 10 * Math.sin(x / 15) + 3 * Math.sin(x / 6 + 1.3);
}

export function riverHalfWidth(x) {
  return 2.0 + 1.1 * (0.5 + 0.5 * Math.sin(x / 9 + 0.7));
}

export class World {
  constructor() {
    this.data = new Uint8Array(SX * SY * SZ);
    this.seed = 7;
    this.spawn = { x: SPAWN.x + 0.5, y: VILLAGE.y + 1, z: SPAWN.z + 0.5 };
  }

  index(x, y, z) {
    return x + SX * (z + SZ * y);
  }

  inside(x, y, z) {
    return x >= 0 && x < SX && y >= 0 && y < SY && z >= 0 && z < SZ;
  }

  get(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (!this.inside(x, y, z)) return 0;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (!this.inside(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  solid(x, y, z) {
    if (y < 0) return true;
    const id = this.get(x, y, z);
    return SOLID[id] === true;
  }

  heightAt(x, z) {
    for (let y = SY - 1; y >= 0; y--) {
      if (this.get(x, y, z) !== 0) return y;
    }
    return 0;
  }

  // Top of the solid ground only (skips water), handy for placing things.
  groundAt(x, z) {
    for (let y = SY - 1; y >= 0; y--) {
      const id = this.get(x, y, z);
      if (id !== 0 && SOLID[id] === true) return y;
    }
    return 0;
  }

  inRiver(x, z) {
    const hw = riverHalfWidth(x);
    return Math.abs(z - riverCenter(x)) < hw;
  }

  inVillage(x, z, pad = 0) {
    const dx = x - VILLAGE.x, dz = z - VILLAGE.z;
    const r = VILLAGE.radius + pad;
    return dx * dx + dz * dz <= r * r;
  }

  inFlat(x, z, pad = 0) {
    return x >= FLAT.x0 - pad && x <= FLAT.x1 + pad && z >= FLAT.z0 - pad && z <= FLAT.z1 + pad;
  }

  // Height before any surface edit: rolling hills from two noise layers.
  baseHeight(x, z, seed) {
    const n1 = valueNoise(x, z, 22, seed);
    const n2 = valueNoise(x, z, 8, seed + 11);
    return 11 + n1 * 9 + n2 * 2.5;
  }

  generate(seed = 7) {
    this.data.fill(0);
    this.seed = seed;

    // 1) Columns: base hills, river carve, village flatten, flat build area.
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        let h = this.baseHeight(x, z, seed);

        const hw = riverHalfWidth(x);
        const d = Math.abs(z - riverCenter(x));
        if (d < hw + 4) {
          const t = smooth(Math.max(0, Math.min(1, (d - hw) / 4)));
          const valley = RIVER_Y - 2;
          const low = valley + (h - valley) * t;
          if (low < h) h = low;
        }
        if (d < hw) {
          h = Math.min(h, RIVER_Y - 1 - Math.floor((hw - d) * 0.9));
        }

        if (this.inVillage(x, z, 3)) {
          const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
          const t = smooth(Math.max(0, Math.min(1, (dv - VILLAGE.radius) / 3)));
          h = VILLAGE.y + (h - VILLAGE.y) * t;
        }

        if (this.inFlat(x, z, 3)) {
          const ex = Math.min(x - FLAT.x0, FLAT.x1 - x);
          const ez = Math.min(z - FLAT.z0, FLAT.z1 - z);
          const e = Math.min(ex, ez);
          const t = smooth(Math.max(0, Math.min(1, e / 3)));
          h = FLAT.y + (h - FLAT.y) * (1 - t);
        }

        h = Math.max(1, Math.min(SY - 6, Math.floor(h)));
        if (this.inRiver(x, z)) h = Math.min(h, RIVER_Y - 1);
        if (this.inVillage(x, z) && !this.inRiver(x, z)) h = VILLAGE.y;
        if (this.inFlat(x, z)) h = FLAT.y;

        for (let y = 0; y <= h && y < SY; y++) {
          let id = ID.stone;
          if (y === 0) id = 11;
          else if (y === h) {
            if (this.inRiver(x, z)) id = ID.sand;
            else if (h <= 12) id = ID.sand;
            else if (h >= 20) id = ID.snow;
            else id = ID.grass;
          } else if (y > h - 4) id = (h <= 12 || this.inRiver(x, z)) ? ID.sand : ID.dirt;
          this.set(x, y, z, id);
        }
        if (this.inRiver(x, z) && WATER_ID) {
          for (let y = h + 1; y <= RIVER_Y; y++) this.set(x, y, z, WATER_ID);
        }
        if (h > 4 && hash(x, z, seed + 99) > 0.985) this.set(x, h - 3, z, ID.gold);
      }
    }

    // 2) Caves: thin winding tunnels in the stone, kept away from the surface.
    for (let z = 2; z < SZ - 2; z++) {
      for (let x = 2; x < SX - 2; x++) {
        if (this.inRiver(x, z) || this.inVillage(x, z, 1) || this.inFlat(x, z, 1)) continue;
        const h = this.heightAt(x, z);
        const top = Math.min(h - 5, SY - 8);
        for (let y = 3; y <= top; y++) {
          if (this.get(x, y, z) !== ID.stone) continue;
          const a = noise3(x, y * 1.6, z, 14, seed + 201);
          const b = noise3(x, y * 1.6, z, 14, seed + 307);
          if (Math.abs(a - 0.5) < 0.052 && Math.abs(b - 0.5) < 0.052) {
            this.set(x, y, z, 0);
          }
        }
      }
    }

    // 3) Trees on grass, never in the river, the village or the flat ground.
    for (let z = 4; z < SZ - 4; z++) {
      for (let x = 4; x < SX - 4; x++) {
        if (hash(x, z, seed + 500) < 0.988) continue;
        if (this.inRiver(x, z) || this.inVillage(x, z, 4) || this.inFlat(x, z, 3)) continue;
        const h = this.heightAt(x, z);
        if (this.get(x, h, z) !== ID.grass) continue;
        const trunk = 4 + (hash(x, z, seed + 700) > 0.5 ? 1 : 0);
        for (let i = 1; i <= trunk; i++) this.set(x, h + i, z, ID.log);
        const top = h + trunk;
        for (let dy = -1; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
              if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 3) continue;
              if (dx === 0 && dz === 0 && dy <= 0) continue;
              const tx = x + dx, ty = top + dy, tz = z + dz;
              if (!this.inVillage(tx, tz)) {
                if (this.get(tx, ty, tz) === 0) this.set(tx, ty, tz, ID.leaves);
              }
            }
          }
        }
      }
    }

    // 4) Village at spawn.
    this.buildVillage();
    this.spawn = { x: SPAWN.x + 0.5, y: this.groundAt(SPAWN.x, SPAWN.z) + 1, z: SPAWN.z + 0.5 };
    return this;
  }

  // ----- village -----

  house(x0, z0, w, d, doorSide) {
    const y = VILLAGE.y;
    const mx = Math.floor(w / 2), mz = Math.floor(d / 2);

    for (let x = x0; x < x0 + w; x++) {
      for (let z = z0; z < z0 + d; z++) {
        const edgeX = x === x0 || x === x0 + w - 1;
        const edgeZ = z === z0 || z === z0 + d - 1;
        this.set(x, y, z, ID.planks);
        if (!edgeX && !edgeZ) {
          for (let dy = 1; dy <= 3; dy++) this.set(x, y + dy, z, 0);
          continue;
        }
        for (let dy = 1; dy <= 3; dy++) {
          const corner = edgeX && edgeZ;
          let id = corner ? ID.log : ID.planks;
          if (dy === 2 && edgeX !== edgeZ) {
            const along = edgeX ? z - z0 : x - x0;
            const span = edgeX ? d : w;
            const onDoorWall =
              (doorSide === 'n' && z === z0) || (doorSide === 's' && z === z0 + d - 1) ||
              (doorSide === 'w' && x === x0) || (doorSide === 'e' && x === x0 + w - 1);
            if (along === Math.floor(span / 2) && !onDoorWall) id = ID.glass;
          }
          this.set(x, y + dy, z, id);
        }
      }
    }

    for (let x = x0 - 1; x <= x0 + w; x++) {
      for (let z = z0 - 1; z <= z0 + d; z++) this.set(x, y + 4, z, ID.cobble);
    }
    if (w >= d) {
      for (let x = x0 - 1; x <= x0 + w; x++) this.set(x, y + 5, z0 + mz, ID.planks);
    } else {
      for (let z = z0 - 1; z <= z0 + d; z++) this.set(x0 + mx, y + 5, z, ID.planks);
    }

    this.set(x0 + mx, y + 3, z0 + mz, ID.glow);
    if (doorSide === 'n') { this.set(x0 + mx, y + 1, z0, 0); this.set(x0 + mx, y + 2, z0, 0); }
    if (doorSide === 's') { this.set(x0 + mx, y + 1, z0 + d - 1, 0); this.set(x0 + mx, y + 2, z0 + d - 1, 0); }
    if (doorSide === 'w') { this.set(x0, y + 1, z0 + mz, 0); this.set(x0, y + 2, z0 + mz, 0); }
    if (doorSide === 'e') { this.set(x0 + w - 1, y + 1, z0 + mz, 0); this.set(x0 + w - 1, y + 2, z0 + mz, 0); }
  }

  lamp(x, z) {
    const y = VILLAGE.y;
    for (let i = 1; i <= 3; i++) this.set(x, y + i, z, ID.planks);
    this.set(x, y + 4, z, ID.glow);
  }

  well(cx, cz) {
    const y = VILLAGE.y;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const rim = dx !== 0 || dz !== 0;
        this.set(cx + dx, y, cz + dz, rim ? ID.cobble : 0);
        this.set(cx + dx, y + 1, cz + dz, rim ? ID.cobble : 0);
      }
    }
    for (let dy = -1; dy >= -3; dy--) this.set(cx, y + dy, cz, 0);
    this.set(cx, y - 3, cz, WATER_ID || ID.glow);
    this.set(cx, y, cz, WATER_ID || 0);
    this.set(cx - 1, y + 2, cz - 1, ID.log); this.set(cx + 1, y + 2, cz - 1, ID.log);
    this.set(cx - 1, y + 2, cz + 1, ID.log); this.set(cx + 1, y + 2, cz + 1, ID.log);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) this.set(cx + dx, y + 3, cz + dz, ID.planks);
  }

  buildVillage() {
    const y = VILLAGE.y;
    const cx = VILLAGE.x, cz = VILLAGE.z;

    for (let z = cz - VILLAGE.radius; z <= cz + VILLAGE.radius; z++) {
      for (let x = cx - VILLAGE.radius; x <= cx + VILLAGE.radius; x++) {
        if (!this.inVillage(x, z)) continue;
        this.set(x, y, z, ID.grass);
        for (let dy = 1; dy <= 8; dy++) this.set(x, y + dy, z, 0);
      }
    }

    for (let z = cz - 4; z <= cz + 4; z++) {
      for (let x = cx - 4; x <= cx + 4; x++) {
        const dx = x - cx, dz = z - cz;
        if (dx * dx + dz * dz <= 16) this.set(x, y, z, ID.cobble);
      }
    }
    for (let i = 5; i <= 10; i++) {
      this.set(cx + i, y, cz, ID.cobble);
      this.set(cx - i, y, cz, ID.cobble);
      this.set(cx, y, cz + i, ID.cobble);
      this.set(cx, y, cz - i, ID.cobble);
    }

    this.house(cx + 6, cz - 8, 6, 5, 'w');
    this.house(cx - 11, cz - 3, 5, 6, 'e');
    this.house(cx - 3, cz + 7, 6, 5, 'n');

    this.well(cx + 2, cz - 2);
    this.lamp(cx - 6, cz - 6);
    this.lamp(cx + 6, cz + 6);
    this.lamp(cx - 6, cz + 6);

    for (let dy = 1; dy <= 3; dy++) this.set(SPAWN.x, y + dy, SPAWN.z, 0);
    this.set(SPAWN.x, y, SPAWN.z, ID.cobble);
  }
}
