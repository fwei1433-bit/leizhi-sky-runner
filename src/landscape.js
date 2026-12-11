import { CHUNK, GROUND } from './geography.js';
import { clamp } from './math.js';
import { colorCss, mixRgb, relight } from './scene-lighting.js';

const STEP = CHUNK / 3;
const FAR_ROWS = 13;

export function createFallbackLand(game, project) {
  const canvas = document.createElement('canvas');
  const painter = canvas.getContext('2d');
  const heights = new Map();
  let geography;
  let refreshedAt = -Infinity;
  let previousState;

  function heightRow(index) {
    if (!heights.has(index)) heights.set(index, new Map());
    return heights.get(index);
  }

  function projectRow(index, width) {
    const z = index * STEP;
    const elevation = heightRow(index);
    const projected = [];
    for (let column = -width; column <= width; column++) {
      const x = column * STEP;
      if (!elevation.has(column)) elevation.set(column, geography.terrain(x, z));
      projected.push(project(x, elevation.get(column), z - game.distance));
    }
    return projected;
  }

  function redraw(panorama, lighting) {
    const near = Math.floor((game.distance - 8) / STEP);
    const far = near + FAR_ROWS;
    const horizonScale = project(0, GROUND, (far + 1) * STEP - game.distance).s;
    const width = Math.ceil((game.W * 0.57 + 80) / (horizonScale * STEP)) + 1;
    painter.setTransform(canvas.width / game.W, 0, 0, canvas.height / game.H, 0, 0);
    painter.clearRect(0, 0, game.W, game.H);

    const palette = Array.from({ length: 51 }, (_, i) => {
      const lightness = (i + 24) / 100;
      const value = lightness * 255;
      const chroma = 0.15 * Math.min(lightness, 1 - lightness) * 255;
      const day = [value + chroma * 0.2, value + chroma, value - chroma];
      const rain = [value * 0.69 + 2, value * 0.64 - 2, value * 0.76 + 7];
      return colorCss(mixRgb(relight(day, lighting.clear), rain, lighting.storm));
    });

    let back = projectRow(far + 1, width);
    for (let row = far; row >= near; row--) {
      const front = projectRow(row, width);
      const midpoint = project(0, GROUND, (row + 0.5) * STEP - game.distance);
      const fade = clamp((midpoint.d - 105) / 115, 0, 1);
      for (let column = 0; column < front.length - 1; column++) {
        const a = front[column], b = front[column + 1], c = back[column + 1], d = back[column];
        if (Math.max(a.x, b.x, c.x, d.x) < -18 || Math.min(a.x, b.x, c.x, d.x) > game.W + 18 ||
            Math.min(a.y, b.y, c.y, d.y) > game.H + 18) continue;
        let alpha = 1;
        if (panorama && fade > 0) {
          const middle = (a.y + b.y + c.y + d.y) * 0.25;
          const covered = clamp((panorama.bottom - middle) / (game.H * 0.06), 0, 1);
          alpha -= panorama.opacity * covered * fade;
          if (alpha <= 0) continue;
        }
        painter.globalAlpha = alpha;
        const relief = (a.y + b.y - c.y - d.y) / Math.max(1, a.s * STEP);
        painter.fillStyle = palette[clamp(Math.round(20 + relief * 16 - lighting.storm * 12), 0, 50)];
        painter.beginPath();
        painter.moveTo(a.x, a.y);
        painter.lineTo(b.x, b.y);
        painter.lineTo(c.x, c.y);
        painter.lineTo(d.x, d.y);
        painter.closePath();
        painter.fill();
      }
      back = front;
    }
    for (const index of heights.keys()) {
      if (index < near - 1 || index > far + 1) heights.delete(index);
    }
  }

  return function draw(ctx, panorama, lighting) {
    if (game.geography !== geography) {
      geography = game.geography;
      heights.clear();
      refreshedAt = -Infinity;
    }
    const ratio = Math.min(1, 690 / game.W, 440 / game.H);
    const width = Math.max(1, Math.round(game.W * ratio));
    const height = Math.max(1, Math.round(game.H * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      refreshedAt = -Infinity;
    }
    if (game.worldTime - refreshedAt >= 1 / 30 - 1e-6 || previousState !== game.state) {
      redraw(panorama, lighting);
      refreshedAt = game.worldTime;
      previousState = game.state;
    }
    ctx.drawImage(canvas, 0, 0, game.W, game.H);
  };
}
