import { LANE_CENTERS } from './config.js';
import { TAU, clamp } from './math.js';
import { TV_SHATTER_TIME, TV_STUN_TAPS } from './television.js';

const ink = '#252035';
const metal = '#93949b';
const highlight = '#e5d0ab';
const dark = '#453949';

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function pixels(ctx, rows, x, y, color, size = 1) {
  for (let row = 0; row < rows.length; row++) {
    for (let column = 0; column < rows[row].length; column++) {
      if (rows[row][column] === '#') rect(ctx, x + column * size, y + row * size, size, size, color);
    }
  }
}

const grin = ['##          ##',' ####    #### ','   ###  ###   ','              ',
  '###        ###',' ############ ','  ##########  ','   ## ## ##   '];

function arm(ctx, side, flex, swing) {
  ctx.save();
  ctx.scale(side, 1);
  ctx.translate(12, -2);
  ctx.rotate(swing);
  rect(ctx, 0, -4, 12, 12, ink);
  rect(ctx, 1, -3, 11, 10, dark);
  rect(ctx, 2, -3, 9, 7, metal);
  rect(ctx, 3, -3, 7, 3, highlight);
  rect(ctx, 5, 4, 6, 2, '#7a6b67');
  ctx.translate(10, 4);
  ctx.rotate(-flex);
  rect(ctx, -2, -2, 15, 8, ink);
  rect(ctx, -1, -1, 12, 6, dark);
  rect(ctx, 1, -1, 10, 4, highlight);
  rect(ctx, 9, -2, 7, 7, ink);
  rect(ctx, 10, -1, 5, 5, '#a67a62');
  rect(ctx, 13, -1, 2, 3, '#edbd96');
  ctx.restore();
}

export function drawTelevision(ctx, boss, point, yaw = 0) {
  const scale = point.s * 0.19;
  const signal = boss.phase === 'tvSignal' || boss.phase === 'tvStun';
  const snow = !signal && ['tvGears', 'tvStatic', 'vulnerable'].includes(boss.phase);
  const flex = boss.phase === 'arrival' ? 1.54 : 1.1;
  const move = Math.sin(boss.time * 4.5);
  const last = boss.tvGears.at(-1);
  const throwTime = last ? clamp((boss.time - last.thrownAt) / 0.36, 0, 1) : 1;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(Math.sin(boss.time * 2.6) * 0.07 + Math.sin(yaw) * 0.12);
  ctx.scale(scale, scale);
  for (const side of [-1, 1]) {
    const throwing = last && (last.lane < 2 ? -1 : 1) === side ? Math.sin(Math.PI * throwTime) : 0;
    arm(ctx, side, flex - throwing * 1.3, move * 0.12 - throwing * 0.88);
  }
  rect(ctx, -13, -13, 26, 27, ink);
  rect(ctx, -12, -12, 24, 25, '#7f6257');
  rect(ctx, -11, -11, 22, 22, '#b38869');
  rect(ctx, -11, -11, 22, 2, '#eccca5');
  rect(ctx, 10, -10, 2, 22, '#694b4e');
  rect(ctx, -10, 12, 21, 1, '#503747');
  rect(ctx, -9, -9, 18, 17, '#27283b');
  rect(ctx, -8, -8, 16, 15, signal ? '#33234c' : '#192d37');
  const frame = Math.floor(boss.time * 13);
  if (signal) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-8, -8, 16, 15);
    ctx.clip();
    rect(ctx, -8, -8, 16, 15, '#0b0b0d');
    const spacing = 0.81;
    const shift = (boss.time * 3.2) % spacing;
    ctx.strokeStyle = '#f9f9ef';
    ctx.lineWidth = 0.37;
    ctx.beginPath();
    for (let radius = shift; radius < 12; radius += spacing) {
      ctx.moveTo(radius, -0.5);
      ctx.arc(0, -0.5, radius, 0, TAU);
    }
    ctx.stroke();
    ctx.restore();
  } else if (snow) {
    for (let y = -7; y < 7; y++) for (let x = -7; x < 8; x++) {
      const noise = ((Math.imul(x, 251) ^ Math.imul(y, 661) ^ Math.imul(frame, 1231)) >>> 4) & 7;
      rect(ctx, x, y, 1, 1, ['#191825', '#33323d', '#64646c', '#a5a5a5', '#eae9df'][Math.min(4, noise)]);
    }
  } else {
    pixels(ctx, grin, -7, -5, '#e8ec83');
  }
  rect(ctx, -9, 10, 7, 1, '#674b4a');
  rect(ctx, 7, 9, 2, 2, signal ? '#fa9b8f' : '#f7cf72');
  rect(ctx, -3, -16, 6, 4, ink);
  rect(ctx, -1, -18, 2, 3, metal);
  const blade = Math.cos(boss.time * 30) * 18;
  rect(ctx, -19, -20, 38, 3, '#e2e3ed59');
  rect(ctx, -16, -19, 32, 1, '#eee7d4ba');
  rect(ctx, Math.min(0, blade), -19, Math.max(2, Math.abs(blade)), 2, '#d4c2a3');
  rect(ctx, Math.min(0, -blade), -17, Math.max(2, Math.abs(blade)), 1, '#63576a');
  rect(ctx, -2, -19, 4, 2, ink);
  ctx.restore();
}

