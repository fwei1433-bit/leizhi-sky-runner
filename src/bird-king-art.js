import { KING_CLOUD_FORM_TIME, kingCloudWingbeat, tornadoAt } from './bird-king.js';
import { TAU, clamp, lerp } from './math.js';

const INK = '#211620';
const SPRITE_WIDTH = 256;
const SPRITE_HEIGHT = 208;
const PIXELS_PER_UNIT = 59;
const FEATHER = ['#765037', '#46302a', '#241c26'];
const FLIGHT_FEATHER = ['#754431', '#382626', '#211922'];
const TAIL_FEATHER = ['#fff8e7', '#d9cbb5', '#b5a79e'];
let eagleSprite;
let eagleInk;

function polygon(ctx, points, fill, outline = false) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.021;
    ctx.stroke();
  }
}

function plume(ctx, x, y, length, breadth, angle, [light, middle, dark], curl = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const shade = ctx.createLinearGradient(0, -breadth, length * 0.7, breadth);
  shade.addColorStop(0, light);
  shade.addColorStop(0.37, middle);
  shade.addColorStop(1, dark);
  ctx.beginPath();
  ctx.moveTo(0, -breadth * 0.68);
  ctx.bezierCurveTo(length * 0.43, -breadth * 1.12, length * 0.82, -breadth * 0.45, length, -curl);
  ctx.bezierCurveTo(length * 0.94, breadth * 0.73, length * 0.46, breadth, 0, breadth * 0.58);
  ctx.closePath();
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.018;
  ctx.stroke();
  polygon(ctx, [length * 0.57, -breadth * 0.34, length * 0.77, -breadth * 0.28,
    length * 0.92, -curl * 0.42, length * 0.71, -breadth * 0.07], light);
  ctx.restore();
}

function wing(ctx, side, sweep, turning) {
  ctx.save();
  ctx.scale(side * (1 - side * turning * 0.24), 1);
  ctx.rotate(sweep);
  ctx.translate(0.15, -0.055);

  for (let i = 6; i >= 0; i--) {
    const t = i / 6;
    plume(ctx, lerp(0.91, 0.63, t), lerp(-0.23, 0.05, t), lerp(0.78, 0.69, t),
      lerp(0.080, 0.095, t), lerp(-0.55, 0.66, t), FLIGHT_FEATHER, lerp(0.17, 0.07, t));
  }
  for (let i = 6; i >= 0; i--) {
    const t = i / 6;
    plume(ctx, 0.063 + t * 0.64, 0.12 - t * 0.048, 0.41 + t * 0.15,
      0.074 + t * 0.018, lerp(1.24, 0.60, t), FEATHER, 0.035);
  }

  const mantle = ctx.createLinearGradient(0.3, -0.30, 0.55, 0.26);
  mantle.addColorStop(0, '#a2633e');
  mantle.addColorStop(0.5, '#593324');
  mantle.addColorStop(1, '#312229');
  ctx.beginPath();
  ctx.moveTo(-0.10, -0.12);
  ctx.bezierCurveTo(0.29, -0.17, 0.57, -0.44, 0.83, -0.44);
  ctx.quadraticCurveTo(1.05, -0.44, 1.27, -0.59);
  ctx.quadraticCurveTo(1.14, -0.38, 0.98, -0.30);
  ctx.bezierCurveTo(0.88, -0.12, 0.65, 0.16, 0.38, 0.22);
  ctx.quadraticCurveTo(0.18, 0.34, -0.08, 0.23);
  ctx.closePath();
  ctx.fillStyle = mantle;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.024;
  ctx.stroke();

  polygon(ctx, [0.06, -0.111, 0.35, -0.202, 0.61, -0.345, 0.81, -0.418, 0.98, -0.43,
    1.15, -0.502, 1.04, -0.414, 0.83, -0.38, 0.66, -0.305, 0.42, -0.156, 0.19, -0.086], '#be7647');
  polygon(ctx, [0.47, -0.238, 0.65, -0.346, 0.79, -0.382, 0.83, -0.370, 0.69, -0.311], '#dfab70');

  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      plume(ctx, 0.06 + t * 0.73 + row * 0.026, 0.07 + row * 0.087 - t * 0.28,
        0.18 + t * 0.052, 0.043, lerp(1.05, 0.45, t), FEATHER);
    }
  }
  ctx.restore();
}

