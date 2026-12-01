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
      const mist = ctx.createLinearGradient(0, base - game.H * 0.12, 0, base);
      mist.addColorStop(0, ['#909fa6', '#7e9298', '#627978'][layer]);
      mist.addColorStop(1, ['#bac4c2', '#a8b5ad', '#98a99b'][layer]);
      ctx.fillStyle = mist;
      ctx.beginPath();
      ctx.moveTo(ridge[0].x, ridge[0].y);
      for (let i = 1; i < ridge.length - 1; i++) {
        const point = ridge[i], next = ridge[i + 1];
        ctx.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
      }
      ctx.lineTo(ridge[ridge.length - 1].x, base);
      ctx.lineTo(ridge[0].x, base);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawSlope(at, front, back, ix, iz, near) {
    const divisions = near ? 8 : 4;
    const length = PATCH;
    const start = back - length;
    const amplitude = 4 + sample(ix, iz, 12) * 6;
    const crest = 0.28 + sample(ix, iz, 11) * 0.4;
    const heightAt = (u, v) => {
      const envelope = Math.sin(Math.PI * u) ** 1.2 * Math.sin(Math.PI * v) ** 1.15;
      const ridge = Math.exp(-((u - crest + (v - 0.5) * 0.38) ** 2) / 0.075);
      return envelope * amplitude * (0.32 + ridge * 0.68);
    };

    const mesh = Array.from({ length: divisions + 1 }, (_, z) =>
      Array.from({ length: divisions + 1 }, (_, x) => {
        const u = x / divisions;
        const v = z / divisions;
        const height = heightAt(u, v);
        return { point: at(u * PATCH, start + v * length, height), height };
      })
    );

    for (let z = divisions - 1; z >= 0; z--) {
      if (start + z * length / divisions < front - 0.001) break;
      for (let x = 0; x < divisions; x++) {
        const a = mesh[z][x], b = mesh[z][x + 1];
        const c = mesh[z + 1][x + 1], d = mesh[z + 1][x];
        const slope = (a.height + d.height - b.height - c.height) / (PATCH / divisions);
        const elevation = (a.height + b.height + c.height + d.height) / 4;
        const grain = sample(ix * 8 + x, iz * 8 + z, 13);
        const light = clamp(26 + slope * 9 + grain * 4, 19, 45);
        const rock = elevation > amplitude * 0.64;
        polygon(rock ? `hsl(44 9% ${light + 9}%)` : `hsl(98 17% ${light}%)`,
          [a.point, b.point, c.point, d.point]);
        if (!rock && near && grain > 0.79) {
          const tree = at((x + 0.4) * PATCH / divisions, start + (z + 0.55) * length / divisions,
            heightAt((x + 0.4) / divisions, (z + 0.55) / divisions));
          ctx.fillStyle = '#374738';
          ctx.beginPath();
          ctx.ellipse(tree.x, tree.y - tree.s * 0.16, tree.s * 0.24, tree.s * 0.23, 0, 0, Math.PI * 2);
          ctx.fill();
        }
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
            const roof = ROOFS[(variant + i) % ROOFS.length];
            const gable = sample(ix, iz, i + 60) > 0.46;
            if (gable) {
              const ridgeBack = at(x + w * 0.5, z, h + 0.66);
              const ridgeFront = at(x + w * 0.5, z - 3, h + 0.66);
              polygon(roof, [a, ridgeBack, ridgeFront, d]);
              polygon('#696861', [ridgeBack, b, c, ridgeFront]);
              polygon('#a49982', [d, ridgeFront, c]);
            } else {
              polygon(roof, [a, b, c, d]);
              if (back < 115) {
                const vent = at(x + w * 0.35, z - 1.4, h);
                ctx.fillStyle = '#d0c8b7';
                ctx.fillRect(vent.x, vent.y, vent.s * 0.46, vent.s * 0.28);
              }
            }
            if (back < 135) {
              const floors = h > 2.1 ? 2 : 1;
              for (let floor = 0; floor < floors; floor++) {
                for (let bay = 0; bay < 3; bay++) {
                  const wx = x + w * (0.14 + bay * 0.28);
                  const wy = h * (0.29 + floor * 0.36);
                  polygon('#4d5a5c', [at(wx, z - 3, wy), at(wx + w * 0.13, z - 3, wy),
                    at(wx + w * 0.13, z - 3, wy + h * 0.17), at(wx, z - 3, wy + h * 0.17)]);
                }
              }
            }
          }
        } else if (region < 0.49) {
          drawSlope(at, front, back, ix, iz, back < 105);
        } else {
          const crosswise = variant % 2 === 0;
          for (let furrow = 1; furrow < 15; furrow++) {
            const x = furrow * 1.62;
            const z = front + (back - front) * furrow / 15;
            const color = furrow % 3 === 0 ? 'rgba(32,40,24,.18)' : 'rgba(30,36,20,.1)';
            if (crosswise) {
              polygon(color, [at(0.8, z), at(25.2, z), at(25.2, z + 0.28), at(0.8, z + 0.28)]);
            } else {
              polygon(color, [at(x, front), at(x + 0.32, front), at(x + 0.32, back - 0.4), at(x, back - 0.4)]);
            }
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
