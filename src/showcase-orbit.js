import { TAU, clamp, lerp } from './math.js';

export const SHOWCASE_START_ANGLE = 0.98;
export const SHOWCASE_AUTO_SPEED = TAU / 20;
const FRICTION = 2.8;
const MAX_THROW_SPEED = 13;
const STOP_SPEED = 0.14;
const SETTLE_TIME = 0.26;

export function createShowcaseOrbit() {
  let angle = SHOWCASE_START_ANGLE;
  let autoSpeed = SHOWCASE_AUTO_SPEED;
  let momentum = 0;
  let settle = 0;
  let drag = null;

  function turn(amount) {
    angle = (angle + amount) % TAU;
    if (angle < 0) angle += TAU;
  }

  function grab(x, now, width) {
    momentum = 0;
    autoSpeed = 0;
    drag = { x, movedAt: now, speed: 0, sensitivity: TAU / clamp(width * 1.35, 360, 930) };
  }

  function move(x, now) {
    if (!drag || x === drag.x) return;
    // The visible side of the aircraft follows the pointer horizontally.
    const turnBy = (drag.x - x) * drag.sensitivity;
    const elapsed = Math.max(8, now - drag.movedAt);
    const speed = clamp(turnBy * 1000 / elapsed, -MAX_THROW_SPEED, MAX_THROW_SPEED);
    drag.speed = lerp(drag.speed, speed, -Math.expm1(-elapsed / 25));
    drag.x = x;
    drag.movedAt = now;
    turn(turnBy);
  }

  function release(now, keepMomentum = true) {
    if (!drag) return;
    const heldStill = Math.max(0, now - drag.movedAt);
    if (keepMomentum && heldStill < 115) {
      const speed = drag.speed * Math.exp(-heldStill / 62);
      if (Math.abs(speed) >= STOP_SPEED) momentum = speed;
    }
    drag = null;
    settle = SETTLE_TIME;
  }

  function advance(dt, animate) {
    if (drag || !animate) return;
    if (momentum) {
      const decay = Math.exp(-FRICTION * dt);
      turn(momentum * (1 - decay) / FRICTION);
      momentum *= decay;
      if (Math.abs(momentum) < STOP_SPEED) momentum = 0;
    } else if (settle > 0) {
      settle = Math.max(0, settle - dt);
    } else {
      autoSpeed = lerp(autoSpeed, SHOWCASE_AUTO_SPEED, -Math.expm1(-dt * 6));
      turn(autoSpeed * dt);
    }
  }

  return { get angle() { return angle; }, get held() { return drag !== null; }, grab, move, release, advance };
}

export function bindShowcaseDrag(target, orbit, canAnimate) {
  let pointer = null;

  function finish(now, fling) {
    if (pointer === null) return;
    const released = pointer;
    pointer = null;
    orbit.release(now, fling && canAnimate());
    target.removeAttribute('data-grabbing');
    if (target.hasPointerCapture(released)) target.releasePointerCapture(released);
  }

  function cancel() {
    finish(performance.now(), false);
  }

  target.addEventListener('pointerdown', event => {
    if (pointer !== null || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    target.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    target.setAttribute('data-grabbing', '');
    orbit.grab(event.clientX, event.timeStamp, target.clientWidth);
  });
  target.addEventListener('pointermove', event => {
    if (event.pointerId === pointer) orbit.move(event.clientX, event.timeStamp);
  });
  target.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer) return;
    orbit.move(event.clientX, event.timeStamp);
    finish(event.timeStamp, true);
  });
  for (const name of ['pointercancel', 'lostpointercapture']) {
    target.addEventListener(name, event => { if (event.pointerId === pointer) cancel(); });
  }
  window.addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  return cancel;
}
