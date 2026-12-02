import { createHelicopterModel } from './helicopter-model.js';
import { HELICOPTER_LIVERIES } from './helicopter-livery.js';

function projectFlight([x, y, z]) {
  // The view is above and behind the shared airframe. Its neutral origin
  // matches the existing flight and elbow animations.
  return {
    x: x * 24.5,
    y: (z * 0.80 - (y - 1.15) * 0.60) * 23 + 3,
    depth: 20 - y * 0.8 - z * 0.6
  };
}

export function createFlightHelicopter(game, ctx) {
  const model = createHelicopterModel(false);
  return function draw(rotorAngle, lightsOn) {
    const { a, b } = ctx.getTransform();
    const resolution = Math.max(0.72, Math.hypot(a, b));
    model.draw(ctx, projectFlight, 0, rotorAngle, resolution, lightsOn, HELICOPTER_LIVERIES[game.liveryKey]);
  };
}
