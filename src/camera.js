import { LANE_CENTERS, CAM_DIST, PITCH, RENDER_Z, ROW_GAP, STATE, TAKEOFF_HEIGHT } from './config.js';
import { clamp, lerp } from './math.js';

export function createCamera(game, canvas, ctx) {
  const cosP = Math.cos(PITCH);
  const sinP = Math.sin(PITCH);
  const padPitch = 0.39;
  let height = 0;
  let pitch = PITCH;
  let cameraDistance = CAM_DIST;
  let cosPitch = cosP;
  let sinPitch = sinP;
  let horizon = 0;

  function setClimb(climb) {
    height = game.cameraY - (TAKEOFF_HEIGHT + 2.8) * (1 - climb);
    pitch = lerp(padPitch, PITCH, climb);
    cameraDistance = lerp(CAM_DIST * 0.92, CAM_DIST, climb);
    cosPitch = Math.cos(pitch);
    sinPitch = Math.sin(pitch);
    horizon = game.H * 0.5 - game.focal * Math.tan(pitch);
    return horizon;
  }

  function resize() {
    game.W = window.innerWidth;
    game.H = window.innerHeight;
    game.DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(game.W * game.DPR));
    canvas.height = Math.max(1, Math.floor(game.H * game.DPR));
    canvas.style.width = game.W + 'px';
    canvas.style.height = game.H + 'px';
    ctx.setTransform(game.DPR, 0, 0, game.DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;

    game.focal = Math.min(game.H * 0.82, game.W * 0.9);
    game.horizonBase = game.H * 0.5 - game.focal * Math.tan(PITCH);
    // 以画面约四分之三处为地面基准，反解出俯视相机高度。
    const targetY = game.H * 0.745;
    let lo = 2, hi = 42;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) * 0.5;
      const cy = -mid * cosP + CAM_DIST * sinP;
      const cz = mid * sinP + CAM_DIST * cosP;
      const sy = game.H * 0.5 - (cy * game.focal) / cz;
      if (sy < targetY) lo = mid; else hi = mid;
    }
    game.cameraY = (lo + hi) * 0.5;
    game.viewHorizon = setClimb(game.state === STATE.READY ? 0 : game.intro?.climb ?? 1);
    game.viewOffsetX = 0;
    game.startPan = Math.min(game.W * 0.13, 190);
  }

  function project(x, y, z) {
    const pz = cameraDistance + z;
    const py = y - height;
    const cy = py * cosPitch + pz * sinPitch;
    const cz = Math.max(0.55, pz * cosPitch - py * sinPitch);
    const s = game.focal / cz;
    return {
      x: game.W * 0.5 + game.viewOffsetX + (x - game.camX) * s,
      y: game.H * 0.5 - cy * s + game.viewHorizon - horizon,
      s,
      d: cz
    };
  }

  function fogAlpha(z) {
    if (z > RENDER_Z) return 0;
    if (z > 92) return 1 - (z - 92) / (RENDER_Z - 92) * 0.92;
    if (z < -3) return clamp(1 + (z + 3) / 5, 0, 1);
    return 1;
  }

  function laneCenter(index) {
    return LANE_CENTERS[index];
  }

  function getPlayerScreen() {
    const point = project(game.player.x, game.player.y + 0.56 + launchOffset(), 0);
    point.y -= game.H * 0.065 * game.boostView;
    return point;
  }

  function launchOffset() {
    if (game.state === STATE.READY) return -TAKEOFF_HEIGHT;
    if (game.state === STATE.TAKEOFF) return -TAKEOFF_HEIGHT * (1 - game.intro.climb);
    return 0;
  }

  function obstacleBand(z) {
    return project(0, 0, z).y - project(0, 0, z + ROW_GAP).y;
  }

  return { resize, project, fogAlpha, getPlayerScreen, laneCenter, obstacleBand, setClimb, launchOffset };
}
