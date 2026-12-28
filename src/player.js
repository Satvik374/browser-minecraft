// First person player: walking, gravity, jumping, flying and box collision.
// Bolt's version. Same exports as before (Player, raycast, EYE), so main.js needs no change.
// - Collision snaps to the block face, so you can stand right against a wall.
// - Motion is split into small steps, so a fast fall or a slow frame cannot pass through a block.
// - Jump has a small buffer and coyote time, so it feels right at the edge of a ledge.
// - Falling out of the world puts you back on the ground near where you fell, not inside a block.

import { SX, SZ } from './world.js';

const HALF = 0.3;
const HEIGHT = 1.8;
export const EYE = 1.62;

const GRAVITY = 26;
const JUMP_SPEED = 8.6;
const WALK = 4.5;
const SPRINT = 6.4;
const FLY = 11;
const FLY_UP = 8;
const TERMINAL = 45;
const GROUND_ACCEL = 60;
const AIR_ACCEL = 14;
const GROUND_FRICTION = 60;
const COYOTE = 0.1;
const JUMP_BUFFER = 0.12;
const MAX_SUBSTEP = 0.35;
const MAX_DT = 0.05;
const EPS = 1e-4;

function approach(cur, target, maxDelta) {
  const diff = target - cur;
  if (diff > maxDelta) return cur + maxDelta;
  if (diff < -maxDelta) return cur - maxDelta;
  return target;
}

export class Player {
  constructor(world, x, y, z) {
    this.world = world;
    this.x = x; this.y = y; this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0; this.pitch = 0;
    this.onGround = false;
    this.fly = false;
    this.coyote = 0;
    this.jumpBuf = 0;
    this.jumpHeld = false;
  }

  overlaps(px, py, pz) {
    return this.hitsBox(
      px - HALF, py, pz - HALF,
      px + HALF, py + HEIGHT, pz + HALF);
  }

