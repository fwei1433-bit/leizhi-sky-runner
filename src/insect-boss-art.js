import { LANE_CENTERS, LANE_WIDTH } from './config.js';
import { insectPlayerFlight, redBugInReach } from './insect-boss.js';
import { clamp, easeOutCubic, lerp, TAU } from './math.js';

const SPRITE_WIDTH = 256;
const SPRITE_HEIGHT = 184;
const ORIGIN_X = SPRITE_WIDTH / 2;
const ORIGIN_Y = 76;
const INK = '#140e23';

function shape(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function line(ctx, points, paint, width = 1) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.lineWidth = width;
  ctx.strokeStyle = paint;
  ctx.stroke();
}

function gradient(ctx, x1, y1, x2, y2, stops) {
  const paint = ctx.createLinearGradient(x1, y1, x2, y2);
  for (const [index, color] of stops.entries()) paint.addColorStop(index / (stops.length - 1), color);
  return paint;
}

function drawAbdomen(ctx, time, tier, coil) {
  ctx.save();
  ctx.translate(Math.sin(time * 8) * 0.8, coil ? -7 : 1);
  const segments = [[6, 48, 55], [9, 43, 49], [13, 37, 43], [17, 30, 37], [19, 23, 30]];
  const plate = gradient(ctx, -20, 39, 19, 40, tier
    ? ['#41263e', '#945046', '#c27950', '#59283f', '#22172c']
    : ['#36304c', '#866665', '#b68f68', '#5b3c59', '#262138']);
  for (const [width, top, bottom] of segments) {
    shape(ctx, [-width,top, width,top, width-2,bottom-5, 0,bottom, 2-width,bottom-5], plate, INK, 1.4);
    line(ctx, [-width+3,top+3, 0,bottom-2, width-3,top+3], tier ? '#d2957c' : '#bca183', 1);
    ctx.fillStyle = tier ? '#f8967c' : '#d7a9c3';
    ctx.fillRect(-1.1, bottom - 2.3, 2.2, 0.9);
  }
  ctx.restore();
}

function drawLegs(ctx, time, tier, stunned) {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(16, 8);
    ctx.rotate(Math.sin(time * 13 + side) * 0.11 + (stunned ? 0.33 : 0));
    for (let i = 0; i < 2; i++) {
      ctx.translate(-1, i * 6.5);
      const limb = [1,0, 11,-1, 19,6, 24,16, 27,17, 25,21, 20,18, 16,9, 10,4, 1,5];
      shape(ctx, limb, tier ? '#653447' : '#483954', '#25182d', 1.1);
      line(ctx, [4,1, 11,1, 18,7, 22,14], tier ? '#be766d' : '#a28bb2', 0.9);
    }
    ctx.restore();
  }
}

