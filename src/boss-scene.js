import { createBossCues } from './boss-cues.js';
import { bossTelegraph, cueProgress } from './boss-telegraph.js';
import { LANE_CENTERS, LANE_WIDTH } from './config.js';
import { TAU, clamp, easeInOutCubic, lerp } from './math.js';
import { bossCanElbowScout, bossCanMelee, bossCanParry } from './bosses.js';
import { createShowcaseRenderer } from './showcase-renderer.js';
import { SPECIALS } from './boss-specials.js';

const metal = [204, 222, 234, 0.55];
const navy = [35, 55, 73, 0.38];
const glass = [45, 101, 126, 0.95];
const pink = [251, 69, 153, 0.75];
const amber = [251, 163, 58, 0.6];
const vermilion = [230, 73, 49, 0.47];
const teal = [50, 204, 185, 0.65];

function vertex(position, normal) {
  return { position, normal };
}

function face(triangles, points, paint) {
  const [a, b, c] = points;
  const u = b.map((axis, i) => axis - a[i]);
  const v = c.map((axis, i) => axis - a[i]);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const length = Math.hypot(...n) || 1;
  const vertices = points.map(point => vertex(point, n.map(axis => axis / length)));
  for (let i = 2; i < vertices.length; i++) triangles.push([vertices[0], vertices[i - 1], vertices[i], paint]);
}

// Hull and engine cross-sections from the nose to the tail.
function hull(triangles, sections, paint, x = 0, y = 0, sides = 16) {
  const rings = sections.map(([z, width, height, lift = 0], section) =>
    Array.from({ length: sides }, (_, i) => {
      const angle = TAU * i / sides;
      const nx = Math.cos(angle), ny = Math.sin(angle);
      const prev = sections[Math.max(0, section-1)], next = sections[Math.min(section+1, sections.length-1)];
      const dz = next[0]-prev[0];
      const slope = Math.abs(dz)>0.001 ? -((next[1]-prev[1])*nx*nx+(next[2]-prev[2])*ny*ny)/dz : 0;
      const length = Math.hypot(nx,ny,slope);
      return vertex([x + width * nx, y + lift + height * ny, z], [nx/length, ny/length, slope/length]);
    }));
  for (let n = 1; n < rings.length; n++) {
    const a = rings[n - 1], b = rings[n];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      triangles.push([a[i], a[j], b[i], paint], [a[j], b[j], b[i], paint]);
    }
  }
}

function wing(triangles, plan, thickness, color, y = 0) {
  for (const side of [-1, 1]) {
    const top = plan.map(([x, z, lift = 0]) => [x * side, y + lift, z]);
    if (side === 1) top.reverse();
    const bottom = top.map(([x, h, z]) => [x, h - thickness, z]);
    if (thickness >= 0.11) {
      const centre = top.reduce((sum,p)=>sum.map((v,j)=>v+p[j]/top.length),[0,0,0]);
      const crown = top.map(([x,h,z]) => [lerp(x,centre[0],0.16),h+thickness*0.42,lerp(z,centre[2],0.20)]);
      face(triangles, crown, color);
      for (let i=0;i<top.length;i++) {
        const j=(i+1)%top.length;
        face(triangles,[top[i],top[j],crown[j],crown[i]],color);
      }
    } else face(triangles, top, color);
    face(triangles, bottom.slice().reverse(), navy);
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      face(triangles, [top[j], top[i], bottom[i], bottom[j]], color);
    }
  }
}

function engine(triangles, x, y, z, size, color, length = 1.45) {
  hull(triangles, [
    [z - length / 2, 0.02, 0.02],
    [z - length / 2 - 0.04, size * 0.78, size * 0.78],
    [z - length / 2, size, size],
    [z + length * 0.35, size * 0.93, size * 0.93],
    [z + length / 2, size * 0.65, size * 0.65],
    [z + length / 2, 0, 0]
  ], color, x, y, 10);
  hull(triangles, [[z - length / 2 - 0.045, 0, 0], [z - length / 2 - 0.038, size * 0.79, size * 0.79]], navy, x, y, 10);
  const lip = z - length / 2 - 0.052;
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7;
    face(triangles, [[x, y, lip], [x + size * 0.69 * Math.cos(a), y + size * 0.69 * Math.sin(a), lip],
      [x + size * 0.54 * Math.cos(a + 0.42), y + size * 0.54 * Math.sin(a + 0.42), lip]], metal);
  }
}

function canopy(triangles, z, width, height, length) {
  hull(triangles, [[z - length / 2, 0.02, 0.02], [z - length * 0.26, width * 0.86, height * 0.67],
    [z + length * 0.08, width, height], [z + length / 2, 0, 0]], glass, 0, height * 0.94, 16);
}

