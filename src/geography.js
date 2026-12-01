import { TAKEOFF_HEIGHT } from './config.js';
import { clamp, lerp } from './math.js';

export const GROUND = -TAKEOFF_HEIGHT;
export const BLOCK = 24;
export const CHUNK = BLOCK * 3;

function smooth(a, b, value) {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function createGeography(seed) {
  function random(x, z, salt = 0) {
    let h = seed ^ Math.imul(x, 0x45d9f3b) ^ Math.imul(z, 0x27d4eb2d) ^ Math.imul(salt, 0x165667b1);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function noise(x, z, salt) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const u = smooth(0, 1, x - ix);
    const v = smooth(0, 1, z - iz);
    return lerp(lerp(random(ix, iz, salt), random(ix + 1, iz, salt), u),
      lerp(random(ix, iz + 1, salt), random(ix + 1, iz + 1, salt), u), v);
  }

  const districts = new Map();
  function district(index) {
    if (!districts.has(index)) {
      const x = index === 0 ? 34 : (random(index, 0, 38) - 0.5) * 190;
      const z = index === 0 ? 150 : index * 410 + 130 + random(index, 0, 34) * 65;
      const scale = index === 0 ? 1 : 0.77 + random(index, 0, 42) * 0.6;
      districts.set(index, {
        x, z, rx: (index === 0 ? 104 : 91) * scale, rz: (index === 0 ? 112 : 103) * scale
      });
    }
    return districts.get(index);
  }

  function urban(x, z) {
    const row = Math.floor(z / 410);
    let influence = 0;
    for (let i = row - 1; i <= row + 1; i++) {
      const town = district(i);
      const dx = (x - town.x) / town.rx;
      const dz = (z - town.z) / town.rz;
      const radius = Math.hypot(dx, dz);
      influence = Math.max(influence, 1 - smooth(0.25, 1.22, radius));
    }
    return influence;
  }

  function terrain(x, z) {
    // Alternate open plains and ranges along the route. The broad valley
    // floor and the launch site stay low even where opposing slopes close in.
    const valley = (noise(0.63, z / 240, 4) - 0.5) * 78;
    const region = noise(0.39, z / 415, 39) * 0.68 + noise(1.7, z / 216, 43) * 0.32;
    const mountainBelt = 0.15 + 0.85 * smooth(0.31, 0.64, region);
    const u = x + (noise(x / 93, z / 104, 6) - 0.5) * 49;
    const v = z + (noise(x / 123, z / 96, 7) - 0.5) * 64;
    const mass = noise(u / 138, v / 189, 8);
    const foothills = smooth(47 + (1 - mountainBelt) * 42, 224, Math.abs(x - valley));
    const townFloor = smooth(0.08, 0.34, urban(x, z));
    const range = foothills * mountainBelt * (1 - townFloor * 0.99);
    const ridge = 1 - Math.abs(noise(u / 51, v / 79, 9) * 2 - 1);
    const ravines = noise(u / 22, v / 36, 11) - 0.5;
    const roughness = noise(x / 9, z / 14, 13) - 0.5;
    const plain = (noise(x / 72, z / 69, 15) - 0.5) * 2.1;
    const launch = smooth(8, 27, Math.hypot(x, z));
    const hills = 10 + mass * 39 + ridge ** 3 * 28 + ravines * 18 + roughness * 4;
    return GROUND + launch * (plain + range * hills);
  }

  function block(ix, iz) {
    const x = (ix + 0.5) * BLOCK;
    const z = (iz + 0.5) * BLOCK;
    const density = urban(x, z);
    const heights = [-1, 1].flatMap(dx => [-1, 1].map(dz => terrain(x + dx * 11, z + dz * 11)));
    const relief = Math.max(...heights) - Math.min(...heights);
    const highland = Math.max(...heights) - GROUND > 9 || relief > 4.1;
    if (!highland && density > 0.28) {
      const neighborhood = noise(ix / 3.4, iz / 3.4, 57);
      return { type: random(ix, iz, 55) < 0.09 ? 'park' : 'urban', density, neighborhood };
    }
    return { type: highland ? 'wild' : 'field', density };
  }

  return { random, noise, terrain, block };
}