function drawWings(ctx, time, tier, tension) {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const beat = Math.sin(time * 28 + side * 0.19);
    ctx.rotate(beat * (tension ? 0.11 : 0.065) - (tension ? 0.19 : 0.03));
    ctx.scale(1, 0.86 + beat * 0.21);
    const membrane = gradient(ctx, 25, -29, 64, 6, tier
      ? ['#9c4f61', '#f8ad8c', '#e8b3a1a3', '#6d3a70bd', '#ffe6c2e5']
      : ['#85586f', '#efb8c6', '#edc3c7a1', '#634c91ac', '#f5dfcbe5']);
    const rear = gradient(ctx, 16, -8, 77, 15, ['#4a2e59', '#715582c9', '#b58faa89', '#e0b8a997']);
    shape(ctx, [13,-11, 29,-12, 48,-4, 63,2, 78,11, 82,17, 75,20, 60,17, 41,12, 18,3],
      rear, '#4a345c', 1.5);
    line(ctx, [24,-5, 44,3, 61,11, 77,16], '#ead5dc', 0.9);
    line(ctx, [42,3, 53,3, 63,7, 67,13], '#8a699e', 0.85);
    line(ctx, [49,9, 56,8, 64,15, 69,17], '#b79ab6', 0.75);
    shape(ctx, [15,-12, 27,-20, 49,-28, 70,-32, 99,-32, 108,-29, 108,-24, 100,-15, 87,-8,
      70,-3, 43,0, 22,-2], membrane, '#39263e', 2);
    shape(ctx, [20,-12, 39,-21, 61,-27, 91,-30, 106,-28, 90,-26, 65,-23, 45,-17],
      tier ? '#f7a192' : '#efb6c2');
    line(ctx, [23,-9, 48,-13, 64,-17, 102,-25], '#493345', 1.4);
    line(ctx, [42,-12, 51,-17, 57,-23, 75,-28], '#f4d1c1', 1.2);
    line(ctx, [57,-15, 66,-11, 77,-10, 88,-12], '#ffddd0', 1.3);
    line(ctx, [30,-7, 47,-6, 61,-3, 72,2, 78,9], '#cba9bf', 1.3);
    line(ctx, [53,-6, 59,-9, 68,-9], '#60415d');
    line(ctx, [56,-16, 63,-22, 73,-25, 85,-26, 95,-25], '#f8d2c1', 0.7);
    line(ctx, [73,-18, 79,-23, 91,-25, 98,-26], '#733d66', 0.8);
    line(ctx, [71,-12, 78,-15, 86,-17, 94,-18], '#c86d95', 0.85);
    line(ctx, [47,-9, 53,-13, 63,-15, 72,-15, 81,-13, 91,-13], '#9176a3', 0.7);
    line(ctx, [49,-8, 56,-5, 63,-4, 71,-5, 80,-7], '#ffeddd', 1.05);
    line(ctx, [29,-10, 35,-12, 41,-13], '#ffe2c7', 1.65);
    line(ctx, [97,-29, 104,-28, 106,-26, 104,-23], '#f9d1bd', 1.05);
    ctx.restore();
  }
}

