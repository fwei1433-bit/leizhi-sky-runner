import { CHUNK, GROUND } from './geography.js';
import { clamp } from './math.js';

const STEP = CHUNK / 3;
const FAR_ROWS = 13;

export function createFallbackLand(game, project) {
  const canvas = document.createElement('canvas');
  const painter = canvas.getContext('2d');
  const heights = new Map();
  let geography;
  let refreshedAt = -Infinity;
  let previousState;
  let palette;
  let lastWeather = -1;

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

  function redraw(panorama) {
    const near = Math.floor((game.distance - 8) / STEP);
    const far = near + FAR_ROWS;
    const horizonScale = project(0, GROUND, (far + 1) * STEP - game.distance).s;
    const width = Math.ceil((game.W * 0.57 + 80) / (horizonScale * STEP)) + 1;
    painter.setTransform(canvas.width / game.W, 0, 0, canvas.height / game.H, 0, 0);
    painter.clearRect(0, 0, game.W, game.H);

    const weather = Math.round((game.weather?.blend ?? 0) * 16);
    if (weather !== lastWeather) {
      const hue = 84 + weather * 184 / 16;
      palette = Array.from({ length: 51 }, (_, i) => 'hsl(' + hue + ' 15% ' + (i + 24) + '%)');
      lastWeather = weather;
    }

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
        painter.fillStyle = palette[clamp(Math.round(20 + relief * 16 - weather * 19 / 16), 0, 50)];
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

  return function draw(ctx, panorama) {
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
      redraw(panorama);
      refreshedAt = game.worldTime;
      previousState = game.state;
    }
    ctx.drawImage(canvas, 0, 0, game.W, game.H);
  };
}
