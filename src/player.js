// First person player: walking, gravity, jumping, flying and box collision.

const HALF = 0.3;
const HEIGHT = 1.8;
export const EYE = 1.62;

export class Player {
  constructor(world, x, y, z) {
    this.world = world;
    this.x = x; this.y = y; this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0; this.pitch = 0;
    this.onGround = false;
    this.fly = false;
  }

  overlaps(px, py, pz) {
    const x0 = Math.floor(px - HALF), x1 = Math.floor(px + HALF);
    const y0 = Math.floor(py), y1 = Math.floor(py + HEIGHT - 0.001);
    const z0 = Math.floor(pz - HALF), z1 = Math.floor(pz + HALF);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (this.world.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  step(axis, amount) {
    if (amount === 0) return;
    const old = this[axis];
    this[axis] += amount;
    if (this.overlaps(this.x, this.y, this.z)) {
      this[axis] = old;
      if (axis === 'y') {
        if (amount < 0) this.onGround = true;
        this.vy = 0;
      } else if (axis === 'x') this.vx = 0;
      else this.vz = 0;
    }
  }

  update(dt, input) {
    dt = Math.min(dt, 0.05);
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

    const speed = this.fly ? 11 : input.sprint ? 6.4 : 4.5;
    this.vx = wx * speed;
    this.vz = wz * speed;

    if (this.fly) {
      this.vy = 0;
      if (input.jump) this.vy = 8;
      if (input.down) this.vy = -8;
      this.onGround = false;
    } else {
      this.vy -= 26 * dt;
      if (this.vy < -45) this.vy = -45;
      if (input.jump && this.onGround) {
        this.vy = 8.6;
        this.onGround = false;
      }
    }

    this.onGround = false;
    this.step('x', this.vx * dt);
    this.step('z', this.vz * dt);
    this.step('y', this.vy * dt);

    this.x = Math.max(HALF, Math.min(96 - HALF, this.x));
    this.z = Math.max(HALF, Math.min(96 - HALF, this.z));
    if (this.y < -20) { this.y = 40; this.vy = 0; }
  }
}

// Walk a ray through the block grid. Returns the first solid block hit, or null.
export function raycast(world, ox, oy, oz, dx, dy, dz, maxDist) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tMaxX = dx !== 0 ? ((dx > 0 ? x + 1 - ox : ox - x) * tDeltaX) : Infinity;
  let tMaxY = dy !== 0 ? ((dy > 0 ? y + 1 - oy : oy - y) * tDeltaY) : Infinity;
  let tMaxZ = dz !== 0 ? ((dz > 0 ? z + 1 - oz : oz - z) * tDeltaZ) : Infinity;

  let nx = 0, ny = 0, nz = 0;
  let t = 0;
  for (let i = 0; i < 256 && t <= maxDist; i++) {
    if (world.get(x, y, z) !== 0) return { x, y, z, nx, ny, nz };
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