function drawBody(ctx, tier, open) {
  const shell = gradient(ctx, -23, -26, 25, 24, tier
    ? ['#b65c45', '#573245', '#8a463b', '#2d162c']
    : ['#c09a64', '#583c49', '#8c6754', '#2c2135']);
  const crown = gradient(ctx, 0, -46, 0, -8, tier
    ? ['#452030', '#ad5542', '#db7960', '#2c1629']
    : ['#392037', '#6f4c51', '#aa8b61', '#282032']);
  shape(ctx, [-32,-12, -27,-23, -19,-21, 0,-15, 19,-21, 27,-23, 32,-12, 34,3, 21,17,
    18,25, 8,34, 0,36, -8,34, -18,25, -21,17, -34,3], shell, INK, 2.5);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    shape(ctx, [17,-14, 25,-20, 30,-16, 33,-6, 30,3, 22,6, 17,2],
      shell, '#3a2436', 1.6);
    shape(ctx, [18,-15, 23,-20, 27,-19, 31,-14, 32,-7, 28,-4, 20,-6],
      gradient(ctx, 19, -18, 31, -3, tier ? ['#dc8f68', '#7e4d50', '#41283e'] : ['#d8b284', '#8b665a', '#403047']));
    shape(ctx, [22,-13, 26,-15, 29,-11, 27,-7, 22,-7], tier ? '#e59881' : '#ddaa75');
    shape(ctx, [23,-12, 26,-13, 27,-11, 25,-9, 23,-9], '#fce6bd');
    line(ctx, [30,2, 27,8, 19,12, 16,21, 9,27], '#cb8f75', 1.4);
    line(ctx, [27,8, 22,9, 15,16], '#51354a');
    shape(ctx, [17,4, 23,5, 24,8, 18,13, 15,18, 11,18, 13,10], '#342337', '#7a5763', 0.9);
    line(ctx, [18,5, 20,8, 17,11, 15,15], tier ? '#da756a' : '#bc9295', 1);
    line(ctx, [22,10, 24,8, 27,7], '#ecd0a1', 0.8);
    line(ctx, [16,20, 13,24, 9,25, 4,30], '#75485c', 1.2);
    for (let row = 0; row < 4; row++) {
      const y = -33 + row * 2.1;
      ctx.fillStyle = row % 2 ? '#a16b6b' : '#eed5b4';
      ctx.fillRect(19 + row * 0.5, y, 1.4, 1.1);
    }
    ctx.restore();
  }
  shape(ctx, [-22,-16, -23,-32, -18,-43, -10,-47, 10,-47, 18,-43, 23,-32, 22,-16, 15,-10,
    -15,-10], crown, INK, 2);
  line(ctx, [-20,-25, -20,-34, -15,-42, -7,-45, 7,-45, 15,-42, 20,-34, 20,-25],
    tier ? '#f78092' : '#d899cc', 1.8);
  line(ctx, [-13,-35, -7,-39, 7,-39, 13,-35], tier ? '#f69276' : '#d2b47f', 1.6);
  line(ctx, [-16,-36, -11,-41, -4,-43, 4,-43, 10,-41, 16,-36], '#946a83', 1);
  line(ctx, [-12,-40, -8,-42, -3,-43, 2,-43], '#f9d4be', 0.9);
  const glass = gradient(ctx, -18, -14, 18, -19, tier
    ? ['#2b152a', '#702735', '#ac4c56', '#321627']
    : ['#241c35', '#51405f', '#855299', '#2a1c32']);
  shape(ctx, [-18,-9, -18,-25, -13,-33, -6,-36, 6,-36, 13,-33, 18,-25, 18,-9, 9,5,
    3,9, -3,9, -9,5], glass, tier ? '#f5a082' : '#ad9673', 1.8);
  shape(ctx, [-9,-28, -2,-32, 5,-32, 9,-27, 9,-17, 5,-10, 1,-11, 0,-24],
    gradient(ctx, 0, -33, 0, -5, tier ? ['#d77683', '#a7475f', '#70314e'] : ['#a980be', '#87599e', '#5a3d78']));
  shape(ctx, [-14,-25, -11,-29, -9,-30, -11,-25, -11,-17, -14,-16], '#fff0e5', null);
  shape(ctx, [3,-30, 6,-29, 8,-26, 8,-22, 5,-24, 3,-26], tier ? '#ffaba3' : '#c798d3');
  line(ctx, [11,-27, 14,-23, 15,-17, 15,-11], tier ? '#d06c80' : '#aa80bb', 0.95);
  line(ctx, [-13,-22, -13,-16, -11,-13], '#f4d1cc', 1.3);
  shape(ctx, [-16,-9, -10,-8, -6,-2, -7,6, -12,4, -17,-2], '#28172c', '#b07b66');
  shape(ctx, [16,-9, 10,-8, 6,-2, 7,6, 12,4, 17,-2], '#28172c', '#b07b66');
  const eye = tier ? '#ff7e83' : '#f2a1ed';
  line(ctx, [-14,-5, -11,-3, -8,2], eye, 1.4);
  line(ctx, [14,-5, 11,-3, 8,2], eye, 1.4);
  shape(ctx, [-11,7, -5,11, 5,11, 11,7, 8,17, 0,23, -8,17], '#27192b', '#bd957a');
  if (open) {
    shape(ctx, [-6,12, 6,12, 4,19, 0,23, -4,19], '#100a19');
    line(ctx, [-5,13, -2,17, 0,14, 2,17, 5,13], tier ? '#fab392' : '#e4c4ba', 1.4);
  } else {
    line(ctx, [-7,13, 0,16, 7,13], '#eab19c', 1.4);
    line(ctx, [-6,16, 0,19, 6,16], '#73586b', 1.3);
  }
  line(ctx, [-11,23, 0,29, 11,23], tier ? '#d97668' : '#be8272', 1.6);
  line(ctx, [-8,25, 0,31, 8,25], '#3b293e', 1.3);
  line(ctx, [-5,28, 0,32, 5,28], '#b18570', 1);
}

function slashPose(progress) {
  return [lerp(0.57, 0.74, progress), lerp(-1.04, -0.93, progress)];
}

