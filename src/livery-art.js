const WIDTH = 256;
const HEIGHT = 128;

function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function paintMark(ctx, port, x, y, text, options) {
  const { size, maxWidth, fill, edge, shadow, tilt = 0, weight = 4 } = options;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(port ? -1 : 1, 1);
  ctx.rotate(tilt);
  ctx.font = '900 ' + size + 'px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = weight;
  if (shadow) {
    ctx.strokeStyle = shadow;
    ctx.strokeText(text, 1, 2, maxWidth);
  }
  ctx.strokeStyle = edge;
  ctx.strokeText(text, 0, 0, maxWidth);
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0, maxWidth);
  ctx.restore();
}

function icyRidges(ctx) {
  polygon(ctx, '#398be0', [[4,93],[25,86],[39,91],[55,77],[65,82],[84,75],[113,90],[139,72],[171,91],[223,91],[255,84],[255,101],[4,101]]);
  polygon(ctx, '#7fc9ff', [[16,99],[39,91],[55,77],[66,87],[84,75],[113,90],[139,72],[162,85],[176,95],[125,94],[87,90],[54,100]]);
  polygon(ctx, '#f0fbff', [[39,91],[55,77],[67,89],[56,84],[52,90],[51,85],[44,93],[39,95]]);
  polygon(ctx, '#fff', [[70,90],[84,75],[100,83],[88,81],[84,86],[81,83],[76,89]]);
  polygon(ctx, '#eefaff', [[122,87],[139,72],[157,82],[144,80],[140,85],[137,80],[131,88]]);
  polygon(ctx, '#e1f6ff', [[126,87],[152,81],[181,90],[214,89],[245,79],[255,79],[255,86],[234,94],[177,96],[149,90]]);
  polygon(ctx, '#cfeaff', [[0,35],[31,31],[53,32],[74,29],[101,33],[130,35],[145,41],[125,40],[111,37],[71,34],[43,37],[9,41]]);
  polygon(ctx, '#fef6bb', [[20,82],[35,80],[51,77],[70,79],[87,79],[101,76],[91,82],[70,84],[51,80],[37,83]]);
  for (const [x, y] of [[14,65],[106,58],[115,70],[124,65],[136,73],[170,78],[192,65],[212,78],[237,52]]) {
    ctx.fillStyle = '#a7e6fc';
    ctx.fillRect(x, y, 2, 2);
  }
}

function spring(ctx, port) {
  icyRidges(ctx);
  paintMark(ctx, port, 58, 68, port ? '恒大' : '冰泉', {
    size: 24, maxWidth: 62, fill: '#f6fcff', edge: '#083776', shadow: '#072459', weight: 4
  });
}

function sodaOrCocoa(ctx, port) {
  const colors = port ? ['#179555','#06673e','#e3fff2','#86e8a1'] : ['#36292e','#1f1b24','#c88350','#83513d'];
  polygon(ctx, colors[0], [[0,53],[36,52],[85,48],[103,40],[145,37],[188,27],[255,33],[255,43],[184,39],[137,50],[106,52],[83,63],[17,66]]);
  polygon(ctx, colors[1], [[0,79],[37,74],[79,74],[120,67],[145,69],[180,62],[255,52],[255,60],[186,70],[146,78],[118,76],[77,83],[29,82],[0,87]]);
  for (let i = 0; i < 49; i++) {
    const x = (19 + i * 53) % 251;
    const y = 12 + (i * 37 + Math.floor(i / 4) * 13) % 91;
    if (x > 13 && x < 95 && y >= 49 && y <= 82) continue;
    const large = i % 5 === 0;
    ctx.fillStyle = colors[large ? 3 : 2];
    ctx.fillRect(x, y, large ? 5 : 2, large ? 3 : 2);
    if (large && port) {
      ctx.fillRect(x + 1, y - 1, 3, 5);
      ctx.fillStyle = colors[2];
      ctx.fillRect(x + 1, y, 2, 1);
    }
    if (large && !port) {
      ctx.fillRect(x + 3, y + 1, 2, 3);
      ctx.fillStyle = colors[2];
      ctx.fillRect(x, y, 3, 1);
    }
  }
  ctx.save();
  ctx.translate(0, 11);
  polygon(ctx, port ? '#a0ea49' : '#d09558', [[12,63],[27,56],[49,56],[60,50],[86,47],[105,44],[94,52],[67,57],[58,63],[31,64],[20,70]]);
  polygon(ctx, port ? '#007852' : '#7f2e2d', [[11,62],[31,55],[68,54],[89,49],[103,52],[91,62],[72,65],[48,66],[31,72],[20,70]]);
  paintMark(ctx, port, 56, 58, port ? '雪碧' : '巧乐兹', {
    size: 24, maxWidth: port ? 64 : 75, fill: '#fff9ec',
    edge: port ? '#094936' : '#581d22', shadow: port ? '#bcf166' : '#e79b67',
    tilt: -0.12, weight: 4
  });
  ctx.restore();
}

