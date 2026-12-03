import { GROUND } from './geography.js';
import { clamp } from './math.js';

export function createPanorama(game, project) {
  const skies = ['day', 'sunset', 'night'].map(name => document.getElementById('sky-' + name));
  const layers = [];

  function prepareLayer(index) {
    if (!layers[index]) {
      const source = skies[index];
      if (!source?.naturalWidth) return null;
      const layer = document.createElement('canvas');
      layer.width = source.naturalWidth;
      layer.height = source.naturalHeight;
      const painter = layer.getContext('2d');
      painter.drawImage(source, 0, 0);
      painter.globalCompositeOperation = 'destination-in';
      const fade = painter.createLinearGradient(0, 0, 0, layer.height);
      fade.addColorStop(0.86, '#fff');
      fade.addColorStop(0.93, '#fffc');
      fade.addColorStop(1, '#fff0');
      painter.fillStyle = fade;
      painter.fillRect(0, 0, layer.width, layer.height);
      layers[index] = layer;
    }
    return layers[index];
  }

  function drawLayer(ctx, layer, height, opacity) {
    const drawWidth = game.W + 32;
    const drawHeight = height + 24;
    const naturalWidth = layer.width * drawHeight / layer.height;
    ctx.globalAlpha = opacity;
    if (drawWidth > naturalWidth) {
      // Extend the flanks on wide screens while keeping the celestial disc round.
      const edge = Math.round(layer.width * 0.32);
      const middle = layer.width - 2 * edge;
      const middleWidth = middle * drawHeight / layer.height;
      const sideWidth = (drawWidth - middleWidth) / 2;
      ctx.drawImage(layer, 0, 0, edge, layer.height, -16, -24, sideWidth, drawHeight);
      ctx.drawImage(layer, edge, 0, middle, layer.height, sideWidth - 16, -24, middleWidth, drawHeight);
      ctx.drawImage(layer, edge + middle, 0, edge, layer.height, sideWidth + middleWidth - 16, -24, sideWidth, drawHeight);
      return;
    }
    // Keep the sun and moon clear of the flight instruments on portrait displays.
    const width = layer.height * drawWidth / drawHeight;
    const parallax = clamp(game.camX * 0.009, -0.055, 0.055);
    const offset = (layer.width - width) * (0.445 + parallax);
    ctx.drawImage(layer, offset, 0, width, layer.height, -16, -24, drawWidth, drawHeight);
  }

  return function draw(ctx) {
    const clear = 1 - (game.weather?.blend ?? 0);
    if (clear <= 0) return null;
    const horizon = project(0, GROUND, 190).y;
    const height = clamp(horizon + game.H * 0.005, game.H * 0.21, game.H * 0.43);
    const clock = game.runSeconds / 90;
    const index = game.level ? (game.level.number <= 6 ? 0 : game.level.number <= 14 ? 1 : 2) : Math.floor(clock) % 3;
    const current = prepareLayer(index);
    if (!current) return null;
    const blend = game.level ? 0 : clamp((clock % 1 - 0.91) / 0.09, 0, 1);
    const next = blend ? prepareLayer((index + 1) % 3) : null;
    ctx.save();
    drawLayer(ctx, current, height, clear);
    if (next) drawLayer(ctx, next, height, clear * blend);
    ctx.restore();
    return { opacity: clear, bottom: height };
  };
}