function limbs(boss, side, time) {
  const p = clamp((boss.age + time) / boss.duration, 0, 1);
  const selected = side === boss.insect.side;
  const hover = Math.sin(boss.time * 7 + side * 0.7) * 0.045;
  switch (boss.phase) {
    case 'insectRage':
    case 'insectAnger': {
      const lift = easeOutCubic(Math.min(1, p * 3));
      return [lerp(-0.10, -1.30, lift) + hover * 3, lerp(-0.10, -0.78, lift)];
    }
    case 'insectApproach': return [-1.30 * (1 - p * 0.88) + hover, lerp(-0.78, -0.10, p)];
    case 'insectLift': return selected ? [-0.11 - Math.min(1, p * 2.1) * 1.19, -0.28 - p * 0.38] : [p * 0.30, p * 0.19];
    case 'insectSlash': return selected ? slashPose(p) : [-0.18, 0.02];
    case 'insectClawRecover': {
      const [tilt, wrist] = selected ? slashPose(1) : [-0.18, 0.02];
      const settle = easeOutCubic(p);
      return [lerp(tilt, hover, settle), lerp(wrist, -0.09 + hover, settle)];
    }
    case 'insectRamCoil': return [0.15 - p * 0.82, 0.20 + p * 0.70];
    case 'insectRam': return [0.36 - p * 0.34, -0.97 + p * 0.35];
    case 'insectRebound': return [lerp(0.10, hover, p), lerp(-0.61, -0.09 + hover, p)];
    case 'insectStun': return [0.72 + hover * 0.6, -0.19 + hover];
    case 'insectShift': {
      const settle = easeOutCubic(Math.min(1, p * 1.6));
      if (boss.previousPhase === 'insectStun') return [lerp(0.72, hover, settle), lerp(-0.19, -0.09, settle)];
      return [hover, -0.09 + hover];
    }
    default: return [hover, -0.09 + hover];
  }
}

function drawArm(ctx, side, tilt, wrist, tier, cutting) {
  ctx.save();
  ctx.scale(side, 1);
  ctx.translate(21, -3);
  ctx.rotate(tilt);
  const plating = gradient(ctx, 5, 0, 20, 18, tier
    ? ['#bf735c', '#693647', '#362139']
    : ['#af8c62', '#62505b', '#312638']);
  shape(ctx, [0,-7, 9,-9, 17,-3, 24,5, 36,7, 40,13, 34,20, 20,16, 7,9, 0,8],
    plating, INK, 2);
  line(ctx, [4,-5, 12,-5, 21,4, 31,8], tier ? '#eea481' : '#d5b78d', 1.4);
  shape(ctx, [13,1, 19,5, 18,11, 12,9], '#3c2b3b', '#805c60');
  line(ctx, [10,1, 11,6, 7,8], '#aa7d78', 0.85);
  line(ctx, [20,6, 22,9, 27,10, 30,12], '#d4a38b', 0.87);
  line(ctx, [21,12, 26,14, 28,14], '#85576c', 1.05);
  shape(ctx, [30,7, 39,5, 46,10, 46,16, 38,22, 33,19], plating, INK, 2.2);
  line(ctx, [33,8, 39,8, 43,11], '#dfad9a');
  ctx.translate(42, 13);
  ctx.rotate(wrist);
  ctx.scale(1.05, 1.17);
  const blade = gradient(ctx, -8, 5, 20, 14, tier
    ? ['#371b30', '#854357', '#542443', '#241329']
    : ['#2a1a37', '#665082', '#3b2a59', '#19152c']);
  shape(ctx, [-8,-5, -9,-12, -5,-18, 3,-18, 12,-12, 18,-5, 22,4, 22,16,
    18,28, 12,39, 2,50, -8,56, -4,49, 2,39, 5,28, 5,16, 2,8, -5,5], blade, INK, 2.5);
  line(ctx, [-6,-7, -5,-13, -1,-15, 4,-14, 12,-8, 17,-1, 19,12, 17,25, 11,38, 2,49, -6,55],
    cutting ? '#ffd2ff' : tier ? '#f58ba2' : '#c6a4ec', cutting ? 2.3 : 1.65);
  line(ctx, [-5,-3, 2,0, 7,6, 9,15, 8,27, 5,37, 0,46], tier ? '#bb5f82' : '#7e70bd', 1.25);
  shape(ctx, [-3,-11, 3,-11, 10,-6, 13,-1, 7,-4, 0,-6], tier ? '#e48799' : '#ae93cb');
  shape(ctx, [0,-6, 8,-3, 15,2, 17,10, 16,20, 12,31, 6,41, 0,48, 6,37, 10,26, 11,17, 9,8, 5,2],
    gradient(ctx, 6, -4, 12, 32, tier ? ['#ba637e', '#632f51', '#8d4b72'] : ['#a28bc6', '#443966', '#63558c']));
  line(ctx, [12,1, 16,7, 16,16, 14,23], tier ? '#ffc2c2' : '#e4d6ff', 0.85);
  line(ctx, [13,27, 10,34, 7,38], tier ? '#ff9ca7' : '#bca9ec', 0.75);
  line(ctx, [-4,-2, 0,0, 3,4], '#efe1ee', 1);
  ctx.restore();
}

