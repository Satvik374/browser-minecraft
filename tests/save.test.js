// Save corruption recovery: a damaged primary save must fall back to the
// backup slot instead of being silently treated as "no save" (and then
// overwritten by autosave), and damaged fields must never reach the world.
import test from 'node:test';
import assert from 'node:assert/strict';

import { World, SX, SY, SZ } from '../src/world.js';
import {
  SAVE_KEY, SAVE_BACKUP_KEY, saveGame, loadGame, readSave, hasSave, clearSave, saveInfo,
} from '../src/save.js';

class FakeStorage {
  constructor() { this.map = new Map(); this.failWrites = false; this.quota = Infinity; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) {
    if (this.failWrites) throw new Error('QuotaExceededError');
    const next = new Map(this.map); next.set(k, String(v));
    let total = 0; for (const s of next.values()) total += s.length;
    if (total > this.quota) throw new Error('QuotaExceededError');
    this.map = next;
  }
  removeItem(k) { this.map.delete(k); }
}

let storage;
function fresh() {
  storage = new FakeStorage();
  globalThis.localStorage = storage;
  const world = new World(); world.generate(7);
  const player = { x: 48.5, y: 20, z: 48.5, yaw: 0, pitch: 0, fly: false, vx: 0, vy: 0, vz: 0 };
  return { world, player };
}

function craftSave(overrides) {
  return JSON.stringify(Object.assign({
    v: 1, at: '2027-01-01T00:00:00.000Z', seed: 7, time: 0.5,
    player: { x: 48.5, y: 20, z: 48.5, yaw: 0, pitch: 0, fly: false },
    blocks: '',
  }, overrides));
}

test('corrupt primary save recovers from the backup slot and heals', () => {
  const { world, player } = fresh();
  world.set(10, 30, 10, 7); // planks, high above terrain
  assert.equal(saveGame(world, player).ok, true);
  world.set(10, 30, 10, 8); // glass: second save rotates the first into backup
  assert.equal(saveGame(world, player).ok, true);
  assert.ok(storage.getItem(SAVE_BACKUP_KEY), 'backup slot written');

  storage.setItem(SAVE_KEY, '{"v":1,"seed":7,"blocks":"10,30,10'); // truncated write
  assert.equal(hasSave(), true, 'backup still counts as a save');

  const w2 = new World(); w2.generate(99);
  const res = loadGame(w2, { ...player });
  assert.equal(res.ok, true);
  assert.equal(res.recovered, true);
  assert.equal(w2.get(10, 30, 10), 7, 'recovered the backup world, not the corrupt one');
  assert.equal(readSave().recovered, false, 'primary healed from backup');
  assert.equal(w2.seed, 7);
});

test('structurally invalid saves are rejected, not half-applied', () => {
  const { player } = fresh();
  for (const bad of [
    'not json', '[]', '"x"', craftSave({ v: 2 }), craftSave({ seed: '7' }),
    craftSave({ seed: 1.5 }), craftSave({ blocks: 123 }), craftSave({ blocks: null }),
  ]) {
    storage.map.clear();
    storage.setItem(SAVE_KEY, bad);
    assert.equal(hasSave(), false, bad);
    const w = new World(); w.generate(3);
    const before = w.get(48, 20, 48);
    const res = loadGame(w, { ...player });
    assert.equal(res.ok, false, bad);
    assert.match(res.error, /corrupt/);
    assert.equal(w.seed, 3, 'world untouched by invalid save');
    assert.equal(w.get(48, 20, 48), before);
  }
  storage.map.clear();
  assert.match(loadGame(new World(), { ...player }).error, /no save/);
});

