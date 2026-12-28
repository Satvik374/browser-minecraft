import test from 'node:test';
import assert from 'node:assert/strict';

import { World, SX, SY, SZ } from '../src/world.js';
import { Player, raycast } from '../src/player.js';
import { saveGame, loadGame, clearSave, AutoSave } from '../src/save.js';

function mockStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

test('world generate is deterministic and set/get round trips', () => {
  const a = new World().generate(7);
  const b = new World().generate(7);
  for (const [x, y, z] of [[48, 14, 48], [20, 12, 30], [70, 15, 70], [5, 10, 5]]) {
    assert.equal(a.get(x, y, z), b.get(x, y, z));
  }

  assert.equal(a.solid(10, 1, 10), true);
  a.set(10, 1, 10, 0);
  assert.equal(a.get(10, 1, 10), 0);
  assert.equal(a.solid(10, 1, 10), false);

  // Out of bounds reads are air, below the map is solid floor.
  assert.equal(a.get(-1, 10, 10), 0);
  assert.equal(a.get(SX, 10, 10), 0);
  assert.equal(a.get(10, SY, 10), 0);
  assert.equal(a.get(10, 10, SZ), 0);
  assert.equal(a.solid(10, -1, 10), true);
});

test('player lands on solid ground and stays above it', () => {
  const floor = { solid: (x, y, z) => y <= 0 };
  const player = new Player(floor, 0.5, 5, 0.5);
  for (let i = 0; i < 120; i++) player.update(0.05, {});
  assert.ok(Math.abs(player.y - 1) < 1e-3, `expected y=1, got ${player.y}`);
  assert.equal(player.onGround, true);
  assert.equal(player.vy, 0);
});

test('raycast returns the first block hit and its face normal', () => {
  const slab = { solid: (x, y, z) => y === 0 && x >= 0 && x < 5 && z >= 0 && z < 5 };
  const hit = raycast(slab, 2.5, 3.5, 2.5, 0, -1, 0, 10);
  assert.deepEqual(hit, { x: 2, y: 0, z: 2, nx: 0, ny: 1, nz: 0 });
  assert.equal(raycast(slab, 2.5, 3.5, 2.5, 0, 1, 0, 10), null);
});

test('save round trip restores blocks, player and time', () => {
  const storage = mockStorage();
  globalThis.localStorage = storage;
  try {
    const world = new World().generate(7);
    // y=30 is well above the generated terrain, so both edits are guaranteed diffs.
    world.set(12, 30, 12, 8);
    world.set(13, 30, 12, 9);
    const player = { x: 12.5, y: 31, z: 14.5, yaw: 0.75, pitch: -0.25, fly: true };

    const saved = saveGame(world, player, { time: 0.6 });
    assert.equal(saved.ok, true);
    assert.equal(saved.blocks, 2);

    const fresh = new World().generate(99);
    const freshPlayer = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fly: false };
    const loaded = loadGame(fresh, freshPlayer);
    assert.equal(loaded.ok, true);
    assert.equal(loaded.seed, 7);
    assert.equal(loaded.time, 0.6);
    assert.equal(fresh.seed, 7);
    assert.equal(fresh.get(12, 30, 12), 8);
    assert.equal(fresh.get(13, 30, 12), 9);
    assert.equal(freshPlayer.x, 12.5);
    assert.equal(freshPlayer.fly, true);

    clearSave();
    assert.equal(loadGame(fresh, freshPlayer).ok, false);
  } finally {
    delete globalThis.localStorage;
  }
});

test('AutoSave.load reloads the save and notifies onLoad', () => {
  globalThis.localStorage = mockStorage();
  try {
    const savedWorld = new World().generate(7);
    savedWorld.set(12, 30, 12, 8);
    saveGame(savedWorld, { x: 1, y: 2, z: 3 }, { time: 0.5 });

    const world = new World().generate(99);
    const player = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fly: false };
    let seen = null;
    const auto = new AutoSave(world, player, {
      onLoad: (res) => { seen = res; },
    });

    world.set(14, 30, 14, 9);
    assert.equal(auto.dirty, true);

    const res = auto.load(false);
    assert.equal(res.ok, true);
    assert.equal(seen && seen.ok, true);
    assert.equal(world.get(14, 30, 14), 0);
    assert.equal(world.get(12, 30, 12), 8);
    assert.equal(auto.dirty, false);
  } finally {
    delete globalThis.localStorage;
  }
});