export function drawTelevisionObjects(ctx, boss, project) {
  for (const part of boss.tvParts) {
    const p = project(LANE_CENTERS[part.lane], 0.73, part.z);
    const r = p.s * 0.69;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(boss.time * 4 + part.seed * TAU);
    rect(ctx, -r, -r * 0.54, r * 2, r * 1.08, ink);
    rect(ctx, -r * 0.9, -r * 0.43, r * 1.80, r * 0.84, '#a08472');
    rect(ctx, -r * 0.57, -r * 0.3, r * 1.15, r * 0.6, '#686570');
    for (const side of [-1, 1]) {
      rect(ctx, side * r * 0.75 - r * 0.09, -r * 0.24, r * 0.18, r * 0.49, '#e3d3a8');
      rect(ctx, side * r * 0.32 - r * 0.14, -r * 0.12, r * 0.28, r * 0.27, ink);
    }
    ctx.restore();
  }
  for (const gear of boss.tvGears) {
    const launch = Math.max(0, 1 - (boss.time - gear.thrownAt) / 0.2);
    if (launch > 0) {
      const source = project(boss.x + (gear.lane < 2 ? -2.5 : 2.5), 1.16, boss.z);
      const end = project(LANE_CENTERS[gear.lane], 0.62, gear.z);
      ctx.strokeStyle = 'rgba(255,217,152,' + launch * 0.62 + ')';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(source.x, source.y);
      ctx.quadraticCurveTo((source.x + end.x) / 2, Math.min(source.y, end.y) - 13, end.x, end.y);
      ctx.stroke();
    }
    const p = project(LANE_CENTERS[gear.lane], 0.62, gear.z), r = Math.max(3, p.s * 0.99);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(boss.time * 9 + gear.seed * TAU);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      rect(ctx, r * 0.56, -r * 0.24, r * 0.54, r * 0.48, ink);
      rect(ctx, r * 0.61, -r * 0.17, r * 0.43, r * 0.32, metal);
    }
    for (const [radius, tint] of [[r * 0.83, ink], [r * 0.74, '#cfb498'], [r * 0.48, '#806171'], [r * 0.24, ink]]) {
      ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.fillStyle = tint; ctx.fill();
    }
    ctx.restore();
  }
  const age = boss.time - boss.hitAt;
  if (age < TV_SHATTER_TIME) {
    for (const burst of boss.tvBursts) drawPartBurst(ctx, project, burst, age);
  }
}

function drawPartBurst(ctx, project, burst, age) {
  const point = project(LANE_CENTERS[burst.lane], burst.gear ? 0.62 : 0.73, burst.z - age * 4);
  const scale = point.s * (burst.gear ? 1 : 0.72);
  const life = age / TV_SHATTER_TIME;
  const scatter = 0.48 + (1 - (1 - life) ** 2) * 2.45;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.scale(scale, scale);
  if (life < 0.37) {
    const flash = 1 - life / 0.37;
    ctx.globalAlpha = flash;
    ctx.strokeStyle = '#ffc477';
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, 0.52 + life * 4, 0, TAU);
    ctx.stroke();
    ctx.save();
    ctx.rotate(burst.seed * TAU);
    ctx.scale(flash, flash);
    ctx.fillStyle = '#fff1c5';
    ctx.beginPath();
    ctx.moveTo(0, -0.66);
    ctx.lineTo(0.12, -0.12);
    ctx.lineTo(0.58, 0);
    ctx.lineTo(0.12, 0.11);
    ctx.lineTo(0, 0.55);
    ctx.lineTo(-0.13, 0.1);
    ctx.lineTo(-0.58, 0);
    ctx.lineTo(-0.11, -0.12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1 - life ** 1.5;
  const count = burst.gear ? 12 : 9;
  for (let index = 0; index < count; index++) {
    const angle = index * TAU / count + burst.seed * TAU + (index % 3) * 0.14;
    const offset = scatter * (0.68 + (index % 4) * 0.21);
    const x = Math.cos(angle) * offset;
    const y = Math.sin(angle) * offset * 0.79 + life ** 2 * 0.88;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + life * (index % 2 ? -4 : 5));
    if (index % 3 === 0) {
      rect(ctx, -0.15, -0.19, 0.31, 0.36, ink);
      rect(ctx, -0.12, -0.15, 0.24, 0.18, burst.gear ? metal : '#bd8d72');
      rect(ctx, -0.11, -0.14, 0.2, 0.06, highlight);
    } else {
      rect(ctx, -0.12, -0.06, 0.24, 0.11, index % 2 ? '#fdd086' : '#ff9966');
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawTelevisionStun(ctx, boss, player, W) {
  if (boss.phase !== 'tvStun') return;
  const x = clamp(player.x, 81, W - 81);
  const y = player.y - clamp(player.s * 1.28, 54, 78);
  ctx.save();
  ctx.strokeStyle = '#ffd78c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(player.x, player.y - 12, 31, 23, 0, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = boss.time * 7 + i * TAU / 3;
    rect(ctx, player.x + Math.cos(a) * 36 - 3, player.y - 12 + Math.sin(a) * 26 - 3, 6, 6, '#fff0a3');
  }
  rect(ctx, x - 78, y - 22, 156, 44, '#262139');
  ctx.fillStyle = '#fff3de';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`连按 / 点击 ${TV_STUN_TAPS} 下`, x, y - 5);
  const width = 131 / TV_STUN_TAPS;
  for (let i = 0; i < TV_STUN_TAPS; i++) {
    rect(ctx, x - 65 + i * width, y + 1, width - 2, 7, i < boss.tvTaps ? '#f4c978' : '#5f526e');
  }
  rect(ctx, x - 65, y + 13, 130 * clamp(1 - boss.age / boss.duration, 0, 1), 3, '#e9979f');
  ctx.restore();
}
