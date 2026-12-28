// Hotbar and HUD. Pure DOM, no game logic.

import { BLOCKS, TILE, ATLAS_COLS } from './blocks.js';

export function buildHotbar(container, atlas, hotbar) {
  container.innerHTML = '';
  hotbar.forEach((blockId, i) => {
    const def = BLOCKS[blockId];
    const slot = document.createElement('div');
    slot.className = 'slot' + (i === 0 ? ' on' : '');
    slot.title = def.name + '  (' + (i + 1) + ')';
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
