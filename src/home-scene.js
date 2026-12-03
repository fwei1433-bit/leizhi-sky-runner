import { TAU } from './math.js';
import { createHelicopterModel } from './helicopter-model.js';
import { HELICOPTER_LIVERIES } from './helicopter-livery.js';
import { SHOWCASE_AUTO_SPEED, SHOWCASE_START_ANGLE } from './showcase-orbit.js';

const deck = [[-3.05, -3.50], [3.05, -3.50], [3.94, -2.61], [3.94, 2.61],
  [3.05, 3.50], [-3.05, 3.50], [-3.94, 2.61], [-3.94, -2.61]];
// The paint, guide ring and deck share the same center in the landing plane.
const marking = [[-1.65, -2.23], [-1.15, -2.23], [-1.15, -0.37], [1.15, -0.37],
  [1.15, -2.23], [1.65, -2.23], [1.65, 2.23], [1.15, 2.23], [1.15, 0.37],
  [-1.15, 0.37], [-1.15, 2.23], [-1.65, 2.23]];
const ring = Array.from({ length: 72 }, (_, i) => [Math.cos(i / 72 * TAU) * 3.25, Math.sin(i / 72 * TAU) * 3.13]);

function cloudSprite(seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 530;
  canvas.height = 244;
  const ctx = canvas.getContext('2d');
  const puffs = [[85, 166, 53], [145, 164, 70], [205, 148, 79], [272, 145, 92], [345, 154, 76],
    [412, 166, 63], [466, 172, 44], [158, 129, 59], [212, 106, 65], [272, 94, 79], [333, 117, 65], [388, 139, 57]];
  for (const [i, [x, y, r]] of puffs.entries()) {
    const cx = x + Math.sin(seed + i * 6.22) * 13;
    const cy = y + Math.cos(seed * 2 + i * 2.11) * 13;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1.12, i < 7 ? 0.62 : 0.92);
    const color = ctx.createRadialGradient(-r * 0.13, -r * 0.32, r * 0.1, 0, 0, r);
    color.addColorStop(0, '#fffef9');
    color.addColorStop(0.56, i < 7 ? 'rgba(219,242,254,.93)' : 'rgba(250,254,255,.97)');
    color.addColorStop(0.83, 'rgba(220,245,255,.64)');
    color.addColorStop(1, 'rgba(209,238,254,0)');
    ctx.fillStyle = color;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  return canvas;
}

