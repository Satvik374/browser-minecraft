// Voxel world: a 96 x 48 x 96 box of blocks, generated from smooth noise.

export const SX = 96;
export const SY = 48;
export const SZ = 96;
export const REACH = 6;

export const ID = {
  air: 0, grass: 1, dirt: 2, stone: 3, sand: 4, log: 5, leaves: 6,
  planks: 7, glass: 8, brick: 9, snow: 10, cobble: 11, gold: 12, glow: 13,
};

const SOLID = [false, true, true, true, true, true, true, true, true, true, true, true, true, true];

function hash(x, z, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 144665);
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

export class World {
  constructor() {
    this.data = new Uint8Array(SX * SY * SZ);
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

  generate(seed = 7) {
    this.data.fill(0);
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        const n1 = valueNoise(x, z, 22, seed);
        const n2 = valueNoise(x, z, 8, seed + 11);
        const h = Math.floor(11 + n1 * 9 + n2 * 2.5);
        for (let y = 0; y <= h && y < SY; y++) {
          let id = ID.stone;
          if (y === 0) id = 11;
          else if (y === h) id = h <= 12 ? ID.sand : h >= 20 ? ID.snow : ID.grass;
          else if (y > h - 4) id = h <= 12 ? ID.sand : ID.dirt;
          this.set(x, y, z, id);
        }
        if (h > 4 && hash(x, z, seed + 99) > 0.985) this.set(x, h - 3, z, ID.gold);
      }
    }
    for (let z = 4; z < SZ - 4; z++) {
      for (let x = 4; x < SX - 4; x++) {
        if (hash(x, z, seed + 500) < 0.988) continue;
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
              if (this.get(x + dx, top + dy, z + dz) === 0) this.set(x + dx, top + dy, z + dz, ID.leaves);
            }
          }
        }
      }
    }
    return this;
  }
}