function star(ctx, x, y, radius, color) {
  shape(ctx, [x,y-radius, x+radius*.24,y-radius*.27, x+radius,y, x+radius*.24,y+radius*.26,
    x,y+radius, x-radius*.24,y+radius*.26, x-radius,y, x-radius*.24,y-radius*.27], color);
}

function drawStun(ctx, time) {
  ctx.strokeStyle = '#dfaa5b';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.ellipse(0, -47, 29, 8, 0, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const angle = time * 11 + i * TAU / 3;
    const size = 4.7 + Math.sin(angle) * 1.4;
    const x = Math.cos(angle) * 30;
    const y = -48 + Math.sin(angle) * 9;
    star(ctx, x + 1, y + 1, size + 1, '#784537');
    star(ctx, x, y, size, '#fff09c');
  }
}

function drawBug(ctx, boss, bug, project) {
  const emergence = easeOutCubic(clamp((boss.time - bug.releasedAt) / 0.35, 0, 1));
  const x = lerp(bug.originX, LANE_CENTERS[bug.lane], emergence);
  const point = project(x, 0.76 + Math.sin(boss.time * 11 + bug.seed * 8) * 0.08, bug.z);
  const red = bug.red;
  const flash = redBugInReach(bug);
  const scale = point.s * 0.042;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.scale(scale, scale);
  if (bug.fast) {
    line(ctx, [-9,-25,-8,-14,-6,-9], '#aee9ffba', 1.4);
    line(ctx, [8,-32,7,-18,6,-11], '#e1f5ffa3', 1.5);
    line(ctx, [2,-27,1,-14], '#8ac5f675', 0.9);
  }
  const flutter = 0.65 + Math.sin(boss.time * (bug.fast ? 71 : 53) + bug.seed * 5) * 0.28;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    line(ctx, [3,-6, 6,-10, 6.5,-13, 8,-13.5], red ? '#782a43' : '#251c30', 1.15);
    line(ctx, [5,1, 8,2, 10,7, 12,6], '#251c30', 1.45);
    line(ctx, [4,4, 7,6, 7,9], red ? '#771e3b' : '#34263f', 1.15);
    ctx.scale(1, flutter);
    shape(ctx, [2,-3, 9,-10, 18,-8, 17,-3, 12,2, 5,3], red ? '#ec8d8c' : '#aaa3bb', '#413447', 1);
    line(ctx, [3,0, 11,-6, 16,-7], '#f6d5c4', 1);
    line(ctx, [9,-5, 12,-4, 16,-4, 17,-5], red ? '#ffd9bb' : '#d8c9da', 0.7);
    ctx.restore();
  }
  const shell = gradient(ctx, -5, -8, 6, 8, red ? ['#ff7d69', '#9b273b', '#4f152b'] : ['#65566f', '#282137', '#0d0b18']);
  const carapace = red
    ? [-6,-7, -2,-10, 2,-10, 6,-7, 7,-2, 6,4, 3,8, 0,10, -3,8, -6,4, -7,-2]
    : [-8,-5, -4,-8, 4,-8, 8,-5, 8,1, 6,6, 2,9, 0,8, -2,9, -6,6, -8,1];
  shape(ctx, carapace, shell, flash ? '#ffcdb1' : '#201421', flash ? 1.8 : 1.2);
  line(ctx, [-5,-6, -2,-7.5, 2,-7.5, 5,-6], red ? '#ffa181' : '#b0a1bf', 0.9);
  line(ctx, [-5,-3, -3,-1, -2,-1], red ? '#fff1a5' : '#dac4e7', 1.15);
  line(ctx, [5,-3, 3,-1, 2,-1], red ? '#fff1a5' : '#dac4e7', 1.15);
  line(ctx, [-4,3, 0,5, 4,3], red ? '#ff877a' : '#5d546d', 1.15);
  line(ctx, [-8,5, -5,7, -3,8], '#22172a', 1.5);
  line(ctx, [8,5, 5,7, 3,8], '#22172a', 1.5);
  ctx.restore();
}