function path(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function projector(x, y, scale, yaw) {
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  const pitch = 0.345;
  const rise = Math.cos(pitch);
  const drop = Math.sin(pitch);
  return ([px, py, pz]) => {
    const longitudinal = pz * cosine - px * sine;
    const depth = longitudinal * rise - py * drop + 15;
    const zoom = scale * 15 / depth;
    return { x: x + (px * cosine + pz * sine) * zoom, y: y - (py * rise + longitudinal * drop) * zoom, depth };
  };
}

function drawPad(ctx, project, scale) {
  const surfaceHeight = 0.006;
  const outline = (points, height, inset = 1) => points.map(([x, z]) => project([x * inset, height, z * inset]));
  const lip = outline(deck, 0);
  const base = outline(deck, -0.37, 0.98);
  const sides = lip.map((a, i) => {
    const j = (i + 1) % lip.length;
    return { points: [a, lip[j], base[j], base[i]], depth: a.depth + lip[j].depth, tint: i % 2 ? '#28495c' : '#204354' };
  }).sort((a, b) => b.depth - a.depth);
  for (const side of sides) {
    path(ctx, side.points);
    ctx.fillStyle = side.tint;
    ctx.fill();
  }
  path(ctx, lip);
  ctx.fillStyle = '#9bbdc7';
  ctx.fill();
  const top = outline(deck, surfaceHeight, 0.976);
  const deckColor = ctx.createLinearGradient(0, top[4].y, 0, top[0].y);
  deckColor.addColorStop(0, '#688a95');
  deckColor.addColorStop(0.63, '#466774');
  deckColor.addColorStop(1, '#325265');
  path(ctx, top);
  ctx.fillStyle = deckColor;
  ctx.fill();

  ctx.lineWidth = Math.max(1.1, scale * 0.034);
  ctx.strokeStyle = 'rgba(224,241,239,.64)';
  path(ctx, outline(deck, 0.01, 0.918));
  ctx.stroke();
  ctx.strokeStyle = '#ecc785';
  path(ctx, outline(ring, surfaceHeight));
  ctx.stroke();
  ctx.fillStyle = '#eff8f3';
  path(ctx, outline(marking, surfaceHeight));
  ctx.fill();

  for (const [x, z] of deck) {
    const point = project([x * 0.90, 0.034, z * 0.90]);
    ctx.fillStyle = '#d7fff4';
    ctx.shadowBlur = scale * 0.12;
    ctx.shadowColor = '#8bffed';
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, scale * 0.040, scale * 0.026, 0, 0, TAU);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

function shadow(ctx, point, width, height) {
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.scale(width, height);
  const tone = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  tone.addColorStop(0, 'rgba(13,34,48,.63)');
  tone.addColorStop(1, 'rgba(13,34,48,0)');
  ctx.fillStyle = tone;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function drawSkidShadows(ctx, project, scale) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = scale * 0.066;
  ctx.strokeStyle = 'rgba(13,34,48,.49)';
  ctx.shadowColor = 'rgba(13,34,48,.8)';
  ctx.shadowBlur = scale * 0.052;
  for (const x of [-0.82, 0.82]) {
    const start = project([x, 0.014, -1.24]);
    const end = project([x, 0.014, 1.18]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function getShowcaseLayout(w, h, wardrobe = false) {
  const compact = w <= 720 && h >= w;
  const scale = compact ? Math.min(w * 0.102, h * 0.12) : Math.min(w * 0.065, h * 0.115);
  if (wardrobe) {
    const desktop = w >= 1000;
    return { x: w * (compact ? 0.50 : desktop ? 0.695 : 0.71), y: h * (compact ? 0.475 : 0.625),
      scale: desktop ? scale * 0.96 : scale, compact };
  }
  return { x: w * (compact ? 0.50 : 0.677), y: h * (compact ? 0.56 : 0.641), scale, compact };
}

export function createLiveryPreview() {
  const aircraft = createHelicopterModel(false);
  const angle = 1.07;
  return (canvas, livery) => {
    const project = projector(73, 67, 24, angle);
    aircraft.draw(canvas.getContext('2d'), project, angle, 0.54, 1.25, true, livery);
  };
}

export function createHomeScene(game, ctx, drawGameCloud) {
  const aircraft = createHelicopterModel();
  const backdrop = document.createElement('canvas');
  backdrop.width = 0;
  const skyPainter = backdrop.getContext('2d');
  const banks = [
    [-0.04, 0.39, 0.49, 0.79, 0.0036], [0.92, 0.40, 0.56, 0.90, 0.0033], [0.41, 0.58, 0.55, 0.55, 0.0024],
    [0.07, 0.71, 0.58, 0.88, 0.0064], [0.68, 0.79, 0.82, 0.78, 0.0045], [1.12, 0.75, 0.65, 0.89, 0.0062],
    [0.36, 0.98, 0.90, 0.95, 0.0072], [0.96, 1.01, 0.60, 0.92, 0.0082]
  ].map(([x, y, width, alpha, drift], i) => ({ x, y, width, alpha, drift, sprite: cloudSprite(i + 7) }));

  function paintBackdrop(w, h) {
    const sky = skyPainter.createLinearGradient(0, 0, w * 0.1, h);
    sky.addColorStop(0, '#3388cf');
    sky.addColorStop(0.34, '#76beea');
    sky.addColorStop(0.63, '#b9e5f9');
    sky.addColorStop(1, '#8ecbe8');
    skyPainter.fillStyle = sky;
    skyPainter.fillRect(0, 0, w, h);

    const sun = skyPainter.createRadialGradient(w * 0.81, h * 0.19, 1, w * 0.81, h * 0.19, h * 0.54);
    sun.addColorStop(0, 'rgba(255,249,211,.82)');
    sun.addColorStop(0.086, 'rgba(255,246,213,.48)');
    sun.addColorStop(0.33, 'rgba(254,245,222,.19)');
    sun.addColorStop(1, 'rgba(255,250,232,0)');
    skyPainter.fillStyle = sun;
    skyPainter.fillRect(0, 0, w, h);
  }

  function drawSky(w, h, time) {
    const factor = Math.min(1, 960 / w, 540 / h);
    const width = Math.max(1, Math.round(w * factor));
    const height = Math.max(1, Math.round(h * factor));
    if (backdrop.width !== width || backdrop.height !== height) {
      backdrop.width = width;
      backdrop.height = height;
      paintBackdrop(width, height);
    }
    ctx.drawImage(backdrop, 0, 0, w, h);

    for (let i = 0; i < Math.min(9, game.skyClouds.length); i++) {
      const cloud = game.skyClouds[i];
      const x = (((cloud.x + time * cloud.speed) % 1.36 + 1.36) % 1.36 - 0.18) * w;
      drawGameCloud(x, (0.12 + cloud.y * 0.62) * h, Math.min(w, h) * cloud.s * 0.135, cloud.a * 0.7, cloud.ph, 0);
    }
    const cloudScale = Math.max(w, h * 0.68);
    for (const [i, cloud] of banks.entries()) {
      const x = (((cloud.x + time * cloud.drift + 0.54) % 2.08) - 0.54) * w;
      const width = cloud.width * cloudScale;
      const height = width * 0.46;
      const y = cloud.y * h + Math.sin(i + time * 0.13) * 7;
      ctx.globalAlpha = cloud.alpha;
      ctx.drawImage(cloud.sprite, x - width / 2, y - height / 2, width, height);
    }
    ctx.globalAlpha = 1;
  }

  return function renderHome(time, yaw = SHOWCASE_START_ANGLE + time * SHOWCASE_AUTO_SPEED) {
    const { W: w, H: h, DPR: ratio } = game;
    const { x, y, scale } = getShowcaseLayout(w, h, game.menuView === 'wardrobe');
    const deckView = projector(x, y, scale, 0);
    const aircraftView = projector(x, y, scale, yaw);

    ctx.save();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawSky(w, h, time);
    drawPad(ctx, deckView, scale);
    shadow(ctx, aircraftView([0, 0, 1.54]), scale * 1.25, scale * 0.37);
    shadow(ctx, aircraftView([0, 0, -0.40]), scale * 1.45, scale * 0.59);
    drawSkidShadows(ctx, aircraftView, scale);
    aircraft.draw(ctx, aircraftView, yaw, time * 8.4 + 0.38, ratio, true, HELICOPTER_LIVERIES[game.liveryKey]);
    ctx.restore();
  };
}