function makeAircraft(kind) {
  const triangles = [];
  if (kind === 'laser') {
    hull(triangles, [[-2.05, 0, 0], [-1.41, 0.48, 0.27], [-0.38, 0.64, 0.48],
      [1.25, 0.52, 0.38], [1.96, 0.12, 0.12], [2.13, 0, 0]], metal);
    canopy(triangles, -0.46, 0.44, 0.36, 2.07);
    wing(triangles, [[0.28, -0.95], [2.57, 0.87, 0.22], [2.21, 1.46, 0.24], [0.38, 1.04]], 0.15, metal, 0.11);
    wing(triangles, [[1.77, 0.31, 0.13], [2.57, 0.87, 0.25], [2.21, 1.46, 0.27], [1.64, 1.32, 0.2]], 0.035, pink, 0.12);
    for (const x of [-1.25, 1.25]) engine(triangles, x, -0.05, 0.15, 0.29, navy, 1.77);
    for (const x of [-1.25, 1.25]) {
      hull(triangles, [[-1.02,0,0],[-0.93,0.19,0.19],[-0.80,0.22,0.22]], pink, x, -0.05, 8);
    }
    wing(triangles, [[0.31,0.49],[0.78,1.13,0.64],[0.84,1.78,0.67],[0.37,1.35]], 0.07, navy, 0.21);
    for (let i=0;i<4;i++) wing(triangles, [[0.67+i*0.19,0.04+i*0.12],[0.78+i*0.19,0.14+i*0.12],[0.79+i*0.19,0.58+i*0.1]],0.03,pink,0.31);
  } else if (kind === 'missile') {
    hull(triangles, [[-1.92, 0, 0], [-1.34, 0.6, 0.45], [0.63, 0.77, 0.58],
      [1.65, 0.52, 0.46], [2.04, 0, 0]], navy);
    canopy(triangles, -0.65, 0.46, 0.44, 1.54);
    wing(triangles, [[0.42, -0.63], [2.38, 0.12, 0.15], [2.07, 1.27, 0.18], [0.46, 1.17]], 0.23, amber, 0.09);
    wing(triangles, [[0.4, 0.47], [0.83, 1.57, 0.91], [1.02, 1.95, 0.84], [0.48, 1.88]], 0.11, amber, 0.18);
    for (const x of [-1.56, 1.56]) {
      engine(triangles, x, -0.1, 0.06, 0.44, navy, 1.94);
      engine(triangles, x * 0.71, -0.21, -0.4, 0.17, metal, 1.78);
      for (const offset of [-0.17,0.17]) {
        hull(triangles, [[-1.31,0,0],[-1.13,0.105,0.105],[-0.79,0.105,0.105]], amber, x + offset, 0.025, 8);
      }
    }
    for (let i=0;i<4;i++) wing(triangles, [[0.58,0.03+i*0.19],[0.88,0.16+i*0.19],[0.82,0.24+i*0.19],[0.55,0.13+i*0.19]],0.04,metal,0.37);
  } else if (kind === 'ram') {
    hull(triangles, [[-1.82, 0, 0], [-1.15, 0.87, 0.44], [0.28, 1.0, 0.62],
      [1.43, 0.72, 0.42], [2, 0, 0]], vermilion);
    canopy(triangles, -0.36, 0.55, 0.46, 1.48);
    wing(triangles, [[0.34, -1.22], [2.38, -0.72, 0.02], [3.72, 0.24, 0.45], [3.22, 1.52, 0.31],
      [0.55, 1.26]], 0.32, vermilion, 0.08);
    wing(triangles, [[2.38, -0.72, 0.054], [3.72, 0.24, 0.49], [3.22, 1.52, 0.36], [2.91, 1.18, 0.23]], 0.08, amber, 0.08);
    for (const x of [-1.53, 1.53]) engine(triangles, x, -0.08, 0.46, 0.45, navy, 2.25);
    wing(triangles, [[0.52,-1.23],[1.85,-0.83,0.18],[1.48,0.06,0.23],[0.53,-0.19]],0.13,metal,0.29);
    for (let i=0;i<3;i++) wing(triangles, [[1.82+i*0.33,-0.5+i*0.16],[2.01+i*0.33,-0.44+i*0.16],[1.78+i*0.33,0.53+i*0.17]],0.07,navy,0.34+i*0.07);
    wing(triangles, [[0.34,0.79],[0.84,1.23,0.75],[0.94,1.81,0.84],[0.44,1.41]],0.11,vermilion,0.38);
  } else if (kind === 'carrier') {
    hull(triangles, [[-3.15, 0, 0], [-2.79, 0.67, 0.5], [-2.13, 0.98, 0.8], [0.26, 1.13, 0.89],
      [2.03, 0.91, 0.61], [3.22, 0.26, 0.32, 0.36], [3.64, 0, 0, 0.45]], metal);
    canopy(triangles, -2.04, 0.7, 0.52, 1.7);
    wing(triangles, [[0.73, -0.94], [3.75, 0.62, 0.25], [3.62, 1.5, 0.28], [0.78, 1.25]], 0.23, navy, 0.22);
    wing(triangles, [[2.98, 0.25, 0.24], [3.75, 0.62, 0.29], [3.62, 1.5, 0.32], [2.87, 1.44, 0.25]], 0.09, teal, 0.23);
    wing(triangles, [[0.08, 1.6], [0.14, 2.51, 1.72], [0.2, 3.27, 1.74], [0.13, 3.48, 0.1]], 0.11, navy, 0.48);
    wing(triangles, [[0.12, 2.54], [1.62, 3.14, 0.15], [1.53, 3.65, 0.17], [0.12, 3.47]], 0.11, teal, 1.78);
    for (const x of [-2.63, -1.54, 1.54, 2.63]) engine(triangles, x, -0.17, Math.abs(x) * 0.46 - 0.44, 0.39, metal, 1.42);
    hull(triangles, [[-0.15,0.23,0.05],[0.12,0.56,0.29],[0.75,0.51,0.27],[1.02,0.23,0.07]],navy,0,0.84,10);
    hull(triangles, [[0.1,0.15,0.04],[0.25,0.34,0.14],[0.57,0.31,0.13],[0.73,0.12,0.03]],teal,0,1.12,10);
    for (let i=0;i<5;i++) wing(triangles, [[0.68,-1.6+i*0.43],[0.91,-1.5+i*0.43],[0.86,-1.36+i*0.43],[0.64,-1.46+i*0.43]],0.05,glass,0.62);
    wing(triangles, [[1.1,0.48],[3.32,1.07,0.23],[3.36,1.18,0.24],[1.09,0.63]],0.03,metal,0.31);
  } else {
    hull(triangles, [[-1.26, 0, 0], [-0.44, 0.26, 0.19], [0.47, 0.28, 0.21], [1.1, 0, 0]], navy);
    canopy(triangles, -0.43, 0.2, 0.19, 0.78);
    wing(triangles, [[0.13, -0.81], [1.1, 0.39, 0.21], [0.89, 0.86, 0.24], [0.1, 0.5]], 0.11, teal, 0.05);
  }
  // Each airframe has its own contour, readable even before its warning appears.
  if (kind === 'laser') {
    wing(triangles, [[0.31,0.22],[0.54,0.46,0.49],[0.62,0.68,0.58],[0.58,0.79,0.50],[0.39,0.86]],0.085,pink,0.38);
    for (const side of [-1,1]) {
      const x=side*1.75;
      hull(triangles, [[0.56,0,0],[0.62,0.13,0.05],[0.78,0.16,0.10],[0.92,0.1,0.04],[1.0,0,0]],pink,x,0.37);
    }
  } else if (kind === 'missile') {
    wing(triangles,[[0.18,-0.97],[0.48,-1.18,0.08],[0.72,-1.02,0.17],[0.63,-0.89,0.13],[0.29,-0.81]],0.10,amber,0.35);
    for (const side of [-1,1]) {
      for (let i=0;i<3;i++) {
        const z=-0.33+i*0.32;
        hull(triangles,[[z-0.08,0,0],[z,0.08,0.06],[z+0.08,0,0]],amber,side*1.54,0.33);
      }
    }
  } else if (kind === 'ram') {
    for (const side of [-1,1]) {
      hull(triangles,[[-1.69,0,0,0.29],[-1.58,0.11,0.13,0.22],[-1.40,0.21,0.21,0.17],
        [-1.14,0.25,0.19,0.13],[-0.77,0.17,0.13],[-0.68,0,0]],amber,side*0.66,0.24);
    }
  } else if (kind === 'carrier' || kind === 'scout') {
    const size=kind==='carrier'?1:0.36;
    for (let i=0;i<3;i++) {
      const z=(0.08+i*0.34)*size;
      hull(triangles,[[z-0.12*size,0,0],[z,0.075*size,0.08*size],[z+0.13*size,0,0]],teal,
        0,(kind==='carrier'?1.22:0.23)-i*0.012*size);
    }
  }
  const nose = { laser: -1.40, missile: -1.33, ram: -1.19, carrier: -2.63, scout: -0.63 }[kind];
  const scale = { laser: 0.85, missile: 1.03, ram: 1.24, carrier: 1.46, scout: 0.47 }[kind];
  const enamel = { laser: pink, missile: amber, ram: vermilion, carrier: teal, scout: teal }[kind];
  for (const side of [-1, 1]) {
    const x = side * scale * 0.32, y = scale * 0.26;
    const pod = (offset, radius, material, lift = 0, shift = 0) => {
      const z = nose + offset * scale, r = radius * scale;
      hull(triangles, [[z-r,0,0], [z-r*0.9,r*0.42,r*0.42],
        [z-r*0.62,r*0.79,r*0.79], [z,r,r], [z+r*0.7,r*0.69,r*0.69],
        [z+r,0,0]], material, x+shift*scale, y+lift*scale, 12);
    };
    pod(0.06, 0.24, enamel);
    pod(-0.06, 0.205, navy);
    pod(-0.20, 0.105, [140, 248, 237, 0.72]);
    pod(-0.268, 0.048, [255, 251, 213, 0.5], 0.042, -0.025);
  }
  return { triangles };
}