function drawHead(ctx, turn, cry) {
  ctx.save();
  ctx.translate(turn * 0.23, -0.28 - cry * 0.20);
  ctx.rotate(turn * 0.43);
  const white = ctx.createLinearGradient(0, -0.20, 0, 0.30);
  white.addColorStop(0, '#fffef2');
  white.addColorStop(0.58, '#fffaf0');
  white.addColorStop(1, '#b3aeb0');
  polygon(ctx, [-0.27, 0.08, -0.26, -0.041, -0.23, -0.12, -0.249, -0.154, -0.15, -0.15,
    -0.105, -0.207, -0.011, -0.233, 0.081, -0.218, 0.16, -0.172, 0.238, -0.159,
    0.219, -0.12, 0.268, -0.056, 0.256, 0.052, 0.292, 0.113, 0.226, 0.112,
    0.249, 0.169, 0.171, 0.152, 0.198, 0.218, 0.127, 0.199, 0.112, 0.269,
    0.057, 0.233, 0.007, 0.299, -0.055, 0.246, -0.101, 0.268, -0.125, 0.201,
    -0.189, 0.22, -0.18, 0.166, -0.249, 0.174, -0.227, 0.117, -0.295, 0.119], white, true);
  polygon(ctx, [-0.171, 0.122, -0.095, 0.112, -0.02, 0.172, 0.059, 0.135, 0.186, 0.099,
    0.11, 0.222, 0.007, 0.275, -0.081, 0.219], '#c3bfc0');
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    polygon(ctx, [0.058, 0.015, 0.088, -0.004, 0.145, -0.025, 0.195, -0.077,
      0.189, -0.021, 0.177, 0.039, 0.131, 0.063, 0.087, 0.066], INK);
    polygon(ctx, [0.088, 0.041, 0.137, 0.021, 0.168, -0.002, 0.159, 0.037, 0.136, 0.052], '#ffca53');
    ctx.fillStyle = INK;
    ctx.fillRect(0.116, 0.025, 0.025, 0.028);
    ctx.fillStyle = '#fff2a0';
    ctx.fillRect(0.154, 0.019, 0.017, 0.017);
    ctx.restore();
  }

  const billX = turn * 0.13;
  const mouth = cry * 0.16;
  ctx.translate(billX, 0);
  if (cry > 0.08) {
    polygon(ctx, [-0.09, 0.092, 0.09, 0.092, 0.067, 0.152 + mouth, 0.011, 0.199 + mouth,
      -0.056, 0.151 + mouth], '#522a25', true);
  }
  polygon(ctx, [-0.125, 0.079, -0.071, 0.047, -0.035, 0.011, 0.031, 0.011, 0.067, 0.04,
    0.122, 0.073, 0.069, 0.10, 0.037, 0.158, 0.005, 0.186, -0.028, 0.137, -0.072, 0.108], '#ffc53c', true);
  polygon(ctx, [-0.081, 0.069, -0.032, 0.029, 0.019, 0.031, 0.017, 0.088, -0.009, 0.108], '#ffeb8c');
  polygon(ctx, [0.017, 0.085, 0.072, 0.064, 0.065, 0.1, 0.021, 0.161, 0.007, 0.163], '#c77929');
  ctx.restore();
}

