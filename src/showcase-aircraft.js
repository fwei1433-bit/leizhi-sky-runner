import { TAU, clamp, lerp } from './math.js';
import { createShowcaseRenderer } from './showcase-renderer.js';

const pearl = [250, 238, 200, 0.28];
const red = [246, 98, 73, 0.38];
const belly = [54, 84, 99, 0.25];
const metal = [127, 144, 146, 0.48];
const trim = [35, 48, 54, 0.22];
const glass = [44, 123, 151, 1.18];
const gold = [238, 184, 109, 0.20];
const port = [247, 74, 69, 0.88];
const starboard = [77, 222, 180, 0.86];

// The cabin shoulder tapers directly into the tail boom on the same surface.
const fuselage = [
  [-2.08, 0.89, 0.055, 0.060], [-2.00, 0.92, 0.26, 0.19], [-1.82, 0.98, 0.49, 0.36],
  [-1.56, 1.02, 0.64, 0.48], [-1.19, 1.04, 0.74, 0.57], [-0.74, 1.05, 0.80, 0.60],
  [-0.22, 1.06, 0.807, 0.60], [0.24, 1.07, 0.77, 0.56], [0.57, 1.10, 0.66, 0.45],
  [0.87, 1.14, 0.50, 0.34], [1.15, 1.18, 0.34, 0.245], [1.49, 1.22, 0.24, 0.174],
  [2.07, 1.26, 0.176, 0.139], [2.76, 1.31, 0.131, 0.115], [3.35, 1.35, 0.095, 0.098],
  [3.59, 1.36, 0.077, 0.076], [3.67, 1.36, 0.044, 0.048]
];
const cowling = [[-0.94, 1.57, 0.13, 0.07], [-0.65, 1.63, 0.34, 0.13], [-0.25, 1.65, 0.405, 0.16],
  [0.20, 1.62, 0.375, 0.14], [0.53, 1.55, 0.27, 0.12], [0.71, 1.47, 0.12, 0.085]];

const subtract = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function unit(vector) {
  const length = Math.hypot(...vector) || 1;
  return vector.map(value => value / length);
}

function quad(mesh, a, b, c, d, paint) {
  mesh.push([a, b, c, paint], [a, c, d, paint]);
}

function cutFace(mesh, positions, paint) {
  const normal = unit(cross(subtract(positions[1], positions[0]), subtract(positions[2], positions[0])));
  const vertices = positions.map(position => ({ position, normal }));
  for (let i = 1; i < vertices.length - 1; i++) mesh.push([vertices[0], vertices[i], vertices[i + 1], paint]);
}

function ringMesh(mesh, rings, paint) {
  const n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const next = (j + 1) % n;
      quad(mesh, rings[i][j], rings[i][next], rings[i + 1][next], rings[i + 1][j], paint(i, j));
    }
  }
  cutFace(mesh, rings[0].map(v => v.position).reverse(), paint(0, 0));
  cutFace(mesh, rings.at(-1).map(v => v.position), paint(rings.length - 2, 0));
}

function skin(profile) {
  const slopes = profile.map((_, i) => {
    const before = profile[Math.max(i - 1, 0)];
    const after = profile[Math.min(i + 1, profile.length - 1)];
    return before.slice(1).map((value, j) => (after[j + 1] - value) / (after[0] - before[0]));
  });
  function position(z, angle, offset) {
    const end = profile.findIndex(row => row[0] >= z);
    const i = clamp((end < 0 ? profile.length - 1 : end) - 1, 0, profile.length - 2);
    const [a, b] = [profile[i], profile[i + 1]];
    const span = b[0] - a[0];
    const t = clamp((z - a[0]) / span, 0, 1);
    const [y, width, height] = a.slice(1).map((v, j) => {
      const tangent = (1 - t) * slopes[i][j] - t * slopes[i + 1][j];
      return lerp(v, b[j + 1], t * t * (3 - 2 * t)) + t * (1 - t) * span * tangent;
    });
    return [(width + offset) * Math.cos(angle), y + (height + offset) * Math.sin(angle), z];
  }
  return (z, angle, offset = 0) => {
    const point = position(z, angle, offset);
    const circular = subtract(position(z, angle + 0.003, offset), position(z, angle - 0.003, offset));
    const longitudinal = subtract(position(z + 0.003, angle, offset), position(z - 0.003, angle, offset));
    return { position: point, normal: unit(cross(circular, longitudinal)) };
  };
}

