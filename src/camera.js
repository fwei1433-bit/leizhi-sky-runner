import { LANE_CENTERS, TRACK_HALF, CAM_DIST, PITCH, RENDER_Z, ROW_GAP, STATE, TAKEOFF_HEIGHT, CRASH_DIVE_TIME } from './config.js';
import { GROUND } from './geography.js';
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
    const follow = climb ** 1.34;
    height = game.cameraY - (TAKEOFF_HEIGHT + 3.5) * (1 - follow);
    pitch = lerp(padPitch, PITCH, climb);
    cameraDistance = lerp(CAM_DIST * 0.92, CAM_DIST, climb);
    cosPitch = Math.cos(pitch);
    sinPitch = Math.sin(pitch);
    horizon = game.H * 0.5 - game.focal * Math.tan(pitch);
    return horizon;
  }

  function syncResolution() {
    const smooth = game.graphicsMode === 'smooth';
    const pixelBudget = smooth ? 810000 : 2120000;
    game.DPR = Math.min(window.devicePixelRatio || 1, smooth ? 1 : 1.5,
      Math.sqrt(pixelBudget / (game.W * game.H)));
    const width = Math.max(1, Math.floor(game.W * game.DPR));
    const height = Math.max(1, Math.floor(game.H * game.DPR));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    ctx.imageSmoothingEnabled = true;
  }

  function resize() {
    game.W = Math.max(1, window.innerWidth);
    game.H = Math.max(1, window.innerHeight);
    canvas.style.width = game.W + 'px';
    canvas.style.height = game.H + 'px';
    syncResolution();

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

  function groundHeight(x, worldZ) {
    return game.geography?.terrain(x, worldZ) ?? GROUND;
  }

  function launchOffset() {
    if (game.state === STATE.READY) return groundHeight(0, 0);
    if (game.state === STATE.TAKEOFF) return groundHeight(0, 0) * (1 - game.intro.climb);
    return 0;
  }

  function crashLanding() {
    const x = clamp(game.player.x + game.player.bank * 4, -TRACK_HALF, TRACK_HALF);
    const start = getPlayerScreen();
    const targetY = Math.min(game.H * 0.83, start.y + game.H * 0.20);
    let depth = 6;
    let y = groundHeight(x, game.distance + depth);
    // Push the landing point forward until the fixed camera can see it.
    while (depth < 65 && project(x, y, depth).y > targetY) {
      depth += 1;
      y = groundHeight(x, game.distance + depth);
    }
    return { x, y, z: game.distance + depth };
  }

  function crashView(impact = false) {
    const crash = game.crash;
    const t = impact ? 1 : clamp(crash.t / CRASH_DIVE_TIME, 0, 1);
    const progress = t ** 1.63;
    const x = lerp(crash.startX, crash.impactX, progress) + Math.sin(Math.PI * t) * 0.38;
    const z = lerp(crash.startZ, crash.impactZ, progress);
    const y = lerp(crash.startY, crash.impactY + (impact ? 0 : 0.32), progress);
    return project(x, y, z - game.distance);
  }

  function obstacleBand(z) {
    return project(0, 0, z).y - project(0, 0, z + ROW_GAP).y;
  }

  function landView() {
    return { height, distance: cameraDistance, cos: cosPitch, sin: sinPitch, horizon };
  }

  return { resize, syncResolution, project, landView, groundHeight, crashLanding, crashView, fogAlpha,
    getPlayerScreen, laneCenter, obstacleBand, setClimb, launchOffset };
}
