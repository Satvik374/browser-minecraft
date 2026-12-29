// The pause screen key list must stay true to the keys the code reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROLS, buildKeyList, setMenuMode } from '../src/ui.js';

function keyNames() {
  return CONTROLS.flatMap((row) => row.keys.map((k) => k.toLowerCase()));
}

test('key list names every key the game reads', () => {
  const names = keyNames();
  for (const key of ['w', 'a', 's', 'd', 'space', 'shift', 'f', 'esc', 'k', 'r', '1', '9']) {
    assert.ok(names.includes(key), `key list is missing ${key}`);
  }
});

test('key list has no duplicate rows', () => {
  const seen = new Set();
  for (const row of CONTROLS) {
    const id = row.keys.join('+').toLowerCase() + '|' + row.action.toLowerCase();
    assert.ok(!seen.has(id), `duplicate row: ${id}`);
    seen.add(id);
  }
});

test('buildKeyList writes one row per control', () => {
  // A four-line stand-in for the browser DOM: just enough to count rows.
  globalThis.document = {
    createElement: () => ({ children: [], appendChild(child) { this.children.push(child); } }),
  };
  const rows = [];
  const container = {
    set innerHTML(_) { rows.length = 0; },
    appendChild(li) { rows.push(li); },
  };
  buildKeyList(container);
  assert.equal(rows.length, CONTROLS.length);
  assert.equal(rows[0].children.length, 2);
  delete globalThis.document;
});

test('setMenuMode renames the menu after the first play', () => {
  const title = { textContent: '' };
  const menu = { classList: { toggle() {} }, querySelector: () => title };
  const button = { textContent: '' };

  setMenuMode(menu, button, true, false);
  assert.equal(title.textContent, 'Browser Minecraft');
  assert.equal(button.textContent, 'Play');

  setMenuMode(menu, button, true, true);
  assert.equal(title.textContent, 'Paused');
  assert.equal(button.textContent, 'Resume');
});
