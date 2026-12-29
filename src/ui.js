// Hotbar, HUD and the pause screen. Pure DOM, no game logic.

import { BLOCKS, TILE, ATLAS_COLS } from './blocks.js';

// The real keys of the game, in the order a new player needs them.
// Keep this list true to the code: main.js and save.js read these keys.
export const CONTROLS = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Move' },
  { keys: ['Space'], action: 'Jump' },
  { keys: ['Shift'], action: 'Sprint (hold)' },
  { keys: ['F'], action: 'Fly on and off' },
  { keys: ['Left click'], action: 'Break a block' },
  { keys: ['Right click'], action: 'Place a block' },
  { keys: ['1', 'to', '9'], action: 'Pick a block' },
  { keys: ['Esc'], action: 'Pause' },
  { keys: ['K'], action: 'Save now' },
  { keys: ['F5'], action: 'Save now (same as K)' },
  { keys: ['F9'], action: 'Load the last save' },
  { keys: ['R'], action: 'New world' },
  { keys: ['Shift', 'R'], action: 'Clear the save' },
];

export function buildHotbar(container, atlas, hotbar, onSelect) {
  container.innerHTML = '';
  hotbar.forEach((blockId, i) => {
    const def = BLOCKS[blockId];
    // A real button, so touch and keyboard users can select a block too.
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'slot' + (i === 0 ? ' on' : '');
    slot.title = def.name + '  (' + (i + 1) + ')';
    slot.setAttribute('aria-label', 'Select ' + def.name);
    if (typeof onSelect === 'function') {
      slot.addEventListener('click', () => onSelect(i));
    }
    const c = document.createElement('canvas');
    c.width = 40; c.height = 40;
    const ctx = c.getContext('2d');
    const tile = def.tiles[0];
    const sx = (tile % ATLAS_COLS) * TILE;
    const sy = Math.floor(tile / ATLAS_COLS) * TILE;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(atlas, sx, sy, TILE, TILE, 0, 0, 40, 40);
    slot.appendChild(c);
    container.appendChild(slot);
  });
}

export function selectSlot(container, index) {
  [...container.children].forEach((el, i) => el.classList.toggle('on', i === index));
}

export function setHud(el, info) {
  el.textContent = info;
}

// One row per control: the keys on the left, what they do on the right.
export function buildKeyList(container, controls = CONTROLS) {
  if (!container) return;
  container.innerHTML = '';
  controls.forEach((row) => {
    const li = document.createElement('li');
    const keyCell = document.createElement('span');
    keyCell.className = 'keys';
    row.keys.forEach((key, i) => {
      if (i > 0) {
        const plus = document.createElement('span');
        plus.className = 'plus';
        plus.textContent = key === 'to' ? ' to ' : ' + ';
        if (key === 'to') { plus.textContent = ' '; }
        keyCell.appendChild(plus);
      }
      if (key === 'to') return;
      const kbd = document.createElement('kbd');
      kbd.textContent = key;
      keyCell.appendChild(kbd);
    });
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = row.action;
    li.appendChild(keyCell);
    li.appendChild(what);
    container.appendChild(li);
  });
}

// The health bar. One heart is four health points, so 20 health is five hearts.
// A heart is full, empty, or half when one or two points are left in it.
export function buildHealth(container, health, max = 20) {
  if (!container) return;
  const hearts = Math.ceil(max / 4);
  if (container.children.length !== hearts) {
    container.innerHTML = '';
    for (let i = 0; i < hearts; i++) {
      const el = document.createElement('span');
      el.textContent = '♥';
      container.appendChild(el);
    }
  }
  [...container.children].forEach((el, i) => {
    const left = health - i * 4;
    el.className = left >= 4 ? 'on' : left <= 0 ? 'off' : 'half';
  });
}

// The menu doubles as the pause screen. started false means "not played yet".
export function setMenuMode(menu, button, paused, started) {
  if (!menu) return;
  menu.classList.toggle('paused', !!paused);
  const title = menu.querySelector('h1');
  if (title) title.textContent = started ? 'Paused' : 'Browser Minecraft';
  if (button) button.textContent = started ? 'Resume' : 'Play';
}
