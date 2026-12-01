import { BLOCK, CHUNK } from './geography.js';

const TEXELS = 256;
const BORDER = 4;
const CROPS = ['#6b7846', '#7d8249', '#9b8758', '#526b43', '#a09662', '#65774a'];
const WALLS = [[0.75, 0.69, 0.57], [0.73, 0.74, 0.68], [0.58, 0.47, 0.39], [0.69, 0.67, 0.62]];
const ROOFS = [[0.39, 0.42, 0.42], [0.56, 0.43, 0.37], [0.49, 0.51, 0.48], [0.32, 0.37, 0.39]];
const WINDOW = [0.26, 0.34, 0.36];

function trace(ctx, corners) {
  ctx.beginPath();
  for (const [x, z] of corners) ctx.lineTo(x, z);
  ctx.closePath();
}

function paintParcel(ctx, geo, ix, iz) {
  const corner = (x, z) => [
    x * BLOCK + (geo.random(x, z, 72) - 0.5) * 8,
    z * BLOCK + (geo.random(x, z, 73) - 0.5) * 8
  ];
  const corners = [corner(ix, iz), corner(ix + 1, iz), corner(ix + 1, iz + 1), corner(ix, iz + 1)];
  const x = (ix + 0.5) * BLOCK;
  const z = (iz + 0.5) * BLOCK;
  const r = geo.random(ix, iz, 74);

  ctx.save();
  trace(ctx, corners);
  ctx.clip();
  ctx.translate(x, z);
  ctx.rotate((r - 0.5) * 1.8 + (ix % 2) * 0.62);
  const split = (geo.random(ix, iz, 75) - 0.5) * 12;
  const crop = Math.floor(r * CROPS.length);
  ctx.fillStyle = CROPS[crop];
  ctx.fillRect(-30, -30, 60, 60);
  ctx.fillStyle = CROPS[(crop + 2) % CROPS.length];
  ctx.fillRect(-30, split, 60, 30 - split);
  const spacing = 0.8 + r * 1.3;
  for (let row = -28; row < 30; row += spacing) {
    ctx.fillStyle = 'rgba(37,44,23,.22)';
    ctx.fillRect(-30, row, 60, spacing * 0.25);
    ctx.fillStyle = 'rgba(222,206,147,.14)';
    ctx.fillRect(-30, row + spacing * 0.25, 60, spacing * 0.2);
  }
  ctx.fillStyle = '#9c9071';
  ctx.fillRect(-30, split - 0.26, 60, 0.52);
  ctx.restore();

  trace(ctx, corners);
  ctx.lineWidth = r < 0.24 ? 1.25 : 0.52;
  ctx.strokeStyle = r < 0.24 ? '#879080' : '#79765b';
  ctx.stroke();
  if (r > 0.76) {
    const [a, b] = corners;
    ctx.strokeStyle = '#485f3e';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
}

function lots(geo, ix, iz, { density, neighborhood }) {
  const result = [];
  for (let side = 0; side < 2; side++) {
    for (let column = 0; column < 3; column++) {
      const id = side * 3 + column;
      const sample = salt => geo.random(ix, iz, salt + id * 17);
      if (sample(102) > 0.32 + density * 0.49 + neighborhood * 0.18) continue;
      const w = 2.6 + sample(103) * 2.45;
      const d = 3.2 + sample(104) * 4.1;
      const flat = sample(105) < density * (0.4 + neighborhood * 0.65);
      const floors = 1 + Math.floor(sample(106) * (flat ? 2 + density * 4 : 2));
      result.push({
        x: ix * BLOCK + 3.1 + column * 6.2 + sample(107) * 1.05,
        z: iz * BLOCK + 3.2 + side * 9.5 + sample(108) * 1.3,
        w, d, floors, h: floors * (flat ? 1.4 : 1.16) + 0.33,
        flat, style: Math.floor(sample(109) * WALLS.length), equipment: sample(110) > 0.35
      });
    }
  }
  return result;
}

function paintBlock(ctx, geo, ix, iz, block, buildings) {
  const x = ix * BLOCK;
  const z = iz * BLOCK;
  const park = block.type === 'park';
  ctx.fillStyle = '#585c58';
  ctx.fillRect(x, z, BLOCK + 0.08, BLOCK + 0.08);
  ctx.fillStyle = '#a6a393';
  ctx.fillRect(x + 1.7, z + 1.7, 20.6, 20.6);
  ctx.fillStyle = park ? '#697d50' : '#83836d';
  ctx.fillRect(x + 2.45, z + 2.45, 19.1, 19.1);

  const mainStreet = ix % 3 === 0 || iz % 3 === 0;
  if (mainStreet) {
    ctx.strokeStyle = '#b6ae86';
    ctx.lineWidth = 0.13;
    ctx.setLineDash([0.86, 0.72]);
    ctx.beginPath();
    if (ix % 3 === 0) {
      ctx.moveTo(x + 0.35, z + 2.2);
      ctx.lineTo(x + 0.35, z + BLOCK - 2.2);
    }
    if (iz % 3 === 0) {
      ctx.moveTo(x + 2.2, z + 0.35);
      ctx.lineTo(x + BLOCK - 2.2, z + 0.35);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (park) {
    ctx.fillStyle = '#b0a487';
    ctx.fillRect(x + 11.35, z + 2.45, 0.85, 19.1);
    ctx.fillRect(x + 2.45, z + 10.6, 19.1, 0.85);
    ctx.fillStyle = '#829061';
    ctx.beginPath();
    ctx.arc(x + 16, z + 16, 3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.fillStyle = '#6d7068';
  ctx.fillRect(x + 2.45, z + 10.8, 19.1, 1.75);
  if (mainStreet) {
    ctx.fillStyle = '#c4c0ab';
    for (let stripe = 0; stripe < 4; stripe++) {
      const offset = stripe * 0.47;
      ctx.fillRect(x + 2.25, z - 0.8 + offset, 0.9, 0.18);
      ctx.fillRect(x - 0.8 + offset, z + 2.25, 0.18, 0.9);
    }
  }

  for (const b of buildings) {
    ctx.fillStyle = '#a39a84';
    ctx.fillRect(b.x - 0.45, b.z - 0.5, b.w + 1.13, b.d + 1);
    ctx.fillStyle = 'rgba(43,48,48,.28)';
    trace(ctx, [[b.x, b.z], [b.x + b.w + b.h * 0.66, b.z - b.h * 0.48],
      [b.x + b.w + b.h * 0.66, b.z + b.d - b.h * 0.48], [b.x, b.z + b.d]]);
    ctx.fill();
  }
}

export function createLandTexture(canvas, geo, cx, cz) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const scale = (TEXELS - 2 * BORDER) / CHUNK;
  canvas.width = TEXELS;
  canvas.height = TEXELS;
  const x = cx * CHUNK;
  const z = cz * CHUNK;

  // The padded border is painted in world coordinates just like its neighbor.
  ctx.setTransform(scale, 0, 0, scale, BORDER - x * scale, BORDER - z * scale);
  ctx.fillStyle = '#687451';
  ctx.fillRect(x - 3, z - 3, CHUNK + 6, CHUNK + 6);
  const blocks = [];
  for (let iz = cz * 3 - 1; iz <= cz * 3 + 3; iz++) {
    for (let ix = cx * 3 - 1; ix <= cx * 3 + 3; ix++) {
      const use = geo.block(ix, iz);
      if (use.type === 'urban' || use.type === 'park') {
        blocks.push({ ix, iz, use, buildings: use.type === 'urban' ? lots(geo, ix, iz, use) : [] });
      } else if (use.type === 'field') {
        paintParcel(ctx, geo, ix, iz);
      }
    }
  }
  for (const { ix, iz, use, buildings } of blocks) paintBlock(ctx, geo, ix, iz, use, buildings);

  return blocks.filter(({ ix, iz }) => Math.floor(ix / 3) === cx && Math.floor(iz / 3) === cz);
}

export function buildTown(geo, blocks, cx, cz) {
  const vertices = [];
  const baseX = cx * CHUNK;
  const baseZ = cz * CHUNK;

  function triangle(a, b, c, color, light) {
    const [r, g, bl] = color.map(channel => channel * light);
    for (const [x, y, z] of [a, b, c]) vertices.push(x - baseX, y, z - baseZ, r, g, bl);
  }

  function quad(a, b, c, d, color, light = 1) {
    triangle(a, b, c, color, light);
    triangle(a, c, d, color, light);
  }

  function shape(x, z, w, d, base, top, wall, roof, pitched = false) {
    const a = [x, top, z], b = [x + w, top, z], c = [x + w, top, z + d], p = [x, top, z + d];
    quad(a, b, [x + w, base, z], [x, base, z], wall, 0.86);
    quad(b, c, [x + w, base, z + d], [x + w, base, z], wall, 0.96);
    quad(c, p, [x, base, z + d], [x + w, base, z + d], wall, 1);
    quad(p, a, [x, base, z], [x, base, z + d], wall, 0.74);
    if (pitched) {
      const front = [x + w / 2, top + w * 0.23, z];
      const back = [x + w / 2, top + w * 0.23, z + d];
      triangle(a, b, front, wall, 0.87);
      triangle(p, c, back, wall, 1);
      quad(a, front, back, p, roof, 0.82);
      quad(front, b, c, back, roof, 1.12);
    } else {
      quad(a, b, c, p, roof, 1.12);
    }
  }

  function windows(x, z, span, foot, floors, h, side, light) {
    const count = Math.max(2, Math.round(span / 1.52));
    const gap = span / count;
    const storey = h / floors;
    for (let floor = 0; floor < floors; floor++) {
      const y = foot + storey * (floor + 0.36);
      const top = y + storey * 0.44;
      for (let bay = 0; bay < count; bay++) {
        const from = gap * (bay + 0.22);
        const to = from + gap * 0.5;
        const at = (u, v) => side ? [x, v, z + u] : [x + u, v, z];
        quad(at(from, y), at(to, y), at(to, top), at(from, top), WINDOW, light);
        // Pale lintels catch a highlight against the recess.
        quad(at(from - 0.05, top), at(to + 0.05, top), at(to + 0.05, top + 0.07),
          at(from - 0.05, top + 0.07), [0.78, 0.76, 0.68], light);
      }
    }
  }

  for (const { ix, iz, use, buildings } of blocks) {
    for (const { x, z, w, d, h, floors, style, flat, equipment } of buildings) {
      const foot = geo.terrain(x + w * 0.5, z + d * 0.5);
      const foundation = Math.min(foot - 0.22, geo.terrain(x, z), geo.terrain(x + w, z),
        geo.terrain(x + w, z + d), geo.terrain(x, z + d)) - 0.38;
      const top = foot + h;
      shape(x, z, w, d, foundation, top, WALLS[style], ROOFS[style], !flat);
      if (flat) {
        shape(x - 0.08, z - 0.08, w + 0.16, d + 0.16, top - 0.16, top + 0.02,
          [0.52, 0.53, 0.49], ROOFS[style]);
        if (equipment) {
          shape(x + w * 0.31, z + d * 0.36, w * 0.35, d * 0.28, top, top + 0.43,
            [0.64, 0.65, 0.58], [0.63, 0.64, 0.63]);
        }
      }
      windows(x, z - 0.02, w, foot, floors, h, false, 0.85);
      windows(x, z + d + 0.02, w, foot, floors, h, false, 1);
      windows(x + w + 0.018, z, d, foot, floors, h, true, 0.9);
      windows(x - 0.018, z, d, foot, floors, h, true, 0.76);
      const doorway = x + w * 0.42;
      quad([doorway, foot - 0.07, z - 0.036], [doorway + 0.64, foot - 0.07, z - 0.036],
        [doorway + 0.64, foot + 0.83, z - 0.036], [doorway, foot + 0.83, z - 0.036], [0.33, 0.34, 0.31]);
    }
    if (use.type === 'urban' && geo.random(ix, iz, 323) > 0.48) {
      const x = ix * BLOCK + 3.5 + geo.random(ix, iz, 324) * 15;
      const z = iz * BLOCK + 11.3;
      const y = geo.terrain(x + 0.9, z + 0.42);
      const paint = [[0.54, 0.53, 0.46], [0.34, 0.42, 0.47], [0.53, 0.35, 0.31]][Math.floor(geo.random(ix, iz, 325) * 3)];
      shape(x, z, 1.72, 0.75, y + 0.11, y + 0.37, paint, paint);
      shape(x + 0.43, z + 0.09, 0.81, 0.57, y + 0.37, y + 0.57, WINDOW, paint);
    }
    const park = use.type === 'park';
    for (let i = 0; i < (park ? 11 : 4); i++) {
      const x = ix * BLOCK + (park ? 3.6 + geo.random(ix, iz, 240 + i) * 16.8 : 2.45 + i * 6.1);
      const z = iz * BLOCK + (park ? 3.6 + geo.random(ix, iz, 260 + i) * 16.8 : 2.45);
      const y = geo.terrain(x, z);
      const size = 0.68 + geo.random(ix, iz, 290 + i) * 0.64;
      const crown = [0.28, 0.38, 0.24];
      shape(x - 0.08, z - 0.08, 0.16, 0.16, y - 0.18, y + 0.83, [0.38, 0.33, 0.25], crown);
      const p = [x, y + size * 1.95, z];
      const a = [x - size * 0.66, y + 0.5, z], b = [x, y + 0.5, z - size * 0.62];
      const c = [x + size * 0.62, y + 0.5, z], d = [x, y + 0.5, z + size * 0.62];
      triangle(a, b, p, crown, 0.85);
      triangle(b, c, p, crown, 1);
      triangle(c, d, p, crown, 1.13);
      triangle(d, a, p, crown, 0.94);
    }
  }

  return new Float32Array(vertices);
}