function loft(mesh, surface, profile, sides, paint, stripeEnds = []) {
  const first = profile[0][0];
  const last = profile.at(-1)[0];
  const steps = Math.ceil((last - first) / 0.11);
  const stations = [...new Set([...stripeEnds,
    ...Array.from({ length: steps + 1 }, (_, i) => lerp(first, last, i / steps))])].sort((a, b) => a - b);
  const angles = Array.from({ length: sides }, (_, i) => i / sides * TAU);
  const rings = stations.map(z => angles.map(angle => surface(z, angle)));
  ringMesh(mesh, rings, (i, j) => paint((stations[i] + stations[i + 1]) / 2, angles[j] + Math.PI / sides));
}

function tube(mesh, spine, radius, paint, reference = [1, 0, 0], sides = 12) {
  const rings = spine.map((center, i) => {
    const direction = unit(subtract(spine[Math.min(i + 1, spine.length - 1)], spine[Math.max(0, i - 1)]));
    const radial = unit(cross(reference, direction));
    const tangent = cross(direction, radial);
    return Array.from({ length: sides }, (_, j) => {
      const angle = j * TAU / sides;
      const normal = radial.map((value, k) => value * Math.cos(angle) + tangent[k] * Math.sin(angle));
      return { position: center.map((value, k) => value + normal[k] * radius), normal };
    });
  });
  ringMesh(mesh, rings, () => paint);
}

function plate(mesh, outline, offset, paint) {
  const other = outline.map(point => point.map((v, i) => v + offset[i]));
  cutFace(mesh, outline, paint);
  cutFace(mesh, other.slice().reverse(), paint);
  for (let i = 0; i < outline.length; i++) {
    const next = (i + 1) % outline.length;
    cutFace(mesh, [outline[i], other[i], other[next], outline[next]], paint);
  }
}

function panel(mesh, surface, side, corners, paint, offset, margin = 0) {
  const [frontBottom, backBottom, frontTop, backTop] = corners;
  const rowCount = 8, colCount = 8;
  const grid = Array.from({ length: rowCount + 1 }, (_, row) => Array.from({ length: colCount + 1 }, (_, col) => {
    let u = col / colCount;
    let v = row / rowCount;
    const round = 0.095;
    const x = clamp(u, round, 1 - round), y = clamp(v, round, 1 - round);
    const radius = Math.hypot(u - x, v - y);
    if (radius > round) {
      u = x + (u - x) * round / radius;
      v = y + (v - y) * round / radius;
    }
    u = lerp(margin, 1 - margin, u);
    v = lerp(margin, 1 - margin, v);
    const z = lerp(lerp(frontBottom[0], backBottom[0], u), lerp(frontTop[0], backTop[0], u), v);
    const angle = lerp(lerp(frontBottom[1], backBottom[1], u), lerp(frontTop[1], backTop[1], u), v);
    return surface(z, side === 1 ? angle : Math.PI - angle, offset);
  }));
  for (let row = 0; row < rowCount; row++) {
    for (let col = 0; col < colCount; col++) {
      quad(mesh, grid[row][col], grid[row][col + 1], grid[row + 1][col + 1], grid[row + 1][col], paint);
    }
  }
}

