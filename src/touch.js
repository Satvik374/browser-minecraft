// Touch controls: virtual joystick, look-drag and action buttons.
//
// The game was keyboard + pointer-lock only, so it could not be played on a
// phone at all. This module keeps the input maths pure (and unit-tested) and
// the DOM wiring thin: main.js merges TouchState.input() into the same input
// object the keyboard fills, so player physics does not change.
//
// Layout: joystick bottom-left, look-drag anywhere on the right half of the
// screen, JUMP / DOWN held buttons and BREAK / PLACE / FLY tap buttons on the
// right, plus a small menu button. Multi-touch is tracked per pointerId, so
// you can walk, look and jump at the same time.

export const JOYSTICK_RADIUS = 52;
export const DEADZONE = 0.18;
export const LOOK_SENSITIVITY = 0.0042;

// Clamp a joystick drag (dx, dy in px from centre) to a unit vector.
// Inside the deadzone the stick reads as centred; past it the magnitude is
// rescaled so gentle pushes walk slowly and a full push sprints.
export function joystickVector(dx, dy, radius = JOYSTICK_RADIUS) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !(radius > 0)) {
    return { x: 0, y: 0, magnitude: 0 };
  }
  let x = dx / radius;
  let y = dy / radius;
  const len = Math.hypot(x, y);
  if (len <= DEADZONE) return { x: 0, y: 0, magnitude: 0 };
  const magnitude = Math.min(1, (len - DEADZONE) / (1 - DEADZONE));
  const scale = magnitude / len;
  x *= scale;
  y *= scale;
  return { x, y, magnitude };
}

// Turn a joystick vector into the boolean input flags player.js understands.
// Screen-up (negative y) is forward. Diagonals set two flags, like WASD.
// A near-full push sprints, mirroring Shift on the keyboard.
export function inputFromJoystick(v) {
  const t = 0.32;
  return {
    forward: v.y < -t,
    back: v.y > t,
    left: v.x < -t,
    right: v.x > t,
    sprint: v.magnitude > 0.92,
  };
}

// One look-drag step, in radians of yaw/pitch. Dragging right turns right,
// dragging up looks up (same feel as the mouse, a touch faster per pixel).
export function lookDelta(dx, dy) {
  const clamp = (n) => { const v = Math.max(-0.6, Math.min(0.6, Number.isFinite(n) ? n : 0)); return v === 0 ? 0 : v; };
  return {
    yaw: clamp(-dx * LOOK_SENSITIVITY),
    pitch: clamp(-dy * LOOK_SENSITIVITY),
  };
}

// Pure multi-touch state machine. DOM code feeds it pointer events; tests
// feed it the same calls directly.
export class TouchState {
  constructor() {
    this.stickPointer = null; // pointerId owning the joystick
    this.stickCenter = { x: 0, y: 0 };
    this.stick = { x: 0, y: 0, magnitude: 0 };
    this.lookPointer = null; // pointerId owning look-drag
    this.lookLast = { x: 0, y: 0 };
    this.pendingLook = { yaw: 0, pitch: 0 };
    this.held = new Set(); // held button names: jump, down, break, place
    this.taps = []; // one-shot actions: break, place, fly, menu
  }

  stickDown(pointerId, cx, cy, x, y) {
    if (this.stickPointer !== null) return false;
    this.stickPointer = pointerId;
    this.stickCenter = { x: cx, y: cy };
    this.stickMove(pointerId, x, y);
    return true;
  }

  stickMove(pointerId, x, y) {
    if (pointerId !== this.stickPointer) return null;
    this.stick = joystickVector(x - this.stickCenter.x, y - this.stickCenter.y);
    return this.stick;
  }

  stickUp(pointerId) {
    if (pointerId !== this.stickPointer) return false;
    this.stickPointer = null;
    this.stick = { x: 0, y: 0, magnitude: 0 };
    return true;
  }

  lookDown(pointerId, x, y) {
    if (this.lookPointer !== null || pointerId === this.stickPointer) return false;
    this.lookPointer = pointerId;
    this.lookLast = { x, y };
    return true;
  }

  lookMove(pointerId, x, y) {
    if (pointerId !== this.lookPointer) return null;
    const d = lookDelta(x - this.lookLast.x, y - this.lookLast.y);
    this.lookLast = { x, y };
    this.pendingLook.yaw += d.yaw;
    this.pendingLook.pitch += d.pitch;
    return d;
  }

