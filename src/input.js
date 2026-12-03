import { STATE } from './config.js';

export function bindInput(game, canvas, dom, audio, controls) {
  const { sound, toggleMute } = audio;
  const { beginRun, resumeGame, pauseGame, consumeStunInput, changeLane, tryJump, tryDefense, tryBossAction, setDifficulty, setMode, selectLevel, returnToMenu, exitGame } = controls;
  window.addEventListener('keydown', (e) => {
    if (game.state === STATE.PLAYING && game.boss?.phase === 'tvStun') {
      e.preventDefault();
      if (!e.repeat) consumeStunInput();
      return;
    }
    const code = e.code;
    const key = e.key.toLowerCase();
    const nativeButton = e.target instanceof HTMLButtonElement &&
      (code === 'Space' || code === 'Enter' || code === 'NumpadEnter');
    if (nativeButton && (game.state !== STATE.PLAYING || [dom.defenseBtn, dom.muteBtn, dom.bossAction].includes(e.target))) return;
    if (game.state === STATE.PLAYING && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF'].includes(code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (key === 'm') {
      toggleMute();
      return;
    }

    if (game.state === STATE.READY) {
      if (game.menuView === 'settings') {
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
      if (code === 'Space' || code === 'KeyR' || code === 'Enter') {
        beginRun();
      }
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
    if (code === 'ArrowLeft' || code === 'KeyA') changeLane(-1);
    else if (code === 'ArrowRight' || code === 'KeyD') changeLane(1);
    else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') tryJump(code === 'KeyW');
    else if (code === 'ArrowDown' || code === 'KeyS' || key === 's') tryDefense();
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
      const action = btn.dataset.action;
      if (action === 'left') changeLane(-1);
      else if (action === 'right') changeLane(1);
      else if (action === 'jump') tryJump();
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
      changeLane(dx > 0 ? 1 : -1);
    } else if (dy < -28 && Math.abs(dy) > Math.abs(dx)) {
      tryJump();
    } else if (dy > 28 && Math.abs(dy) > Math.abs(dx)) {
      tryDefense();
    }
  }, { passive: true });
  canvas.addEventListener('pointercancel', () => { swipe.active = false; }, { passive: true });

  dom.startBtn.addEventListener('click', () => {
    sound.init();
    beginRun();
  });
  dom.levelStartBtn.addEventListener('click', () => beginRun());
  dom.replayRoute.addEventListener('click', () => beginRun(true));
  dom.menuBack.addEventListener('click', () => setMode('home'));
  dom.resumeBtn.addEventListener('click', () => { sound.init(); resumeGame(); });
  dom.menuFromPause.addEventListener('click', returnToMenu);
  dom.restartBtn.addEventListener('click', () => { sound.init(); beginRun(); });
  dom.restartFromPause.addEventListener('click', () => { sound.init(); beginRun(); });
  dom.difficultyOptions.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-difficulty]');
    if (!btn) return;
    sound.init();
    setDifficulty(btn.dataset.difficulty);
  });
  dom.backToStart.addEventListener('click', returnToMenu);
  dom.nextLevel.addEventListener('click', () => {
    selectLevel(game.level.number + 1);
    returnToMenu();
  });
  dom.levelMode.addEventListener('click', () => setMode('levels'));
  dom.endlessMode.addEventListener('click', () => setMode('endless'));
  dom.settingsMode.addEventListener('click', () => setMode('settings'));
  dom.exitGame.addEventListener('click', exitGame);
  dom.levelGrid.addEventListener('click', event => {
    const button = event.target.closest('[data-level]');
    if (button && !button.disabled) selectLevel(Number(button.dataset.level));
  });
  dom.muteBtn.addEventListener('click', toggleMute);
  dom.defenseBtn.addEventListener('click', () => { if (!consumeStunInput()) tryDefense(); });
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
    if (document.hidden && game.state === STATE.PLAYING) pauseGame();
  });
}
