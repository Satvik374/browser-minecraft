// The health bar: 20 points, five hearts, four points a heart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHealth } from '../src/ui.js';

function fakeContainer() {
  const el = {
    children: [],
    set innerHTML(v) { if (v === '') el.children.length = 0; },
    appendChild(child) { el.children.push(child); },
  };
  globalThis.document = { createElement: () => ({ textContent: '', className: '' }) };
  return el;
}

test('full health is five full hearts', () => {
  const c = fakeContainer();
  buildHealth(c, 20, 20);
  assert.equal(c.children.length, 5);
  assert.deepEqual(c.children.map((h) => h.className), ['on', 'on', 'on', 'on', 'on']);
});

test('one hit takes the last heart down to half', () => {
  const c = fakeContainer();
  buildHealth(c, 20, 20);
  buildHealth(c, 17, 20);
  assert.deepEqual(c.children.map((h) => h.className), ['on', 'on', 'on', 'on', 'half']);
});

test('zero health turns every heart off', () => {
  const c = fakeContainer();
  buildHealth(c, 20, 20);
  buildHealth(c, 0, 20);
  assert.deepEqual(c.children.map((h) => h.className), ['off', 'off', 'off', 'off', 'off']);
});

test('the bar is built once, not rebuilt every frame', () => {
  const c = fakeContainer();
  buildHealth(c, 20, 20);
  const first = c.children.slice();
  buildHealth(c, 11, 20);
  assert.equal(c.children.length, 5);
  assert.ok(c.children.every((h, i) => h === first[i]));
});
