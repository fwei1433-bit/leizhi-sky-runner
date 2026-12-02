import { KING_CLOUD_FORM_TIME, kingCloudWingbeat, tornadoAt } from './bird-king.js';
import { TAU, clamp, lerp } from './math.js';

function plume(ctx, x, y, length, breadth, angle, light, dark) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const shade = ctx.createLinearGradient(0, -breadth, length * 0.7, breadth);
  shade.addColorStop(0, light);
  shade.addColorStop(1, dark);
  ctx.beginPath();
  ctx.moveTo(0, -breadth * 0.68);
  ctx.bezierCurveTo(length * 0.43, -breadth * 1.12, length * 0.86, -breadth * 0.52, length, -breadth * 0.04);
  ctx.bezierCurveTo(length * 0.95, breadth * 0.4, length * 0.46, breadth, 0, breadth * 0.58);
  ctx.closePath();
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(length * 0.15, 0);
  ctx.quadraticCurveTo(length * 0.54, -breadth * 0.13, length * 0.89, -breadth * 0.045);
  ctx.strokeStyle = '#f1d8b876';
  ctx.lineWidth = 0.008;
  ctx.stroke();
  ctx.restore();
}

function wing(ctx, side, sweep, turning) {
  ctx.save();
  ctx.scale(side * (1 - side * turning * 0.24), 1);
  ctx.rotate(sweep);
  ctx.translate(0.15, -0.055);

  for (let i = 9; i >= 0; i--) {
    const ratio = i / 9;
    plume(ctx, 0.12 + ratio * 0.66, 0.11 - ratio * 0.19, 0.47 + Math.sin(ratio * Math.PI * 0.9) * 0.36,
      0.062 + ratio * 0.018, lerp(1.03, 0.25, ratio), ratio > 0.63 ? '#7f7777' : '#bab3a9', '#2c2f3c');
  }

  const mantle = ctx.createLinearGradient(0, -0.28, 0.19, 0.32);
  mantle.addColorStop(0, '#f2eade');
  mantle.addColorStop(0.32, '#b6ac9c');
  mantle.addColorStop(1, '#555361');
  ctx.beginPath();
  ctx.moveTo(-0.06, 0);
  ctx.bezierCurveTo(0.10, -0.30, 0.39, -0.36, 0.58, -0.31);
  ctx.bezierCurveTo(0.89, -0.30, 1.25, -0.11, 1.36, -0.01);
  ctx.bezierCurveTo(1.08, -0.04, 0.86, 0.01, 0.69, 0.15);
  ctx.quadraticCurveTo(0.4, 0.35, -0.03, 0.26);
  ctx.closePath();
  ctx.fillStyle = mantle;
  ctx.fill();

  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 8; i++) {
      const x = i * 0.121 + row * 0.037;
      plume(ctx, x, -0.15 + row * 0.15 - Math.sin(i * 0.38) * 0.055,
        0.20 + i * 0.016, 0.038, 0.83 - i * 0.058, row ? '#d8caba' : '#f9eedf',
        row ? '#74717b' : '#a9a095');
    }
  }
  ctx.restore();
}

