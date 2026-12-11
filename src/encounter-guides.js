import { drawBirdKing } from './bird-king-art.js';
import { createFlightHelicopter } from './helicopter.js';
import { createInsectArt } from './insect-boss-art.js';
import { TAU } from './math.js';
import { drawTelevision } from './television-art.js';
import { TV_STUN_TAPS } from './television.js';

const STORAGE_KEY = 'skyRunnerEncounterGuides';
const LESSONS = {
  tall: {
    title: '前方有高云',
    text: '优先变道。若要从上方通过，接近时按空格或点「飞跃」，让机身越过整格高云。',
    image: '直升机沿弧线升高，越过高云后再下降。'
  },
  bird: {
    title: '海鸟飞入航线',
    text: '飞机害怕海鸟，海鸟也害怕飞机...朝着它的方向飞，它会自己躲开的',
    image: '直升机向前飞，海鸟从直升机前方斜飞到相邻航道。'
  },
  lightning: {
    title: '雷电即将落下',
    text: '等闪电倒计时接近 1 秒，再按 S 或点「雷电防御」。防御场只维持片刻。',
    image: '蓝色防御场包住直升机，落雷打在防御场外。'
  },
  laser: {
    text: '激光蓄力时离开变红的航道。一组六次射击结束后，保持巡航高度，从相邻航道追至并飞。出现「肘击」时按 F 或点按钮。',
    image: '直升机避开红色激光航道，随后从侧面靠近巡猎机。'
  },
  television: {
    text: `变道避开齿轮和散落的零件。被屏幕电波震晕时，快速按任意键或点按屏幕 ${TV_STUN_TAPS} 下。挣脱两次后，电视机出现雪花并减速，飞到附近按 F 或点「肘击」。命中时，场上的齿轮和零件会碎裂。`,
    image: '狂频电视机的屏幕发出环形电波。'
  },
  birdKing: {
    text: '鸟王会在鸟群、交替高云和蛇形龙卷风中选两种接连攻击。观察空出的航道，绕开飞鸟、云墙和龙卷风。等鸟王力竭减速，保持巡航高度，从相邻航道追至并飞，再按 F 或点「肘击」。',
    image: '白头鹰展开深褐色双翼。'
  },
  insect: {
    text: '躲开黑虫，带尾迹的黑虫飞得更快。等红虫到身侧时横移撞碎，撞碎四只后进入三航道交战。虫皇抬哪只爪就砍哪侧，后撤时会沿正前方冲撞。冲到面前时按 S 或点「弹反」，成功三次后趁眩晕连按 W 或连点「撞击」。',
    image: '展开双翼和两只镰爪的镰翼虫皇。'
  }
};

function path(ctx, points, close = false) {
  ctx.beginPath();
  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  if (close) ctx.closePath();
}

