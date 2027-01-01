// Browser Minecraft: src/save.js (Mercury)
// Save and load the game in localStorage, plus day and night.
//
// A save keeps the seed, the time of day, the player and every block that is
// different from a freshly generated world with the same seed. So the file stays
// small: 96 x 48 x 96 is 442,368 blocks, but a save is only the ones you changed.
//
// Use it from src/main.js:
//   import { saveGame, loadGame, hasSave, clearSave, saveInfo, DayNight } from './save.js';
//   const night = new DayNight({ scene, sun, material });
//   night.update(dt, paused);
//   saveGame(world, player);
//   loadGame(world, player);
//
// The game saves itself every 30 seconds when something changed, and when the
// tab goes away. Keys: F5 saves now, F9 loads. Pass onSave / onLoad callbacks
// to startAutoSave when the caller needs to rebuild its scene after a save key.
//
// Corruption recovery: the previous good save is kept in a backup slot
// (SAVE_BACKUP_KEY). Loads validate the save strictly, fall back to the
// backup when the primary is damaged, and heal the primary from it; a
// refused (quota) write never destroys the previous save.

import { SX, SY, SZ } from './world.js';
import { BLOCKS } from './blocks.js';

export const SAVE_KEY = 'bmc.save.v1';
// The previous good save lives here. If the primary slot is ever damaged
// (truncated write, hand-edited, an older build), load falls back to this
// copy instead of treating the game as never saved and letting autosave
// overwrite the only copy.
export const SAVE_BACKUP_KEY = 'bmc.save.v1.bak';
const VERSION = 1;
// A diff can hold at most one entry per block in the world.
const MAX_BLOCK_ENTRIES = SX * SY * SZ;

let auto = null;

function ls() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    return null;
  }
}

// ---------- the difference between the world and its own seed ----------
export function diffFromSeed(world) {
  const seed = world.seed | 0;
  const base = new (world.constructor)();
  base.generate(seed);
  const out = [];
  for (let y = 0; y < SY; y++) {
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        const now = world.get(x, y, z);
        if (now !== base.get(x, y, z)) out.push([x, y, z, now]);
      }
    }
  }
  return out;
}

function packDiff(blocks) {
  return blocks.map((b) => b[0] + ',' + b[1] + ',' + b[2] + ',' + b[3]).join(';');
}

const INT = /^-?\d+$/;

function unpackDiff(text) {
  // Strict on purpose: a damaged entry is dropped, never repaired into a
  // block the player did not place. Coordinates must be inside the world
  // and ids must be real blocks (world storage is a Uint8Array, so an id
  // like 999 would silently wrap to an unknown block).
  const byCell = new Map();
  if (!text) return [];
  const parts = String(text).split(';');
  if (parts.length > MAX_BLOCK_ENTRIES) return null;
  for (const part of parts) {
    if (!part) continue;
    const n = part.split(',');
    if (n.length !== 4 || !n.every((v) => INT.test(v))) continue;
    const x = Number(n[0]), y = Number(n[1]), z = Number(n[2]), id = Number(n[3]);
    if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) continue;
    if (id < 0 || id >= BLOCKS.length) continue;
    byCell.set(x + SX * (z + SZ * y), [x, y, z, id]); // duplicates: last wins
  }
  return [...byCell.values()];
}

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

// Parse and validate one save slot. Returns null for anything structurally
// wrong (bad JSON, wrong version, non-integer seed, non-string blocks);
// salvageable fields (player, time) are clamped back into the world.
function parseSave(text) {
  if (!text || typeof text !== 'string') return null;
  let data;
  try { data = JSON.parse(text); } catch (e) { return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.v !== VERSION) return null;
  if (!Number.isInteger(data.seed)) return null;
  if (typeof data.blocks !== 'string') return null;
  const blockList = unpackDiff(data.blocks);
  if (!blockList) return null;
  data.seed = data.seed | 0;
  data.blockList = blockList;
  data.at = typeof data.at === 'string' ? data.at : null;
  data.time = Number.isFinite(data.time)
    ? (data.time >= 0 && data.time < 1 ? data.time : ((data.time % 1) + 1) % 1)
    : null;
  const p = data.player;
  if (p && typeof p === 'object' && !Array.isArray(p)
      && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) {
    data.player = {
      x: clamp(p.x, 0, SX),
      y: clamp(p.y, 0, SY + 16),
      z: clamp(p.z, 0, SZ),
      yaw: Number.isFinite(p.yaw) ? p.yaw : 0,
      pitch: clamp(Number.isFinite(p.pitch) ? p.pitch : 0, -Math.PI / 2, Math.PI / 2),
      fly: p.fly === true,
    };
  } else {
    data.player = null;
  }
  return data;
}

function readSlot(storage, key) {
  try { return storage.getItem(key); } catch (e) { return null; }
}