function drawEagleBody(ctx) {
  const body = ctx.createLinearGradient(0, -0.21, 0, 0.78);
  body.addColorStop(0, '#70432f');
  body.addColorStop(0.45, '#583327');
  body.addColorStop(1, '#2c2028');
  polygon(ctx, [-0.34, -0.27, -0.14, -0.39, 0.13, -0.39, 0.34, -0.26, 0.382, 0.04,
    0.32, 0.36, 0.27, 0.59, 0.19, 0.72, 0.09, 0.73, 0.035, 0.62, -0.039, 0.62,
    -0.102, 0.73, -0.192, 0.72, -0.274, 0.6, -0.32, 0.36, -0.382, 0.05], body, true);
  polygon(ctx, [-0.315, 0.008, -0.244, 0.083, -0.164, 0.142, 0.003, 0.207, 0.168, 0.141,
    0.245, 0.080, 0.318, 0.005, 0.286, 0.173, 0.202, 0.301, 0.085, 0.395, 0.002, 0.441,
    -0.092, 0.397, -0.207, 0.296, -0.293, 0.164], '#a36742');
  polygon(ctx, [-0.303, 0.055, -0.229, 0.118, -0.112, 0.196, -0.001, 0.233, 0.1, 0.202,
    0.231, 0.122, 0.30, 0.06, 0.270, 0.157, 0.158, 0.239, 0.047, 0.273, -0.057, 0.274,
    -0.169, 0.227, -0.274, 0.146], '#ca8e56');
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    polygon(ctx, [0.105, 0.63, 0.163, 0.618, 0.175, 0.698, 0.219, 0.721, 0.245, 0.772,
      0.23, 0.823, 0.204, 0.817, 0.190, 0.77, 0.173, 0.779, 0.175, 0.849, 0.149, 0.862,
      0.127, 0.839, 0.132, 0.782, 0.112, 0.776, 0.105, 0.823, 0.078, 0.825, 0.064, 0.798,
      0.075, 0.746, 0.109, 0.71], '#f3a636', true);
    polygon(ctx, [0.11, 0.669, 0.141, 0.645, 0.151, 0.716, 0.128, 0.738, 0.101, 0.761], '#ffdd66');
    for (let i = 0; i < 4; i++) {
      const x = 0.28 - i * 0.049;
      const y = 0.149 + i * 0.036;
      polygon(ctx, [x, y, x - 0.029, y + 0.035, x - 0.032, y + 0.005, x - 0.021, y - 0.011], '#e2ad73');
    }
    ctx.restore();
  }
}

function paintEagle(swing, beat, turning, cry) {
  if (!eagleSprite) {
    eagleSprite = document.createElement('canvas');
    eagleSprite.width = SPRITE_WIDTH;
    eagleSprite.height = SPRITE_HEIGHT;
    eagleInk = eagleSprite.getContext('2d');
  }
  const ctx = eagleInk;
  ctx.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
  ctx.save();
  ctx.translate(SPRITE_WIDTH / 2, SPRITE_HEIGHT / 2);
  ctx.scale(PIXELS_PER_UNIT, PIXELS_PER_UNIT);
  ctx.lineJoin = 'round';
  for (let i = -4; i <= 4; i++) {
    plume(ctx, i * 0.032, 0.43, 0.61 - Math.abs(i) * 0.029, 0.083,
      Math.PI / 2 - i * 0.23, TAIL_FEATHER);
  }
  wing(ctx, -1, swing * (beat?.side === 1 ? 0.73 : 1), turning);
  wing(ctx, 1, swing * (beat?.side === -1 ? 0.73 : 1), turning);
  drawEagleBody(ctx);
  drawHead(ctx, turning, cry);
  ctx.restore();
}

function wingStroke(time) {
  const raised = -0.94;
  if (time < -0.13) return raised * clamp((time + 0.44) / 0.31, 0, 1) ** 0.65;
  if (time < 0.11) return lerp(raised, 0.87, clamp((time + 0.13) / 0.24, 0, 1));
  return 0.87 * (1 - clamp((time - 0.11) / 0.38, 0, 1)) ** 2;
}

