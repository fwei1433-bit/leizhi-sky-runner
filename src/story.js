const MIN_LINE_MS = 1000;
const PORTRAITS = {
  mystery: { name: '神秘人', src: './assets/story-mystery.webp' },
  zobayan: { name: '佐巴扬', src: './assets/story-zobayan.webp' },
  kobe: { name: '牢大', src: './assets/story-kobe.webp' }
};

export const FLIGHT_STORIES = {
  1: {
    scene: 'dawn', left: 'mystery', lines: [
      [null, '凌晨四点，洛杉矶…'],
      ['mystery', '老大，老大…'],
      ['mystery', '神户先生…'],
      ['kobe', '…'],
      ['mystery', '该起飞了…'],
      [null, '此时的神户先生不知道的是…'],
      [null, '这一路，注定凶险…']
    ]
  },
  2: {
    scene: 'cloud', left: 'zobayan', lesson: 'tall', lines: [
      ['zobayan', '诶，云朵'],
      ['kobe', '哒哒哒哒哒'],
      ['zobayan', '哦不，这可不是好现象'],
      ['zobayan', '洛杉矶，我们有麻烦了…']
    ]
  },
  3: {
    scene: 'flock', left: 'zobayan', lesson: 'bird', lines: [
      ['zobayan', '哦，我的老伙计，这帮该死的鸟'],
      ['kobe', '看我肘击…'],
      ['kobe', '哦不，它们太快了'],
      ['zobayan', '不用慌，我们怕鸟，鸟也怕飞机'],
      ['kobe', '你往左我往右'],
      ['kobe', '哦不！man！what can I say！', true],
      ['zobayan', '不慌，只要朝着鸟飞，它们会躲开的'],
      ['zobayan', '…']
    ]
  },
  4: {
    scene: 'storm', left: 'zobayan', lesson: 'lightning', lines: [
      ['zobayan', '前方有雷雨云！'],
      ['kobe', 'man！曼巴不会被雷劈'],
      ['kobe', '只要打开「雷电防御」'],
      ['kobe', '就可以短暂屏蔽了']
    ]
  }
};

export const LASER_BOSS_STORY = {
  scene: 'boss', left: 'zobayan', lines: [
    ['zobayan', '此乃何物！？'],
    ['kobe', 'man！看我曼巴铁肘'],
    ['kobe', '哈哈哈', true],
    ['kobe', '这一肘，20年的功力！']
  ]
};

function drawBird(ctx, x, y, size, wing) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = '#dceef7';
  ctx.strokeStyle = '#224761';
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  ctx.moveTo(0.24, -0.03);
  ctx.quadraticCurveTo(0.02, wing - 0.22, -0.80, wing - 0.18);
  ctx.quadraticCurveTo(-0.42, wing + 0.12, -0.18, 0.18);
  ctx.lineTo(-0.42, 0.31);
  ctx.quadraticCurveTo(0.23, 0.36, 0.40, 0.08);
  ctx.quadraticCurveTo(0.66, wing + 0.03, 1, wing - 0.17);
  ctx.quadraticCurveTo(0.52, wing - 0.17, 0.24, -0.03);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function createStory(dialog, gameCanvas, drawCloud, reducedMotion) {
  const stage = dialog.querySelector('.story-stage');
  const scenery = dialog.querySelector('.story-scenery');
  const ctx = scenery.getContext('2d');
  const left = dialog.querySelector('[data-side="left"]');
  const right = dialog.querySelector('[data-side="right"]');
  const speaker = dialog.querySelector('.story-speaker');
  const text = dialog.querySelector('.story-line');
  const next = dialog.querySelector('.story-next');
  let active;
  let advanceAt = 0;
  let readyTimer;
  let sceneryFrame;

  function paintScenery(now) {
    if (!active) return;
    const { scene } = active.sequence;
    const w = scenery.width;
    const h = scenery.height;
    ctx.clearRect(0, 0, w, h);
    if (scene === 'cloud' || scene === 'storm') {
      const size = Math.max(w, h) * 0.58;
      drawCloud(w * 0.12, h * 0.33, size * 0.88, 0.88, 0.15, 1, ctx);
      drawCloud(w * 0.82, h * 0.40, size, 0.88, 0.57, 1, ctx);
      drawCloud(w * 0.47, h * 0.56, size * 1.47, 0.97, 0.83, 1, ctx);
    } else if (scene === 'flock') {
      const age = now - active.startedAt;
      const progress = reducedMotion.matches ? 0.49 : Math.min(age / 3600, 1);
      const span = Math.min(w, h);
      for (let i = 0; i < 7; i++) {
        const x = w * (progress * 1.58 - 0.24) - i * span * 0.047;
        const y = h * (0.37 - progress * 0.19) + (i % 2 ? 1 : -1) * i * span * 0.014;
        const wing = Math.sin(age / 90 + i * 0.7) * 0.23;
        drawBird(ctx, x, y, span * (0.035 - i * 0.0027), wing);
      }
      if (progress < 1 && !reducedMotion.matches) sceneryFrame = requestAnimationFrame(paintScenery);
    }
  }

  function resizeScenery() {
    if (!active) return;
    const scale = Math.min(1, 1280 / window.innerWidth);
    scenery.width = Math.max(1, Math.round(window.innerWidth * scale));
    scenery.height = Math.max(1, Math.round(window.innerHeight * scale));
    cancelAnimationFrame(sceneryFrame);
    paintScenery(performance.now());
  }

  function showLine() {
    const [character, line, shake] = active.sequence.lines[active.index];
    dialog.dataset.speaker = character === null ? 'narrator' : character === 'kobe' ? 'right' : 'left';
    speaker.hidden = character === null;
    speaker.textContent = character ? PORTRAITS[character].name : '';
    text.textContent = line;
    if (shake && !reducedMotion.matches) {
      for (const layer of [gameCanvas, stage]) {
        layer.animate([
          { transform: 'translate(0, 0)' }, { transform: 'translate(-9px, 4px)' },
          { transform: 'translate(7px, -4px)' }, { transform: 'translate(-3px, 2px)' },
          { transform: 'translate(0, 0)' }
        ], { duration: 320, easing: 'ease-out' });
      }
    }
    advanceAt = performance.now() + MIN_LINE_MS;
    next.setAttribute('aria-disabled', 'true');
    readyTimer = setTimeout(() => next.setAttribute('aria-disabled', 'false'), MIN_LINE_MS);
  }

  function advance() {
    if (!active || performance.now() < advanceAt) return;
    if (++active.index < active.sequence.lines.length) {
      clearTimeout(readyTimer);
      showLine();
      return;
    }
    const onComplete = active.onComplete;
    cancel();
    onComplete();
  }

  function cancel() {
    if (!active) return;
    active = null;
    clearTimeout(readyTimer);
    cancelAnimationFrame(sceneryFrame);
    dialog.close();
  }

  next.addEventListener('click', advance);
  dialog.addEventListener('keydown', event => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) advance();
  });
  dialog.addEventListener('cancel', event => event.preventDefault());
  window.addEventListener('resize', resizeScenery);

  function play(sequence, onComplete) {
    if (!sequence || active) return false;
    active = { sequence, onComplete, index: 0, startedAt: performance.now() };
    dialog.dataset.scene = sequence.scene;
    left.src = PORTRAITS[sequence.left].src;
    right.src = PORTRAITS.kobe.src;
    dialog.showModal();
    resizeScenery();
    showLine();
    return true;
  }

  return { play, cancel };
}