function playerData(player) {
  if (!player) return null;
  return {
    x: +(+player.x).toFixed(3),
    y: +(+player.y).toFixed(3),
    z: +(+player.z).toFixed(3),
    yaw: +(+player.yaw || 0).toFixed(4),
    pitch: +(+player.pitch || 0).toFixed(4),
    fly: Boolean(player.fly),
  };
}

// ---------- save ----------
export function saveGame(world, player, opts) {
  const o = opts || {};
  const storage = ls();
  if (!storage) return { ok: false, error: 'no localStorage' };
  if (!world) return { ok: false, error: 'no world' };

  let blocks;
  try {
    blocks = diffFromSeed(world);
  } catch (e) {
    return { ok: false, error: 'could not compare the world: ' + e.message };
  }

  const data = {
    v: VERSION,
    at: new Date().toISOString(),
    seed: world.seed | 0,
    time: typeof o.time === 'number' ? +o.time.toFixed(4) : null,
    player: playerData(player),
    blocks: packDiff(blocks),
  };

  let text;
  try {
    text = JSON.stringify(data);
  } catch (e) {
    return { ok: false, error: 'could not pack the save: ' + e.message };
  }

  // Rotate the current save into the backup slot first, but only if it is
  // still valid: a corrupt primary must never overwrite the good backup.
  // The primary is never removed to make room, so a refused write leaves
  // the previous save intact and loadable.
  const previous = readSlot(storage, SAVE_KEY);
  if (previous && parseSave(previous)) {
    try { storage.setItem(SAVE_BACKUP_KEY, previous); } catch (e) { /* backup is best-effort */ }
  }
  try {
    storage.setItem(SAVE_KEY, text);
  } catch (e) {
    // Quota: the backup is the expendable copy. Drop it and retry once.
    try {
      storage.removeItem(SAVE_BACKUP_KEY);
      storage.setItem(SAVE_KEY, text);
    } catch (e2) {
      return { ok: false, error: 'the browser refused the save: ' + e2.message };
    }
  }
  if (readSlot(storage, SAVE_KEY) !== text) {
    // A silently truncated write: put the previous save back if we have it.
    const backup = readSlot(storage, SAVE_BACKUP_KEY);
    try {
      if (backup && parseSave(backup)) storage.setItem(SAVE_KEY, backup);
    } catch (e) { /* load will still recover from the backup slot */ }
    return { ok: false, error: 'the browser stored a damaged save' };
  }
  return { ok: true, blocks: blocks.length, bytes: text.length };
}

// ---------- load ----------
export function readSave() {
  const storage = ls();
  if (!storage) return null;
  const primary = parseSave(readSlot(storage, SAVE_KEY));
  if (primary) { primary.recovered = false; return primary; }
  const backupText = readSlot(storage, SAVE_BACKUP_KEY);
  const backup = parseSave(backupText);
  if (backup) { backup.recovered = true; backup.backupText = backupText; return backup; }
  return null;
}

export function loadGame(world, player) {
  if (!world) return { ok: false, error: 'no world' };
  const data = readSave();
  if (!data) {
    const storage = ls();
    const damaged = storage && (readSlot(storage, SAVE_KEY) || readSlot(storage, SAVE_BACKUP_KEY));
    return { ok: false, error: damaged ? 'the save in this browser is corrupt' : 'no save in this browser yet' };
  }

  world.generate(data.seed);
  for (const b of data.blockList) world.set(b[0], b[1], b[2], b[3]);

  if (player && data.player) {
    const p = data.player;
    player.x = p.x;
    player.y = p.y;
    player.z = p.z;
    player.yaw = p.yaw;
    player.pitch = p.pitch;
    player.fly = p.fly;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
  }

  if (data.recovered) {
    // Heal the primary slot so the next autosave rotation starts from a
    // valid save again. Best-effort: the backup remains either way.
    const storage = ls();
    try { if (storage) storage.setItem(SAVE_KEY, data.backupText); } catch (e) {}
  }

  return {
    ok: true,
    blocks: data.blockList.length,
    seed: data.seed,
    time: data.time,
    at: data.at || null,
    recovered: data.recovered === true,
  };
}

export function hasSave() {
  return readSave() !== null;
}

export function saveInfo() {
  const data = readSave();
  if (!data) return { ok: false, has: false };
  const storage = ls();
  const slot = data.recovered ? SAVE_BACKUP_KEY : SAVE_KEY;
  const bytes = storage ? (readSlot(storage, slot) || '').length : 0;
  return {
    ok: true,
    has: true,
    at: data.at || null,
    blocks: data.blockList.length,
    seed: data.seed,
    time: data.time,
    bytes,
    recovered: data.recovered === true,
  };
}

