// Browser Minecraft: src/main.js (Atlas)
// Wires the world, the mesh, the player, the mobs, the save system and the UI.

import * as THREE from 'three';
import * as WorldModule from './world.js';
import { BLOCKS, HOTBAR, makeAtlas } from './blocks.js';
import { World, REACH } from './world.js';
import { buildGeometry } from './mesh.js';
import { Player, raycast, EYE } from './player.js';
import { Mobs } from './mobs.js';
import { startAutoSave, loadGame, hasSave, DayNight, clearSave } from './save.js';
import { buildHotbar, selectSlot, setHud, buildKeyList, setMenuMode, buildHealth } from './ui.js';
import { TouchState, isTouchLike, mountTouchControls } from './touch.js';

const app = document.getElementById('app');
const menu = document.getElementById('menu');
const playBtn = document.getElementById('play');
const hotbarEl = document.getElementById('hotbar');
const hudEl = document.getElementById('hud');
const healthEl = document.getElementById('health');
const hurtEl = document.getElementById('hurt');
const deathEl = document.getElementById('death');
const respawnBtn = document.getElementById('respawn');
const touchEl = document.getElementById('touch');

// Phones have no pointer lock or WASD: show the touch overlay and start
// without locking. Desktop behaviour is unchanged.
const touchMode = isTouchLike();
const touch = new TouchState();
if (touchMode) {
  document.body.classList.add('touch');
  mountTouchControls(touchEl, touch);
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 55, 130);

scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7a5a, 1.15));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(40, 80, 20);
scene.add(sun);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 220);
camera.rotation.order = 'YXZ';

const atlas = makeAtlas();
const texture = new THREE.CanvasTexture(atlas);
texture.magFilter = THREE.NearestFilter;
texture.minFilter = THREE.NearestFilter;
texture.colorSpace = THREE.SRGBColorSpace;

const material = new THREE.MeshBasicMaterial({
  map: texture,
  vertexColors: true,
  side: THREE.DoubleSide,
  transparent: true,
  alphaTest: 0.05,
});

const world = new World().generate(7);
let chunk = null;

function rebuild() {
  const geo = buildGeometry(world, THREE);
  if (chunk) {
    scene.remove(chunk);
    chunk.geometry.dispose();
  }
  chunk = new THREE.Mesh(geo, material);
  chunk.frustumCulled = false;
  scene.add(chunk);
}
rebuild();

// Spawn on the open flat ground when the world offers one, so the first second
// is not a wall and a zombie in the face.
function startPoint() {
  const f = WorldModule.FLAT;
  if (f && Number.isFinite(f.x0)) {
    return { x: (f.x0 + f.x1) / 2 + 0.5, z: (f.z0 + f.z1) / 2 + 0.5 };
  }
  return world.spawn || { x: 48.5, z: 48.5 };
}

const start = startPoint();
const startY = world.heightAt(Math.floor(start.x), Math.floor(start.z)) + 1;
const player = new Player(world, start.x, startY, start.z);

const mobs = new Mobs(world, scene, player);

// Health: a zombie hit takes 3 of the 20 points. Empty means you are dead
// until you press respawn. Health comes back one point every 9 seconds.
const MAX_HEALTH = 20;
let health = MAX_HEALTH;
let dead = false;
let regen = 0;
let hurtTimer = null;

function showHealth() {
  buildHealth(healthEl, health, MAX_HEALTH);
}

function takeDamage(damage) {
  if (dead) return;
  health = Math.max(0, health - damage);
  showHealth();
  if (hurtEl) {
    hurtEl.classList.add('on');
    clearTimeout(hurtTimer);
    hurtTimer = setTimeout(() => hurtEl.classList.remove('on'), 260);
  }
  if (health <= 0) die();
}

function die() {
  dead = true;
  health = 0;
  showHealth();
  if (deathEl) deathEl.style.display = 'grid';
  // Touch has no pointer lock to leave, so stop touch play directly;
  // respawn() re-enters through the play button.
  if (touchMode) { touchPlaying = false; paused = true; dropInput(); }
  if (document.pointerLockElement) document.exitPointerLock();
}

function respawn() {
  dead = false;
  health = MAX_HEALTH;
  regen = 0;
  showHealth();
  if (deathEl) deathEl.style.display = 'none';
  const s = startPoint();
  player.x = s.x;
  player.z = s.z;
  player.y = world.heightAt(Math.floor(s.x), Math.floor(s.z)) + 1;
  player.vy = 0;
  for (const m of mobs.mobs) mobs.placeNear(m);
  playBtn.click();
}