function fill(ctx, points, color) {
  path(ctx, points, true);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, points, color, width = 2) {
  path(ctx, points);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function arrow(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  fill(ctx, [[0, 0], [-15, -7], [-11, 0], [-15, 7]], color);
  ctx.restore();
}

function movingPath(ctx, coords, end, color = '#b6ffea') {
  ctx.save();
  ctx.setLineDash([7, 7]);
  line(ctx, coords, color, 3);
  ctx.restore();
  arrow(ctx, ...end, color);
}

function cloud(ctx) {
  const gradient = ctx.createLinearGradient(0, 95, 0, 211);
  gradient.addColorStop(0, '#fcffff');
  gradient.addColorStop(.56, '#cde8ff');
  gradient.addColorStop(1, '#6799ca');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(276, 206);
  ctx.bezierCurveTo(233, 204, 227, 169, 269, 155);
  ctx.bezierCurveTo(260, 119, 290, 97, 320, 110);
  ctx.bezierCurveTo(347, 104, 374, 125, 370, 154);
  ctx.bezierCurveTo(410, 156, 424, 195, 381, 206);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5fbff8e';
  ctx.beginPath();
  ctx.ellipse(317, 133, 29, 17, -.31, 0, TAU);
  ctx.fill();
}

function seabird(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(.18);
  fill(ctx, [[-8, 2], [-28, -17], [-56, -22], [-32, -27], [-12, -24], [0, -10], [15, -23],
    [42, -28], [62, -24], [38, -18], [12, 4], [5, 14], [-8, 13]], '#e7f5fa');
  fill(ctx, [[-55, -22], [-33, -27], [-22, -25], [-34, -21]], '#28374c');
  fill(ctx, [[42, -28], [62, -24], [39, -18], [35, -22]], '#28374c');
  fill(ctx, [[-5, 3], [3, -1], [12, 4], [3, 18]], '#f4ba63');
  ctx.restore();
}

function fighter(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  fill(ctx, [[-13, -23], [-53, -12], [-64, 16], [-15, 7], [0, 24], [15, 7], [64, 16], [53, -12],
    [13, -23], [0, -30]], '#ad4972');
  fill(ctx, [[-13, -23], [0, -30], [13, -23], [10, 15], [0, 28], [-10, 15]], '#363e64');
  fill(ctx, [[-5, -10], [5, -10], [7, 5], [0, 13], [-7, 5]], '#f0b7cd');
  line(ctx, [[-57, 10], [-28, 4], [-17, 4]], '#ff9eb6', 3);
  line(ctx, [[57, 10], [28, 4], [17, 4]], '#ff9eb6', 3);
  ctx.restore();
}

function drawLesson(ctx, drawHelicopter, kind, boss) {
  const backdrop = ctx.createLinearGradient(0, 0, 0, 250);
  backdrop.addColorStop(0, kind === 'lightning' ? '#2c224d' : '#193453');
  backdrop.addColorStop(1, kind === 'lightning' ? '#594868' : '#3b7397');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 640, 250);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  function helicopter(x, y, angle = 0, alpha = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(.84, .84);
    ctx.globalAlpha = alpha;
    drawHelicopter(.55, false);
    ctx.restore();
  }

  if (kind === 'tall') {
    line(ctx, [[56, 208], [584, 208]], '#b4e8fa60');
    cloud(ctx);
    ctx.beginPath();
    ctx.moveTo(127, 166);
    ctx.bezierCurveTo(228, 159, 234, 45, 321, 59);
    ctx.bezierCurveTo(407, 47, 422, 151, 515, 169);
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = '#a8f9e0';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    arrow(ctx, 521, 171, .17, '#a8f9e0');
    helicopter(129, 167, 1.45, .46);
    helicopter(326, 59, 1.43);
    return;
  }

  if (kind === 'bird') {
    for (const x of [112, 216, 320, 424, 528]) line(ctx, [[x, 29], [x, 228]], '#b4e8fa50');
    ctx.fillStyle = '#ff506744';
    ctx.fillRect(324, 52, 96, 69);
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = '#ff92a6';
    ctx.lineWidth = 3;
    ctx.strokeRect(324, 52, 96, 69);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = .36;
    seabird(ctx, 263, 133);
    ctx.restore();
    movingPath(ctx, [[273, 133], [373, 93]], [373, 93, -.38], '#ff9aaf');
    seabird(ctx, 379, 84);
    movingPath(ctx, [[264, 185], [264, 77]], [264, 74, -Math.PI / 2]);
    helicopter(264, 182);
    return;
  }

  if (kind === 'lightning') {
    const field = ctx.createRadialGradient(320, 164, 10, 320, 164, 89);
    field.addColorStop(0, '#55c8f043');
    field.addColorStop(.8, '#55c8f038');
    field.addColorStop(1, '#67dfff80');
    ctx.beginPath();
    ctx.ellipse(320, 161, 87, 67, 0, 0, TAU);
    ctx.fillStyle = field;
    ctx.fill();
    ctx.strokeStyle = '#99faff';
    ctx.lineWidth = 3;
    ctx.stroke();
    line(ctx, [[420, 24], [365, 56], [381, 68], [344, 97]], '#c4b4ff', 10);
    line(ctx, [[420, 24], [365, 56], [381, 68], [344, 97]], '#fcf8ff', 3);
    line(ctx, [[371, 54], [351, 52], [334, 66]], '#c4b4ff', 2);
    helicopter(320, 165);
    return;
  }

  if (kind === 'television') {
    drawTelevision(ctx, { ...boss, phase: 'tvSignal' }, { x: 320, y: 122, s: 32 });
    return;
  }
  if (kind === 'birdKing') {
    drawBirdKing(ctx, boss, { x: 320, y: 112, s: 56 }, 0, 1);
    return;
  }
  if (kind === 'insect') {
    const portrait = createInsectArt(ctx, () => ({ x: 320, y: 102, s: 122 }));
    portrait.draw(boss, 0);
    return;
  }

  line(ctx, [[321, 30], [321, 220]], '#b4e8fa66');
  for (const x of [64, 126, 188, 250]) line(ctx, [[x, 77], [x, 220]], '#b4e8fa44');
  ctx.fillStyle = '#ff4b685f';
  ctx.fillRect(128, 77, 58, 139);
  line(ctx, [[157, 77], [157, 200]], '#ff90a8', 4);
  fighter(ctx, 157, 49);
  movingPath(ctx, [[158, 174], [91, 174]], [88, 174, Math.PI]);
  helicopter(88, 174);
  fighter(ctx, 487, 134);
  movingPath(ctx, [[397, 202], [397, 136]], [397, 132, -Math.PI / 2]);
  helicopter(397, 135);
  line(ctx, [[427, 136], [451, 136]], '#ffdd9b', 3);
  arrow(ctx, 458, 136, 0, '#ffdd9b');
}

export function createEncounterGuides(game, dom) {
  const { encounterGuide: dialog, encounterTitle: title, encounterText: text, encounterArt: art } = dom;
  const ctx = art.getContext('2d');
  const seen = new Set();
  let drawHelicopter;
  let active = null;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (Array.isArray(saved)) {
      for (const kind of saved) if (Object.hasOwn(LESSONS, kind)) seen.add(kind);
    }
  } catch (_) {}

  function show(kind, onClose, replay = false) {
    const lesson = LESSONS[kind];
    if (!lesson || active || (!replay && seen.has(kind))) return false;
    active = { kind, onClose };
    title.textContent = lesson.title ?? game.boss.name;
    text.textContent = lesson.text;
    art.setAttribute('aria-label', lesson.image);
    drawHelicopter ??= createFlightHelicopter(game, ctx);
    drawLesson(ctx, drawHelicopter, kind, game.boss);
    dialog.showModal();
    return true;
  }

  function complete() {
    if (!active || dialog.open) return;
    const { kind, onClose } = active;
    seen.add(kind);
    active = null;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...seen])); } catch (_) {}
    onClose();
  }

  function dismiss(event) {
    event.preventDefault();
    dialog.close();
    complete();
  }

  function cancel() {
    if (!active) return;
    active = null;
    dialog.close();
  }

  dialog.addEventListener('submit', dismiss);
  dialog.addEventListener('cancel', dismiss);
  dialog.addEventListener('close', complete);

  return { show, cancel };
}
