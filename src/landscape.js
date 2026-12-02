import { CHUNK, GROUND } from './geography.js';
import { clamp } from './math.js';

export function drawFallbackLand(ctx, game, project, panorama) {
  const step = CHUNK / 6;
  const near = Math.floor(game.distance / step);
  ctx.save();
  for (let row = near + 25; row >= near; row--) {
    const z = row * step;
    const distance = project(0, GROUND, z - game.distance + step * 0.5);
    const fade = clamp((distance.d - 105) / 115, 0, 1);
    const width = Math.ceil((game.W * 0.65 + 80) / (project(0, GROUND, z - game.distance + step).s * step));
    for (let column = -width; column <= width; column++) {
      const x = column * step;
      const sample = (wx, wz) => project(wx, game.geography.terrain(wx, wz), wz - game.distance);
      const a = sample(x, z), b = sample(x + step, z);
      const c = sample(x + step, z + step), d = sample(x, z + step);
      if (Math.max(a.x, b.x, c.x, d.x) < -80 || Math.min(a.x, b.x, c.x, d.x) > game.W + 80) continue;
      if (panorama && fade > 0) {
        const middle = (a.y + b.y + c.y + d.y) * 0.25;
        const covered = clamp((panorama.bottom - middle) / (game.H * 0.06), 0, 1);
        ctx.globalAlpha = 1 - panorama.opacity * covered * fade;
        if (ctx.globalAlpha <= 0) continue;
      } else ctx.globalAlpha = 1;
      const relief = (a.y + b.y - c.y - d.y) / Math.max(1, a.s * step);
      const lightness = 44 + relief * 16 - (game.weather?.blend ?? 0) * 19;
      const hue = (game.weather?.blend ?? 0) * 184 + 84;
      ctx.fillStyle = `hsl(${hue} 15% ${lightness}%)`;
      ctx.beginPath();
      for (const point of [a, b, c, d]) ctx.lineTo(point.x, point.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}
