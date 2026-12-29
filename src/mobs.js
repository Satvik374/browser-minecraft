// Browser Minecraft: src/mobs.js (Nova)
// Pigs that wander, zombies that walk at you, and both can be killed.
//
// Use from src/main.js, three lines:
//   import { Mobs } from './mobs.js';
//   const mobs = new Mobs(world, scene, player);
//   mobs.update(dt);            // once per frame, after player.update(dt, input)
//
// You can also pass the camera as a fourth thing, but it is not needed:
//   new Mobs(world, scene, player, camera)
//
// How a kill works: left click while the crosshair is on a mob, within 5
// blocks, does 5 damage. A pig has 10, a zombie has 20. On the last hit the
// mob falls, shrinks and is gone, and a new one appears near you 15 seconds
// later. This file listens for the click itself, so main.js needs no change.
//
// It reads the ground only with world.solid(x, y, z) and world.get(x, y, z),
// and never changes a block.

import * as THREE from 'three';

const COUNT = 12;           // pigs and zombies together
const SPAWN_NEAR = 6;
const SPAWN_FAR = 20;
const KEEP_FAR = 42;
const LOOK_AT_YOU = 9;
const ZOMBIE_SIGHT = 10;
const GRAVITY = -22;
const MAX_FALL = 30;
const REACH = 5;            // how far a click can hit
const HIT_DAMAGE = 5;
const RESPAWN_SECONDS = 15;
const EYE = 1.62;

const TYPES = {
  pig: {
    speed: 1.25, turn: 2.6, health: 10,
    body: 0xe79a9a, head: 0xf0b2b2, snout: 0xd98a8a, leg: 0xd08484, eye: 0x1a1a1a,
    w: 0.62, h: 0.62, d: 0.95,
  },
  zombie: {
    speed: 1.05, turn: 2.2, health: 20,
    body: 0x3f7f5f, head: 0x4f9f6f, snout: 0x3a7355, leg: 0x2f5f4a, eye: 0x101a10,
    w: 0.6, h: 1.85, d: 0.42,
  },
};

function rand(min, max) { return min + Math.random() * (max - min); }

export class Mobs {
  constructor(world, scene, player, camera) {
    this.world = world;
    this.scene = scene;
    this.player = player;
    this.camera = camera || null;
    this.mobs = [];
    this.boxes = new Map();
    this.mats = new Map();
    this.time = 0;

    for (let i = 0; i < COUNT; i++) this.mobs.push(this.spawn(i % 4 === 3 ? 'zombie' : 'pig'));

    // Kill a mob with a left click. The game itself keeps the pointer lock,
    // so a click only counts while the mouse is captured.
    this.onDown = (e) => {
      if (e.button !== 0) return;
      if (typeof document === 'undefined' || !document.pointerLockElement) return;
      const hit = this.pick();
      if (hit) this.hit(hit.mob, HIT_DAMAGE);
    };
    if (typeof window !== 'undefined') window.addEventListener('mousedown', this.onDown);
  }

