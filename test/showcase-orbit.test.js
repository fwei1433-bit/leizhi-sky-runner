import assert from 'node:assert/strict';
import test from 'node:test';
import { TAU } from '../src/math.js';
import { createShowcaseOrbit, SHOWCASE_AUTO_SPEED } from '../src/showcase-orbit.js';

const difference = (from, to) => (to - from + TAU * 1.5) % TAU - TAU / 2;

test('grabbing stops automatic rotation and horizontal movement controls the angle', () => {
  const orbit = createShowcaseOrbit();
  const start = orbit.angle;
  orbit.advance(1, true);
  assert.ok(Math.abs(difference(start, orbit.angle) - SHOWCASE_AUTO_SPEED) < 1e-10);
  orbit.grab(100, 1000, 650);
  const held = orbit.angle;
  orbit.advance(2, true);
  assert.equal(orbit.angle, held);
  orbit.move(200, 1200);
  assert.ok(difference(held, orbit.angle) < -0.5);
  orbit.move(100, 1300);
  assert.ok(Math.abs(difference(held, orbit.angle)) < 1e-10);
});

test('a fast drag carries more momentum, coasts to a stop and resumes clockwise', () => {
  function flick(interval) {
    const orbit = createShowcaseOrbit();
    orbit.grab(100, 0, 650);
    for (let i = 1; i <= 5; i++) orbit.move(100 + i * 30, i * interval);
    orbit.release(5 * interval);
    return orbit;
  }
  const fast = flick(15), slow = flick(90);
  const fastStart = fast.angle, slowStart = slow.angle;
  assert.ok(Math.abs(difference(fastStart, slowStart)) < 1e-10);
  fast.advance(0.08, true);
  slow.advance(0.08, true);
  const firstStep = difference(fastStart, fast.angle);
  const slowStep = difference(slowStart, slow.angle);
  assert.ok(firstStep < slowStep * 3);
  const nextStart = fast.angle;
  fast.advance(0.08, true);
  const secondStep = difference(nextStart, fast.angle);
  assert.ok(firstStep < secondStep && secondStep < 0);

  let paused = false, clockwise = false;
  for (let i = 0; i < 180; i++) {
    const before = fast.angle;
    fast.advance(1 / 60, true);
    const delta = difference(before, fast.angle);
    if (delta === 0) paused = true;
    if (delta > 0) {
      assert.ok(paused);
      clockwise = true;
      break;
    }
  }
  assert.ok(clockwise);
});

test('a stationary release, pointer cancellation and reduced motion discard momentum', () => {
  const orbit = createShowcaseOrbit();
  orbit.grab(100, 0, 650);
  orbit.move(240, 30);
  const dragged = orbit.angle;
  orbit.release(220);
  orbit.advance(0.10, true);
  assert.equal(orbit.angle, dragged);
  orbit.grab(240, 500, 650);
  orbit.move(110, 530);
  const cancelled = orbit.angle;
  orbit.release(530, false);
  orbit.advance(0.10, true);
  assert.equal(orbit.angle, cancelled);
  orbit.advance(5, false);
  assert.equal(orbit.angle, cancelled);
});