function drawBursts(ctx, boss, project, crashTime) {
  for (const burst of boss.insect.bursts) {
    const age = boss.time - burst.at + crashTime;
    if (age >= 0.48) continue;
    const point = project(LANE_CENTERS[burst.lane], 0.77, burst.z - age * 5);
    const expansion = age / 0.48;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.scale(point.s * 0.029, point.s * 0.029);
    ctx.globalAlpha = 1 - expansion;
    if (age < 0.105) {
      star(ctx, 0, 0, 18 * (1 - age / 0.105), '#fff1bf');
      ctx.strokeStyle = '#ffd08b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7 + expansion * 69, 5 + expansion * 42, 0, 0, TAU);
      ctx.stroke();
    }
    for (let i = 0; i < 19; i++) {
      const angle = i * 2.39996 + burst.seed * TAU;
      const distance = (0.12 + expansion ** 0.68) * (19 + (i * 11) % 29);
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance * 0.73 + expansion ** 2 * 20;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + expansion * (i % 2 ? 4 : -5));
      const color = ['#ffc1a6', '#ff634f', '#8f2546', '#4b1932', '#f8d8c5'][i % 5];
      shape(ctx, [0,-3, 5,0, 1,3,-3,1], color, i % 5 > 1 ? '#4a1930' : null);
      ctx.restore();
    }
    ctx.restore();
  }
}

const ANGER_MARKS = [[-70, -39], [83, -35], [-39, -70], [44, -73],
  [-108, -5], [108, -1], [-75, 35], [74, 37], [11, -62]];