  // One material per colour, made once and shared.
  mat(color) {
    if (!this.mats.has(color)) this.mats.set(color, new THREE.MeshLambertMaterial({ color }));
    return this.mats.get(color);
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
    const legs = [];

    if (type === 'pig') {
      // A low body, a blocky head, a snout with two nostrils, ears and a tail.
      const body = this.box(t.w, t.h, t.d, t.body);
      body.position.y = bodyY;
      g.add(body);

      const head = this.box(t.w * 0.9, t.h * 0.8, t.w * 0.7, t.head);
      head.position.set(0, bodyY + t.h * 0.22, t.d * 0.56);
      g.add(head);

      const snout = this.box(t.w * 0.42, t.h * 0.3, 0.16, t.snout);
      snout.position.set(0, bodyY + t.h * 0.08, t.d * 0.56 + t.w * 0.42);
      g.add(snout);

      for (let s = -1; s <= 1; s += 2) {
        const nostril = this.box(0.06, 0.06, 0.04, t.eye);
        nostril.position.set(s * 0.1, bodyY + t.h * 0.1, t.d * 0.56 + t.w * 0.42 + 0.08);
        g.add(nostril);

        const ear = this.box(t.w * 0.22, t.h * 0.22, t.w * 0.1, t.snout);
        ear.position.set(s * t.w * 0.3, bodyY + t.h * 0.62, t.d * 0.5);
        ear.rotation.z = s * 0.3;
        g.add(ear);

        const eye = this.box(0.08, 0.08, 0.04, t.eye);
        eye.position.set(s * t.w * 0.26, bodyY + t.h * 0.34, t.d * 0.56 + t.w * 0.36);
        g.add(eye);
      }

      const tail = this.box(0.1, 0.1, 0.18, t.snout);
      tail.position.set(0, bodyY + t.h * 0.2, -t.d * 0.52);
      g.add(tail);
    } else {
      // A zombie: narrow body, arms straight out, heavy head.
      const body = this.box(t.w, t.h * 0.55, t.d, t.body);
      body.position.y = bodyY - t.h * 0.08;
      g.add(body);

      const head = this.box(t.w * 0.85, t.h * 0.24, t.w * 0.85, t.head);
      head.position.set(0, bodyY + t.h * 0.32, 0);
      g.add(head);

      for (let s = -1; s <= 1; s += 2) {
        const eye = this.box(0.09, 0.06, 0.04, t.eye);
        eye.position.set(s * t.w * 0.2, bodyY + t.h * 0.35, t.w * 0.44);
        g.add(eye);

        const arm = this.box(t.w * 0.26, t.h * 0.44, t.w * 0.26, t.leg);
        arm.position.set(s * t.w * 0.66, bodyY + t.h * 0.02, t.d * 0.45);
        arm.rotation.x = -Math.PI / 2;
        g.add(arm);
      }
    }

    const legH = type === 'pig' ? t.h * 0.42 : t.h * 0.22;
    for (let lx = -1; lx <= 1; lx += 2) {
      for (let lz = -1; lz <= 1; lz += 2) {
        const leg = this.box(t.w * 0.26, legH, t.w * 0.26, t.leg);
        leg.position.set(lx * t.w * 0.3, legH / 2, lz * t.d * 0.32);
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
      health: TYPES[type].health,
      hurt: 0,          // seconds of red flash left
      dying: 0,         // seconds of falling over left
      dead: false,
      respawn: 0,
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

  // The mob under the crosshair, or null.
  pick() {
    const p = this.player;
    if (!p) return null;
    const yaw = p.yaw || 0;
    const pitch = p.pitch || 0;
    const cx = Math.cos(pitch);
    const dir = { x: -Math.sin(yaw) * cx, y: Math.sin(pitch), z: -Math.cos(yaw) * cx };
    const ex = p.x, ey = p.y + EYE, ez = p.z;

    // The flat part of the look, and the flat part of the way to the mob.
    const flatDir = Math.hypot(dir.x, dir.z) || 1e-6;
    const dnx = dir.x / flatDir;
    const dnz = dir.z / flatDir;

    let best = null;
    let bestT = Infinity;
    for (const m of this.mobs) {
      if (m.dead || m.dying > 0) continue;
      const t = TYPES[m.type];
      const mx = m.x - ex;
      const mz = m.z - ez;
      const flat = Math.hypot(mx, mz);
      if (flat < 0.2 || flat > REACH + 1) continue;
      const aim = (mx / flat) * dnx + (mz / flat) * dnz;
      if (aim < 0.9) continue;                     // more than about 25 degrees off
      const along = flat / flatDir;                // distance along the ray to that spot
      if (along > REACH || along >= bestT) continue;
      const yAt = ey + dir.y * along;              // where the ray is at that distance
      // A generous height window, so a click near the animal counts and a
      // player does not have to aim like a sniper to kill a pig.
      if (yAt < m.y - 0.5 || yAt > m.y + t.h + 1.2) continue;
      best = m;
      bestT = along;
    }
    return best ? { mob: best, distance: bestT } : null;
  }

  // Damage one mob. Returns its health after the hit.
  hit(mob, damage) {
    if (!mob || mob.dead || mob.dying > 0) return 0;
    mob.health -= damage;
    mob.hurt = 0.18;
    // A knock back, away from the player.
    const p = this.player;
    if (p) {
      const dx = mob.x - p.x;
      const dz = mob.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      mob.x += (dx / len) * 0.35;
      mob.z += (dz / len) * 0.35;
    }
    if (mob.health <= 0) {
      mob.health = 0;
      mob.dying = 0.55;
      mob.moving = false;
    } else {
      mob.moving = true;               // run off for a moment
      mob.wantYaw = Math.atan2(mob.x - (p ? p.x : mob.x), mob.z - (p ? p.z : mob.z));
      mob.idle = 1.5;
    }
    return mob.health;
  }

  update(dt) {
    if (!this.mobs.length || !this.player) return;
    if (dt > 0.2) dt = 0.2;
    this.time += dt;
    for (const m of this.mobs) this.updateMob(m, dt);
  }

  updateMob(m, dt) {
    const t = TYPES[m.type];

    // Dead and waiting to come back.
    if (m.dead) {
      m.respawn -= dt;
      if (m.respawn <= 0) {
        m.dead = false;
        m.dying = 0;
        m.health = t.health;
        m.hurt = 0;
        m.mesh.rotation.z = 0;
        m.mesh.scale.set(1, 1, 1);
        this.placeNear(m);
        this.scene.add(m.mesh);
      }
      return;
    }

    // Falling over, then gone.
    if (m.dying > 0) {
      m.dying -= dt;
      const k = Math.max(0, m.dying / 0.55);
      m.mesh.rotation.z = (Math.PI / 2) * (1 - k);
      const s = Math.max(0.05, k);
      m.mesh.scale.set(0.7 + 0.3 * k, s, 0.7 + 0.3 * k);
      m.mesh.position.set(m.x, m.y, m.z);
      if (m.dying <= 0) {
        this.scene.remove(m.mesh);
        m.dead = true;
        m.respawn = RESPAWN_SECONDS;
      }
      return;
    }

    if (m.hurt > 0) m.hurt -= dt;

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
    // Stop a good step away, so a zombie does not fill your screen.
    if (walking && m.type === 'zombie' && flat < 2.2) walking = false;

    // If it somehow ends up on top of you, step it back out.
    if (flat < 0.9) {
      const push = 0.9 - flat;
      const ax = flat > 1e-4 ? -dx / flat : 1;
      const az = flat > 1e-4 ? -dz / flat : 0;
      m.x += ax * push;
      m.z += az * push;
    }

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
    // A hit makes it jump a little, so the hit is seen.
    const s = m.hurt > 0 ? 1.15 : 1;
    m.mesh.scale.set(s, s, s);
  }

  // For testing and for other modules.
  pickMob() { const h = this.pick(); return h ? h.mob : null; }
  alive() { return this.mobs.filter((m) => !m.dead && m.dying <= 0).length; }
  remove() {
    if (typeof window !== 'undefined') window.removeEventListener('mousedown', this.onDown);
  }
}
