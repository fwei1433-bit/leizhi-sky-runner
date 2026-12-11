import { KING_CLOUD_FORM_TIME } from './bird-king.js';
import { insectPlayerFlight } from './insect-boss.js';
import { drawCrashPlume } from './crash-plume.js';
import { createLandRenderer } from './land-renderer.js';
import { createFallbackLand } from './landscape.js';
import { createGeography } from './geography.js';
import {
  LANE_COUNT, LANE_WIDTH, TRACK_HALF, RENDER_Z, ROW_GAP, BIRD_ENTRY_DISTANCE, BIRD_ATTACK_DISTANCE,
  CRASH_DIVE_TIME, STATE
} from './config.js';
import { TAU, clamp, lerp, rand, easeOutCubic, easeInOutCubic } from './math.js';

import { createFlightHelicopter } from './helicopter.js';
import { birdAt } from './track.js';
import { fieldStatus } from './lightning.js';
import { createBossScene, meleeWingPoint } from './boss-scene.js';
import { createPanorama } from './panorama.js';
import { drawPilotElbow } from './pilot-elbow.js';
import { sceneLighting, relight, mixRgb, colorCss, rgbChannels } from './scene-lighting.js';

export function createScene(game, ctx, camera) {
  const { fogAlpha, getPlayerScreen, laneCenter, obstacleBand, project, setClimb, launchOffset, groundHeight, crashView } = camera;
  let terrain;
  const drawFallbackLand = createFallbackLand(game, project);
  const { draw: drawBossBattle, drawCueOverlay } = createBossScene(game, ctx, camera);
  const drawAircraft = createFlightHelicopter(game, ctx);
  const drawPanorama = createPanorama(game, project);
  const background = document.createElement('canvas');
  const backgroundPainter = background.getContext('2d', { alpha: false, willReadFrequently: true });
  let backgroundAt = -Infinity;
  let backgroundState;
  const mistCanvas = document.createElement('canvas');
  const mistContext = mistCanvas.getContext('2d');
  let lighting;

  function weatherColor(clear, dark, alpha) {
    return colorCss(mixRgb(relight(clear, lighting.clear), dark, lighting.storm), alpha);
  }

  function surfaceColor(rgb, alpha) {
    return colorCss(relight(rgb, lighting.surface), alpha);
  }

  function guideTint(rgb) {
    return mixRgb(relight(rgb, lighting.surface), rgb, 0.28);
  }

  function useGlowBlend() {
    ctx.globalCompositeOperation = game.graphicsMode === 'smooth' ? 'source-over' : 'screen';
  }

  function buildBackground() {
    backgroundAt = -Infinity;
    game.geography = createGeography(Math.floor(Math.random() * 0x80000000));
    terrain?.reset();
    game.skyClouds.length = 0;
    for (let i = 0; i < 18; i++) {
      game.skyClouds.push({
        x: rand(-0.12, 1.12),
        y: rand(0.02, 0.68),
        s: rand(0.2, 1.18),
        a: rand(0.18, 0.58),
        speed: rand(0.0005, 0.0024),
        ph: rand(0, TAU),
        shade: rand(0, 1)
      });
    }

    game.cloudBanks.length = 0;
    for (let i = 0; i < 15; i++) {
      game.cloudBanks.push({
        x: i / 14 + rand(-0.028, 0.028),
        y: rand(-0.02, 0.04),
        w: rand(0.07, 0.2),
        h: rand(0.018, 0.057),
        a: rand(0.32, 0.8),
        ph: rand(0, TAU)
      });
    }

  }

  function drawDecorativeCloud(x, y, size, alpha, seed, detail = 1, target = ctx, inFlight = false) {
    if (size < 4 || alpha <= 0.005) return;
    const puffs = [
      [-0.34, -0.08, 0.25],
      [-0.12, -0.18, 0.32],
      [0.15, -0.1, 0.28],
      [0.36, 0.01, 0.2],
      [-0.05, 0.04, 0.34],
      [-0.43, 0.08, 0.18]
    ];
    target.save();
    target.translate(x, y);
    target.scale(size, size);
    target.globalAlpha = alpha;
    // 软阴影
    const paint = inFlight ? surfaceColor : colorCss;
    target.fillStyle = paint([74,143,201], 0.11);
    target.beginPath();
    target.ellipse(0.02, 0.09, 0.74, 0.22, 0, 0, TAU);
    target.fill();
    // 云底冷影
    target.fillStyle = paint([113,187,230], 0.34);
    target.beginPath();
    for (const [px, py, pr] of puffs) {
      target.ellipse(px + 0.01, py + 0.055, pr * 1.1, pr * 0.58, 0, 0, TAU);
    }
    target.fill();
    // 白色云团
    const grad = target.createLinearGradient(0, -0.45, 0, 0.24);
    const lit = inFlight ? weatherColor : clear => colorCss(clear);
    grad.addColorStop(0, lit([255,255,255], [137,117,169]));
    grad.addColorStop(0.48, lit([246,253,255], [86,72,123]));
    grad.addColorStop(1, lit([205,239,255], [46,42,82]));
    target.fillStyle = grad;
    target.beginPath();
    for (const [px, py, pr] of puffs) {
      target.ellipse(px, py, pr * 1.08, pr * 0.8, 0, 0, TAU);
    }
    target.fill();
    // 高光与内部纹理
    target.globalAlpha = alpha * lerp(0.46, 0.10, inFlight ? lighting.storm : 0);
    target.fillStyle = paint([255,255,255], 0.95);
    target.beginPath();
    target.ellipse(-0.08 - seed * 0.06, -0.22, 0.2, 0.105, -0.03, 0, TAU);
    target.ellipse(0.26, -0.14, 0.1, 0.06, 0.1, 0, TAU);
    target.fill();
    target.strokeStyle = paint([102,178,220], 0.18);
    target.lineWidth = 0.018;
    if (detail > 0.5) {
      for (let i = 0; i < 3; i++) {
        target.beginPath();
        target.ellipse(-0.2 + i * 0.2, 0.01 + i * 0.005, 0.16, 0.075, 0.02, 0.4, Math.PI - 0.1);
        target.stroke();
      }
    }
    target.restore();
  }

  function drawSky(spotlight, target) {
    const sunX = game.W * 0.76;
    const sunY = Math.max(game.H * 0.07, game.viewHorizon - game.H * 0.085);
    const sky = target.createLinearGradient(0, 0, 0, game.H);
    sky.addColorStop(0, weatherColor([30,112,230], [21,13,35]));
    sky.addColorStop(0.2, weatherColor([51,143,244], [43,28,63]));
    sky.addColorStop(0.42, weatherColor([107,196,255], [66,43,96]));
    sky.addColorStop(0.62, weatherColor([183,234,255], [83,57,113]));
    sky.addColorStop(0.8, weatherColor([230,249,255], [94,64,119]));
    sky.addColorStop(1, weatherColor([180,232,255], [106,78,147]));
    target.fillStyle = sky;
    target.fillRect(-80, -80, game.W + 160, game.H + 160);

    // 太阳光晕
    target.save();
    const night = lighting.index === 2 ? 1 - lighting.blend : lighting.next === 2 ? lighting.blend : 0;
    target.globalAlpha = (1 - lighting.storm) * (1 - night);
    const glow = target.createRadialGradient(sunX, sunY, 0, sunX, sunY, game.H * 0.46);
    glow.addColorStop(0, 'rgba(255,253,214,.45)');
    glow.addColorStop(0.14, 'rgba(255,239,158,.2)');
    glow.addColorStop(0.5, 'rgba(255,243,200,.045)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    target.fillStyle = glow;
    target.fillRect(0, 0, game.W, game.H);
    const sun = target.createRadialGradient(sunX, sunY, 0, sunX, sunY, game.H * 0.045);
    sun.addColorStop(0, 'rgba(255,255,245,.95)');
    sun.addColorStop(0.34, 'rgba(255,244,166,.65)');
    sun.addColorStop(1, 'rgba(255,237,151,0)');
    target.fillStyle = sun;
    target.beginPath();
    target.arc(sunX, sunY, game.H * 0.05, 0, TAU);
    target.fill();
    target.restore();

    // 背景贴纸云：一部分在天空，一部分在航道两侧。
    const smooth = game.graphicsMode === 'smooth';
    for (let i = 0; i < game.skyClouds.length; i += smooth ? 2 : 1) {
      const sc = game.skyClouds[i];
      const wrapped = ((sc.x + game.worldTime * sc.speed + game.viewOffsetX / Math.max(game.W, 1) * 0.2) % 1.3 + 1.3) % 1.3;
      const x = (wrapped - 0.15) * game.W + Math.sin(game.worldTime * 0.08 + sc.ph) * 12;
      const y = sc.y * game.H + Math.sin(game.worldTime * 0.12 + sc.ph) * 3;
      const size = sc.s * Math.min(game.W, game.H) * 0.095;
      drawDecorativeCloud(x, y, size, sc.a, sc.ph, sc.shade, target, true);
    }

    const ground = target.createLinearGradient(0, game.viewHorizon, 0, game.H + 60);
    ground.addColorStop(0, weatherColor([173, 186, 189], [71, 51, 91], 0));
    ground.addColorStop(0.18, weatherColor([165, 182, 183], [70, 49, 89], 0.84));
    ground.addColorStop(1, weatherColor([110, 120, 89], [39, 28, 52]));
    target.fillStyle = ground;
    target.fillRect(-60, game.viewHorizon, game.W + 120, game.H + 120);
    const panorama = drawPanorama(target, lighting);
    if (!terrain?.render(target, panorama, lighting)) drawFallbackLand(target, panorama, lighting);
    const climb = game.state === STATE.TAKEOFF ? game.intro.climb : game.state === STATE.READY ? 0 : 1;
    const cover = clamp(climb * 1.42, 0, 1);
    if (cover <= 0.01) return;

    const descent = game.crash ? clamp(game.crash.t / CRASH_DIVE_TIME, 0, 1) : 0;
    const clearing = spotlight ? spotlight.target : game.crash ? crashView(true) : null;
    const opening = spotlight ? spotlight.halfWidth * 3.6 : game.H * (0.1 + descent * 0.3);
    paintMist(cover, clearing, opening, spotlight ? 0.79 : descent * 0.86, target);

    // The painted skyline already includes its own distant clouds.
    const horizonCloudAlpha = 1 - (panorama?.opacity ?? 0);
    for (const c of game.cloudBanks) {
      if (horizonCloudAlpha <= 0) break;
      const x = c.x * game.W + Math.sin(game.worldTime * 0.12 + c.ph) * 5;
      const y = game.viewHorizon + (0.083 + c.y * 1.6) * game.H;
      const w = c.w * game.W;
      const h = c.h * game.H;
      target.save();
      target.globalAlpha = c.a * cover * 0.36 * horizonCloudAlpha;
      const cg = target.createLinearGradient(0, y - h, 0, y + h * 2);
      cg.addColorStop(0, weatherColor([255,255,255], [136,118,161]));
      cg.addColorStop(0.5, weatherColor([235,251,255], [70,61,102]));
      cg.addColorStop(1, weatherColor([177,227,248], [49,38,73]));
      target.fillStyle = cg;
      target.beginPath();
      target.ellipse(x, y + h * 0.35, w, h, 0, 0, TAU);
      target.ellipse(x - w * 0.38, y + h * 0.28, w * 0.45, h * 0.82, 0, 0, TAU);
      target.ellipse(x + w * 0.36, y + h * 0.4, w * 0.5, h * 0.72, 0, 0, TAU);
      target.ellipse(x + w * 0.08, y - h * 0.15, w * 0.38, h * 0.9, 0, 0, TAU);
      target.fill();
      target.restore();
    }

    // Offset soft foreground wisps break up the deck and drift over mountain feet.
    for (let i = 0; i < game.cloudBanks.length; i += smooth ? 4 : 2) {
      const c = game.cloudBanks[i];
      const x = c.x * game.W + Math.sin(game.worldTime * 0.086 + c.ph) * game.W * 0.048;
      const y = game.viewHorizon + (0.23 + c.a * 0.39) * game.H;
      const size = Math.min(game.W, game.H) * (0.18 + c.w * 0.73);
      const fade = clearing ? clamp(Math.hypot(x - clearing.x, y - clearing.y) / Math.max(1, opening), 0.07, 1) : 1;
      target.save();
      target.translate(x, y);
      target.scale(1, 0.34);
      const wisp = target.createRadialGradient(0, 0, 0, 0, 0, size);
      wisp.addColorStop(0, weatherColor([246, 253, 255], [161, 135, 197], (0.29 + c.a * 0.25) * cover * fade));
      wisp.addColorStop(1, weatherColor([213, 240, 255], [105, 82, 142], 0));
      target.fillStyle = wisp;
      target.fillRect(-size, -size, size * 2, size * 2);
      target.restore();
    }
  }

  function drawEnvironment(spotlight) {
    if (terrain === undefined) {
      terrain = createLandRenderer(game, camera);
      if (!terrain) game.graphicsMode = 'smooth';
    }
    if (game.graphicsMode !== 'smooth') {
      drawSky(spotlight, ctx);
      return;
    }
    const ratio = Math.min(0.8, 680 / game.W, 420 / game.H);
    const width = Math.max(1, Math.round(game.W * ratio));
    const height = Math.max(1, Math.round(game.H * ratio));
    if (background.width !== width || background.height !== height) {
      background.width = width;
      background.height = height;
      backgroundAt = -Infinity;
    }
    if (game.worldTime - backgroundAt >= 1 / 24 || backgroundState !== game.state) {
      backgroundPainter.setTransform(width / game.W, 0, 0, height / game.H, 0, 0);
      drawSky(spotlight, backgroundPainter);
      backgroundAt = game.worldTime;
      backgroundState = game.state;
    }
    ctx.drawImage(background, 0, 0, game.W, game.H);
  }

  function paintMist(cover, clearing, opening, strength, target) {
    const buffered = clearing && strength > 0.01;
    const destination = buffered ? mistContext : target;
    if (buffered) {
      const width = Math.max(1, Math.round(game.W * 0.65));
      const height = Math.max(1, Math.round(game.H * 0.65));
      if (mistCanvas.width !== width || mistCanvas.height !== height) {
        mistCanvas.width = width;
        mistCanvas.height = height;
      }
      destination.setTransform(width / game.W, 0, 0, height / game.H, 0, 0);
      destination.clearRect(0, 0, game.W, game.H);
    }

    destination.save();
    const top = game.viewHorizon - game.H * 0.057;
    const fade = destination.createLinearGradient(0, top, 0, top + game.H * 0.79);
    fade.addColorStop(0, weatherColor([233, 250, 255], [130, 103, 167], 0));
    fade.addColorStop(0.14, weatherColor([187, 222, 249], [112, 85, 148], 0.56 * cover));
    fade.addColorStop(0.36, weatherColor([167, 208, 244], [87, 62, 121], 0.94 * cover));
    fade.addColorStop(0.72, weatherColor([152, 199, 240], [67, 46, 98], 0.99 * cover));
    fade.addColorStop(1, weatherColor([134, 185, 232], [56, 37, 86], cover));
    destination.fillStyle = fade;
    destination.fillRect(-60, top, game.W + 120, game.H + 100);

    if (buffered) {
      destination.globalCompositeOperation = 'destination-out';
      const hole = destination.createRadialGradient(clearing.x, clearing.y, 0, clearing.x, clearing.y, opening);
      hole.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
      hole.addColorStop(0.38, 'rgba(0,0,0,' + strength * 0.76 + ')');
      hole.addColorStop(1, 'rgba(0,0,0,0)');
      destination.fillStyle = hole;
      destination.fillRect(clearing.x - opening, clearing.y - opening, opening * 2, opening * 2);
    }
    destination.restore();
    if (buffered) target.drawImage(mistCanvas, 0, 0, game.W, game.H);
  }

  function drawWeatherBolt() {
    const strike = game.weather?.flash;
    if (!strike || game.state !== STATE.PLAYING) return;
    const elapsed = game.runSeconds - strike.startedAt;
    if (elapsed >= 0.38) return;
    const x = strike.x * game.W;
    const y = Math.max(game.H * 0.13, game.viewHorizon);
    const endX = x + Math.sin(strike.seed) * game.W * 0.085;
    const endY = y + game.H * 0.17;
    ctx.save();
    useGlowBlend();
    ctx.globalAlpha = 0.64 * (1 - elapsed / 0.38) ** 1.45;
    ctx.strokeStyle = '#d3b5ff';
    ctx.shadowColor = '#e1c5ff';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 2.4;
    drawBoltPath(x, y - game.H * 0.10, endX, endY, strike.seed, 9, 0.12);
    ctx.lineWidth = 1.2;
    drawBoltPath(x + (endX - x) * 0.4, y + game.H * 0.02, endX + game.W * 0.045,
      endY - game.H * 0.05, strike.seed + 11, 6, 0.09);
    ctx.restore();
  }

  function drawFinishZone() {
    const level = game.level;
    if (!level) return;
    const z = level.finish - game.distance;
    if (z > RENDER_Z || z < -4) return;
    const near = Math.max(-4, z - 16);
    const far = z + 14;
    const edges = [
      project(-TRACK_HALF, 0.02, near), project(TRACK_HALF, 0.02, near),
      project(TRACK_HALF, 0.02, far), project(-TRACK_HALF, 0.02, far)
    ];
    ctx.save();
    ctx.fillStyle = surfaceColor([16,65,96], 0.78);
    ctx.strokeStyle = '#a6ffef';
    ctx.lineWidth = 2;
    ctx.beginPath();
    edges.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (let lane = 0; lane < 10; lane++) {
      const a = -TRACK_HALF + lane * LANE_WIDTH / 2;
      const b = a + LANE_WIDTH / 2;
      const squares = [project(a, 0.04, z - 0.9), project(b, 0.04, z - 0.9),
        project(b, 0.04, z + 0.9), project(a, 0.04, z + 0.9)];
      ctx.beginPath();
      squares.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.closePath();
      ctx.fillStyle = lane % 2 ? surfaceColor([38,67,83]) : colorCss(guideTint([228,255,250]));
      ctx.fill();
    }
    const sign = project(0, 0.12, z + 5);
    ctx.fillStyle = '#b0fff2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + clamp(sign.s * 0.65, 10, 29) + 'px "Microsoft YaHei",sans-serif';
    ctx.fillText('终点', sign.x, sign.y);
    ctx.restore();
  }

  function drawHelipad(alpha) {
    if (alpha <= 0) return;
    const height = groundHeight(0, 0) + 0.045;
    function surface(points, fill, offset = 0) {
      const projected = points.map(([x, z]) => project(x, height + offset, z));
      ctx.beginPath();
      ctx.moveTo(projected[0].x, projected[0].y);
      for (const p of projected.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    const outline = [
      [-4.1, -4.8], [4.1, -4.8], [5.2, -3.7], [5.2, 3.8],
      [4.1, 4.9], [-4.1, 4.9], [-5.2, 3.8], [-5.2, -3.7]
    ];
    ctx.save();
    ctx.globalAlpha = alpha;

    for (let i = 0; i < outline.length; i++) {
      const [ax, az] = outline[i];
      const [bx, bz] = outline[(i + 1) % outline.length];
      const a = project(ax, height, az);
      const b = project(bx, height, bz);
      const c = project(bx, height - 0.12, bz);
      const d = project(ax, height - 0.12, az);
      ctx.fillStyle = surfaceColor([22,50,73]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
    surface(outline, surfaceColor([141,168,180]));
    surface(outline.map(([x, z]) => [x * 0.96, z * 0.96]), surfaceColor([38,61,80]), 0.005);

    const ring = [];
    for (let i = 0; i < 64; i++) {
      const angle = i * TAU / 64;
      ring.push(project(Math.cos(angle) * 3.6, height + 0.02, Math.sin(angle) * 3.6));
    }
    ctx.strokeStyle = '#f4c87b';
    ctx.lineWidth = clamp(ring[0].s * 0.075, 1.5, 4.5);
    ctx.beginPath();
    ctx.moveTo(ring[0].x, ring[0].y);
    for (const p of ring.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.stroke();

    surface([
      [-1.95, -1.95], [-1.29, -1.95], [-1.29, -0.39], [1.29, -0.39],
      [1.29, -1.95], [1.95, -1.95], [1.95, 1.95], [1.29, 1.95],
      [1.29, 0.39], [-1.29, 0.39], [-1.29, 1.95], [-1.95, 1.95]
    ], '#fff6df', 0.035);

    for (const [x, z] of outline) {
      const light = project(x * 0.93, height + 0.08, z * 0.92);
      ctx.fillStyle = '#a8ffed';
      ctx.shadowColor = '#63ffe5';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.arc(light.x, light.y, clamp(light.s * 0.037, 1.4, 3.8), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTrack() {
    const nearZ = -8.2;
    const farZ = RENDER_Z;
    const smooth = game.graphicsMode === 'smooth';
    const dashGap = smooth ? 13 : 6.5;
    const dashOffset = game.distance % dashGap;
    const shrink = game.boss?.insect?.arena ?? 0;
    const outerAlpha = ctx.globalAlpha;
    const white = guideTint([255,255,255]);
    const line = rgbChannels(white);
    const dots = rgbChannels(guideTint([238,255,255]));
    const dividerDim = colorCss(guideTint([232,255,255]), 0.25);
    const dividerBright = colorCss(guideTint([244,255,255]), 0.55);
    const dividerGlow = surfaceColor([188,246,255], 0.65);
    const railDim = colorCss(guideTint([227,253,255]), 0.2);
    const railGlow = surfaceColor([111,238,255], 0.55);

    // 空中航道不再绘制玻璃路面，只保留悬浮的航线引导。
    // 这样背景白云始终可见，飞机是真的在天空里飞。
    ctx.save();

    // 五条通道的四条内部分界线：远近渐隐的白色虚线。
    for (let l = 1; l < LANE_COUNT; l++) {
      const outer = l === 1 || l === LANE_COUNT - 1;
      ctx.globalAlpha = outerAlpha * (outer ? 1 - shrink : 1);
      if (!ctx.globalAlpha) continue;
      const x = -TRACK_HALF + l * LANE_WIDTH;
      const farP = project(x, 0, farZ);
      const nearP = project(x, 0, nearZ);
      const divider = ctx.createLinearGradient(0, farP.y, 0, nearP.y);
      divider.addColorStop(0, 'rgba(' + line + ',0)');
      divider.addColorStop(0.2, dividerDim);
      divider.addColorStop(0.6, dividerBright);
      divider.addColorStop(1, 'rgba(' + line + ',.9)');
      ctx.strokeStyle = divider;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = dividerGlow;
      ctx.shadowBlur = smooth ? 0 : 8;
      ctx.beginPath();
      ctx.moveTo(farP.x, farP.y);
      ctx.lineTo(nearP.x, nearP.y);
      ctx.stroke();
      ctx.shadowBlur = 0;

      for (let z0 = -6; z0 < 118; z0 += dashGap) {
        const zBase = z0 - dashOffset;
        const z1 = zBase + 2.8;
        if (z1 < nearZ) continue;
        if (zBase > farZ) break;
        const a = project(x, 0, zBase);
        const b = project(x, 0, z1);
        const alpha = clamp((zBase + 8) / 55, 0, 1) * clamp(1 - zBase / 132, 0, 1);
        ctx.strokeStyle = 'rgba(' + line + ',' + (0.16 + alpha * 0.6) + ')';
        ctx.lineWidth = clamp(a.s * 0.03, 1.0, 4.4);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // 两侧远航灯轨：用更亮的光点而不是实心轨道。
    ctx.globalAlpha = outerAlpha;
    for (const side of [-1, 1]) {
      const x = side * (TRACK_HALF - LANE_WIDTH * shrink);
      const near = project(x, 0, nearZ);
      const far = project(x, 0, farZ);
      const railGrad = ctx.createLinearGradient(0, far.y, 0, near.y);
      railGrad.addColorStop(0, 'rgba(' + line + ',0)');
      railGrad.addColorStop(0.24, railDim);
      railGrad.addColorStop(1, 'rgba(' + line + ',.7)');
      ctx.strokeStyle = railGrad;
      ctx.lineWidth = 1.2;
      ctx.shadowColor = railGlow;
      ctx.shadowBlur = smooth ? 0 : 9;
      ctx.beginPath();
      ctx.moveTo(far.x, far.y);
      ctx.lineTo(near.x, near.y);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // 每个房间格的边界小光点，暗示五条空中走廊。
    const dotGap = smooth ? 19 : 9.5;
    const dotOffset = (game.distance % dotGap);
    for (let l = 1; l < LANE_COUNT; l++) {
      const outer = l === 1 || l === LANE_COUNT - 1;
      ctx.globalAlpha = outerAlpha * (outer ? 1 - shrink : 1);
      if (!ctx.globalAlpha) continue;
      const x = -TRACK_HALF + l * LANE_WIDTH;
      for (let i = 0; i < (smooth ? 6 : 12); i++) {
        const z = i * dotGap - dotOffset;
        if (z < nearZ || z > 92) continue;
        const p = project(x, 0.02, z);
        const alpha = clamp(1 - z / 100, 0, 1);
        ctx.fillStyle = 'rgba(' + dots + ',' + (0.14 + alpha * 0.35) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(p.s * 0.013, 0.7, 2.6), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

  }

  function drawRowObjects(near = -Infinity, far = Infinity) {
    const objects = [];
    for (const row of game.rows) {
      const z = row.wz - game.distance;
      if (z > RENDER_Z + 2 || z < -8) continue;
      for (const cell of row.cells) {
        if (!cell || cell.shattered || z > RENDER_Z) continue;
        if (cell.type === 'bird') {
          if (z > BIRD_ENTRY_DISTANCE) continue;
          const bird = birdAt(cell, z, game.worldTime);
          if (bird.alpha > 0) objects.push({ bird, z: bird.z, kind: 'bird' });
        } else if (z >= 0) {
          objects.push({ cell, z, kind: 'cloud' });
        }
      }
      for (const coin of row.coins) {
        const depth = z + coin.relZ;
        if (!coin.collected && !coin.attracted && depth > 0 && depth <= RENDER_Z) {
          objects.push({ coin, z: depth, kind: 'coin' });
        }
      }
      for (const item of row.items) {
        const depth = z + item.relZ;
        if (!item.collected && depth > 0 && depth <= RENDER_Z) objects.push({ item, z: depth, kind: 'item' });
      }
    }

    objects.sort((a, b) => b.z - a.z);
    for (const object of objects) {
      if (object.z < near || object.z >= far) continue;
      if (object.kind === 'cloud') drawCloudObject(object.cell, object.z);
      else if (object.kind === 'coin') drawCoin(object.coin, object.z);
      else if (object.kind === 'item') drawItem(object.item, object.z);
      else drawBird(object.bird);
    }
  }

  function drawCoin(coin, z) {
    const alpha = fogAlpha(z);
    if (alpha <= 0.01) return;
    const bob = Math.sin(game.worldTime * 4.8 + coin.seed) * 0.07;
    const p = project(laneCenter(coin.lane), coin.y + bob, z);
    if (p.x < -80 || p.x > game.W + 80 || p.y < game.viewHorizon - 20) return;
    drawCoinFace(coin, p, alpha);
  }

  function drawCoinFace(coin, p, alpha) {
    const big = coin.value === 5;
    const spin = Math.cos(game.worldTime * (big ? 3.5 : 5.6) + coin.seed);
    const rx = Math.max(big ? 0.56 : 0.14, Math.abs(spin)) * p.s * (big ? 0.54 : 0.28);
    const ry = p.s * (big ? 0.57 : 0.29);
    if (ry < 2.2) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (coin.minAltitude > 0) {
      ctx.strokeStyle = '#a66afe';
      ctx.lineWidth = Math.max(1.4, ry * 0.16);
      ctx.beginPath();
      ctx.arc(p.x, p.y, ry * 1.46, 0, TAU);
      ctx.stroke();
    }
    // 光晕
    useGlowBlend();
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, ry * 2.5);
    halo.addColorStop(0, 'rgba(255,226,120,.28)');
    halo.addColorStop(0.45, 'rgba(255,194,65,.09)');
    halo.addColorStop(1, 'rgba(255,194,65,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ry * 2.5, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // 金币主体
    const g = ctx.createLinearGradient(p.x - rx, p.y - ry, p.x + rx, p.y + ry);
    g.addColorStop(0, '#fff8c9');
    g.addColorStop(0.32, '#ffdc68');
    g.addColorStop(0.7, '#f0a72e');
    g.addColorStop(1, '#b86c17');
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(255,247,187,.9)';
    ctx.lineWidth = Math.max(0.55, ry * 0.08);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // 内环与中心闪光
    ctx.globalAlpha = alpha * 0.8;
    ctx.strokeStyle = 'rgba(255,252,210,.82)';
    ctx.lineWidth = Math.max(0.5, ry * 0.055);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * 0.64, ry * 0.68, 0, 0, TAU);
    ctx.stroke();
    if (big && ry > 6) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#71390d';
      ctx.font = 'bold ' + Math.max(7, ry * 1.03) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('5', p.x, p.y + ry * 0.06);
    } else if (ry > 5) {
      ctx.fillStyle = 'rgba(255,250,208,.85)';
      ctx.beginPath();
      for (let i=0;i<10;i++) {
        const angle= -Math.PI/2 + i*Math.PI/5, radius=i%2 ? 0.22 : 0.48;
        ctx.lineTo(p.x+Math.cos(angle)*rx*radius,p.y+Math.sin(angle)*ry*radius);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCoinFlights() {
    if (game.coinFlights.length === 0) return;
    const player = getPlayerScreen();
    for (const flight of game.coinFlights) {
      const t = clamp(flight.elapsed / flight.duration, 0, 1) ** 1.5;
      const fromX = flight.fromX * game.W;
      const fromY = flight.fromY * game.H;
      const arch = clamp(Math.hypot(player.x - fromX, player.y - fromY) * 0.15, 14, 56);
      const point = {
        x: lerp(fromX, player.x, t),
        y: lerp(fromY, player.y, t) - Math.sin(t * Math.PI) * arch,
        s: lerp(flight.scale * game.H, player.s * 0.6, t)
      };
      const tail = Math.max(0, t - 0.22);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,230,146,.64)';
      ctx.lineWidth = Math.max(2, point.s * 0.09);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lerp(fromX, player.x, tail), lerp(fromY, player.y, tail) - Math.sin(tail * Math.PI) * arch);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
      ctx.restore();
      drawCoinFace(flight.coin, point, 1);
    }
  }

  function drawItem(item, z) {
    const alpha = fogAlpha(z);
    if (alpha <= 0.01) return;
    const bob = Math.sin(game.worldTime * 3.2 + item.seed) * 0.09;
    const p = project(laneCenter(item.lane), item.y + bob, z);
    if (p.x < -90 || p.x > game.W + 90 || p.y < game.viewHorizon - 30) return;
    const s = p.s;
    if (s < 2) return;
    const isNear = z < 28;

    const colorMap = {
      magnet: ['255,129,159', '119,117,255'],
      shield: ['128,244,255', '61,150,255'],
      boost: ['255,220,135', '255,138,65']
    };
    const colors = colorMap[item.kind] || colorMap.boost;
    const aura = clamp(s * 1.45, 12, 82);

    ctx.save();
    ctx.globalAlpha = alpha;
    useGlowBlend();
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, aura);
    halo.addColorStop(0, 'rgba(' + colors[0] + ',.34)');
    halo.addColorStop(0.5, 'rgba(' + colors[1] + ',.1)');
    halo.addColorStop(1, 'rgba(' + colors[1] + ',0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, aura, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    const pulse = 0.88 + Math.sin(game.worldTime * 5 + item.seed) * 0.08;
    ctx.translate(p.x, p.y);
    ctx.scale(s * pulse, s * pulse);

    const enamel = ctx.createLinearGradient(-0.4,-0.5,0.3,0.45);
    enamel.addColorStop(0,'rgba(245,255,255,.83)');
    enamel.addColorStop(0.46,'rgba('+colors[0]+',.25)');
    enamel.addColorStop(1,'rgba('+colors[1]+',.82)');
    ctx.fillStyle = enamel; ctx.strokeStyle = 'rgba(250,255,255,.8)'; ctx.lineWidth=0.026;
    ctx.beginPath(); ctx.ellipse(0,0,0.52,0.54,0,0,TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth=0.032;
    ctx.beginPath(); ctx.ellipse(0,-0.01,0.44,0.45,0,3.72,4.42); ctx.stroke();
    if (item.kind === 'magnet') {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,225,211,.25)';
      ctx.lineWidth = 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, 0.28, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.strokeStyle = '#ff788d';
      ctx.lineWidth = 0.2;
      ctx.beginPath();
      ctx.arc(0, -0.02, 0.26, Math.PI, TAU);
      ctx.stroke();
      ctx.fillStyle = '#ffd4c0';
      ctx.fillRect(-0.34, -0.02, 0.16, 0.28);
      ctx.fillRect(0.18, -0.02, 0.16, 0.28);
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 0.025;
      ctx.beginPath();
      ctx.arc(0, -0.02, 0.18, Math.PI, TAU);
      ctx.stroke();
    } else if (item.kind === 'shield') {
      const g = ctx.createLinearGradient(0, -0.45, 0.25, 0.5);
      g.addColorStop(0, '#e9ffff');
      g.addColorStop(0.38, '#92f4ff');
      g.addColorStop(1, '#348ce2');
      ctx.fillStyle = g;
      ctx.strokeStyle = 'rgba(227,255,255,.9)';
      ctx.lineWidth = 0.045;
      ctx.beginPath();
      ctx.moveTo(0, -0.48);
      ctx.lineTo(0.38, -0.3);
      ctx.lineTo(0.3, 0.19);
      ctx.quadraticCurveTo(0.15, 0.42, 0, 0.55);
      ctx.quadraticCurveTo(-0.15, 0.42, -0.3, 0.19);
      ctx.lineTo(-0.38, -0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 0.035;
      ctx.beginPath();
      ctx.moveTo(-0.18, -0.16);
      ctx.lineTo(0.05, 0.02);
      ctx.lineTo(0.2, -0.12);
      ctx.stroke();
    } else {
      const g = ctx.createLinearGradient(0, -0.48, 0.2, 0.48);
      g.addColorStop(0, '#fff6c8');
      g.addColorStop(0.4, '#ffd06f');
      g.addColorStop(1, '#e9743c');
      ctx.fillStyle = g;
      ctx.strokeStyle = 'rgba(255,245,195,.9)';
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.moveTo(0, -0.5);
      ctx.quadraticCurveTo(0.26, -0.18, 0.25, 0.18);
      ctx.lineTo(0.12, 0.3);
      ctx.lineTo(0.07, 0.55);
      ctx.lineTo(0, 0.44);
      ctx.lineTo(-0.07, 0.55);
      ctx.lineTo(-0.12, 0.3);
      ctx.lineTo(-0.25, 0.18);
      ctx.quadraticCurveTo(-0.26, -0.18, 0, -0.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d4f7ff';
      ctx.beginPath();
      ctx.arc(0, -0.03, 0.11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,164,73,.8)';
      ctx.beginPath();
      ctx.moveTo(-0.1, 0.4);
      ctx.lineTo(0, 0.72 + Math.sin(game.worldTime * 22) * 0.06);
      ctx.lineTo(0.1, 0.4);
      ctx.closePath();
      ctx.fill();
    }

    // 道具底环
    ctx.strokeStyle = 'rgba(' + colors[0] + ',.55)';
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 0.38, 0.08, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    if (isNear) {
      const names = { magnet: '磁铁', shield: '护罩', boost: '突进' };
      ctx.save();
      ctx.globalAlpha = alpha * clamp((28 - z) / 10, 0, 1);
      ctx.fillStyle = 'rgba(6,25,43,.7)';
      const label = names[item.kind] || '';
      ctx.font = '700 ' + Math.max(9, Math.min(13, s * 0.15)) + 'px "Microsoft YaHei","Trebuchet MS",sans-serif';
      const tw = ctx.measureText(label).width;
      const ly = p.y + s * 0.74;
      roundRectPath(p.x - tw * 0.5 - 6, ly - 8, tw + 12, 17, 8);
      ctx.fill();
      ctx.fillStyle = '#ecfdff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, p.x, ly + 0.5);
      ctx.restore();
    }
  }

  function roundRectPath(x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawCloudObject(cell, z) {
    const base = project(laneCenter(cell.lane), 0, z);
    const unit = base.s;
    const low = cell.type === 'low';
    const band = obstacleBand(z);
    const height = Math.min(unit * (low ? 0.8 : 1.8), band * (low ? 0.53 : 0.9));

    const age = cell.kingCloudAt !== undefined && game.boss ? game.boss.time - cell.kingCloudAt : KING_CLOUD_FORM_TIME;
    const forming = 1 - (1 - clamp(age / KING_CLOUD_FORM_TIME, 0, 1)) ** 2.5;

    ctx.save();
    ctx.globalAlpha = fogAlpha(z) * forming;
    ctx.translate(base.x, base.y);
    // Keep every obstacle silhouette in the band before the next row.
    ctx.beginPath();
    ctx.rect(-unit * 2.2, -band, unit * 4.4, band + unit * 0.35);
    ctx.clip();

    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, unit * 1.12);
    shadow.addColorStop(0, surfaceColor([12,34,73], 0.34));
    shadow.addColorStop(1, surfaceColor([12,34,73], 0));
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(0, 0, unit * 1.12, Math.min(unit * 0.17, band * 0.29), 0, 0, TAU);
    ctx.fill();

    if (low) drawLowCloudBody(unit, height, cell.seed, z);
    else {
      if (forming < 1) ctx.scale(lerp(0.16, 1, forming), lerp(0.18, 1, forming));
      drawTallCloudBody(unit, height, cell.seed);
    }
    ctx.restore();
  }

  function drawLowCloudBody(unit, h, seed, z) {
    const w = unit * 1.53;
    const top = -h;
    const wobble = Math.sin(game.worldTime * 1.3 + seed * 9) * h * 0.018;

    ctx.save();
    ctx.translate(0, wobble);
    ctx.globalCompositeOperation = 'source-over';

    // 背光边缘
    const glow = ctx.createRadialGradient(0, -h * 0.48, 0, 0, -h * 0.5, w * 0.8);
    glow.addColorStop(0, surfaceColor([141,225,255], 0.16));
    glow.addColorStop(0.55, surfaceColor([112,188,230], 0.06));
    glow.addColorStop(1, surfaceColor([112,188,230], 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.48, w * 0.85, h * 0.78, 0, 0, TAU);
    ctx.fill();

    const body = ctx.createLinearGradient(0, top, 0, 0);
    body.addColorStop(0, surfaceColor([249,254,255]));
    body.addColorStop(0.38, surfaceColor([223,244,255]));
    body.addColorStop(0.73, surfaceColor([179,216,239]));
    body.addColorStop(1, surfaceColor([103,141,172]));

    const puffs = [
      [-0.37, -0.31, 0.31],
      [-0.1, -0.57, 0.4],
      [0.2, -0.5, 0.36],
      [0.42, -0.29, 0.25],
      [-0.48, -0.08, 0.23],
      [0.08, -0.14, 0.38]
    ];

    ctx.fillStyle = body;
    for (const [dx, dy, r] of puffs) {
      ctx.beginPath();
      ctx.ellipse(dx * w, dy * h, r * w, r * h * 1.12, 0, 0, TAU);
      ctx.fill();
    }
    // 较平缓的云底
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.14, w * 0.56, h * 0.18, 0, 0, TAU);
    ctx.fill();

    // 顶部受光
    useGlowBlend();
    ctx.fillStyle = surfaceColor([255,255,255], 0.52);
    ctx.beginPath();
    ctx.ellipse(-w * 0.12, -h * 0.71, w * 0.28, h * 0.145, -0.06, 0, TAU);
    ctx.fill();
    ctx.fillStyle = surfaceColor([255,211,179], 0.16);
    ctx.beginPath();
    ctx.ellipse(w * 0.25, -h * 0.5, w * 0.22, h * 0.11, 0.2, 0, TAU);
    ctx.fill();

    // 底部冷色阴影弧
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = surfaceColor([67,105,135], 0.26);
    ctx.lineWidth = Math.max(0.7, unit * 0.008);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.12, w * 0.54, h * 0.16, 0, 0.18, Math.PI - 0.18);
    ctx.stroke();

    // 近距离时补充少量速度感雾丝
    if (z < 30) {
      ctx.globalAlpha *= 0.55;
      ctx.strokeStyle = surfaceColor([198,241,255], 0.3);
      ctx.lineWidth = Math.max(0.5, unit * 0.006);
      for (let i = 0; i < 2; i++) {
        const yy = -h * (0.24 + i * 0.24);
        ctx.beginPath();
        ctx.moveTo(-w * (0.45 + i * 0.06), yy);
        ctx.quadraticCurveTo(0, yy + h * 0.05, w * (0.35 + i * 0.04), yy - h * 0.03);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTallCloudBody(unit, h, seed) {
    const w = unit * 1.75;
    const wobble = Math.sin(game.worldTime * 1.1 + seed * 8) * h * 0.015;

    ctx.save();
    ctx.translate(0, wobble);

    // 背景光晕
    const glowColor = rgbChannels(relight([111,202,255], lighting.surface));
    const glow = ctx.createRadialGradient(0, -h * 0.46, 0, 0, -h * 0.46, w * 0.95);
    glow.addColorStop(0, 'rgba(' + glowColor + ',' + 0.1 + ')');
    glow.addColorStop(0.55, 'rgba(' + glowColor + ',.035)');
    glow.addColorStop(1, 'rgba(' + glowColor + ',0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.44, w * 0.92, h * 0.49, 0, 0, TAU);
    ctx.fill();

    const body = ctx.createLinearGradient(0, -h, 0, 0);
    body.addColorStop(0, surfaceColor([251,255,255]));
    body.addColorStop(0.32, surfaceColor([219,238,255]));
    body.addColorStop(0.68, surfaceColor([167,204,231]));
    body.addColorStop(0.9, surfaceColor([123,166,195]));
    body.addColorStop(1, surfaceColor([77,113,142]));

    // 先铺一层连通的云体，再叠圆润的云团，避免高云出现“叠盘子”的缝隙。
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, 0);
    ctx.bezierCurveTo(-w * 0.48, -h * 0.16, -w * 0.42, -h * 0.38, -w * 0.3, -h * 0.54);
    ctx.bezierCurveTo(-w * 0.38, -h * 0.69, -w * 0.18, -h * 0.82, -w * 0.06, -h * 0.9);
    ctx.bezierCurveTo(w * 0.05, -h * 0.98, w * 0.28, -h * 0.92, w * 0.24, -h * 0.75);
    ctx.bezierCurveTo(w * 0.48, -h * 0.62, w * 0.46, -h * 0.36, w * 0.34, -h * 0.24);
    ctx.bezierCurveTo(w * 0.46, -h * 0.06, w * 0.34, 0, w * 0.24, 0);
    ctx.closePath();
    ctx.fill();

    const puffs = [
      [-0.27, -0.1, 0.38],
      [0.16, -0.13, 0.41],
      [-0.42, -0.3, 0.25],
      [0.38, -0.35, 0.28],
      [-0.15, -0.4, 0.33],
      [0.2, -0.52, 0.3],
      [-0.35, -0.6, 0.24],
      [0.29, -0.69, 0.25],
      [-0.07, -0.78, 0.25],
      [0.07, -0.92, 0.15],
      [0.02, -0.04, 0.43]
    ];

    ctx.fillStyle = body;
    for (const [dx, dy, r] of puffs) {
      ctx.beginPath();
      ctx.ellipse(dx * w, dy * h, r * w, r * h * 0.78, 0, 0, TAU);
      ctx.fill();
    }

    // 竖向阴影侧壁，让“整高墙”的体积更明确
    const sideShade = ctx.createLinearGradient(-w * 0.52, 0, w * 0.52, 0);
    sideShade.addColorStop(0, surfaceColor([47,89,116], 0.29));
    const transparent = surfaceColor([10,20,35], 0);
    sideShade.addColorStop(0.24, transparent);
    sideShade.addColorStop(0.68, transparent);
    sideShade.addColorStop(1, surfaceColor([255,255,255], 0.18));
    ctx.fillStyle = sideShade;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.5, w * 0.52, h * 0.52, 0, 0, TAU);
    ctx.fill();

    // 顶部边缘亮光
    useGlowBlend();
    ctx.fillStyle = surfaceColor([255,255,255], 0.65);
    ctx.beginPath();
    ctx.ellipse(-w * 0.04, -h * 0.91, w * 0.16, h * 0.026, -0.04, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  function drawBird(b) {
    const p = project(b.x, 0, b.z);
    if (p.x < -180 || p.x > game.W + 180) return;
    const alpha = fogAlpha(b.z) * b.alpha;
    const wing = Math.sin(b.age * b.flapSpeed) * 0.55;
    const s = p.s * b.scale;

    // 阴影
    const band = obstacleBand(b.z);
    ctx.save();
    ctx.globalAlpha = 0.12 * alpha * b.entry ** 3;
    ctx.fillStyle = '#000712';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 1, s * 0.44, band * 0.13, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = alpha;
    if (b.entry === 1) {
      ctx.beginPath();
      ctx.rect(p.x - 2 * s, p.y - band - b.y * s, 4 * s, band + 2 + b.y * s);
      ctx.clip();
    }
    ctx.translate(p.x, p.y - band * 0.50 - b.y * s);
    ctx.scale(b.dir * s, lerp(s * 0.81, Math.min(s, band * 0.83), b.entry));
    ctx.rotate(0.23 * (1 - b.entry));

    const lift = 0.23 + wing * 0.64;
    const wingGrad = ctx.createLinearGradient(0, -lift, -0.9, 0.12);
    wingGrad.addColorStop(0, b.hue ? '#c9b295' : '#f0eee6');
    wingGrad.addColorStop(0.62, b.hue ? '#8c755e' : '#a8aba6');
    wingGrad.addColorStop(1, b.hue ? '#583f46' : '#3c4445');
    ctx.fillStyle = wingGrad;
    ctx.strokeStyle = b.hue ? 'rgba(76,42,44,.5)' : 'rgba(19,40,54,.52)';
    ctx.lineWidth = 0.026;

    ctx.beginPath();
    ctx.moveTo(-0.03, -0.025);
    ctx.quadraticCurveTo(-0.42, -lift * 1.05, -0.94, -0.22 - wing * 0.44);
    ctx.quadraticCurveTo(-0.68, 0.03 + wing * 0.06, -0.5, 0.05 + wing * 0.08);
    ctx.quadraticCurveTo(-0.36, 0.16, -0.06, 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 近侧翅膀
    const nearLift = 0.2 + wing * 0.58;
    ctx.beginPath();
    ctx.moveTo(0.04, -0.03);
    ctx.quadraticCurveTo(0.42, -nearLift * 1.08, 0.9, -0.17 - wing * 0.36);
    ctx.quadraticCurveTo(0.66, 0.09 + wing * 0.08, 0.46, 0.1 + wing * 0.06);
    ctx.quadraticCurveTo(0.32, 0.18, 0.05, 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 翼尖深色分羽
    ctx.fillStyle = b.hue ? 'rgba(61,36,41,.84)' : 'rgba(25,48,64,.82)';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(0, -0.12 - wing * 0.36);
      for (let feather = 0; feather < 5; feather++) {
        const x = 0.49 + feather * 0.056;
        ctx.beginPath();
        ctx.moveTo(x, 0.07);
        ctx.quadraticCurveTo(x + 0.15, -0.02, x + 0.22, -0.065 - feather * 0.01);
        ctx.quadraticCurveTo(x + 0.18, 0.045, x + 0.02, 0.105);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.beginPath();
    ctx.moveTo(-0.19, 0.035);
    ctx.lineTo(-0.52, 0.17);
    ctx.lineTo(-0.48, 0.005);
    ctx.lineTo(-0.22, -0.035);
    ctx.fill();

    ctx.strokeStyle = 'rgba(241,254,255,.26)';
    ctx.lineWidth = 0.018;
    ctx.beginPath();
    ctx.moveTo(-0.22, -0.11);
    ctx.quadraticCurveTo(-0.48, -0.2 - wing * 0.12, -0.68, -0.18 - wing * 0.22);
    ctx.moveTo(0.22, -0.11);
    ctx.quadraticCurveTo(0.48, -0.2 - wing * 0.12, 0.68, -0.15 - wing * 0.2);
    ctx.stroke();

    // 鸟身与头
    const bodyGrad = ctx.createLinearGradient(-0.3, -0.15, 0.45, 0.18);
    if (b.hue) {
      bodyGrad.addColorStop(0, '#dfcdb3');
      bodyGrad.addColorStop(0.62, '#ab9274');
      bodyGrad.addColorStop(1, '#655245');
    } else {
      bodyGrad.addColorStop(0, '#f7f4e9');
      bodyGrad.addColorStop(0.6, '#d1d2c9');
      bodyGrad.addColorStop(1, '#687276');
    }
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = b.hue ? 'rgba(91,54,49,.55)' : 'rgba(28,57,73,.55)';
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.ellipse(-0.02, 0, 0.31, 0.14, 0.06, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0.32, -0.075, 0.174, 0.154, 0.2, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2af91';
    ctx.beginPath(); ctx.ellipse(0.30,-0.008,0.057,0.024,-0.16,0,TAU); ctx.fill();
    // 橙色喙
    ctx.fillStyle = '#ffb45e';
    ctx.beginPath();
    ctx.moveTo(0.44, -0.062);
    ctx.lineTo(0.63, 0.0);
    ctx.lineTo(0.43, 0.055);
    ctx.closePath();
    ctx.fill();

    // 尾羽
    ctx.strokeStyle = b.hue ? 'rgba(87,48,46,.72)' : 'rgba(42,73,91,.72)';
    ctx.lineWidth = 0.036;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-0.24, 0.055);
      ctx.lineTo(-0.52, 0.13 + i * 0.055);
      ctx.stroke();
    }

    // 眼睛与高光
    ctx.fillStyle = '#0b151e';
    ctx.beginPath();
    ctx.arc(0.36, -0.105, 0.052, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath();
    ctx.arc(0.371, -0.122, 0.016, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function findSpotlight() {
    const weather = game.weather;
    if (!weather?.stormy || game.state !== STATE.PLAYING) return;
    const blend = weather.blend;
    if (blend < 0.03) return;

    const player = getPlayerScreen();
    const altitude = game.player.y + 0.46;
    const bank = clamp(game.player.bank, -0.6, 0.6);
    const rayX = bank * 0.21;
    const rayZ = 0.58;
    const position = t => {
      const x = game.player.x + rayX * t;
      const z = rayZ * t;
      return { x, z, y: groundHeight(x, game.distance + z) };
    };
    let min = 0;
    let max = 2;
    while (max < 96 && altitude - max > position(max).y) {
      min = max;
      max += 2;
    }
    for (let i = 0; i < 8; i++) {
      const mid = (min + max) / 2;
      if (altitude - mid > position(mid).y) min = mid;
      else max = mid;
    }
    const hit = position(max);
    const originX = player.x + bank * player.s * 0.36;
    const originY = player.y + player.s * 0.22;
    const target = project(hit.x, hit.y + 0.05, hit.z);
    const radius = clamp(max * 0.12, 0.65, 4.1);
    const halfWidth = target.s * radius;
    if (Math.hypot(target.x - originX, target.y - originY) < 1) return;

    return { originX, originY, target, halfWidth, radius, hit, blend };
  }

  function drawSpotlight(spotlight) {
    if (!spotlight) return;
    const { originX, originY, target, halfWidth, radius, hit, blend } = spotlight;
    ctx.save();
    useGlowBlend();
    ctx.globalAlpha = blend;
    const beam = ctx.createLinearGradient(originX, originY, target.x, target.y);
    beam.addColorStop(0, 'rgba(255,247,227,.52)');
    beam.addColorStop(0.35, 'rgba(226,212,255,.19)');
    beam.addColorStop(1, 'rgba(219,200,254,.11)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(originX - 2, originY);
    ctx.lineTo(originX + 2, originY);
    ctx.lineTo(target.x + halfWidth, target.y);
    ctx.quadraticCurveTo(target.x, target.y + halfWidth * 0.45, target.x - halfWidth, target.y);
    ctx.closePath();
    ctx.fill();

    const pool = ctx.createRadialGradient(target.x, target.y, 0, target.x, target.y, halfWidth);
    pool.addColorStop(0, 'rgba(255,242,217,.74)');
    pool.addColorStop(0.52, 'rgba(246,228,211,.32)');
    pool.addColorStop(1, 'rgba(230,217,248,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const angle = i * TAU / 24;
      const x = hit.x + Math.cos(angle) * radius;
      const z = hit.z + Math.sin(angle) * radius * 1.65;
      const rim = project(x, groundHeight(x, game.distance + z) + 0.06, z);
      ctx.lineTo(rim.x, rim.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawStormVeil() {
    const blend = game.weather?.blend ?? 0;
    if (blend < 0.01) return;
    ctx.save();
    const edge = ctx.createRadialGradient(game.W * 0.5, game.H * 0.53, game.H * 0.1,
      game.W * 0.5, game.H * 0.53, Math.max(game.W, game.H) * 0.67);
    edge.addColorStop(0, 'rgba(30,12,50,0)');
    edge.addColorStop(1, 'rgba(21,8,38,.52)');
    ctx.globalAlpha = blend;
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, game.W, game.H);
    ctx.strokeStyle = 'rgba(213,190,253,.16)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = 0; i < 88; i++) {
      const drift = game.worldTime * (400 + i % 9 * 32);
      const x = ((i * 179.137 + drift * 0.23) % (game.W + 52)) - 26;
      const y = (i * 99.312 + drift) % (game.H + 28) - 14;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 4 + i % 3, y + 13 + i % 6);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayer() {
    if (game.state === STATE.OVER) return;
    if (game.state === STATE.CRASHING && game.crash && game.crash.exploded) return;
    const lightsOn = Math.sin(game.worldTime * (game.hp === 1 ? 13 : 7)) > 0;

    if (game.state === STATE.CRASHING && game.crash) {
      const t = clamp(game.crash.t / CRASH_DIVE_TIME, 0, 1);
      const dive = crashView();
      const scale = dive.s * 1.3 / 104;
      ctx.save();
      ctx.translate(dive.x, dive.y);
      ctx.rotate(Math.sin(t * 10) * 0.22 + easeInOutCubic(t) * 1.93);
      ctx.scale(scale, scale * (1 - t * 0.18));
      ctx.shadowColor = 'rgba(255, 181, 123, .56)';
      ctx.shadowBlur = 6;
      drawAircraft(game.rotorAngle, lightsOn);
      ctx.restore();
      return;
    }

    const flight = insectPlayerFlight(game.boss, game.player);
    const p = flight ? project(flight.x, game.player.y + 0.56, flight.z) : getPlayerScreen();
    const launching = game.state === STATE.READY || game.state === STATE.TAKEOFF;
    const groundY = groundHeight(game.player.x, game.distance);
    const ground = project(game.player.x, groundY + 0.08, 0);
    const unit = p.s * 1.3;
    const bob = game.state === STATE.PLAYING && game.player.grounded ? Math.sin(game.worldTime * 4.2) * 1.8 : 0;
    const lift = launching ? launchOffset() - groundY : game.player.y - groundY;
    const air = clamp(lift / Math.max(2, -groundY), 0, 1);

    // 地面阴影
    const shadowScale = 1 - air * 0.58;
    ctx.save();
    if (launching) ctx.globalAlpha = 1 - air;
    const sh = ctx.createRadialGradient(ground.x, ground.y, 0, ground.x, ground.y, unit * 0.85 * shadowScale);
    sh.addColorStop(0, 'rgba(0,3,10,' + (0.34 - air * 0.16) + ')');
    sh.addColorStop(1, 'rgba(0,3,10,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y + 3, unit * 0.8 * shadowScale, unit * 0.2 * shadowScale, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 跳跃尾迹
    if (!game.player.grounded) {
      ctx.save();
      useGlowBlend();
      const trail = ctx.createLinearGradient(0, p.y + unit * 0.3, 0, p.y + unit * 1.8);
      trail.addColorStop(0, 'rgba(120,243,255,.24)');
      trail.addColorStop(1, 'rgba(120,243,255,0)');
      ctx.fillStyle = trail;
      ctx.beginPath();
      ctx.moveTo(p.x - unit * 0.28, p.y + unit * 0.24);
      ctx.lineTo(p.x + unit * 0.28, p.y + unit * 0.24);
      ctx.lineTo(p.x + unit * 0.5, p.y + unit * 1.65);
      ctx.quadraticCurveTo(p.x, p.y + unit * 1.95, p.x - unit * 0.5, p.y + unit * 1.65);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 突进尾焰光锥
    if (game.boostTimer > 0) {
      const pulse = 0.9 + Math.sin(game.worldTime * 22) * 0.1;
      ctx.save();
      useGlowBlend();
      ctx.globalAlpha = 0.42;
      const trail = ctx.createLinearGradient(0, p.y + unit * 0.1, 0, p.y + unit * 2.2);
      trail.addColorStop(0, 'rgba(255,229,155,.6)');
      trail.addColorStop(0.3, 'rgba(255,159,82,.34)');
      trail.addColorStop(1, 'rgba(95,232,255,0)');
      ctx.fillStyle = trail;
      ctx.beginPath();
      ctx.moveTo(p.x - unit * 0.3, p.y + unit * 0.1);
      ctx.lineTo(p.x + unit * 0.3, p.y + unit * 0.1);
      ctx.lineTo(p.x + unit * 0.9 * pulse, p.y + unit * 2.2);
      ctx.quadraticCurveTo(p.x, p.y + unit * 2.55, p.x - unit * 0.9 * pulse, p.y + unit * 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const hitShake = game.player.hitKick * 5;
    const tilt = game.player.bank + Math.sin(game.worldTime * 5.5) * 0.006;
    const scaleUp = unit / 104;
    ctx.save();
    ctx.translate(p.x + rand(-hitShake, hitShake), p.y + bob + rand(-hitShake, hitShake));
    ctx.rotate(tilt);
    const takeoff = game.state === STATE.TAKEOFF ? Math.sin(Math.PI * game.intro.climb) : 0;
    ctx.scale(scaleUp * (1 - 0.09 * takeoff), scaleUp * (1 + 0.21 * takeoff));

    drawAircraft(game.rotorAngle, lightsOn);
    const swing = game.boss?.elbow;
    if (swing) {
      let target;
      if (swing.targetX !== undefined && game.boss.time - swing.at < swing.duration) {
        const wing = project(...meleeWingPoint(game.boss.kind, swing.targetX, swing.targetZ, swing.direction, swing.playerX));
        const dx = wing.x - p.x, dy = wing.y - p.y - bob;
        const cosine = Math.cos(tilt), sine = Math.sin(tilt);
        target = [(dx * cosine + dy * sine) / scaleUp, (dy * cosine - dx * sine) / scaleUp];
      }
      drawPilotElbow(ctx, game.boss, target);
    }
    ctx.restore();

    // 磁铁：环绕飞机的吸附力场
    if (game.magnetTimer > 0) {
      ctx.save();
      useGlowBlend();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = 'rgba(255,150,188,.7)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + unit * 0.2, unit * 1.4, unit * 0.45, 0, game.worldTime * 1.5, game.worldTime * 1.5 + TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 3; i++) {
        const a = game.worldTime * 2.2 + i * TAU / 3;
        ctx.fillStyle = 'rgba(255,223,131,.8)';
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * unit * 1.3, p.y + unit * 0.2 + Math.sin(a) * unit * 0.4, 2.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    drawLightningField(p, unit);

    // 能量护罩
    if (game.shieldTimer > 0) {
      ctx.save();
      useGlowBlend();
      ctx.globalAlpha = 0.32 + Math.sin(game.worldTime * 6) * 0.05;
      const sr = unit * 0.88;
      const sg = ctx.createRadialGradient(p.x, p.y + unit * 0.1, sr * 0.2, p.x, p.y + unit * 0.1, sr);
      sg.addColorStop(0, 'rgba(92,238,255,.02)');
      sg.addColorStop(0.7, 'rgba(80,220,255,.16)');
      sg.addColorStop(1, 'rgba(173,251,255,.55)');
      ctx.fillStyle = sg;
      ctx.strokeStyle = 'rgba(182,253,255,.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + unit * 0.05, sr, sr * 0.86, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(194,253,255,.22)';
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + unit * 0.05, sr * (0.45 + i * 0.18), sr * (0.4 + i * 0.15), game.worldTime * 0.4 + i, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawLightningField(p, unit) {
    const { phase, progress } = fieldStatus(game.field, game.runSeconds);
    if (phase !== 'active') return;
    const radius = unit * 0.96;
    ctx.save();
    ctx.translate(p.x, p.y + unit * 0.04);
    ctx.globalAlpha = 0.65 + progress * 0.25;
    const bubble = ctx.createRadialGradient(0, 0, radius * 0.28, 0, 0, radius);
    bubble.addColorStop(0, 'rgba(148,111,255,.04)');
    bubble.addColorStop(0.75, 'rgba(177,144,255,.16)');
    bubble.addColorStop(1, 'rgba(226,208,255,.65)');
    ctx.fillStyle = bubble;
    ctx.strokeStyle = '#e6d6ff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius, radius * 0.77, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(233,223,255,.62)';
    ctx.setLineDash([radius * 0.12, radius * 0.16]);
    ctx.lineDashOffset = -game.worldTime * 36;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.86, radius * 0.63, -0.13, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    for (const p of game.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      if (p.type === 'smoke') {
        const rr = p.size * (1.1 - a * 0.24);
        if (p.dark) {
          ctx.globalAlpha = a * 0.13;
          ctx.fillStyle = 'rgba(145,156,170,1)';
          ctx.beginPath();
          ctx.arc(p.x - rr * 0.12, p.y - rr * 0.16, rr * 1.38, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = a * (p.alpha || 0.35);
        ctx.fillStyle = 'rgba(' + p.color + ',1)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, TAU);
        ctx.fill();
      } else if (p.type === 'streak') {
        ctx.globalAlpha = a * 0.55;
        ctx.strokeStyle = 'rgba(' + p.color + ',1)';
        ctx.lineWidth = Math.max(0.7, p.size * 0.14);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.075, p.y - p.vy * 0.075);
        ctx.stroke();
      } else if (p.type === 'feather') {
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(' + p.color + ',1)';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.36, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'debris') {
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(' + p.color + ',1)';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillRect(-p.size * 0.5, -p.size * 0.25, p.size, p.size * 0.5);
        ctx.restore();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(' + p.color + ',1)';
        if (p.glow) {
          ctx.shadowColor = 'rgba(' + p.color + ',.9)';
          ctx.shadowBlur = p.size * 4;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.4, p.size * a), 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    ctx.restore();

    // 冲击波
    ctx.save();
    useGlowBlend();
    for (const s of game.shockwaves) {
      const a = clamp(s.life / s.maxLife, 0, 1);
      ctx.globalAlpha = a * 0.7;
      ctx.strokeStyle = 'rgba(' + s.color + ',1)';
      ctx.lineWidth = s.width * a;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBolts() {
    if (!game.bolts.length) return;
    ctx.save();
    useGlowBlend();
    for (const b of game.bolts) {
      const a = clamp(b.life / b.maxLife, 0, 1);
      const flicker = 0.6 + Math.random() * 0.4;
      ctx.globalAlpha = a * flicker;
      ctx.shadowColor = 'rgba(' + b.color + ',.9)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(' + b.color + ',.88)';
      ctx.lineWidth = 5.5 * a;
      drawBoltPath(b.fromX, b.fromY, b.toX, b.toY, b.seed, 13, 0.12);
      ctx.shadowBlur = 8;
      ctx.strokeStyle = 'rgba(247,250,255,.95)';
      ctx.lineWidth = 1.4;
      drawBoltPath(b.fromX, b.fromY, b.toX, b.toY, b.seed + 2.7, 13, 0.1);
      // 分叉
      ctx.strokeStyle = 'rgba(' + b.color + ',.55)';
      ctx.lineWidth = 1.4;
      const mx = lerp(b.fromX, b.toX, 0.62);
      const my = lerp(b.fromY, b.toY, 0.62);
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + (b.toX - b.fromX) * 0.08 + 22, my + (b.toY - b.fromY) * 0.08 - 15);
      ctx.lineTo(mx + (b.toX - b.fromX) * 0.16 - 5, my + (b.toY - b.fromY) * 0.16 + 24);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBoltPath(x1, y1, x2, y2, seed, segments, roughness) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const edge = i === segments ? 0 : 1;
      const n = (Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1;
      const offset = (n - 0.5) * len * roughness * edge;
      const px = x1 + dx * t + nx * offset;
      const py = y1 + dy * t + ny * offset;
      ctx.lineTo(px, py);
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawSpeedLines() {
    if (game.state !== STATE.PLAYING && game.state !== STATE.TAKEOFF) return;
    const denom = Math.max(1, game.diff.maxSpeed - game.diff.baseSpeed);
    const sp = clamp((game.speed - game.diff.baseSpeed) / denom, 0, 1);
    const extraBoost = game.boostTimer > 0 ? 0.45 : 0;
    if (sp < 0.02 && extraBoost <= 0) return;
    ctx.save();
    useGlowBlend();
    ctx.globalAlpha = 0.08 + sp * 0.12 + extraBoost * 0.14;
    ctx.strokeStyle = extraBoost > 0 ? '#fff2c1' : colorCss(guideTint([223,252,255]));
    const count = extraBoost > 0 ? 22 : 13;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const x = game.W * 0.5 + side * (game.W * 0.18 + (i * 97 % (game.W * 0.37)));
      const t = (game.worldTime * (0.8 + sp * 1.4 + extraBoost * 1.8) + i * 0.137) % 1;
      const y = game.H * (0.28 + t * 0.7);
      const len = 15 + sp * 23 + extraBoost * 28 + (i % 4) * 8;
      ctx.lineWidth = 0.7 + (i % 3) * 0.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * (4 + extraBoost * 5), y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCrashEffects() {
    if (!game.crash || !game.crash.exploded) return;
    const age = Math.max(0, game.crash.t - CRASH_DIVE_TIME);
    const { x, y } = crashView(true);

    // 地面烧灼痕
    const scorchA = clamp(1 - age / 2.8, 0, 1) * 0.55;
    ctx.save();
    const scorch = ctx.createRadialGradient(x, y + game.H * 0.012, 0, x, y + game.H * 0.012, game.H * 0.17);
    scorch.addColorStop(0, 'rgba(8,5,8,' + scorchA + ')');
    scorch.addColorStop(0.48, 'rgba(18,9,11,' + scorchA * 0.7 + ')');
    scorch.addColorStop(1, 'rgba(14,8,10,0)');
    ctx.fillStyle = scorch;
    ctx.beginPath();
    ctx.ellipse(x, y + game.H * 0.014, game.H * 0.19, game.H * 0.048, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (game.crash.plume) drawCrashPlume(ctx, game.crash.plume, x, y);
  }

  function drawBirdWarning() {
    if (game.state !== STATE.PLAYING && game.state !== STATE.PAUSED) return;
    for (const warning of game.birdWarnings) drawBirdWarningTile(warning);
  }

  function drawBirdWarningTile({ row, cell }) {
    const z = row.wz - game.distance;
    const target = birdAt(cell, 0).x;
    if (cell.shattered || z < 0 || Math.abs(target) > TRACK_HALF) return;
    const urgency = 1 - clamp(z / BIRD_ATTACK_DISTANCE, 0, 1);
    const point = project(target, 0.04, z);
    const dash = clamp(point.s * 0.2, 5, 12);
    ctx.save();
    ctx.lineWidth = clamp(point.s * 0.065, 1.8, 3.4);
    ctx.strokeStyle = 'rgba(250,107,125,' + lerp(0.60, 0.76, urgency) + ')';
    ctx.lineCap = 'round';
    ctx.setLineDash([dash, dash * 0.66]);
    ctx.lineDashOffset = -(game.boss?.time ?? game.runSeconds) * 124;
    ctx.beginPath();
    // Inset the outline slightly from the edges of the destination tile.
    for (const [side, depth] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const edge = project(target + side * LANE_WIDTH * 0.44, 0.04, z + depth * ROW_GAP * 0.40);
      ctx.lineTo(edge.x, edge.y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawLightningImpact() {
    if (game.lightningHit <= 0) return;
    const point = game.crash
      ? project(game.player.x, 0.8, 0) : getPlayerScreen();
    const energy = game.lightningHit / 0.66;
    const radius = Math.max(20, point.s) * (0.7 + (1 - energy) * 0.75);
    ctx.save();
    useGlowBlend();
    ctx.globalAlpha = energy ** 1.3;
    const glow = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
    glow.addColorStop(0, '#fff7ff');
    glow.addColorStop(0.32, 'rgba(208,163,255,.68)');
    glow.addColorStop(1, 'rgba(151,78,247,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(point.x - radius, point.y - radius, radius * 2, radius * 2);
    ctx.strokeStyle = '#f7e8ff';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      const angle = i * TAU / 4 + (1 - energy) * 1.9;
      const x = point.x + Math.cos(angle) * radius * 0.8;
      const y = point.y + Math.sin(angle) * radius * 0.74;
      drawBoltPath(point.x, point.y, x, y, i + 19, 5, 0.19);
    }
    ctx.restore();
  }

  function drawScreenOverlay() {
    if (game.flash > 0.01) {
      ctx.save();
      useGlowBlend();
      ctx.fillStyle = 'rgba(' + game.flashColor + ',' + clamp(game.flash, 0, 0.8) + ')';
      ctx.fillRect(0, 0, game.W, game.H);
      ctx.restore();
    }

    if (game.itemFlash > 0.01) {
      ctx.save();
      useGlowBlend();
      ctx.globalAlpha = clamp(game.itemFlash * 0.3, 0, 0.24);
      ctx.fillStyle = 'rgba(' + game.itemFlashColor + ',1)';
      ctx.fillRect(0, 0, game.W, game.H);
      ctx.restore();
    }

    if (game.boostTimer > 0 || game.boostView > 0.04) {
      const a = Math.max(game.boostTimer > 0 ? 0.8 : 0, game.boostView);
      ctx.save();
      useGlowBlend();
      const bg = ctx.createRadialGradient(game.W / 2, game.H * 0.55, game.H * 0.15, game.W / 2, game.H * 0.55, game.W * 0.72);
      bg.addColorStop(0, 'rgba(255,245,201,0)');
      bg.addColorStop(0.66, 'rgba(255,183,94,' + (0.025 * a) + ')');
      bg.addColorStop(1, 'rgba(101,238,255,' + (0.1 * a) + ')');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, game.W, game.H);
      ctx.restore();
    }

    if (game.state === STATE.PLAYING && game.hp === 1) {
      const pulse = 0.55 + 0.45 * Math.sin(game.worldTime * 2.2);
      const g = ctx.createRadialGradient(game.W / 2, game.H * 0.52, Math.min(game.W, game.H) * 0.25, game.W / 2, game.H * 0.52, Math.max(game.W, game.H) * 0.74);
      g.addColorStop(0, 'rgba(120,12,23,0)');
      g.addColorStop(0.68, 'rgba(110,9,22,' + (0.012 + pulse * 0.018) + ')');
      g.addColorStop(1, 'rgba(120,10,25,' + (0.055 + pulse * 0.045) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, game.W, game.H);
    }

    if (game.state === STATE.CRASHING && game.crash && !game.crash.exploded) {
      ctx.save();
      const t = clamp(game.crash.t / CRASH_DIVE_TIME, 0, 1);
      const g = ctx.createRadialGradient(game.W / 2, game.H * 0.55, game.H * 0.2, game.W / 2, game.H * 0.55, game.W * 0.8);
      g.addColorStop(0, 'rgba(90,7,16,0)');
      g.addColorStop(1, 'rgba(90,7,16,' + (0.1 + t * 0.2) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, game.W, game.H);
      ctx.restore();
    }
  }

  function computeView() {
    const parked = game.state === STATE.READY;
    const climbing = game.state === STATE.TAKEOFF;
    const climb = parked ? 0 : climbing ? game.intro.climb : 1;
    const horizon = setClimb(climb);
    if (game.crash) {
      game.viewHorizon = horizon + game.crash.horizonShift;
      game.viewOffsetX = game.crash.offsetX;
      return;
    }
    game.viewHorizon = horizon - game.H * 0.065 * game.boostView;
    game.viewOffsetX = game.startPan * (1 - climb);
  }

  function render(bossEntrance = false) {
    camera.syncResolution();
    computeView();
    lighting = sceneLighting(game);

    ctx.setTransform(game.DPR, 0, 0, game.DPR, 0, 0);
    ctx.fillStyle = '#2d8be8';
    ctx.fillRect(0, 0, game.W, game.H);

    ctx.save();
    if (!game.crash || game.crash.exploded) ctx.translate(game.shakeX, game.shakeY);
    const spotlight = findSpotlight();
    drawEnvironment(spotlight);
    drawWeatherBolt();
    drawSpotlight(spotlight);

    if (game.state === STATE.READY || game.state === STATE.TAKEOFF) {
      const climb = game.intro ? game.intro.climb : 0;
      if (climb > 0.005) {
        ctx.save();
        ctx.globalAlpha = climb;
        drawTrack();
        ctx.restore();
      }
      drawHelipad(1 - clamp((climb - 0.62) / 0.38, 0, 1));
      drawPlayer();
      drawParticles();
    } else {
      drawTrack();
      if (game.boss) {
        const king = game.boss.kind === 'birdKing';
        if (king) drawRowObjects(game.boss.z);
        drawBossBattle(bossEntrance ? { ...game.boss, z: 8 } : game.boss);
        if (king) {
          drawRowObjects(-Infinity, game.boss.z);
          drawBirdWarning();
        }
      } else {
        drawFinishZone();
        drawRowObjects();
        drawBirdWarning();
      }
      if (game.state !== STATE.CRASHING) drawPlayer();
      drawCoinFlights();
      drawParticles();
      if (game.state === STATE.CRASHING) drawPlayer();
      drawBolts();
      drawLightningImpact();
      drawCrashEffects();
    }
    ctx.restore();

    drawStormVeil();
    drawSpeedLines();
    drawScreenOverlay();
    if (game.boss && game.state === STATE.PLAYING) drawCueOverlay();
  }

  return { buildBackground, drawDecorativeCloud, render };
}