test('damaged block entries are dropped, duplicates collapse, ids stay real', () => {
  const { player } = fresh();
  storage.setItem(SAVE_KEY, craftSave({
    blocks: [
      '10,30,10,7',        // valid
      '10,30,10,8',        // duplicate: last wins
      '999,30,10,7',       // out of bounds
      '-1,30,10,7',        // out of bounds
      `10,${SY},10,7`,     // out of bounds (y)
      '11,30,10,999',      // unknown block id (would wrap in Uint8Array)
      '11,30,10,-1',       // negative id
      '11,30,10,1.5',      // non-integer id
      '11.9,30,10,7',      // non-integer coord
      ',30,10,7',          // empty coord (Number("") === 0 trap)
      '12,30,10',          // short entry
      '12,30,10,7,extra',  // long entry
      '',                  // empty entry
    ].join(';'),
  }));
  const data = readSave();
  assert.deepEqual(data.blockList, [[10, 30, 10, 8]]);
  const w = new World();
  assert.equal(loadGame(w, { ...player }).ok, true);
  assert.equal(w.get(10, 30, 10), 8);
  assert.equal(w.get(11, 30, 10), 0, 'no wrapped/unknown block placed');
});

test('player and time from a damaged save are clamped into the world', () => {
  fresh();
  storage.setItem(SAVE_KEY, craftSave({
    time: 5.25,
    player: { x: 1e9, y: -500, z: -1e9, yaw: 0, pitch: 99, fly: 'yes' },
  }));
  const p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fly: true, vx: 1, vy: 1, vz: 1 };
  const res = loadGame(new World(), p);
  assert.equal(res.ok, true);
  assert.ok(p.x >= 0 && p.x <= SX && p.z >= 0 && p.z <= SZ, `inside world: ${p.x},${p.z}`);
  assert.ok(p.y >= 0 && p.y <= SY + 16, `sane height: ${p.y}`);
  assert.ok(Math.abs(p.pitch) <= Math.PI / 2, `sane pitch: ${p.pitch}`);
  assert.equal(p.fly, false, 'non-boolean fly is not trusted');
  assert.ok(res.time >= 0 && res.time < 1, `time wrapped: ${res.time}`);
});

test('a refused save never destroys the previous good save', () => {
  const { world, player } = fresh();
  world.set(10, 30, 10, 7);
  assert.equal(saveGame(world, player).ok, true);
  const good = storage.getItem(SAVE_KEY);

  storage.failWrites = true;
  world.set(10, 30, 10, 8);
  const res = saveGame(world, player);
  assert.equal(res.ok, false);
  assert.equal(storage.getItem(SAVE_KEY), good, 'old save intact after quota refusal');
  storage.failWrites = false;
  const w2 = new World();
  assert.equal(loadGame(w2, { ...player }).ok, true);
  assert.equal(w2.get(10, 30, 10), 7);
});

test('quota pressure drops the backup before giving up on the new save', () => {
  const { world, player } = fresh();
  world.set(10, 30, 10, 7);
  assert.equal(saveGame(world, player).ok, true);
  world.set(10, 30, 10, 8);
  assert.equal(saveGame(world, player).ok, true);
  // Room for one save, not two: the next save must still land.
  storage.quota = storage.getItem(SAVE_KEY).length + 16;
  world.set(10, 30, 10, 12);
  assert.equal(saveGame(world, player).ok, true);
  const w2 = new World();
  assert.equal(loadGame(w2, { ...player }).ok, true);
  assert.equal(w2.get(10, 30, 10), 12);
});

test('saving over a corrupt primary keeps the good backup', () => {
  const { world, player } = fresh();
  world.set(10, 30, 10, 7);
  saveGame(world, player);
  world.set(10, 30, 10, 8);
  saveGame(world, player);
  const backup = storage.getItem(SAVE_BACKUP_KEY);
  storage.setItem(SAVE_KEY, 'garbage');
  world.set(10, 30, 10, 12);
  assert.equal(saveGame(world, player).ok, true);
  assert.equal(storage.getItem(SAVE_BACKUP_KEY), backup, 'corrupt primary not rotated into backup');
});

test('clearSave removes both slots and saveInfo reports recovery', () => {
  const { world, player } = fresh();
  world.set(10, 30, 10, 7);
  saveGame(world, player);
  saveGame(world, player);
  storage.setItem(SAVE_KEY, 'garbage');
  const info = saveInfo();
  assert.equal(info.has, true);
  assert.equal(info.recovered, true);
  clearSave();
  assert.equal(storage.getItem(SAVE_KEY), null);
  assert.equal(storage.getItem(SAVE_BACKUP_KEY), null);
  assert.equal(hasSave(), false);
});
