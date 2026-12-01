export function makeFairCloud(seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 152;
  const ctx = canvas.getContext('2d');
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const heads = [];
  for (let i = 0; i < 10; i++) {
    const x = 51 + i * 31 + (random() - 0.5) * 19;
    const middle = Math.sin(i / 9 * Math.PI) ** 0.7;
    const rx = 20 + random() * 23;
    const ry = (15 + random() * 18) * (0.6 + middle * 0.63);
    heads.push({ x, y: 102 - middle * (17 + random() * 29), rx, ry });
  }

  ctx.beginPath();
  const tilt = (random() - 0.5) * 0.10;
  ctx.ellipse(192, 106, 158, 22, tilt, 0, Math.PI * 2);
  ctx.moveTo(192 + 132 * Math.cos(tilt * 0.55), 88 + 132 * Math.sin(tilt * 0.55));
  ctx.ellipse(192, 88, 132, 29, tilt * 0.55, 0, Math.PI * 2);
  for (const { x, y, rx, ry } of heads) {
    ctx.moveTo(x + rx, y);
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  }
  const body = ctx.createLinearGradient(0, 27, 0, 145);
  body.addColorStop(0, '#f6fbff');
  body.addColorStop(0.45, '#eef6fc');
  body.addColorStop(0.75, '#ccdfed');
  body.addColorStop(1, 'rgba(168,198,222,0)');
  ctx.fillStyle = body;
  ctx.filter = 'blur(2.7px)';
  ctx.fill();
  ctx.filter = 'none';
  ctx.clip();

  for (const { x, y, rx, ry } of heads) {
    const highlight = ctx.createRadialGradient(x - rx * 0.25, y - ry * 0.72, 0, x, y, rx);
    highlight.addColorStop(0, 'rgba(255,255,255,.45)');
    highlight.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = highlight;
    ctx.fillRect(x - rx, y - ry, rx * 2, ry * 1.5);
  }
  return canvas;
}