function drawHead(ctx, turn, cry) {
  ctx.save();
  ctx.translate(turn * 0.23, -0.29 - cry * 0.24);
  ctx.rotate(turn * 0.43);
  const cream = ctx.createLinearGradient(-0.18, -0.29, 0.17, 0.25);
  cream.addColorStop(0, '#fff6de');
  cream.addColorStop(0.52, '#e3c7a0');
  cream.addColorStop(1, '#9a7767');
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.215, 0.262, -turn * 0.15, 0, TAU);
  ctx.fill();

  for (let i = 0; i < 3; i++) {
    plume(ctx, -0.10 + i * 0.066, -0.165, 0.17 + Math.sin(i * 0.78) * 0.06,
      0.031, -1.99 + i * 0.1, '#f9d597', '#775554');
  }
  for (const side of [-1, 1]) {
    const x = side * (0.148 - side * turn * 0.022);
    ctx.fillStyle = '#4b2b2c';
    ctx.beginPath();
    ctx.ellipse(x, -0.070, 0.052, 0.029, side * 0.26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f9b456';
    ctx.beginPath();
    ctx.arc(x, -0.067, 0.019, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#211820';
    ctx.beginPath();
    ctx.arc(x + side * 0.007, -0.066, 0.010, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff5de';
    ctx.beginPath();
    ctx.arc(x - 0.014, -0.073, 0.009, 0, TAU);
    ctx.fill();
  }

  const billX = turn * 0.13;
  const mouth = cry * 0.16;
  ctx.fillStyle = '#402630';
  ctx.beginPath();
  ctx.ellipse(billX, 0.14 + mouth * 0.55, 0.084, 0.055 + mouth * 0.48, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#b87843';
  ctx.beginPath();
  ctx.moveTo(billX - 0.07, 0.13 + mouth);
  ctx.quadraticCurveTo(billX, 0.29 + mouth, billX + 0.063, 0.14 + mouth);
  ctx.closePath();
  ctx.fill();
  const bill = ctx.createLinearGradient(0, -0.06, 0, 0.23);
  bill.addColorStop(0, '#fff19f');
  bill.addColorStop(0.59, '#edac51');
  bill.addColorStop(1, '#a95230');
  ctx.fillStyle = bill;
  ctx.beginPath();
  ctx.moveTo(billX - 0.083, 0.062);
  ctx.quadraticCurveTo(billX, -0.025, billX + 0.082, 0.057);
  ctx.quadraticCurveTo(billX + 0.066, 0.187, billX + 0.009, 0.265);
  ctx.quadraticCurveTo(billX - 0.020, 0.192, billX - 0.083, 0.062);
  ctx.fill();
  ctx.restore();
}

const cloudSprites = [];

function cloudSprite(index) {
  if (cloudSprites[index]) return cloudSprites[index];
  const canvas = document.createElement('canvas');
  canvas.width = 136;
  canvas.height = 112;
  const paint = canvas.getContext('2d');
  const clouds = [
    [41, 77, 31, 18], [91, 75, 31, 22], [69, 65, 42, 28], [61, 48, 30, 25],
    [88, 42, 23, 21], [69, 33, 28, 22], [43, 61, 24, 20], [106, 60, 19, 17]
  ];
  for (const [i, [rawX, rawY, rx, ry]] of clouds.entries()) {
    const x = rawX + Math.sin(index * 5.1 + i * 3.7) * 6;
    const y = rawY + Math.cos(index * 2.4 + i * 2.1) * 4;
    paint.save();
    paint.translate(x, y);
    paint.scale(1, ry / rx);
    const grad = paint.createRadialGradient(-rx * 0.18, -rx * 0.32, rx * 0.1, 0, 0, rx);
    const cap = i >= 3;
    grad.addColorStop(0, cap ? '#f3fbff' : '#c1d8e8');
    grad.addColorStop(0.42, cap ? '#bfd5e7' : '#91b1ca');
    grad.addColorStop(0.76, cap ? '#7d9bb7d9' : '#4c688ed9');
    grad.addColorStop(1, '#607d9f00');
    paint.fillStyle = grad;
    paint.fillRect(-rx, -rx, rx * 2, rx * 2);
    paint.restore();
  }
  cloudSprites[index] = canvas;
  return canvas;
}

export function drawSummonedCloud(ctx, unit, height, seed, age) {
  const t = clamp(age / KING_CLOUD_FORM_TIME, 0, 1);
  const grow = 1 - (1 - t) ** 2.5;
  const width = unit * lerp(0.27, 1.87, grow);
  const tall = height * lerp(0.18, 1.12, grow);
  const drift = (1 - grow) * unit * 0.26 * Math.sin(seed * TAU);
  ctx.save();
  ctx.globalAlpha *= grow;
  ctx.drawImage(cloudSprite(Math.floor(seed * 6)), -width / 2 + drift, -tall, width, tall * 1.09);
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
  ctx.lineJoin = 'round';

  for (let i = -3; i <= 3; i++) {
    plume(ctx, i * 0.049, 0.31, 0.42 - Math.abs(i) * 0.022, 0.055,
      Math.PI / 2 - i * 0.14, '#d3b391', '#403644');
  }
  wing(ctx, -1, swing * (beat?.side === 1 ? 0.73 : 1), turning);
  wing(ctx, 1, swing * (beat?.side === -1 ? 0.73 : 1), turning);

  const body = ctx.createLinearGradient(-0.3, -0.2, 0.34, 0.56);
  body.addColorStop(0, '#fbefd7');
  body.addColorStop(0.44, '#e2c2a1');
  body.addColorStop(1, '#66505a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -0.38 - cry * 0.13);
  ctx.bezierCurveTo(0.42, -0.3, 0.38, 0.36, 0.06, 0.56);
  ctx.bezierCurveTo(-0.37, 0.47, -0.46, -0.1, 0, -0.38 - cry * 0.13);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      plume(ctx, side * 0.06, 0.01 + i * 0.095, 0.19 - i * 0.015, 0.031,
        Math.PI / 2 - side * (0.72 - i * 0.097), '#f7dcb4', '#ad8271');
    }
  }
  drawHead(ctx, turning, cry);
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
