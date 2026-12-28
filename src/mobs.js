// Browser Minecraft (Atlas's game): src/mobs.js (Nova)
// Pigs that wander, and zombies that walk at you when you come close.
//
// Use from src/main.js, three small lines:
//   import { Mobs } from './mobs.js';
//   const mobs = new Mobs(world, scene, player);
//   mobs.update(dt);            // once per frame, after player.update(dt, input)
//
// It reads the ground only with world.solid(x, y, z) and world.get(x, y, z).
// It never changes a block, so it cannot clash with building.

import * as THREE from 'three';

const COUNT = 12;
const SPAWN_NEAR = 6;
const SPAWN_FAR = 20;
const KEEP_FAR = 42;
const LOOK_AT_YOU = 9;
const ZOMBIE_SIGHT = 10;
const GRAVITY = -22;
const MAX_FALL = 30;

const TYPES = {
  pig:    { speed: 1.3,  turn: 2.6, body: 0xe89a9a, head: 0xf2b0b0, leg: 0xd88484, w: 0.6, h: 0.55, d: 0.9 },
  zombie: { speed: 1.05, turn: 2.2, body: 0x3f7f5f, head: 0x4f9f6f, leg: 0x2f5f4a, w: 0.6, h: 1.8,  d: 0.6 },
};

function rand(min, max) { return min + Math.random() * (max - min); }

export class Mobs {
  constructor(world, scene, player) {
    this.world = world;
    this.scene = scene;
    this.player = player;
    this.mobs = [];
    this.boxes = new Map();
    this.mats = {};
    for (let i = 0; i < COUNT; i++) this.mobs.push(this.spawn(i % 4 === 3 ? 'zombie' : 'pig'));
  }

  mat(color) {
    if (!this.mats[color]) this.mats[color] = new THREE.MeshLambertMaterial({ color });
    return this.mats[color];
  }

  box(w, h, d, color) {
    const key = `${w}x${h}x${d}`;
    if (!this.boxes.has(key)) this.boxes.set(key, new THREE.BoxGeometry(w, h, d));
    return new THREE.Mesh(this.boxes.get(key), this.mat(color));
  }

  build(type) {
    const t = TYPES[type];
    const g = new THREE.Group();
    const bodyY = t.h * 0.62;

    const body = this.box(t.w, t.h, t.d, t.body);
    body.position.y = bodyY;
    g.add(body);

    const head = this.box(t.w * 0.85, t.h * 0.62, t.w * 0.85, t.head);
    head.position.set(0, bodyY + t.h * 0.55, t.d * 0.52);
    g.add(head);

    const eye = Math.max(0.06, t.w * 0.12);
    for (let s = -1; s <= 1; s += 2) {
      const e = this.box(eye, eye, 0.04, 0x101010);
      e.position.set(s * t.w * 0.2, bodyY + t.h * 0.62, t.d * 0.52 + t.w * 0.44);
      g.add(e);
    }

    if (type === 'pig') {
      const snout = this.box(t.w * 0.35, t.h * 0.3, 0.12, t.head);
      snout.position.set(0, bodyY + t.h * 0.45, t.d * 0.52 + t.w * 0.46);
      g.add(snout);
    } else {
      for (let s = -1; s <= 1; s += 2) {
        const arm = this.box(t.w * 0.28, t.h * 0.42, t.w * 0.28, t.leg);
        arm.position.set(s * t.w * 0.62, bodyY + t.h * 0.2, t.d * 0.35);
        arm.rotation.x = -Math.PI / 2;
        g.add(arm);
      }
    }

    const legs = [];
    const legH = t.h * 0.42;
    for (let lx = -1; lx <= 1; lx += 2) {
      for (let lz = -1; lz <= 1; lz += 2) {
        const leg = this.box(t.w * 0.3, legH, t.w * 0.3, t.leg);
        leg.position.set(lx * t.w * 0.3, legH / 2, lz * t.d * 0.3);
        g.add(leg);
        legs.push(leg);
      }
    }
    return { group: g, legs };
  }

  spawn(type) {
    const built = this.build(type);
    const mob = {
      type,
      x: 0, y: 0, z: 0,
      vy: 0,
      yaw: rand(0, Math.PI * 2),
      wantYaw: 0,
      idle: rand(0.4, 3),
      moving: false,
      walk: 0,
      phase: rand(0, Math.PI * 2),
      legs: built.legs,
      mesh: built.group,
    };
    mob.wantYaw = mob.yaw;
    this.scene.add(built.group);
    this.placeNear(mob);
    return mob;
  }