const aircraft = Object.fromEntries(['laser', 'missile', 'ram', 'carrier', 'scout']
  .map(kind => [kind, makeAircraft(kind)]));

export function meleeWingPoint(kind, x, z, direction) {
  return [x - direction * 1.93, kind === 'ram' ? 1.11 : 0.94, z - (kind === 'ram' ? 0.24 : 0.87)];
}

export function createBossScene(game, ctx, camera) {
  const { project, getPlayerScreen } = camera;
  const renderer = createShowcaseRenderer();
  const cues = createBossCues(game, ctx, camera);

  function aircraftPose(x, y, z, bank, width, yaw) {
    const sine = Math.sin(bank), cosine = Math.cos(bank);
    const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
    return ([px, py, pz]) => {
      const localX = px * width * cosYaw + pz * sinYaw;
      const localZ = pz * cosYaw - px * width * sinYaw;
      return [x + localX * cosine - py * sine, y + localX * sine + py * cosine, z + localZ];
    };
  }

  function drawAircraft(kind, x, y, z, bank, width = 1, yaw = 0, pose = aircraftPose(x, y, z, bank, width, yaw)) {
    renderer.draw(ctx, [aircraft[kind]], vertex => {
      const point = project(...pose(vertex));
      return { ...point, depth: point.d };
    }, yaw, game.DPR);
  }

  function path(points) {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.y);
  }

  function outline(x, y, rx, ry, color, width, dash = [], rotation = 0) {
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, rotation, rotation + TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawHazard(boss, pose) {
    if (boss.phase !== 'attack') return;
    if (boss.kind === 'ram') {
      const center = (LANE_CENTERS[boss.lanes[0]] + LANE_CENTERS[boss.lanes.at(-1)]) / 2;
      const width = LANE_WIDTH * boss.lanes.length * 0.5;
      for (let i = 0; i < 3; i++) {
        const z = boss.z - (i + 1) * 1.65;
        const tips = [project(center - width, 0.75, z + 1.8), project(center, 0.74, z),
          project(center + width, 0.75, z + 1.8)];
        path(tips);
        ctx.strokeStyle = i === 0 ? '#ffecbc' : '#ffc37381';
        ctx.lineWidth = 3 - i * 0.45;
        ctx.stroke();
      }
      return;
    }
    if (boss.kind !== 'laser') return;
    const flash = Math.max(0, 1 - boss.age / boss.duration);
    ctx.save();
    ctx.globalAlpha = flash ** 0.65;
    for (const lane of boss.lanes) {
      const x = LANE_CENTERS[lane];
      const start = pose(laserPort(boss, x));
      drawLaserVolume(start, [x, 0.78, 0], flash);
    }
    ctx.restore();
  }

  function beamOutline(points) {
    const sorted = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    const half = sequence => {
      const edge = [];
      for (const point of sequence) {
        while (edge.length >= 2) {
          const a = edge[edge.length - 2], b = edge[edge.length - 1];
          if ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) > 0) break;
          edge.pop();
        }
        edge.push(point);
      }
      return edge.slice(0, -1);
    };
    return [...half(sorted), ...half(sorted.reverse())];
  }

  function drawLaserVolume(start, target, flash) {
    const [dx, dy, dz] = target.map((value, axis) => value - start[axis]);
    const flat = Math.hypot(dx, dz);
    const length = Math.hypot(dx, dy, dz);
    const right = [-dz / flat, 0, dx / flat];
    const up = [-dx * dy / (flat * length), flat / length, -dz * dy / (flat * length)];
    const end = (start[2] + 5.4) / -dz;
    const spread = LANE_WIDTH * 0.5;
    const ring = (t, thickness) => Array.from({ length: 16 }, (_, i) => {
      const angle = i / 16 * TAU;
      const horizontal = Math.cos(angle) * lerp(0.095, spread, t) * thickness;
      const vertical = Math.sin(angle) * lerp(0.095, 0.63, t) * thickness;
      return project(
        start[0] + dx * t + right[0] * horizontal + up[0] * vertical,
        start[1] + dy * t + up[1] * vertical,
        start[2] + dz * t + right[2] * horizontal + up[2] * vertical
      );
    });

    const near = project(...start);
    const endPoint = project(start[0] + dx * end, start[1] + dy * end, start[2] + dz * end);
    const body = ctx.createLinearGradient(near.x, near.y, endPoint.x, endPoint.y);
    body.addColorStop(0, '#ff426ee0');
    body.addColorStop(0.36, '#f32857ae');
    body.addColorStop(1, '#ee2a5466');
    function paint(from, to, thickness, fill) {
      path(beamOutline([...ring(from, thickness), ...ring(to, thickness)]));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }

    ctx.shadowColor = '#ff336c';
    ctx.shadowBlur = 19 * flash;
    paint(0, end, 1, body);
    ctx.shadowBlur = 0;
    ctx.filter = 'blur(4px)';
    paint(0, end, 0.72, '#ff426bbe');
    paint(0, end, 0.41, '#ff8da4e8');
    ctx.filter = 'none';
    paint(0, end, 0.18, '#ffdecf');
    paint(0, end, 0.081, '#fffaf0');

    // The streak runs down the axis, with light on the near-facing surface.
    const pulse = (1 - flash) ** 0.52 * (end + 0.24);
    for (const offset of [0, 0.095]) {
      const t = pulse - offset;
      if (t <= 0 || t >= end) continue;
      const wavefront = ring(t, 0.83);
      path(wavefront.slice(0, 11));
      ctx.strokeStyle = offset === 0 ? '#ffe0ceac' : '#ffb3b268';
      ctx.lineWidth = offset === 0 ? 1.65 : 1;
      ctx.stroke();
    }
    const tail = Math.max(0, pulse - 0.24);
    const head = Math.min(end, pulse + 0.08);
    if (head > tail) {
      const surface = [ring(tail, 0.84), ring(head, 0.84)];
      for (const index of [1, 4, 7, 12]) {
        path([surface[0][index], surface[1][index]]);
        ctx.strokeStyle = '#ffe8dcad';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
  }

  function laserPort(boss, laneX) {
    return [laneX < boss.x ? -1.25 : 1.25, -0.05, -1.03];
  }

  function drawLaserEmitters(boss, mount, cue) {
    const flash = boss.phase === 'attack';
    const power = flash ? 1 : cueProgress(cue);
    const ports = new Set(boss.lanes.map(lane => laserPort(boss, LANE_CENTERS[lane])[0]));
    ctx.save();
    for (const port of ports) {
      const p = mount([port, -0.05, -1.03]);
      const radius = clamp(p.s * 0.37, 5.5, 15);
      const flare = radius * (2.25 + power * 1.2);
      const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, flare);
      halo.addColorStop(0, '#ffcfab');
      halo.addColorStop(0.22, '#ff395d' + (flash ? 'ff' : 'c5'));
      halo.addColorStop(0.48, '#ed294e67');
      halo.addColorStop(1, '#ed294e00');
      ctx.fillStyle = halo;
      ctx.fillRect(p.x - flare, p.y - flare, flare * 2, flare * 2);

      outline(p.x, p.y, radius, radius * 0.83, '#371325', 4.5);
      outline(p.x, p.y, radius, radius * 0.83, '#ff8292', 1.5, [3, 2], boss.time * 0.5);
      const lens = ctx.createRadialGradient(p.x - radius * 0.18, p.y - radius * 0.18, 0, p.x, p.y, radius * 0.77);
      lens.addColorStop(0, power > 0.65 ? '#fff9e5' : '#ffb295');
      lens.addColorStop(0.4, '#ff5471');
      lens.addColorStop(0.79, '#a71440');
      lens.addColorStop(1, '#461b38');
      ctx.fillStyle = lens;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, radius * 0.76, radius * 0.64, 0, 0, TAU);
      ctx.fill();

      if (flash) continue;
      for (let i = 0; i < 18; i++) {
        const flow = (boss.age * (1.6 + power) + i * 0.618) % 1;
        const angle = i * 2.399 + boss.age * 1.1;
        const range = radius * (0.79 + (1 - flow) ** 1.5 * (4.8 - power * 2));
        const tail = range + radius * (0.47 + 0.42 * power);
        const dx = Math.cos(angle), dy = Math.sin(angle) * 0.74;
        path([{ x: p.x + dx * tail, y: p.y + dy * tail }, { x: p.x + dx * range, y: p.y + dy * range }]);
        ctx.strokeStyle = i % 4 === 0 ? '#fff3dd' : '#ff4a72c9';
        ctx.lineWidth = 0.9 + 0.65 * flow;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawCarrierStrike(boss) {
    const strike = boss.carrierStrike;
    if (!strike) return;
    const { lanes, firing } = strike;
    const phase = clamp((boss.time - strike.warnedAt) / (strike.impactAt - strike.warnedAt), 0, 1);
    for (const lane of lanes) {
      const x = LANE_CENTERS[lane];
      const depth = firing ? 0 : 14 * (1 - phase ** 3);
      const p = project(x, 0.11, depth);
      const r = p.s * (firing ? 0.83 : 0.48);
      outline(p.x, p.y, r, r * 0.347, '#f2d2ff', firing ? 4 : 2.3, firing ? [] : [7, 5], boss.time);
      if (firing) {
        const from = project(boss.x * 0.45 + x * 0.55, 0.8, boss.z - 1.4);
        path([from, project(x, 0.12, -3)]);
        ctx.strokeStyle = '#f3d6ff';
        ctx.lineWidth = 5;
        ctx.shadowColor = '#b250ff';
        ctx.shadowBlur = 19;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }
  }

  function drawScout(scout, time) {
    const x = LANE_CENTERS[scout.lane];
    const y = 0.78 + 0.10 * Math.sin(time * 5 + scout.seed * TAU);
    drawAircraft('scout', x, y, scout.z, Math.sin(time * 4 + scout.seed * TAU) * 0.10);
    const p = project(x, y, scout.z - 0.55);
    const ready = bossCanElbowScout(scout);
    const r = clamp(p.s * 0.9, 11, 40);
    const floor = project(x, 0.03, scout.z);
    outline(floor.x, floor.y, r * 1.12, r * 0.32, ready ? '#ffda98' : '#ffe4a2b2', ready ? 3 : 1.6, ready ? [] : [4, 4]);
    if (ready) drawBrackets(p, r, '#ffda98');
  }

  function drawBrackets(p, r, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      path([{ x: p.x + x * r * 0.53, y: p.y + y * r }, { x: p.x + x * r, y: p.y + y * r },
        { x: p.x + x * r, y: p.y + y * r * 0.52 }]);
      ctx.stroke();
    }
  }

  function drawMeleeCue(boss, point) {
    const direction = Math.sign(boss.x - game.player.x);
    const edge = project(...meleeWingPoint(boss.kind, boss.x, boss.z, direction));
    const x = clamp(edge.x, 24, game.W - 24);
    const y = Math.max(104, point.y - clamp(point.s * 0.84, 32, 61));
    ctx.strokeStyle = '#fcdf97';
    ctx.lineWidth = 1.5;
    path([{ x, y: y + 13 }, { x: edge.x, y: edge.y }]);
    ctx.stroke();
    ctx.fillStyle = '#ffe5a5';
    ctx.beginPath();
    ctx.arc(edge.x, edge.y, 3.5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - 15, y - 14, 30, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#241c32';
    ctx.font = '800 19px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('F', x, y);
  }

  function drawBreakaway(boss, y) {
    const strength = 1 - boss.age / boss.duration;
    const front = project(boss.x, y, boss.z);
    const trail = ctx.createLinearGradient(front.x, front.y, front.x, front.y + 95);
    trail.addColorStop(0, boss.color);
    trail.addColorStop(1, '#fff0');
    ctx.globalAlpha = strength * 0.83;
    ctx.lineCap = 'round';
    ctx.strokeStyle = trail;
    for (const side of [-1, 1]) {
      const start = project(boss.x + side * 0.77, y, boss.z - 0.9);
      const end = project(boss.x + side * 1.16, y - 0.19, boss.z - 9.5 * strength);
      path([start, end]);
      ctx.lineWidth = Math.max(2, front.s * 0.11);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawRocket(x, y, z, tailX, tailZ, color) {
    const p = project(x, y, z);
    const tail = project(tailX, y + 0.08, tailZ);
    const r = clamp(p.s * 0.18, 3.6, 13);
    const exhaust = ctx.createLinearGradient(p.x, p.y, tail.x, tail.y + 0.01);
    exhaust.addColorStop(0, color);
    exhaust.addColorStop(1, '#ffffff00');
    ctx.lineCap = 'round';
    path([p, tail]);
    ctx.strokeStyle = exhaust;
    ctx.lineWidth = r * 1.55;
    ctx.stroke();
    ctx.fillStyle = '#fff9ea';
    ctx.shadowColor = color;
    ctx.shadowBlur = r * 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawMissile(boss) {
    const missile = boss.missile;
    if (!missile) return;
    if (boss.phase === 'dodge') {
      const { locked, z, kind } = missile;
      const progress = clamp(boss.age / boss.duration, 0, 1);
      const color = locked ? '#ff735e' : '#ffb088';
      for (const lane of boss.lanes) {
        const x = LANE_CENTERS[lane];
        const y = kind === 'lowPair' ? 0.35 : 1.13;
        drawRocket(lerp(missile.x, x, Math.min(1, progress * 3.25)), y, z,
          lerp(missile.x, x, Math.max(0, progress * 3.25 - 0.29)), z + 6, color);
      }
      return;
    }
    const incoming = missile.kind === 'incoming';
    const parry = incoming && bossCanParry(boss);
    const remaining = boss.duration - boss.age;
    const color = incoming && !parry ? '#ffb654' : incoming && remaining <= 0.16 ? '#ffdc70' : '#7cefff';
    drawRocket(missile.x, 0.94, missile.z, missile.x, missile.z + (incoming ? 7.5 : -7.5), color);
  }

  function drawSalvage(boss) {
    const elbow = boss.elbow;
    if (!elbow?.scout) return;
    const progress = (boss.time - elbow.at) / elbow.duration;
    if (progress >= 1) return;
    const scout = elbow.scout;
    const start = project(LANE_CENTERS[scout.lane], 0.78, scout.z);
    const player = getPlayerScreen();
    const x = lerp(start.x, player.x, progress ** 1.7);
    const y = lerp(start.y, player.y, progress ** 1.7) - Math.sin(Math.PI * progress) * 25;
    const size = clamp(start.s * 0.2, 4, 12) * (1 - progress * 0.55);
    ctx.save();
    ctx.globalAlpha = 1 - progress ** 3;
    outline(start.x, start.y, size * (1 + progress * 5), size * (1 + progress * 2.5), '#8bffeb', 2);
    ctx.translate(x, y);
    ctx.rotate(progress * TAU + Math.PI / 4);
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#8bffeb';
    ctx.fillStyle = '#a9ffed';
    ctx.fillRect(-size / 2, -size / 2, size, size);
    ctx.strokeStyle = '#1f7182';
    ctx.strokeRect(-size * 0.28, -size * 0.28, size * 0.56, size * 0.56);
    ctx.restore();
  }

  function draw() {
    const boss = game.boss;
    ctx.save();
    const cue = bossTelegraph(boss);
    cues.world(cue);
    drawCarrierStrike(boss);
    if (boss.special) drawSpecial(boss);
    const weak = boss.phase === 'vulnerable';
    const escaping = boss.phase === 'breakaway';
    const won = boss.phase === 'victory';
    let turn = 0;
    if (weak) turn = easeInOutCubic(clamp(boss.age / 0.74, 0, 1));
    else if (escaping || (won && boss.previousPhase === 'vulnerable')) turn = 1;
    else if (boss.phase === 'warning' && boss.previousPhase === 'breakaway') {
      turn = 1 - easeInOutCubic(clamp(boss.age / 0.42, 0, 1));
    }
    const side = Math.sign(boss.weakLane - 2) || 1;
    const y = lerp(1.05, 0.59, turn) + Math.sin(boss.time * 4) * 0.07 +
      (won ? -boss.age * 1.92 : escaping ? Math.sin(boss.age / boss.duration * Math.PI) * 1.31 : 0);
    const point = project(boss.x, y, boss.z);
    const recoil = boss.previousPhase === 'vulnerable'
      ? clamp(1 - (boss.time - boss.hitAt) * 3.9, 0, 1) ** 2 * (boss.elbow?.direction ?? 0) * 0.32 : 0;
    const bank = won ? -boss.age + recoil : boss.phase === 'attack' ? 0 :
      Math.sin(boss.time * 2.6) * 0.055 + Math.sin(turn * Math.PI) * side * 0.38 + recoil;
    const ram = boss.kind === 'ram';
    const width = ram && boss.phase === 'attack' ? boss.lanes.length * LANE_WIDTH / 7.44 :
      lerp(1, ram ? 0.52 : 0.75, turn);
    const yaw = boss.kind === 'carrier' ? Math.PI : turn * side * Math.PI;
    const pose = aircraftPose(boss.x, y, boss.z, bank, width, yaw);
    const mount = vertex => project(...pose(vertex));
    drawHazard(boss, pose);
    if (escaping) drawBreakaway(boss, y);
    ctx.globalAlpha = won ? clamp(1 - boss.age * 1.1, 0, 1) : 1;
    drawAircraft(boss.kind, boss.x, y, boss.z, bank, width, yaw, pose);
    if (weak) {
      const charge = boss.age / boss.duration;
      const beat = 0.5 + Math.sin(boss.age * (5 + 12 * charge ** 2)) * 0.5;
      ctx.globalAlpha = 0.33 + beat * (0.24 + charge * 0.24);
      const engine = project(boss.x, y, boss.z - 1.45);
      outline(engine.x, engine.y, point.s * (0.34 + charge * 0.21), point.s * 0.32, '#ffc982', 2.25, [4, 4], -boss.time);
      ctx.globalAlpha = 1;
      if (bossCanMelee(boss, game.player)) drawMeleeCue(boss, point);
    } else if (boss.phase === 'carrierWeak' || boss.phase === 'salvoEnd') {
      const pulse = 0.5 + Math.sin(boss.time * 12) * 0.5;
      ctx.globalAlpha = 0.56 + pulse * 0.38;
      outline(point.x, point.y, point.s * (4.15 + pulse * 0.22), point.s * 1.15,
        '#ffd994', 2, [5, 6], 0);
      ctx.globalAlpha = 1;
    } else if (cue?.symbol === 'laser') {
      drawLaserEmitters(boss, mount, cue);
    } else if (cue) {
      drawSourceCharge(boss, cue, point);
    }
    const hit = 1 - (boss.time - boss.hitAt) / 0.42;
    if (hit > 0) {
      const { x, z, side: strikeSide } = boss.hitPosition;
      const origin = strikeSide ? meleeWingPoint(boss.kind, x, z, strikeSide) : [x, 1.05, z];
      const impact = project(origin[0], origin[1], origin[2] - (1 - hit) * 2.1);
      ctx.globalAlpha = hit;
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + 0.4;
        const dx = Math.cos(a), dy = Math.sin(a);
        const r = impact.s * (0.62 + (1 - hit) * 1.2);
        path([{ x: impact.x + dx * r * 0.68, y: impact.y + dy * r * 0.68 },
          { x: impact.x + dx * r, y: impact.y + dy * r }]);
        ctx.strokeStyle = i % 2 ? '#fff4c5' : boss.color;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (!won) for (const scout of boss.scouts.slice().reverse()) drawScout(scout, boss.time);
    drawMissile(boss);
    drawSalvage(boss);
    const parryAge = (boss.time - boss.parryAt) / 0.46;
    if (parryAge < 1) {
      const player = getPlayerScreen();
      const r = player.s * (0.64 + parryAge * 1.25);
      ctx.globalAlpha = 1 - parryAge;
      ctx.shadowColor = '#89f2ff';
      ctx.shadowBlur = 19;
      outline(player.x, player.y, r, r * 0.72, '#aaffff', 4);
      outline(player.x, player.y, r * 0.89, r * 0.64, '#efffff', 2, [4, 5], boss.time);
      if (boss.perfectParry) {
        for (let i=0;i<12;i++) {
          const a = i * TAU / 12 + parryAge * 0.36;
          const length = r * (1.13 + 0.55 * parryAge);
          path([{x:player.x+Math.cos(a)*r,y:player.y+Math.sin(a)*r*0.68},
            {x:player.x+Math.cos(a)*length,y:player.y+Math.sin(a)*length*0.68}]);
          ctx.strokeStyle = '#ffed9d'; ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawSourceCharge(boss, cue, point) {
    if (boss.phase === 'inbound' || boss.phase === 'dodge' || cue.symbol === 'scout') return;
    const mount = project(boss.x, 1.02, boss.z - 1.75);
    const power = cueProgress(cue);
    const color = cue.color ?? '#ffd38b';
    const radius = clamp(point.s * (boss.kind === 'carrier' ? 0.68 : 0.48), 8, 34);
    const offsets = boss.kind === 'carrier' ? [-1, 0, 1] : [0];
    ctx.save();
    for (const side of offsets) {
      const x = mount.x + side * radius * 1.7;
      ctx.beginPath();
      ctx.arc(x, mount.y, radius * 0.67, 0, TAU);
      ctx.fillStyle = '#101e31e0';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, mount.y, radius * 0.67, -Math.PI / 2, TAU * Math.max(0.07, power) - Math.PI / 2);
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 9;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, mount.y, radius * (0.16 + power * 0.17), 0, TAU);
      ctx.fillStyle = power > 0.8 ? '#fff4ed' : color;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSpecial(boss) {
    const special = boss.special;
    const { shape, color } = SPECIALS[special.key];
    if (shape !== 'cross' && shape !== 'arc') return;
    const firing = boss.phase === 'specialFire';
    const t = clamp(boss.age / boss.duration, 0, 1);
    const progress = firing ? 1 : t;
    const z = firing ? -t * 3 : 29 * (1 - progress ** 1.15);
    for (const lane of special.lanes) {
      const x = LANE_CENTERS[lane];
      if (shape === 'cross') {
        const origin = LANE_CENTERS[4 - lane];
        drawAircraft('scout', lerp(origin, x, progress), 0.82, z, Math.sign(origin - x) * 0.36);
      } else {
        const curl = Math.sin(progress * Math.PI) * (special.beat ? -2.6 : 2.6);
        drawRocket(x + curl, 0.84, z, x + curl + 0.75, z + 5, color);
      }
    }
  }

  return { draw, drawCueOverlay: () => cues.screen(game.boss) };
}
