import { TAU } from './math.js';

export function makeCloud(seed, storm) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 168;
  const ctx = canvas.getContext('2d');
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Overlapping translucent volumes create soft edges and shaded undersides.
  for (let i = 0; i < 110; i++) {
    const x = (random() - 0.5) * 310;
    const envelope = Math.sqrt(1 - (x / 170) ** 2);
    const y = 105 - envelope * random() * 58;
    const radius = (12 + random() * 37) * (0.45 + envelope * 0.55);
    ctx.save();
    ctx.translate(192 + x, y);
    ctx.scale(1.25, 0.73);
    const shade = ctx.createRadialGradient(-radius * 0.23, -radius * 0.38, 0, 0, 0, radius);
    const lit = y < 71;
    shade.addColorStop(0, storm ? (lit ? '#9b9faa' : '#606877') : (lit ? '#fffef8' : '#d0d9de'));
    shade.addColorStop(0.55, storm ? 'rgba(92,100,116,.75)' : 'rgba(222,229,231,.82)');
    shade.addColorStop(1, 'rgba(170,185,198,0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  return canvas;
}