  lookUp(pointerId) {
    if (pointerId !== this.lookPointer) return false;
    this.lookPointer = null;
    return true;
  }

  // Buttons: jump/down are held; break/place are held (main repeats them)
  // and also fire once immediately; fly/menu are one-shot taps.
  buttonDown(name) {
    if (name === 'jump' || name === 'down' || name === 'break' || name === 'place') {
      this.held.add(name);
    }
    if (name === 'break' || name === 'place' || name === 'fly' || name === 'menu') {
      this.taps.push(name);
    }
  }

  buttonUp(name) {
    this.held.delete(name);
  }

  // A cancelled/interrupted touch must never leave the player walking or
  // jumping forever (e.g. a system gesture steals the pointer).
  cancelAll() {
    this.stickPointer = null;
    this.stick = { x: 0, y: 0, magnitude: 0 };
    this.lookPointer = null;
    this.held.clear();
  }

  consumeLook() {
    const out = this.pendingLook;
    this.pendingLook = { yaw: 0, pitch: 0 };
    return out;
  }

  consumeTaps() {
    const out = this.taps;
    this.taps = [];
    return out;
  }

  input() {
    const move = inputFromJoystick(this.stick);
    return {
      ...move,
      jump: this.held.has('jump'),
      down: this.held.has('down'),
    };
  }
}

// True when the device's primary pointer is a finger. Used to show the
// touch UI and to start without pointer lock (unavailable on phones).
export function isTouchLike(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  if (typeof win.matchMedia === 'function') {
    if (win.matchMedia('(pointer: coarse)').matches) return true;
    if (win.matchMedia('(pointer: fine)').matches) return false;
  }
  return (win.navigator && win.navigator.maxTouchPoints > 0) || 'ontouchstart' in win;
}

// Build the touch overlay inside `container` and wire it to `state`.
// Buttons are real <button>s so they are labelled for assistive tech.
export function mountTouchControls(container, state) {
  const doc = container.ownerDocument;
  container.innerHTML = '';

  const stickBase = doc.createElement('div');
  stickBase.className = 'touch-stick';
  stickBase.setAttribute('aria-label', 'Move joystick');
  const knob = doc.createElement('div');
  knob.className = 'touch-knob';
  stickBase.appendChild(knob);
  container.appendChild(stickBase);

  const paintKnob = () => {
    const px = state.stick.x * JOYSTICK_RADIUS * 0.62;
    const py = state.stick.y * JOYSTICK_RADIUS * 0.62;
    knob.style.transform = `translate(calc(-50% + ${px}px), calc(-50% + ${py}px))`;
  };
  paintKnob();

  const stickPoint = (e) => {
    const r = stickBase.getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, x: e.clientX, y: e.clientY };
  };
  stickBase.addEventListener('pointerdown', (e) => {
    const p = stickPoint(e);
    if (state.stickDown(e.pointerId, p.cx, p.cy, p.x, p.y)) {
      stickBase.setPointerCapture(e.pointerId);
      paintKnob();
      e.preventDefault();
    }
  });
  stickBase.addEventListener('pointermove', (e) => {
    if (state.stickMove(e.pointerId, e.clientX, e.clientY)) {
      paintKnob();
      e.preventDefault();
    }
  });
  const stickEnd = (e) => {
    if (state.stickUp(e.pointerId)) paintKnob();
  };
  stickBase.addEventListener('pointerup', stickEnd);
  stickBase.addEventListener('pointercancel', stickEnd);

  const buttons = [
    ['break', '⛏', 'Break block'],
    ['place', '▦', 'Place block'],
    ['jump', '▲', 'Jump'],
    ['down', '▼', 'Fly down'],
    ['fly', '✈', 'Toggle fly'],
    ['menu', '☰', 'Menu'],
  ];
  for (const [name, glyph, label] of buttons) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'touch-btn touch-' + name;
    btn.textContent = glyph;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('pointerdown', (e) => {
      btn.setPointerCapture(e.pointerId);
      btn.classList.add('on');
      state.buttonDown(name);
      e.preventDefault();
    });
    const end = () => {
      btn.classList.remove('on');
      state.buttonUp(name);
    };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    container.appendChild(btn);
  }

  // Losing the page (call, app switch) must release every control.
  const view = doc.defaultView;
  if (view) {
    view.addEventListener('blur', () => { state.cancelAll(); paintKnob(); });
    view.addEventListener('pagehide', () => { state.cancelAll(); paintKnob(); });
  }
  return { stickBase, paintKnob };
}
