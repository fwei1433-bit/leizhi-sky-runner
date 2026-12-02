import { TAU, clamp, easeInOutCubic, lerp } from './math.js';
import { ELBOW_IMPACT_TIME } from './bosses.js';

// The side pane slides back while the arm winds up inside the cabin.
// The forearm folds back toward the shoulder as the elbow leads the strike.
const poses = [
  [0,             0,    0,  1.20, -1.48],
  [0.095,      0.84, 0.40,  0.98, -1.82],
  [0.181,         1, 0.62,  0.85, -2.20],
  [ELBOW_IMPACT_TIME, 1, 1, -0.25, -2.56],
  [0.325,         1, 0.93, -0.12, -2.44],
  [0.465,      0.83, 0.49,  0.65, -2.03],
  [0.62,          0,    0,  1.20, -1.48]
];

function poseAt(t) {
  const i = poses.findIndex(pose => pose[0] >= t);
  if (i < 1) return poses[0].slice(1);
  const previous = poses[i - 1];
  const next = poses[i];
  const blend = easeInOutCubic((t - previous[0]) / (next[0] - previous[0]));
  return previous.slice(1).map((value, axis) => lerp(value, next[axis + 1], blend));
}

function ellipse(ctx, x, y, rx, ry, angle, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
  ctx.fill();
}

function stroke(ctx, color, width, points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.stroke();
}

function drawSideWindow(ctx, open) {
  ctx.beginPath();
  ctx.moveTo(10, -25);
  ctx.quadraticCurveTo(16, -23, 18.8, -10.3);
  ctx.lineTo(10.4, -12.5);
  ctx.closePath();
  ctx.fillStyle = '#172d40';
  ctx.fill();
  ctx.strokeStyle = '#9bdfdf';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  stroke(ctx, '#70b6c7', 1.4, [[10.8, -24], [11.2 + 5 * (1-open), -12.4]]);
}

function limb(ctx, from, to, startWidth, endWidth, colors) {
  const [x, y] = from;
  const angle = Math.atan2(to[1] - y, to[0] - x);
  const length = Math.hypot(to[0] - x, to[1] - y);
  const a = startWidth / 2;
  const b = endWidth / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const shading = ctx.createLinearGradient(0, -a, 0, a);
  shading.addColorStop(0, colors[0]);
  shading.addColorStop(0.40, colors[1]);
  shading.addColorStop(1, colors[2]);
  ctx.fillStyle = shading;
  ctx.strokeStyle = colors[3];
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-1.5, -a * 0.68);
  ctx.quadraticCurveTo(length * 0.22, -a * 1.05, length * 0.54, -a * 0.78 - b * 0.19);
  ctx.quadraticCurveTo(length * 0.88, -b, length, -b);
  ctx.bezierCurveTo(length + b * 0.92, -b, length + b * 0.92, b, length, b);
  ctx.quadraticCurveTo(length * 0.42, b * 0.74 + a * 0.34, 0, a);
  ctx.quadraticCurveTo(-a * 0.69, a * 0.5, -1.5, -a * 0.68);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const skin = ['#a37357', '#754936', '#442922', '#30201c'];
const sleeve = ['#93adc0', '#536c8c', '#34455c', '#1e2939'];

function drawFist(ctx, [x, y], angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const shade = ctx.createLinearGradient(0, -4, 0, 4);
  shade.addColorStop(0, '#906049');
  shade.addColorStop(1, '#432921');
  ctx.fillStyle = shade;
  ctx.strokeStyle = '#38231e';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-3.8, -2.1);
  ctx.bezierCurveTo(-1.6, -5.1, 1.8, -4.7, 3.3, -4.5);
  ctx.quadraticCurveTo(6.4, -3.5, 5.9, -0.4);
  ctx.quadraticCurveTo(6.7, 2, 4.4, 4.5);
  ctx.quadraticCurveTo(0.9, 5.6, -3.2, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ellipse(ctx, 1, 2.3, 3.4, 1.7, -0.23, '#81523e');
  stroke(ctx, '#442a24', 0.7, [[2, -4], [2.7, -2.3], [3.1, -0.75]]);
  stroke(ctx, '#442a24', 0.7, [[4.1, -3.7], [4.5, -2.3], [4.7, -0.85]]);
  ctx.restore();
}

export function drawPilotElbow(ctx, boss, target) {
  if (!boss?.elbow) return;
  const { at, direction, duration, scout } = boss.elbow;
  const elapsed = boss.time - at;
  if (elapsed <= 0 || elapsed >= duration) return;
  const [open, lean, upper, lower] = poseAt(elapsed);
  ctx.save();
  ctx.scale(direction, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.globalAlpha *= Math.min(1, elapsed * 23, (duration - elapsed) * 19);
  drawSideWindow(ctx, open);
  // The sill masks the arm inside the glass throughout extension and recovery.
  ctx.beginPath();
  ctx.moveTo(11.0, -24);
  ctx.lineTo(19, -24);
  ctx.lineTo(24, -45);
  ctx.lineTo(130, -70);
  ctx.lineTo(130, 80);
  ctx.lineTo(22, 80);
  ctx.lineTo(18.4, -10);
  ctx.lineTo(11, -12.4);
  ctx.closePath();
  ctx.clip();
  const shoulder = [6 + 7 * lean, -17.4];
  const aim = target ? easeInOutCubic(clamp(1 - Math.abs(elapsed - ELBOW_IMPACT_TIME) / 0.105, 0, 1)) : 0;
  let upperAngle = upper;
  let upperLength = lerp(8, scout ? 36 : 42, lean);
  if (aim > 0) {
    const dx = clamp(target[0] * direction - 3, 30, 77) - shoulder[0];
    const dy = clamp(target[1], -36, 14) - shoulder[1];
    upperAngle = lerp(upper, Math.atan2(dy, dx), aim);
    upperLength = lerp(upperLength, clamp(Math.hypot(dx, dy), 15, 62), aim);
  }
  const foreLength = lerp(8, 25, lean);
  const foreAngle = lower + (upperAngle - upper) * 0.61;
  const elbow = [shoulder[0] + Math.cos(upperAngle) * upperLength, shoulder[1] + Math.sin(upperAngle) * upperLength];
  const cuff = [lerp(shoulder[0], elbow[0], 0.22), lerp(shoulder[1], elbow[1], 0.22)];
  const hand = [elbow[0] + Math.cos(foreAngle) * foreLength, elbow[1] + Math.sin(foreAngle) * foreLength];
  limb(ctx, shoulder, cuff, 15.5, 10.5, sleeve);
  limb(ctx, cuff, elbow, 10.9, 10.2, skin);
  ellipse(ctx, elbow[0], elbow[1], 5.7, 4.72, upperAngle, '#704735');
  limb(ctx, elbow, hand, 10.2, 6.35, skin);
  ellipse(ctx, elbow[0] + 2.2, elbow[1] - 1.15, 3.1, 2.4, upperAngle, '#8a5a41');
  drawFist(ctx, hand, foreAngle);

  const accent = 1 - Math.abs(elapsed - ELBOW_IMPACT_TIME) / 0.082;
  if (accent > 0) {
    ctx.globalAlpha *= accent * 0.8;
    stroke(ctx, '#fff1ca', 1.65, [[elbow[0] - 8, elbow[1] + 11], [elbow[0] + 5, elbow[1] + 8], [elbow[0] + 11, elbow[1] - 1]]);
    stroke(ctx, '#fde8b7', 1.1, [[elbow[0] - 2, elbow[1] + 15], [elbow[0] + 11, elbow[1] + 10]]);
  }
  ctx.restore();
}
