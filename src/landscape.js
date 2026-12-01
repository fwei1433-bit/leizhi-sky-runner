import { clamp } from './math.js';

const PATCH = 26;
const GROUND = -15;
const FIELD = ['#778351', '#96915c', '#5b704a', '#a39465', '#6f7947'];
const ROOFS = ['#9b7965', '#777e7c', '#a29d8d', '#685a51'];

function noise(seed, x, z, salt = 0) {
  let value = Math.imul(x ^ seed, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(salt, 83492791);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

export function createLandscape(ctx, game, project) {
  let seed = 0;
  const sample = (x, z, salt) => noise(seed, x, z, salt);

  function polygon(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const point of points) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.fill();
  }

  function mountains() {
    for (let layer = 0; layer < 3; layer++) {
      const drift = game.distance * (0.002 + layer * 0.0011) + game.camX * 0.04;
      const step = Math.max(24, game.W * 0.062);
      const base = game.viewHorizon + game.H * (0.022 + layer * 0.016);
      const ridge = [];
      for (let i = -2; i <= Math.ceil(game.W / step) + 2; i++) {
        const cell = i + Math.floor(drift);
        const phase = cell / 4;
        const t = phase - Math.floor(phase);
        const a = sample(Math.floor(phase), layer, 8);
        const b = sample(Math.floor(phase) + 1, layer, 8);
        const range = a + (b - a) * t * t * (3 - 2 * t);
        ridge.push({
          x: (i - (drift - Math.floor(drift))) * step + game.viewOffsetX * 0.3,
          y: base - game.H * (0.018 + range * 0.105) * (0.58 + sample(cell, layer) * 0.42)
        });
      }
      polygon(['#a4afb0', '#83969a', '#667f7d'][layer], [
        ...ridge, { x: game.W + step, y: base }, { x: -step * 3, y: base }
      ]);
      for (let i = 1; i < ridge.length - 1; i += 2) {
        const peak = ridge[i];
        polygon(['#b7bdb7', '#a0a9a1', '#83978a'][layer], [
          ridge[i - 1], peak, { x: peak.x + step * 0.32, y: base },
          { x: peak.x - step, y: base }
        ]);
      }
    }
  }

  function draw() {
    ctx.save();
    const ground = ctx.createLinearGradient(0, game.viewHorizon, 0, game.H + 40);
    ground.addColorStop(0, '#b1b8a4');
    ground.addColorStop(1, '#626b48');
    ctx.fillStyle = ground;
    ctx.fillRect(-60, game.viewHorizon, game.W + 120, game.H + 100);
    mountains();

    const row = Math.floor(game.distance / PATCH);
    for (let iz = row + 7; iz >= row - 1; iz--) {
      const back = (iz + 1) * PATCH - game.distance;
      if (back <= -4) continue;
      const front = Math.max(-4, back - PATCH);
      const width = Math.ceil((game.W * 0.6 + 220) / (project(0, GROUND, back).s * PATCH)) + 1;
      for (let ix = -width; ix <= width; ix++) {
        const left = ix * PATCH;
        const at = (x, z, height = 0) => project(left + x, GROUND + height, z);
        const corners = [at(0, front), at(PATCH, front), at(PATCH, back), at(0, back)];
        if (corners.every(p => p.x < -60) || corners.every(p => p.x > game.W + 60)) continue;
        const region = sample(Math.floor(ix / 2), Math.floor(iz / 2), 5);
        const variant = Math.floor(sample(ix, iz, 3) * FIELD.length);
        ctx.globalAlpha = clamp(1 - back / 235, 0, 1);
        polygon(region < 0.25 ? '#85877b' : region < 0.49 ? '#596849' : FIELD[variant], corners);

        if (region < 0.25) {
          polygon('#646964', [at(0, back - 3), at(26, back - 3), at(26, back), at(0, back)]);
          for (let i = 0; i < 5; i++) {
            const x = 1 + i * 5 + sample(ix, iz, i + 20);
            const z = back - 5 - sample(ix, iz, i + 30) * 16;
            if (z - 3 < front) continue;
            const w = 2.2 + sample(ix, iz, i + 40) * 2;
            const h = 1.1 + sample(ix, iz, i + 50) * 1.7;
            const a = at(x, z, h), b = at(x + w, z, h);
            const c = at(x + w, z - 3, h), d = at(x, z - 3, h);
            polygon('#555e59', [b, c, at(x + w, z - 3), at(x + w, z)]);
            polygon('#c5bb9e', [c, d, at(x, z - 3), at(x + w, z - 3)]);
            polygon(ROOFS[(variant + i) % ROOFS.length], [a, b, c, d]);
            polygon('#4b5658', [
              at(x + 0.4, z - 3, h * 0.7), at(x + w - 0.4, z - 3, h * 0.7),
              at(x + w - 0.4, z - 3, h * 0.49), at(x + 0.4, z - 3, h * 0.49)
            ]);
          }
        } else if (region < 0.49) {
          const summit = at(7 + sample(ix, iz, 11) * 12, back - 9, 3 + sample(ix, iz, 12) * 5);
          polygon('#78836a', [at(1, front), summit, at(6, back)]);
          polygon('#435747', [summit, at(24, back - 3), at(23, front)]);
          polygon('#657457', [summit, at(23, front), at(1, front)]);
        } else {
          for (let x = 2; x < 25; x += 3) {
            polygon(variant % 2 ? '#777549' : '#515f40', [
              at(x, front), at(x + 0.75, front), at(x + 0.75, back - 1), at(x, back - 1)
            ]);
          }
          const margin = variant % 2 ? 0.55 : 0.9;
          polygon('#9b906d', [at(0, back - margin), at(26, back - margin), at(26, back), at(0, back)]);
        }
      }
    }
    ctx.globalAlpha = (game.weather?.blend ?? 0) * 0.46;
    ctx.fillStyle = '#292f3b';
    ctx.fillRect(-60, game.viewHorizon - game.H * 0.13, game.W + 120, game.H * 0.8);
    ctx.restore();
  }

  return { draw, reset: () => { seed = Math.floor(Math.random() * 0x80000000); } };
}
