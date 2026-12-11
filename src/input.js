import { STATE } from './config.js';
import { BOSSES } from './bosses.js';

const BOSS_SEQUENCE = ['jump', 'jump', 'defend', 'defend', 'left', 'right', 'left', 'right'];
const DIRECTIONS = {
  ArrowUp: 'jump', KeyW: 'jump', ArrowDown: 'defend', KeyS: 'defend',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right'
};

export function bindInput(game, canvas, dom, audio, controls) {
  const { sound, toggleMute } = audio;
  const { beginRun, restartResult, advanceToNextLevel, startDeveloperBoss, resumeGame, pauseGame, consumeStunInput, changeLane, tryJump, tryDefense, tryBossAction,
    setDifficulty, setMode, selectLevel, returnToMenu, exitGame } = controls;
  const entered = [];
  let previousLevel;
  let previousTrack;

  function checkBossSequence(direction) {
    const selecting = game.state === STATE.READY && game.menuView === 'levels';
    const flying = !game.boss && (game.state === STATE.TAKEOFF || game.state === STATE.PLAYING);
    const level = selecting ? game.selectedLevel : flying ? game.level?.number : undefined;
    const track = flying ? game.track : null;
    if (!direction || level !== previousLevel || track !== previousTrack) entered.length = 0;
    previousLevel = level;
    previousTrack = track;
    if (!direction || !BOSSES[level]) return false;
    entered.push(direction);
    if (entered.length > BOSS_SEQUENCE.length) entered.shift();
    if (entered.length !== BOSS_SEQUENCE.length || !BOSS_SEQUENCE.every((key, index) => key === entered[index])) return false;
    entered.length = 0;
    startDeveloperBoss();
    return true;
  }

  function flyDirection(direction, insectStrike = true) {
    if (direction === 'left') changeLane(-1);
    else if (direction === 'right') changeLane(1);
    else if (direction === 'jump') tryJump(insectStrike);
    else if (direction === 'defend') tryDefense();
  }

  function pressDirection(direction) {
    if (!checkBossSequence(direction)) flyDirection(direction);
  }

  window.addEventListener('keydown', (e) => {
    if (dom.encounterGuide.open) return;
    if (game.state === STATE.OVER && e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) (dom.nextLevel.hidden ? restartResult : advanceToNextLevel)();
      return;
    }
    if (game.state === STATE.PLAYING && game.boss?.phase === 'tvStun') {
      e.preventDefault();
      if (!e.repeat) consumeStunInput();
      return;
    }
    const code = e.code;
    const key = e.key.toLowerCase();
    const direction = DIRECTIONS[code] ?? (key === 's' ? 'defend' : undefined);
    const nativeButton = e.target instanceof HTMLButtonElement &&
      (code === 'Space' || code === 'Enter' || code === 'NumpadEnter');
    if (nativeButton && (game.state !== STATE.PLAYING || [dom.defenseBtn, dom.muteBtn, dom.bossAction].includes(e.target))) return;
    if (game.state === STATE.PLAYING && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF'].includes(code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    if (checkBossSequence(direction)) {
      e.preventDefault();
      return;
    }

    if (key === 'm') {
      toggleMute();
      return;
    }

    if (game.state === STATE.READY) {
      if (game.menuView === 'settings' || game.menuView === 'wardrobe') {
        if (code === 'Escape') setMode('home');
        return;
      }
      if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
        e.preventDefault();
        if (game.menuView === 'home') setMode('levels');
        else beginRun();
      } else if (code === 'Escape' && game.menuView !== 'home') {
        setMode('home');
      }
      return;
    }

    if (game.state === STATE.OVER) {
      if (code === 'KeyR') restartResult();
      else if (code === 'Enter' || code === 'NumpadEnter') (dom.nextLevel.hidden ? restartResult : advanceToNextLevel)();
      return;
    }

    if (game.state === STATE.PAUSED) {
      if (code === 'KeyP' || code === 'Escape' || code === 'Space') {
        resumeGame();
      }
      if (code === 'KeyR') beginRun();
      return;
    }

    if (game.state === STATE.TAKEOFF) return;

    if (game.state !== STATE.PLAYING) return;
    if (direction) flyDirection(direction, code === 'KeyW');
    else if (code === 'Space') tryJump(false);
    else if (code === 'KeyF' && game.boss?.kind !== 'insect') {
      sound.elbow();
      tryBossAction(true);
    }
    else if (code === 'KeyP' || code === 'Escape') pauseGame();
  });

  document.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sound.init();
      if (consumeStunInput()) return;
      pressDirection(btn.dataset.action);
    }, { passive: false });
  });

  const swipe = { active: false, x: 0, y: 0, id: null, t: 0 };
  canvas.addEventListener('pointerdown', (e) => {
    if (game.state !== STATE.PLAYING) return;
    if (consumeStunInput()) return;
    swipe.active = true;
    swipe.x = e.clientX;
    swipe.y = e.clientY;
    swipe.id = e.pointerId;
    swipe.t = performance.now();
  }, { passive: true });
  canvas.addEventListener('pointerup', (e) => {
    if (!swipe.active || e.pointerId !== swipe.id) return;
    swipe.active = false;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    const dt = performance.now() - swipe.t;
    if (dt > 700) return;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 26) {
      pressDirection(dx > 0 ? 'right' : 'left');
    } else if (dy < -28 && Math.abs(dy) > Math.abs(dx)) {
      pressDirection('jump');
    } else if (dy > 28 && Math.abs(dy) > Math.abs(dx)) {
      pressDirection('defend');
    }
  }, { passive: true });
  canvas.addEventListener('pointercancel', () => { swipe.active = false; }, { passive: true });

  dom.startBtn.addEventListener('click', () => {
    sound.init();
    beginRun();
  });
  dom.levelStartBtn.addEventListener('click', () => beginRun());
  dom.replayRoute.addEventListener('click', () => beginRun(true));
  dom.menuBack.addEventListener('click', () => {
    entered.length = 0;
    setMode('home');
  });
  dom.resumeBtn.addEventListener('click', () => { sound.init(); resumeGame(); });
  dom.menuFromPause.addEventListener('click', returnToMenu);
  dom.restartBtn.addEventListener('click', restartResult);
  dom.restartFromPause.addEventListener('click', () => { sound.init(); beginRun(); });
  dom.difficultyOptions.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-difficulty]');
    if (!btn) return;
    sound.init();
    setDifficulty(btn.dataset.difficulty);
  });
  dom.backToStart.addEventListener('click', returnToMenu);
  dom.nextLevel.addEventListener('click', advanceToNextLevel);
  dom.levelMode.addEventListener('click', () => setMode('levels'));
  dom.endlessMode.addEventListener('click', () => setMode('endless'));
  dom.wardrobeMode.addEventListener('click', () => setMode('wardrobe'));
  dom.settingsMode.addEventListener('click', () => setMode('settings'));
  dom.exitGame.addEventListener('click', exitGame);
  dom.levelGrid.addEventListener('click', event => {
    const button = event.target.closest('[data-level]');
    if (button && !button.disabled) {
      entered.length = 0;
      selectLevel(Number(button.dataset.level));
    }
  });
  dom.muteBtn.addEventListener('click', toggleMute);
  dom.defenseBtn.addEventListener('click', () => { if (!consumeStunInput()) pressDirection('defend'); });
  dom.bossAction.addEventListener('click', () => {
    if (consumeStunInput()) return;
    if (game.boss?.kind === 'missile') tryDefense();
    else if (game.boss?.kind === 'insect') {
      if (game.boss.phase === 'insectStun') tryJump();
      else tryDefense();
    }
    else tryBossAction();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    entered.length = 0;
    if (game.state === STATE.PLAYING) pauseGame();
  });
}