function addCabinDetails(mesh, shell, engine) {
  const panes = [
    [[-1.91, 0.47], [-0.78, 0.20], [-1.79, 1.50], [-0.74, 1.31]],
    [[-0.66, 0.18], [-0.20, 0.19], [-0.65, 0.85], [-0.20, 0.80]],
    [[-0.12, 0.19], [0.36, 0.27], [-0.12, 0.81], [0.31, 0.77]]
  ];
  for (const side of [-1, 1]) {
    for (const pane of panes) {
      panel(mesh, shell, side, pane, trim, 0.010);
      panel(mesh, shell, side, pane, glass, 0.015, 0.033);
    }
    for (const z of [-0.49, -0.35, -0.21, -0.07]) {
      panel(mesh, engine, side, [[z, 0.06], [z + 0.068, 0.06], [z + 0.018, 0.56], [z + 0.086, 0.56]], trim, 0.011);
    }
    const angle = (value = 0) => side === 1 ? value : Math.PI - value;
    // Painted wing badge and curved canopy glint sit on the actual fuselage.
    for (let feather = 0; feather < 3; feather++) {
      const z = 0.31 + feather * 0.10, h = -0.35 + feather * 0.045;
      panel(mesh, shell, side, [[z,h], [z+0.085,h+0.02],
        [z+0.05,h+0.14], [z+0.135,h+0.16]], pearl, 0.016);
    }
    panel(mesh, shell, side, [[-1.55,0.60],[-1.46,0.56],[-1.32,1.05],[-1.22,1.06]],
      [155,224,230,0.8],0.021);
    const doorSeam = [[-0.68, -0.09], [-0.66, -0.56], [-0.60, -0.73], [0.18, -0.73], [0.26, -0.47], [0.285, -0.09]];
    const [firstZ, firstAngle] = doorSeam[0];
    const door = [shell(firstZ, angle(firstAngle), 0.008).position];
    for (let i = 1; i < doorSeam.length; i++) {
      const [startZ, startAngle] = doorSeam[i - 1];
      const [endZ, endAngle] = doorSeam[i];
      const steps = Math.ceil(Math.max(Math.abs(endZ - startZ) / 0.045, Math.abs(endAngle - startAngle) / 0.06));
      for (let step = 1; step <= steps; step++) {
        const progress = step / steps;
        door.push(shell(lerp(startZ, endZ, progress), angle(lerp(startAngle, endAngle, progress)), 0.008).position);
      }
    }
    tube(mesh, door, 0.010, belly, [side, 0, 0], 6);
    const handle = [0.055, 0.23].map(z => shell(z, angle(-0.06), 0.030).position);
    tube(mesh, handle, 0.022, metal);
    for (const [i, z] of [0.055, 0.23].entries()) {
      tube(mesh, [shell(z, angle(-0.06), -0.012).position, handle[i]], 0.022, trim, [0, 0, 1]);
    }
    const lamp = [shell(0.58, angle(0.09), -0.025).position, shell(0.58, angle(0.09), 0.032).position];
    tube(mesh, lamp, 0.051, metal, [0, 1, 0]);
    tube(mesh, [lamp[1], shell(0.58, angle(0.09), 0.052).position], 0.035, side < 0 ? port : starboard, [0, 1, 0]);
  }
}

function addUndercarriage(mesh) {
  for (const side of [-1, 1]) {
    const x = side * 0.82;
    const rail = [[x, 0.26, -1.62], [x, 0.181, -1.54], [x, 0.107, -1.41],
      [x, 0.066, -1.25], [x, 0.053, -1.11], [x, 0.053, 1.18]];
    tube(mesh, rail, 0.047, metal);
    for (const z of [-0.90, 0.51]) {
      tube(mesh, [[x, 0.055, z - 0.075], [x, 0.055, z + 0.075]], 0.061, trim);
    }
  }
  // Each crossmember is one bent tube, with its crown inside the belly and
  // its ends seated inside the two skid clamps.
  for (const z of [-0.90, 0.51]) {
    const frame = [[-0.82, 0.055, z], [-0.79, 0.18, z - 0.014], [-0.67, 0.41, z - 0.028],
      [-0.51, 0.66, z - 0.046], [-0.32, 0.86, z - 0.06], [0.32, 0.86, z - 0.06],
      [0.51, 0.66, z - 0.046], [0.67, 0.41, z - 0.028], [0.79, 0.18, z - 0.014], [0.82, 0.055, z]];
    tube(mesh, frame, 0.052, metal, [0, 0, 1]);
  }
}

