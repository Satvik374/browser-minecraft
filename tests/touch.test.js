import test from 'node:test';
import assert from 'node:assert/strict';

import {
  joystickVector,
  inputFromJoystick,
  lookDelta,
  TouchState,
  isTouchLike,
  JOYSTICK_RADIUS,
} from '../src/touch.js';

test('joystick deadzone, direction and clamp', () => {
  // Centred and inside the deadzone: no movement.
  assert.deepEqual(joystickVector(0, 0), { x: 0, y: 0, magnitude: 0 });
  assert.equal(joystickVector(4, -4).magnitude, 0);
  // Full push up: forward at full magnitude.
  const up = joystickVector(0, -JOYSTICK_RADIUS);
  assert.equal(up.magnitude, 1);
  assert.ok(up.y < -0.99);
  assert.equal(inputFromJoystick(up).forward, true);
  assert.equal(inputFromJoystick(up).sprint, true);
  // Dragging far past the rim still clamps to magnitude 1.
  const far = joystickVector(500, 500);
  assert.equal(far.magnitude, 1);
  assert.ok(Math.hypot(far.x, far.y) <= 1.0001);
  // Garbage in, centred stick out.
  assert.deepEqual(joystickVector(NaN, undefined), { x: 0, y: 0, magnitude: 0 });
});

test('joystick diagonals set two flags, gentle push does not sprint', () => {
  const diag = inputFromJoystick(joystickVector(JOYSTICK_RADIUS * 0.7, -JOYSTICK_RADIUS * 0.7));
  assert.equal(diag.forward, true);
  assert.equal(diag.right, true);
  assert.equal(diag.back, false);
  assert.equal(diag.left, false);

  const gentle = inputFromJoystick(joystickVector(0, -JOYSTICK_RADIUS * 0.45));
  assert.equal(gentle.forward, true);
  assert.equal(gentle.sprint, false);
});

test('look drag turns with the finger and clamps huge swipes', () => {
  const right = lookDelta(100, 0);
  assert.ok(right.yaw < 0); // drag right -> yaw decreases -> turn right
  assert.equal(right.pitch, 0);
  const up = lookDelta(0, -100);
  assert.ok(up.pitch > 0); // drag up -> look up
  const huge = lookDelta(100000, -100000);
  assert.ok(Math.abs(huge.yaw) <= 0.6);
  assert.ok(Math.abs(huge.pitch) <= 0.6);
  assert.deepEqual(lookDelta(NaN, NaN), { yaw: 0, pitch: 0 });
});

test('multi-touch: walk, look and jump at the same time', () => {
  const t = new TouchState();
  assert.equal(t.stickDown(1, 100, 100, 100, 100 - JOYSTICK_RADIUS), true);
  assert.equal(t.lookDown(2, 300, 200), true);
  t.buttonDown('jump');

  const input = t.input();
  assert.equal(input.forward, true);
  assert.equal(input.jump, true);

  t.lookMove(2, 340, 180);
  const look = t.consumeLook();
  assert.ok(look.yaw < 0);
  assert.ok(look.pitch > 0);
  assert.deepEqual(t.consumeLook(), { yaw: 0, pitch: 0 });

  // A second finger cannot steal the joystick or the look-drag.
  assert.equal(t.stickDown(3, 0, 0, 0, 0), false);
  assert.equal(t.lookDown(3, 0, 0), false);
  // The joystick finger cannot also become the look finger.
  assert.equal(t.lookDown(1, 0, 0), false);

  t.stickUp(1);
  t.lookUp(2);
  t.buttonUp('jump');
  assert.deepEqual(t.input(), {
    forward: false, back: false, left: false, right: false,
    sprint: false, jump: false, down: false,
  });
});

test('buttons: held vs tap, and cancel releases everything', () => {
  const t = new TouchState();
  t.buttonDown('break');
  t.buttonDown('fly');
  t.buttonDown('down');
  assert.equal(t.held.has('break'), true);
  assert.equal(t.held.has('fly'), false);
  assert.deepEqual(t.consumeTaps(), ['break', 'fly']);
  assert.deepEqual(t.consumeTaps(), []);
  assert.equal(t.input().down, true);

  t.stickDown(1, 0, 0, 0, -JOYSTICK_RADIUS);
  assert.equal(t.input().forward, true);
  t.cancelAll();
  assert.deepEqual(t.input(), {
    forward: false, back: false, left: false, right: false,
    sprint: false, jump: false, down: false,
  });
  assert.equal(t.held.size, 0);
});

test('isTouchLike prefers the primary pointer type', () => {
  const coarse = { matchMedia: (q) => ({ matches: q.includes('coarse') }), navigator: {} };
  const fine = {
    matchMedia: (q) => ({ matches: q.includes('fine') }),
    navigator: { maxTouchPoints: 5 },
  };
  assert.equal(isTouchLike(coarse), true);
  // A touchscreen laptop still gets keyboard/pointer-lock controls.
  assert.equal(isTouchLike(fine), false);
  assert.equal(isTouchLike(null), false);
});