  hitsBox(minX, minY, minZ, maxX, maxY, maxZ) {
    const w = this.world;
    const x0 = Math.floor(minX + EPS), x1 = Math.floor(maxX - EPS);
    const y0 = Math.floor(minY + EPS), y1 = Math.floor(maxY - EPS);
    const z0 = Math.floor(minZ + EPS), z1 = Math.floor(maxZ - EPS);
    for (let y = y0; y <= y1; y++) {
      if (y < 0) continue;
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (w.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  moveAxis(axis, amount) {
    if (amount === 0) return false;
    this[axis] += amount;

    const x0 = Math.floor(this.x - HALF + EPS), x1 = Math.floor(this.x + HALF - EPS);
    const y0 = Math.floor(this.y + EPS), y1 = Math.floor(this.y + HEIGHT - EPS);
    const z0 = Math.floor(this.z - HALF + EPS), z1 = Math.floor(this.z + HALF - EPS);
    let hit = false;

    for (let y = Math.max(0, y0); y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (!this.world.solid(x, y, z)) continue;
          hit = true;
          if (axis === 'x') {
            if (amount > 0) this.x = Math.min(this.x, x - HALF);
            else this.x = Math.max(this.x, x + 1 + HALF);
          } else if (axis === 'y') {
            if (amount > 0) this.y = Math.min(this.y, y - HEIGHT);
            else this.y = Math.max(this.y, y + 1);
          } else {
            if (amount > 0) this.z = Math.min(this.z, z - HALF);
            else this.z = Math.max(this.z, z + 1 + HALF);
          }
        }
      }
    }

    if (hit) {
      if (axis === 'y') {
        if (amount < 0) this.onGround = true;
        this.vy = 0;
      } else if (axis === 'x') this.vx = 0;
      else this.vz = 0;
    }
    return hit;
  }

  groundY(x, z) {
    for (let y = 47; y >= 0; y--) {
      if (this.world.solid(x, y, z)) return y;
    }
    return -1;
  }

  respawnAt(x, z) {
    let gx = Math.floor(x), gz = Math.floor(z);
    let ground = this.groundY(gx, gz);
    for (let r = 1; r <= 12 && ground < 0; r++) {
      for (let dx = -r; dx <= r && ground < 0; dx++) {
        for (let dz = -r; dz <= r && ground < 0; dz++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const cx = gx + dx, cz = gz + dz;
          if (cx < 0 || cz < 0 || cx >= SX || cz >= SZ) continue;
          if (this.groundY(cx, cz) >= 0) { gx = cx; gz = cz; ground = this.groundY(cx, cz); }
        }
      }
    }
    if (ground < 0) { gx = SX >> 1; gz = SZ >> 1; ground = Math.max(0, this.groundY(gx, gz)); }
    this.x = gx + 0.5; this.y = ground + 1; this.z = gz + 0.5;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.onGround = true;
    this.coyote = 0;
    this.jumpBuf = 0;
  }

  update(dt, input) {
    dt = Math.min(Math.max(dt || 0, 0), MAX_DT);
    input = input || {};
    if (dt === 0) return;

    const yaw = this.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);

    let wx = 0, wz = 0;
    if (input.forward) { wx += fx; wz += fz; }
    if (input.back) { wx -= fx; wz -= fz; }
    if (input.right) { wx += rx; wz += rz; }
    if (input.left) { wx -= rx; wz -= rz; }
    const len = Math.hypot(wx, wz);
    if (len > 0) { wx /= len; wz /= len; }

    const sprint = !!input.sprint;
    const speed = this.fly ? (sprint ? FLY * 1.8 : FLY) : sprint ? SPRINT : WALK;
    const accel = this.fly ? 45 : this.onGround ? GROUND_ACCEL : AIR_ACCEL;
    this.vx = approach(this.vx, wx * speed, accel * dt);
    this.vz = approach(this.vz, wz * speed, accel * dt);

    const jump = !!input.jump;
    if (jump && !this.jumpHeld) this.jumpBuf = JUMP_BUFFER;
    else this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.jumpHeld = jump;
    this.coyote = this.onGround ? COYOTE : Math.max(0, this.coyote - dt);

    if (this.fly) {
      let targetVy = 0;
      if (input.jump) targetVy += FLY_UP;
      if (input.down) targetVy -= FLY_UP;
      this.vy = approach(this.vy, targetVy, 45 * dt);
      this.onGround = false;
    } else if (this.jumpBuf > 0 && (this.onGround || this.coyote > 0)) {
      this.vy = JUMP_SPEED;
      if (sprint && len > 0) { this.vx += fx * 0.4; this.vz += fz * 0.4; }
      this.onGround = false;
      this.jumpBuf = 0;
      this.coyote = 0;
    } else {
      this.vy -= GRAVITY * dt;
      if (this.vy < -TERMINAL) this.vy = -TERMINAL;
    }

    this.onGround = false;
    const mx = this.vx * dt, my = this.vy * dt, mz = this.vz * dt;
    const longest = Math.max(Math.abs(mx), Math.abs(my), Math.abs(mz));
    const parts = Math.max(1, Math.ceil(longest / MAX_SUBSTEP));
    let sx = mx / parts, sy = my / parts, sz = mz / parts;
    for (let i = 0; i < parts; i++) {
      if (this.moveAxis('y', sy)) sy = 0;
      if (this.moveAxis('x', sx)) sx = 0;
      if (this.moveAxis('z', sz)) sz = 0;
    }

    if (!this.onGround && this.vy <= 0) {
      this.onGround = this.hitsBox(
        this.x - HALF, this.y - 0.02, this.z - HALF,
        this.x + HALF, this.y, this.z + HALF);
      if (this.onGround) this.vy = 0;
    }
    if (this.onGround && len === 0 && !this.fly) {
      this.vx = approach(this.vx, 0, GROUND_FRICTION * dt);
      this.vz = approach(this.vz, 0, GROUND_FRICTION * dt);
    }

    this.x = Math.max(HALF, Math.min(SX - HALF, this.x));
    this.z = Math.max(HALF, Math.min(SZ - HALF, this.z));

    if (this.y < -8) {
      this.respawnAt(this.x, this.z);
    }
  }
}

// Walk a ray through the block grid. Returns the first solid block hit, or null.
export function raycast(world, ox, oy, oz, dx, dy, dz, maxDist) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
  const stepY = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
  const stepZ = dz > 0 ? 1 : (dz < 0 ? -1 : 0);
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tMaxX = stepX > 0 ? (x + 1 - ox) / dx : (stepX < 0 ? (ox - x) / -dx : Infinity);
  let tMaxY = stepY > 0 ? (y + 1 - oy) / dy : (stepY < 0 ? (oy - y) / -dy : Infinity);
  let tMaxZ = stepZ > 0 ? (z + 1 - oz) / dz : (stepZ < 0 ? (oz - z) / -dz : Infinity);

  let nx = 0, ny = 0, nz = 0;
  let t = 0;
  for (let i = 0; i < 256 && t <= maxDist; i++) {
    if (y >= 0 && world.solid(x, y, z)) return { x, y, z, nx, ny, nz };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      t = tMaxX; x += stepX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      t = tMaxY; y += stepY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
    } else {
      t = tMaxZ; z += stepZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
    }
  }
  return null;
}