function addTail(mesh) {
  const stabilizer = [[-0.86, 1.32, 2.98], [-0.61, 1.32, 2.61], [0.61, 1.32, 2.61], [0.86, 1.32, 2.98],
    [0.58, 1.32, 3.12], [-0.58, 1.32, 3.12]];
  plate(mesh, stabilizer, [0, -0.085, 0], pearl);
  const fin = [[-0.077, 1.24, 3.04], [-0.077, 1.25, 3.57], [-0.077, 2.15, 3.64],
    [-0.077, 2.24, 3.56], [-0.077, 2.22, 3.35], [-0.077, 1.76, 3.19]];
  plate(mesh, fin, [0.154, 0, 0], red);
  for (const x of [-0.0785, 0.0785]) {
    const mark = [[x, 2.11, 3.338], [x, 2.11, 3.621], [x, 2.02, 3.618], [x, 2.02, 3.306]];
    cutFace(mesh, x < 0 ? mark : mark.reverse(), pearl);
  }
  tube(mesh, [[-0.04, 1.61, 3.43], [0.182, 1.61, 3.43]], 0.105, metal, [0, 1, 0]);
  tube(mesh, [[0.144, 1.61, 3.43], [0.216, 1.61, 3.43]], 0.063, trim, [0, 1, 0]);
}

function rotor(profile, count) {
  const mesh = [];
  for (let i = 0; i < count; i++) {
    const angle = i * TAU / count;
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    const rings = profile.map(([distance, width, thickness, sweep]) => {
      return [[-thickness, sweep - width], [thickness, sweep - width],
        [thickness, sweep + width], [-thickness, sweep + width]]
        .map(([y, z]) => [distance * cosine - z * sine, y, distance * sine + z * cosine]);
    });
    for (let row = 0; row < rings.length - 1; row++) {
      const a = rings[row], b = rings[row + 1];
      for (let side = 0; side < 4; side++) {
        const next = (side + 1) % 4;
        cutFace(mesh, [a[side], a[next], b[next], b[side]], row === rings.length - 3 ? gold : trim);
      }
    }
    cutFace(mesh, rings[0].slice().reverse(), trim);
    cutFace(mesh, rings.at(-1), trim);
  }
  return mesh;
}

export function createShowcaseAircraft() {
  const airframe = [];
  const shell = skin(fuselage);
  const engine = skin(cowling);
  loft(airframe, shell, fuselage, 44, (z, angle) => {
    const height = Math.sin(angle);
    if (z >= 3.52 || (z < 1.03 && height < -0.13 && height > -0.57)) return red;
    return height < -0.68 ? belly : pearl;
  }, [1.03, 3.52]);
  loft(airframe, engine, cowling, 24, (_, angle) => Math.sin(angle) > -0.12 ? pearl : metal);
  addCabinDetails(airframe, shell, engine);
  addUndercarriage(airframe);
  addTail(airframe);

  tube(airframe, [[0, 1.68, -0.16], [0, 1.89, -0.16]], 0.122, metal);
  tube(airframe, [[0, 1.84, -0.16], [0, 2.043, -0.16]], 0.073, trim);
  tube(airframe, [[0, 2.00, -0.16], [0, 2.102, -0.16]], 0.158, metal);
  tube(airframe, [[0, 2.075, -0.16], [0, 2.12, -0.16]], 0.095, pearl);
  const mainBlades = rotor([[0.101, 0.048, 0.026, 0], [0.53, 0.086, 0.016, -0.027], [2.81, 0.067, 0.013, -0.007],
    [2.91, 0.063, 0.011, -0.002], [3.06, 0.036, 0.008, 0.014]], 3);
  const tailBlades = rotor([[0.035, 0.027, 0.015, 0], [0.12, 0.041, 0.012, -0.012], [0.38, 0.039, 0.010, -0.01],
    [0.43, 0.03, 0.009, -0.003], [0.47, 0.019, 0.006, 0]], 4);
  const renderer = createShowcaseRenderer();

  function draw(ctx, project, yaw, time, pixelRatio) {
    const main = time * 8.4 + 0.38;
    const tail = time * 15.3 + 0.38;
    const [s, c, ts, tc] = [Math.sin(main), Math.cos(main), Math.sin(tail), Math.cos(tail)];
    renderer.draw(ctx, [
      { triangles: airframe },
      { triangles: mainBlades, transform: ([x, y, z], normal) =>
        [x * c - z * s, y + (normal ? 0 : 2.057), x * s + z * c - (normal ? 0 : 0.16)] },
      { triangles: tailBlades, transform: ([x, y, z], normal) =>
        [y + (normal ? 0 : 0.202), x * tc - z * ts + (normal ? 0 : 1.61), x * ts + z * tc + (normal ? 0 : 3.43)] }
    ], project, yaw, pixelRatio);
  }

  return { draw };
}