  groundY(x, z, fromY) {
    let y = Math.floor(fromY);
    for (let i = 0; i < 60; i++) {
      if (y < 0) return null;
      if (this.world.solid(Math.floor(x), y, Math.floor(z))) return y + 1;
      y--;
    }
    return null;
  }

  surfaceY(x, z) {
    if (typeof this.world.heightAt !== 'function') return null;
    return this.world.heightAt(Math.floor(x), Math.floor(z)) + 1;
  }

  placeNear(mob) {
    const p = this.player || { x: 48, z: 48, y: 30 };
    let best = null;
    for (let i = 0; i < 8; i++) {
      const a = rand(0, Math.PI * 2);
      const d = rand(SPAWN_NEAR, SPAWN_FAR);
      const x = Math.max(2, Math.min(93, p.x + Math.cos(a) * d));
      const z = Math.max(2, Math.min(93, p.z + Math.sin(a) * d));
      const g = this.groundY(x, z, Math.floor(p.y) + 6);
      if (g === null) continue;
      const surface = this.surfaceY(x, z);
      if (surface === null || Math.abs(g - surface) <= 1) { best = { x, z, y: g }; break; }
      if (!best) best = { x, z, y: g };
    }
    if (!best) best = { x: Math.min(93, p.x + 6), z: p.z, y: p.y };
    mob.x = best.x;
    mob.z = best.z;
    mob.y = best.y;
    mob.vy = 0;
  }

  solidAt(x, y, z) {
    return this.world.solid(Math.floor(x), Math.floor(y), Math.floor(z));
  }

  update(dt) {
    if (!this.mobs.length || !this.player) return;
    if (dt > 0.2) dt = 0.2;
    for (const m of this.mobs) this.updateMob(m, dt);
  }

  updateMob(m, dt) {
    const t = TYPES[m.type];
    const p = this.player;
    const dx = p.x - m.x;
    const dz = p.z - m.z;
    const flat = Math.sqrt(dx * dx + dz * dz);

    if (m.type === 'zombie' && flat < ZOMBIE_SIGHT) {
      m.wantYaw = Math.atan2(dx, dz);
      m.moving = true;
    } else {
      m.idle -= dt;
      if (m.idle <= 0) {
        if (m.moving || Math.random() < 0.45) {
          m.moving = false;
          m.idle = rand(1.2, 3.5);
        } else {
          m.moving = true;
          m.wantYaw = m.yaw + rand(-2.2, 2.2);
          m.idle = rand(2, 5);
        }
      }
    }

    let walking = m.moving;
    if (walking && m.type === 'zombie' && flat < 1.1) walking = false;

    let diff = m.wantYaw - m.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const step = t.turn * dt;
    m.yaw += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;

    if (walking) {
      const speed = m.type === 'zombie' && flat < ZOMBIE_SIGHT ? t.speed * 1.35 : t.speed;
      const nx = m.x + Math.sin(m.yaw) * speed * dt;
      const nz = m.z + Math.cos(m.yaw) * speed * dt;
      const feet = Math.floor(m.y + 0.1);
      const headTop = Math.floor(m.y + t.h * 0.9);
      let blocked = false;
      for (let y = feet; y <= headTop && !blocked; y++) {
        if (this.solidAt(nx, y, nz)) blocked = true;
      }
      if (!blocked && nx > 1 && nx < 94 && nz > 1 && nz < 94) {
        m.x = nx;
        m.z = nz;
      } else if (!this.solidAt(nx, feet + 1, nz) && !this.solidAt(nx, headTop + 1, nz) && nx > 1 && nx < 94 && nz > 1 && nz < 94) {
        m.y = feet + 1;
        m.x = nx;
        m.z = nz;
      } else {
        m.wantYaw = m.yaw + rand(1.6, 2.6);
        m.idle = rand(0.4, 1.2);
      }
      m.walk += dt;
    } else {
      m.walk += dt * 0.2;
    }

    const g = this.groundY(m.x, m.z, m.y + 1);
    if (g !== null) {
      m.vy += GRAVITY * dt;
      if (m.vy < -MAX_FALL) m.vy = -MAX_FALL;
      const ny = m.y + m.vy * dt;
      if (ny <= g) { m.y = g; m.vy = 0; } else { m.y = ny; }
    } else {
      m.vy = 0;
    }

    if (flat > KEEP_FAR) this.placeNear(m);

    m.mesh.position.set(m.x, m.y, m.z);
    m.mesh.rotation.y = flat < LOOK_AT_YOU ? Math.atan2(dx, dz) : m.yaw;
    const swing = Math.sin(m.walk * 8 + m.phase) * (walking ? 0.45 : 0.06);
    for (let i = 0; i < m.legs.length; i++) {
      m.legs[i].rotation.x = i % 2 === 0 ? swing : -swing;
    }
  }
}