function tea(ctx, port) {
  polygon(ctx, '#ffa439', [[0,66],[25,70],[57,74],[86,72],[126,62],[165,70],[205,68],[255,53],[255,77],[210,87],[167,80],[129,74],[83,87],[36,84],[0,76]]);
  polygon(ctx, '#fff3a3', [[0,29],[28,33],[57,40],[75,38],[108,30],[131,32],[161,27],[198,31],[255,18],[255,29],[201,39],[163,35],[129,42],[105,39],[78,45],[57,47],[26,40],[0,37]]);
  polygon(ctx, '#243b69', [[0,47],[20,49],[42,43],[40,47],[20,55],[0,52]]);
  ctx.save();
  ctx.translate(0, 10);
  polygon(ctx, '#c1442b', [[14,63],[28,56],[49,51],[71,51],[89,46],[102,48],[93,67],[65,70],[47,75],[25,74]]);
  polygon(ctx, '#1e426c', [[13,60],[30,53],[49,51],[70,51],[85,46],[100,47],[95,59],[80,65],[55,69],[41,72],[23,71]]);
  polygon(ctx, '#ffe381', [[24,73],[45,72],[68,67],[77,67],[70,71],[45,77],[29,77]]);
  paintMark(ctx, port, 56, 58, '冰红茶', {
    size: 24, maxWidth: 77, fill: '#fffbee', edge: '#1c3863', shadow: '#0b2148', tilt: -0.10, weight: 4
  });
  paintMark(ctx, port, 65, 74, 'ICE TEA', {
    size: 8, maxWidth: 34, fill: '#fff7bd', edge: '#203d62', tilt: -0.12, weight: 2
  });
  ctx.restore();
  polygon(ctx, '#b96128', [[107,65],[120,61],[132,63],[140,72],[136,78],[122,83],[111,79],[106,73]]);
  polygon(ctx, '#ffed8a', [[105,64],[118,60],[131,61],[136,68],[134,75],[123,80],[111,78],[103,71]]);
  polygon(ctx, '#f8ab35', [[110,65],[120,63],[129,64],[132,69],[129,74],[121,77],[112,74],[107,70]]);
  polygon(ctx, '#fff3ab', [[109,69],[119,69],[117,64],[121,69],[129,66],[132,69],[122,71],[126,76],[121,72],[117,76],[116,75],[119,71]]);
  polygon(ctx, '#b8e7f0', [[96,40],[105,38],[109,43],[108,48],[99,49],[95,45]]);
  polygon(ctx, '#eafaff', [[96,40],[105,38],[107,41],[100,43],[97,46]]);
}

export function createHullArtwork(design, side) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  design(ctx, side === 'left');
  return ctx.getImageData(0, 0, WIDTH, HEIGHT);
}

export const HULL_DESIGNS = { spring, split: sodaOrCocoa, tea };