export function drawBirdKing(ctx, boss, p, bank, alpha) {
  const attack = boss.kingAttack;
  const winding = attack && boss.phase === 'kingWindup';
  const charge = winding ? clamp(boss.age / boss.duration, 0, 1) : 0;
  const cry = winding && attack.kind === 'flock' ? Math.sin(charge * Math.PI * 0.79) : 0;
  const turning = attack?.kind === 'tornado' ? (winding ? charge : clamp(1 - boss.age * 0.75, 0, 1)) * attack.direction : 0;
  const beat = kingCloudWingbeat(boss);
  const flap = attack?.kind === 'tornado' ? 6.4 : 3.9;
  const swing = beat ? wingStroke(beat.time) : Math.sin(boss.time * flap) * (attack ? 0.32 : 0.30) - cry * 0.23;
  const scale = p.s * 2.53;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  ctx.rotate(bank + turning * 0.12);
  ctx.scale(scale * (boss.phase === 'vulnerable' ? 0.57 : 1), scale * 0.82);
  paintEagle(swing, beat, turning, cry);
  const width = SPRITE_WIDTH / PIXELS_PER_UNIT;
  const height = SPRITE_HEIGHT / PIXELS_PER_UNIT;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(eagleSprite, -width / 2, -height / 2, width, height);
  ctx.restore();

  if (cry > 0.07) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const wave = (charge * 2.7 + i / 3) % 1;
      const radius = scale * (0.26 + wave * 0.98);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - scale * (0.43 + cry * 0.24), radius, radius * 0.55,
        0, Math.PI * 1.14, Math.PI * 1.86);
      ctx.strokeStyle = 'rgba(255,226,167,' + (1 - wave) * cry * 0.66 + ')';
      ctx.lineWidth = Math.max(1, scale * 0.021);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCloudSweep(ctx, boss, project, beat) {
  if (beat.time < -0.08) return;
  const growth = clamp((beat.time + 0.08) / KING_CLOUD_FORM_TIME, 0, 1);
  const origin = project(boss.x + beat.side * 2.65, 1.34, boss.z - 0.1);
  const cloud = project(beat.center, 1.49, beat.depth + 4);
  const strength = Math.sin(Math.PI * growth) ** 0.72;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const offset = (i - 1.5) * 4;
    const tip = Math.min(1, growth * 1.55);
    const x = lerp(origin.x, cloud.x, tip);
    const y = lerp(origin.y, cloud.y, tip);
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y + offset * 0.25);
    ctx.quadraticCurveTo(lerp(origin.x, x, 0.43) + beat.side * (20 + i * 4) * tip,
      lerp(origin.y, y, 0.52) + offset + 10 * tip, x + offset, y - offset * 0.64);
    ctx.strokeStyle = 'rgba(227,246,255,' + 0.58 * strength + ')';
    ctx.lineWidth = 1 + i * 0.33;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawKingWind(ctx, boss, project) {
  const attack = boss.kingAttack;
  if (!attack) return;
  if (attack.kind === 'clouds') {
    const beat = kingCloudWingbeat(boss);
    if (beat) drawCloudSweep(ctx, boss, project, beat);
    return;
  }
  if (attack.kind === 'tornado' && boss.phase === 'kingWindup') {
    const power = boss.age / boss.duration;
    ctx.save();
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
      const t = (power * 2 + i / 7) % 1;
      const p = project(boss.x + attack.direction * t * 1.85 + side * (0.3 + t * 0.5),
        1.4 - t, boss.z - t * 13);
      const r = p.s * (0.18 + t * 0.68);
      const mist = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      mist.addColorStop(0, 'rgba(236,247,252,' + power * (1 - t) * 0.56 + ')');
      mist.addColorStop(1, 'rgba(236,247,252,0)');
      ctx.fillStyle = mist;
      ctx.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
      {
        ctx.beginPath();
        ctx.moveTo(p.x - attack.direction * r * 1.6, p.y - r * 0.48);
        ctx.quadraticCurveTo(p.x - r * 0.2, p.y + r * 0.27, p.x + attack.direction * r * 1.1, p.y + r * 0.2);
        ctx.strokeStyle = 'rgba(217,229,253,' + power * (1 - t) * 0.68 + ')';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }
  if (attack.kind !== 'tornado' || boss.phase !== 'kingAttack') return;
  for (let i = attack.tornadoes.length - 1; i >= 0; i--) {
    const tornado = attack.tornadoes[i];
    const age = boss.age - tornado.at;
    if (age >= 0 && age < tornado.duration + 0.24) drawTornado(ctx, tornado, age, boss.time, project);
  }
}

function drawTornado(ctx, attack, age, worldTime, project) {
  const time = Math.min(age, attack.duration);
  const fade = clamp((attack.duration + 0.24 - age) / 0.24, 0, 1);
  const growth = clamp(age / 0.46, 0, 1);
  const funnelHeight = lerp(0.5, 7.1, 1 - (1 - growth) ** 2);
  const slices = 24;
  const spine = Array.from({ length: slices + 1 }, (_, i) => {
    const v = i / slices;
    const core = tornadoAt(attack, time - v * 0.33);
    const radius = attack.radius * (0.24 + v ** 1.55 * 0.96) * (1 + Math.sin(v * 15 + worldTime * 3.9) * v * 0.075);
    const height = 0.1 + v * funnelHeight;
    const center = project(core.x, height, core.z);
    const front = project(core.x, height, core.z - radius);
    return { ...center, rx: center.s * radius, ry: front.y - center.y };
  });
  const pointAt = (i, angle, edge = 1) => {
    const ring = spine[i];
    return { x: ring.x + Math.cos(angle) * ring.rx * edge, y: ring.y + Math.sin(angle) * ring.ry * edge };
  };

  ctx.save();
  ctx.globalAlpha = fade * clamp(age * 7 + 0.32, 0, 1);
  const foot = spine[0];
  const base = tornadoAt(attack, time);
  const dustWidth = foot.s * attack.radius;
  const front = project(base.x, 0.08, base.z - attack.radius);
  const back = project(base.x, 0.08, base.z + attack.radius);
  const dustHeight = Math.max(2, Math.abs(front.y - back.y) * 0.52);
  ctx.save();
  ctx.translate(foot.x, (front.y + back.y) / 2);
  ctx.scale(1, dustHeight / dustWidth);
  const dust = ctx.createRadialGradient(0, 0, 0, 0, 0, dustWidth);
  dust.addColorStop(0, '#b7c7d994');
  dust.addColorStop(0.57, '#b7c7d94a');
  dust.addColorStop(1, '#b7c7d900');
  ctx.fillStyle = dust;
  ctx.fillRect(-dustWidth, -dustWidth, dustWidth * 2, dustWidth * 2);
  ctx.restore();
  const crown = spine[slices];
  const body = ctx.createLinearGradient(crown.x, crown.y, foot.x, foot.y);
  body.addColorStop(0, '#d9d6e798');
  body.addColorStop(0.4, '#7b748cc7');
  body.addColorStop(0.76, '#5b607dce');
  body.addColorStop(1, '#7b96aac4');
  ctx.beginPath();
  for (let i = 0; i <= slices; i++) {
    const p = pointAt(i, Math.PI);
    ctx.lineTo(p.x, p.y);
  }
  for (let i = slices; i >= 0; i--) {
    const p = pointAt(i, 0);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();

  const ribbons = ['#46506b88', '#d0e3f394'].map((color, i) => {
    const ribbon = ctx.createLinearGradient(crown.x, crown.y, foot.x, foot.y);
    ribbon.addColorStop(0, i ? '#efeff64a' : '#46506b22');
    ribbon.addColorStop(0.25, color);
    ribbon.addColorStop(0.75, color);
    ribbon.addColorStop(1, i ? '#daf5fa26' : '#46506b15');
    return ribbon;
  });
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let strand = 0; strand < 5; strand++) {
    const light = strand % 2;
    ctx.beginPath();
    let previous;
    for (let i = 0; i <= slices; i++) {
      const v = i / slices;
      const twist = v * 22 + strand * TAU / 5 - worldTime * 15;
      const point = pointAt(i, twist, 0.91);
      if (!previous) ctx.moveTo(point.x, point.y);
      else ctx.quadraticCurveTo(previous.x, previous.y, (point.x + previous.x) * 0.5, (point.y + previous.y) * 0.5);
      previous = point;
    }
    ctx.lineTo(previous.x, previous.y);
    ctx.strokeStyle = ribbons[light];
    ctx.lineWidth = Math.max(1, foot.s * (light ? 0.053 : 0.085));
    ctx.stroke();
  }

  for (let i = 0; i < 16; i++) {
    const v = (i * 0.618 + worldTime * 0.8) % 1;
    const turn = i * 2.4 + worldTime * 14;
    const p = pointAt(Math.floor(v * slices), turn, 1.16 + (i % 5) * 0.075);
    const size = clamp(foot.s * 0.044, 0.75, 3.8);
    ctx.fillStyle = i % 3 ? '#cbd9e2b0' : '#586279bc';
    ctx.fillRect(p.x, p.y, size * 1.6, size);
  }
  ctx.restore();
}