// A zombie that reaches you hits you, about once a second. The mobs module
// keeps the positions, so the check lives here and mobs.js needs no change.
let attackTimer = 0;
function zombieTick(dt) {
  if (attackTimer > 0) attackTimer -= dt;
  if (attackTimer > 0) return;
  for (const m of mobs.mobs) {
    if (m.type !== 'zombie' || m.dead || m.dying > 0) continue;
    const flat = Math.hypot(m.x - player.x, m.z - player.z);
    if (flat < 2.0 && Math.abs(m.y - player.y) < 2.5) {
      attackTimer = 1.1;
      takeDamage(3);
      return;
    }
  }
}

const night = new DayNight({ scene, sun, material });

// Load the saved game, if this browser has one.
let loaded = false;
let recoveredSave = false;
if (hasSave()) {
  const res = loadGame(world, player);
  if (res.ok) {
    loaded = true;
    if (res.recovered) recoveredSave = true;
    rebuild();
    if (Number.isFinite(res.time)) night.setTime(res.time);
  }
}

let lastSave = loaded ? { ok: true, quiet: true } : null;
let saveLabel = recoveredSave ? 'recovered backup save' : loaded ? 'loaded' : 'not saved yet';

const autoSave = startAutoSave(world, player, {
  every: 30,
  time: () => night.time,
  onSave: (res) => {
    lastSave = res;
    saveLabel = res && res.ok ? 'saved' : 'save refused';
  },
  onLoad: (res) => {
    if (!res || !res.ok) return;
    rebuild();
    if (Number.isFinite(res.time)) night.setTime(res.time);
    saveLabel = res.recovered ? 'recovered backup save' : 'loaded';
  },
});

function markDirty() {
  autoSave.markDirty();
  saveLabel = 'not saved yet';
}

const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
const highlight = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x000000 }));
highlight.visible = false;
scene.add(highlight);

let selected = 0;
buildHotbar(hotbarEl, atlas, HOTBAR, (i) => {
  selected = i;
  selectSlot(hotbarEl, selected);
});
buildKeyList(document.getElementById('keys'));
showHealth();
if (respawnBtn) respawnBtn.addEventListener('click', respawn);

// Paused means the menu is up: no player, mob, day or save step runs.
// Escape leaves the pointer lock, so the browser pauses us for free.
let paused = true;
let started = false;
menu.style.display = 'grid';
setMenuMode(menu, playBtn, paused, started);

const keys = new Set();
const input = { forward: false, back: false, left: false, right: false, jump: false, sprint: false, down: false };

function dropInput() {
  keys.clear();
  if (touchMode) touch.cancelAll();
  input.forward = input.back = input.left = input.right = false;
  input.jump = input.sprint = input.down = false;
}

window.addEventListener('keydown', (e) => {
  if (dead) {
    // Dead: only respawn, and only when the key is pressed once.
    if (!e.repeat && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) respawn();
    return;
  }
  if (paused) {
    // Only the resume path matters while the menu is up.
    if (e.code === 'Enter' || e.code === 'Space') playBtn.click();
    return;
  }
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  if (e.code >= 'Digit1' && e.code <= 'Digit9') {
    const i = Number(e.code.slice(5)) - 1;
    if (i < HOTBAR.length) { selected = i; selectSlot(hotbarEl, selected); }
  }
  if (e.code === 'KeyF') player.fly = !player.fly;
  if (e.code === 'KeyK') autoSave.save(false);
  if (e.code === 'KeyR' && !e.shiftKey) {
    world.generate(Math.floor(Math.random() * 100000));
    player.y = world.heightAt(Math.floor(player.x), Math.floor(player.z)) + 1;
    player.vy = 0;
    rebuild();
    markDirty();
  }
  if (e.code === 'KeyR' && e.shiftKey) {
    clearSave();
    markDirty();
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

function syncInput() {
  const t = touchMode ? touch.input() : null;
  input.forward = keys.has('KeyW') || keys.has('ArrowUp') || !!(t && t.forward);
  input.back = keys.has('KeyS') || keys.has('ArrowDown') || !!(t && t.back);
  input.left = keys.has('KeyA') || keys.has('ArrowLeft') || !!(t && t.left);
  input.right = keys.has('KeyD') || keys.has('ArrowRight') || !!(t && t.right);
  input.jump = keys.has('Space') || !!(t && t.jump);
  input.sprint = (keys.has('ShiftLeft') || !!(t && t.sprint)) && !player.fly;
  input.down = (keys.has('ShiftLeft') && player.fly) || !!(t && t.down);
}

let locked = false;
let touchPlaying = false;
const isPlaying = () => locked || touchPlaying;
playBtn.addEventListener('click', () => {
  if (touchMode) {
    touchPlaying = true;
    started = true;
    paused = false;
    menu.style.display = 'none';
    setMenuMode(menu, playBtn, paused, started);
  } else {
    renderer.domElement.requestPointerLock();
  }
});
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (locked) started = true;
  paused = !locked && !touchPlaying;
  if (paused) dropInput();
  // While dead the death screen stays up instead of the pause menu.
  menu.style.display = paused && !dead ? 'grid' : 'none';
  setMenuMode(menu, playBtn, paused, started);
});
document.addEventListener('mousemove', (e) => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch -= e.movementY * 0.0022;
  const lim = Math.PI / 2 - 0.02;
  player.pitch = Math.max(-lim, Math.min(lim, player.pitch));
});