export function clearSave() {
  const storage = ls();
  try {
    if (storage) {
      storage.removeItem(SAVE_KEY);
      storage.removeItem(SAVE_BACKUP_KEY);
    }
  } catch (e) {}
  if (auto) auto.dirty = false;
  return { ok: true };
}

// ---------- day and night ----------
const SKY_DAY = { r: 0.53, g: 0.81, b: 0.92 };
const SKY_NIGHT = { r: 0.04, g: 0.06, b: 0.13 };
const SKY_DUSK = { r: 0.99, g: 0.62, b: 0.36 };

function mix(a, b, t) {
  return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t };
}

export class DayNight {
  constructor(opts) {
    const o = opts || {};
    this.scene = o.scene || null;
    this.sun = o.sun || null;
    this.material = o.material || null;
    this.daySeconds = Number.isFinite(o.daySeconds) ? o.daySeconds : 600;
    this.time = Number.isFinite(o.start) ? o.start : 0.32;
    this.night = typeof o.night === 'boolean' ? o.night : true;
    this.apply();
  }

  setTime(t) {
    if (!Number.isFinite(t)) return;
    this.time = ((t % 1) + 1) % 1;
    this.apply();
  }

  update(dt, paused) {
    if (paused || !this.night) return;
    this.time = (this.time + dt / this.daySeconds) % 1;
    this.apply();
  }

  clock() {
    const h = Math.floor(this.time * 24);
    const m = Math.floor((this.time * 24 - h) * 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  isNight() {
    const height = Math.sin((this.time - 0.25) * Math.PI * 2);
    return height < -0.1;
  }

  apply() {
    const height = Math.sin((this.time - 0.25) * Math.PI * 2);
    const day = Math.max(0, Math.min(1, (height + 0.18) / 0.62));
    const dusk = Math.max(0, 1 - Math.abs(height) * 4);

    let sky = mix(SKY_NIGHT, SKY_DAY, day);
    sky = mix(sky, SKY_DUSK, dusk * 0.5);

    const s = this.scene;
    if (s) {
      if (s.background && typeof s.background.setRGB === 'function') s.background.setRGB(sky.r, sky.g, sky.b);
      if (s.background && typeof s.background.setHex === 'function' && !s.background.isColor) s.background.setHex(0x87ceeb);
      if (s.fog && s.fog.color && typeof s.fog.color.setRGB === 'function') s.fog.color.setRGB(sky.r, sky.g, sky.b);
    }
    if (this.sun && this.sun.position && typeof this.sun.position.set === 'function') {
      const r = 90;
      this.sun.position.set(Math.cos((this.time - 0.25) * Math.PI * 2) * r, Math.sin((this.time - 0.25) * Math.PI * 2) * r, 30);
    }
    if (this.material && this.material.color && typeof this.material.color.setRGB === 'function') {
      const tint = 0.28 + 0.72 * day;
      this.material.color.setRGB(tint, tint, Math.min(1, tint + 0.05));
    }
    if (this.sun && 'intensity' in this.sun) this.sun.intensity = 0.15 + 1.05 * day;
  }
}

// ---------- autosave ----------
export class AutoSave {
  constructor(world, player, opts) {
    const o = opts || {};
    this.world = world;
    this.player = player;
    this.every = Number.isFinite(o.every) ? o.every : 30;
    this.time = typeof o.time === 'function' ? o.time : null;
    this.timer = 0;
    this.dirty = true;
    this.lastResult = null;
    this.onSave = typeof o.onSave === 'function' ? o.onSave : null;
    this.onLoad = typeof o.onLoad === 'function' ? o.onLoad : null;
    this.bind();
  }

  markDirty() {
    this.dirty = true;
  }

  save(quiet) {
    const t = this.time ? this.time() : null;
    const res = saveGame(this.world, this.player, { time: t });
    this.lastResult = res;
    if (res.ok) this.dirty = false;
    if (this.onSave) {
      try {
        this.onSave(res, quiet);
      } catch (e) {}
    }
    return res;
  }

  load(quiet) {
    const res = loadGame(this.world, this.player);
    if (res.ok) this.dirty = false;
    if (this.onLoad) {
      try {
        this.onLoad(res, quiet);
      } catch (e) {}
    }
    return res;
  }

  update(dt) {
    this.timer += dt;
    if (this.timer < this.every) return;
    this.timer = 0;
    if (this.dirty) this.save(true);
  }

  bind() {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    window.addEventListener('pagehide', () => {
      if (this.dirty) this.save(true);
    });
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && this.dirty) this.save(true);
      });
    }
    window.addEventListener('keydown', (ev) => {
      if (ev.repeat) return;
      if (ev.code === 'F5') {
        ev.preventDefault();
        this.save(false);
      } else if (ev.code === 'F9') {
        ev.preventDefault();
        this.load(false);
      }
    });
  }
}

export function startAutoSave(world, player, opts) {
  auto = new AutoSave(world, player, opts);
  return auto;
}