function drawAngerMark(ctx, x, y, radius, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(radius, radius);
  ctx.lineCap = 'round';
  for (let quarter = 0; quarter < 4; quarter++) {
    ctx.beginPath();
    ctx.moveTo(0.22, -0.76);
    ctx.bezierCurveTo(0.18, -0.40, 0.32, -0.20, 0.73, -0.27);
    ctx.lineWidth = 0.37;
    ctx.strokeStyle = '#791c29';
    ctx.stroke();
    ctx.lineWidth = 0.22;
    ctx.strokeStyle = '#ff5949';
    ctx.stroke();
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();
}

function drawAnger(ctx, boss, point, unit, time) {
  const raging = boss.phase === 'insectRage';
  const switching = boss.phase === 'insectAnger';
  const sinceHit = time - boss.insect.angerAt;
  const count = raging ? ANGER_MARKS.length : switching ? 3 : sinceHit < 0.38 ? 1 : 0;
  if (!count) return;
  ctx.save();
  if (!raging && !switching) ctx.globalAlpha = 1 - sinceHit / 0.38;
  const size = clamp(unit * 0.92, 0.55, 2.1);
  for (let i = 0; i < count; i++) {
    const [x, y] = ANGER_MARKS[i];
    const oscillation = time * 40 + i * 2.1;
    const pulse = 1 + Math.sin(time * 16 + i * 1.6) * 0.17;
    drawAngerMark(ctx, point.x + x * size + Math.sin(oscillation) * 2.2,
      point.y + y * size + Math.cos(oscillation * 0.89) * 2.7,
      clamp((i % 3 === 0 ? 15 : 11) * size * pulse, 8, 33), Math.sin(oscillation) * 0.18);
  }
  if (raging) {
    const label = 'BOSS心动值上升';
    const font = clamp(unit * 13, 16, 27);
    const y = Math.max(113, point.y - size * 103);
    ctx.font = `800 ${font}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(label).width + 24;
    ctx.beginPath();
    ctx.roundRect(point.x - width / 2, y - (font + 12) / 2, width, font + 12, 9);
    ctx.fillStyle = '#411a2be8';
    ctx.fill();
    ctx.strokeStyle = '#fb7c6e';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fff1e7';
    ctx.fillText(label, point.x, y);
  }
  ctx.restore();
}

function drawRift(ctx, boss, project, crashTime) {
  const age = (boss.age + crashTime) / boss.duration;
  if (boss.phase !== 'insectSlash' || age >= 1) return;
  const x = LANE_CENTERS[boss.insect.attackLane];
  const gaps = [0, .11, .28, .43, .58, .76, .90, 1];
  const teeth = [0, -.27, .18, -.33, .32, -.19, .17, 0];
  const width = (1 - age) ** 0.7;
  const edges = (size, height) => {
    const flank = side => gaps.map((depth, i) => {
      const z = lerp(boss.z + 1, -3.5, depth);
      const span = Math.sin(Math.PI * depth) * size * width;
      return project(x + teeth[i] * width + span * side, height + teeth[i] * 0.3, z);
    });
    return [...flank(-1), ...flank(1).reverse()].flatMap(p => [p.x, p.y]);
  };
  ctx.save();
  ctx.globalAlpha = (1 - age) ** 0.46;
  ctx.shadowBlur = 18;
  ctx.shadowColor = '#b654ff';
  shape(ctx, edges(0.83, 0.44), '#4f217c', '#9526cc', 2.6);
  ctx.shadowBlur = 0;
  shape(ctx, edges(0.52, 0.48), '#150c24', '#d8a2fb', 1.2);
  shape(ctx, edges(0.115, 0.58), '#090812');
  for (let i = 0; i < 17; i++) {
    const side = i % 2 ? 1 : -1;
    const distance = (i * 37 % 100) / 100;
    const p = project(x + side * (0.32 + age * 0.61 + (i % 5) * 0.115), 0.62 + (i % 3) * 0.10,
      lerp(boss.z + 0.5, -3.9, distance));
    const tile = clamp(p.s * 0.071, 1.4, 8);
    ctx.fillStyle = i % 4 === 0 ? '#edbcff' : i % 4 === 1 ? '#5b268e' : '#311343';
    ctx.fillRect(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, tile, tile * 0.68);
  }
  ctx.restore();
}

export function createInsectArt(ctx, project) {
  let canvas;
  let sprite;

  function draw(boss, crashTime) {
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = SPRITE_WIDTH;
      canvas.height = SPRITE_HEIGHT;
      sprite = canvas.getContext('2d');
    }
    const { tier, arena } = boss.insect;
    const time = boss.time + crashTime;
    const falling = boss.phase === 'victory';
    const stunned = boss.phase === 'insectStun';
    const coil = boss.phase === 'insectRamCoil';
    const ram = boss.phase === 'insectRam';
    const angry = boss.phase === 'insectAnger' || boss.phase === 'insectRage';
    const slash = boss.phase === 'insectSlash';
    const hitAge = time - boss.insect.strikeAt;
    const parryAge = time - boss.insect.parryAt;
    const shake = angry ? Math.sin(time * 88) * 0.14 : hitAge < 0.09 ? 0.15 * Math.sin(hitAge * 66) : 0;
    const stagger = parryAge < 0.18 ? (1 - parryAge / 0.18) * 0.56 : 0;
    const height = 1.16 + Math.sin(time * 6) * 0.055 - (stunned ? 0.25 : 0) - (falling ? boss.age * 2.34 : 0);
    const p = project(boss.x + shake, height, boss.z + stagger);
    const unit = p.s * lerp(2.72, LANE_WIDTH * 3, arena) / 216;
    sprite.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    sprite.save();
    sprite.translate(ORIGIN_X, ORIGIN_Y);
    sprite.rotate(falling ? boss.age * 1.6 : stunned ? Math.sin(time * 17) * 0.04 : shake * 0.36);
    if (coil) {
      const flex = clamp(boss.age / boss.duration, 0, 1);
      sprite.scale(1 - flex * 0.15, 1 - flex * 0.21);
    }
    if (ram) sprite.scale(1.06, 1.18);
    drawAbdomen(sprite, time, tier, coil);
    drawWings(sprite, stunned ? time * 0.52 : time, tier, ram || angry || coil);
    drawLegs(sprite, time, tier, stunned);
    for (const side of [-1, 1]) {
      const [tilt, wrist] = limbs(boss, side, crashTime);
      drawArm(sprite, side, tilt, wrist, tier, slash && side === boss.insect.side);
    }
    drawBody(sprite, tier, angry || ram);
    if (stunned) drawStun(sprite, time);
    sprite.restore();

    if (tier) {
      sprite.save();
      sprite.globalCompositeOperation = 'source-atop';
      sprite.fillStyle = '#ed302f54';
      sprite.fillRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
      sprite.restore();
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (falling) ctx.globalAlpha = 1 - clamp(boss.age / boss.duration, 0, 1);
    if (ram) {
      ctx.save();
      ctx.globalAlpha *= 0.22;
      for (const shift of [1.25, 2.6]) {
        const trail = project(boss.x, height, boss.z + shift);
        ctx.drawImage(canvas, trail.x - ORIGIN_X * unit, trail.y - (ORIGIN_Y + shift * 2.3) * unit,
          SPRITE_WIDTH * unit, SPRITE_HEIGHT * unit);
      }
      ctx.restore();
    }
    ctx.drawImage(canvas, Math.round(p.x - ORIGIN_X * unit), Math.round(p.y - ORIGIN_Y * unit),
      SPRITE_WIDTH * unit, SPRITE_HEIGHT * unit);
    ctx.restore();
    drawAnger(ctx, boss, p, unit, time);
    for (let i = boss.insect.bugs.length - 1; i >= 0; i--) drawBug(ctx, boss, boss.insect.bugs[i], project);
    drawRift(ctx, boss, project, crashTime);
    drawBursts(ctx, boss, project, crashTime);
  }

  function playerEffect(boss, player) {
    const { strikeAt, parryAt } = boss.insect;
    const parry = (boss.time - parryAt) / 0.17;
    const strike = (boss.time - strikeAt) / 0.09;
    if (parry >= 1 && strike >= 1) return;
    const flight = insectPlayerFlight(boss, player);
    if (!flight) return;
    const p = project(flight.x, player.y + 0.56, flight.z);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (parry < 1) {
      const flicker = 0.58 + 0.42 * Math.abs(Math.cos(parry * 22));
      const radius = p.s * (1.0 + parry * 0.36);
      const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, radius);
      glow.addColorStop(0, '#fff7bb');
      glow.addColorStop(0.30, '#ffc440');
      glow.addColorStop(1, 'rgba(255,183,43,0)');
      ctx.globalAlpha = (1 - parry * 0.58) * flicker;
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
      for (let i = 0; i < 10; i++) {
        const angle = i * TAU / 10 + 0.27;
        const reach = radius * (0.58 + parry * 0.68);
        star(ctx, p.x + Math.cos(angle) * reach, p.y + Math.sin(angle) * reach * 0.59,
          Math.max(2, p.s * 0.12 * (1 - parry)), '#ffe19b');
      }
    }
    if (strike < 1 && strikeAt >= parryAt) {
      const target = project(boss.x, 1.12, boss.z);
      ctx.globalAlpha = (1 - strike) * 0.72;
      star(ctx, target.x, target.y, target.s * 0.35, '#fff1cc');
      line(ctx, [p.x, p.y, target.x, target.y], '#ffb883', Math.max(1.8, p.s * 0.043));
    }
    ctx.restore();
  }

  return { draw, playerEffect };
}