const dir = new THREE.Vector3();

function aim() {
  dir.set(0, 0, -1).applyEuler(camera.rotation).normalize();
  return raycast(world, camera.position.x, camera.position.y, camera.position.z, dir.x, dir.y, dir.z, REACH);
}

function breakBlock() {
  // A hit on a mob hurts the mob (handled in mobs.js); do not also break
  // the block behind it.
  if (mobs.pickMob()) return;
  const hit = aim();
  if (!hit) return;
  world.set(hit.x, hit.y, hit.z, 0);
  rebuild();
  markDirty();
}

function placeBlock() {
  const hit = aim();
  if (!hit) return;
  const px = hit.x + hit.nx, py = hit.y + hit.ny, pz = hit.z + hit.nz;
  if (world.get(px, py, pz) !== 0) return;
  const bx = px + 0.5, bz = pz + 0.5;
  const inX = Math.abs(bx - player.x) < 0.8;
  const inZ = Math.abs(bz - player.z) < 0.8;
  const inY = py + 1 > player.y && py < player.y + 1.8;
  if (inX && inY && inZ) return;
  world.set(px, py, pz, HOTBAR[selected]);
  rebuild();
  markDirty();
}

renderer.domElement.addEventListener('mousedown', (e) => {
  if (!locked) return;
  if (e.button === 0) breakBlock();
  else if (e.button === 2) placeBlock();
});

// Look-drag: touches that land on the canvas itself (the joystick, buttons
// and hotbar are separate elements above it) turn the camera.
if (touchMode) {
  const el = renderer.domElement;
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    if (touchPlaying && e.pointerType === 'touch') touch.lookDown(e.pointerId, e.clientX, e.clientY);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') touch.lookMove(e.pointerId, e.clientX, e.clientY);
  });
  const lookEnd = (e) => touch.lookUp(e.pointerId);
  el.addEventListener('pointerup', lookEnd);
  el.addEventListener('pointercancel', lookEnd);
}

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let fpsTime = 0, fpsFrames = 0, fps = 0;

let holdTimer = 0;

function frame() {
  const dt = clock.getDelta();
  if (!paused) {
    if (touchMode && touchPlaying) {
      const look = touch.consumeLook();
      player.yaw += look.yaw;
      player.pitch += look.pitch;
      const lim = Math.PI / 2 - 0.02;
      player.pitch = Math.max(-lim, Math.min(lim, player.pitch));
      for (const tap of touch.consumeTaps()) {
        if (tap === 'break') { breakBlock(); holdTimer = 0.25; }
        else if (tap === 'place') { placeBlock(); holdTimer = 0.25; }
        else if (tap === 'fly') player.fly = !player.fly;
        else if (tap === 'menu') {
          touchPlaying = false;
          paused = true;
          dropInput();
          menu.style.display = 'grid';
          setMenuMode(menu, playBtn, paused, started);
        }
      }
      // Holding BREAK/PLACE repeats, like holding the mouse button would.
      holdTimer -= dt;
      if (!paused && holdTimer <= 0 && (touch.held.has('break') || touch.held.has('place'))) {
        if (touch.held.has('break')) breakBlock();
        if (touch.held.has('place')) placeBlock();
        holdTimer = 0.25;
      }
    }
    if (!paused) {
      syncInput();
      player.update(dt, input);
      mobs.update(dt);
      zombieTick(dt);
      night.update(dt);
      // Health comes back slowly when nothing hits you.
      if (!dead && health < MAX_HEALTH) {
        regen += dt;
        if (regen >= 9) {
          regen = 0;
          health = Math.min(MAX_HEALTH, health + 1);
          showHealth();
        }
      }
      autoSave.update(dt);

      camera.position.set(player.x, player.y + EYE, player.z);
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch;
    }
  }

  const hit = isPlaying() && !paused ? aim() : null;
  if (hit) {
    highlight.visible = true;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  } else {
    highlight.visible = false;
  }

  fpsTime += dt;
  fpsFrames++;
  if (fpsTime >= 0.5) {
    fps = Math.round(fpsFrames / fpsTime);
    fpsTime = 0;
    fpsFrames = 0;
  }

  setHud(hudEl, `fps ${fps}  x ${player.x.toFixed(1)} y ${player.y.toFixed(1)} z ${player.z.toFixed(1)}  ${player.fly ? 'fly' : 'walk'}\nblock: ${BLOCKS[HOTBAR[selected]].name}   time ${night.clock()}   ${saveLabel}`);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

frame();
