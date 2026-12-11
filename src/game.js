import { televisionTap } from './television.js';
import { narrowInsectArena } from './insect-boss.js';
import { makeCrashPlume, advanceCrashPlume } from './crash-plume.js';
import {
  LANE_COUNT, LANE_WIDTH, LANE_CENTERS, ROW_GAP, BIRD_ATTACK_DISTANCE, JUMP_VELOCITY, GRAVITY, LOW_CLEAR_HEIGHT, HIGH_CLEAR_HEIGHT, RECOVERY_TIME,
  INVULN_TIME, MAX_HP, MAGNET_TIME, SHIELD_TIME, BOOST_TIME, LEVEL_SECONDS, FAST_CLEAR_SECONDS, LEVEL_COUNT,
  ROTOR_START_TIME, TAKEOFF_TIME, CRASH_DIVE_TIME, DIFFICULTIES, STATE
} from './config.js';
import { clamp, lerp, damp, rand, easeInOutCubic, TAU } from './math.js';
import { createTrack, birdAt, birdDirection } from './track.js';
import { activateField, resolveCharge } from './lightning.js';
import { createWeather, warningPulse } from './weather.js';
import { getLevel, flightSpeed, levelDistance, levelStars, loadLevelStars, saveLevelStars } from './levels.js';
import { coinPickupFraction } from './coins.js';
import { createLevelMap } from './level-map.js';
import { createSession } from './session.js';
import { getGameDom } from './dom.js';
import { createAudio } from './audio.js';
import { impactReason, playBattleHit, playBossDischarge } from './battle-sound.js';
import { createCamera } from './camera.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { createScene } from './scene.js';
import { createHomeScene, getShowcaseLayout } from './home-scene.js';
import { createWardrobe } from './wardrobe.js';
import { bindShowcaseDrag, createShowcaseOrbit } from './showcase-orbit.js';
import { bindInput } from './input.js';
import { createEncounterGuides } from './encounter-guides.js';
import { createStory, FLIGHT_STORIES, LASER_BOSS_STORY } from './story.js';
import {
  BOSSES, createBoss, advanceBoss, bossAction, bossParry, bossScoutElbow,
  bossCrushInsect, bossInsectParry, bossInsectStrike
} from './bosses.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const game = createSession();
const dom = getGameDom();
const levelMap = createLevelMap(dom);
const audio = createAudio(dom);
const { sound, updateMuteButton } = audio;
const { show: showGuide, cancel: cancelGuide } = createEncounterGuides(game, dom);
const camera = createCamera(game, canvas, ctx);
const { getPlayerScreen, laneCenter, project } = camera;
const {
  spawnLanePuff, spawnJumpWave, spawnLandingPuff, spawnDamageBurst, spawnRepairSparkles,
  spawnLightningSparks, spawnCoinSparkle, spawnItemBurst, spawnBoostBurst,
  spawnBoostSlam, spawnShieldBurst, spawnCloudShatter, spawnFeathers, spawnSmoke,
  updateParticles, updateScreenEffects, createExplosion, spawnTakeoffVapor
} = createEffects(game, camera);
const { updateBuffHud, updateHud, updateBossHud, showCoinGain, updateDifficultyUI, updateLightningHud } = createHud(game, dom);
const { buildBackground, drawDecorativeCloud, render: renderScene } = createScene(game, ctx, camera);
const renderHome = createHomeScene(game, ctx, drawDecorativeCloud);
const wardrobe = createWardrobe(game, dom, paintShowcase);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const { play: openStory, cancel: cancelStory } = createStory(dom.storyDialog, canvas, drawDecorativeCloud, reducedMotion);
const showcaseOrbit = createShowcaseOrbit();
const cancelShowcaseDrag = bindShowcaseDrag(dom.aircraftGrip, showcaseOrbit, () => !reducedMotion.matches);
let menuTime = 0;
let lastMenuRender = -Infinity;
let lastMenuAngle = NaN;
let frameId = 0;
let lastFrameState;
let slowMenuFrames = 0;
let slowFlightFrames = 0;

function paintShowcase(now = performance.now()) {
  lastMenuAngle = showcaseOrbit.angle;
  lastMenuRender = now;
  camera.syncResolution();
  const start = performance.now();
  renderHome(menuTime, lastMenuAngle);
  if (game.graphicsMode === 'standard') {
    slowMenuFrames = performance.now() - start > 26 ? slowMenuFrames + 1 : Math.max(0, slowMenuFrames - 1);
    if (slowMenuFrames >= 10) game.graphicsMode = 'smooth';
  }
}

function resize() {
  camera.resize();
  layoutShowcaseGrip();
  if (game.state !== STATE.READY) render();
  else if (game.skyClouds.length) paintShowcase();
}

function layoutShowcaseGrip() {
  const { x, y, scale, compact } = getShowcaseLayout(game.W, game.H, game.menuView === 'wardrobe');
  const left = Math.max(0, x - scale * 4.05);
  const top = Math.max(0, y - scale * 3.15);
  const right = Math.min(game.W, x + scale * 4.05);
  const bottom = Math.min(game.H, y + scale * (compact ? 2.63 : 2.37));
  Object.assign(dom.aircraftGrip.style, { left: left + 'px', top: top + 'px', width: (right - left) + 'px', height: (bottom - top) + 'px' });
}

function resetWorld(skipCourse = false) {
  game.levelCleared = false;
  buildBackground();
  game.distance = 0;
  game.prevDistance = 0;
  game.speed = game.diff.baseSpeed;
  game.boss = null;
  game.bossPractice = false;
  game.fastClear = null;
  game.track = skipCourse ? null : createTrack(game.diff, Math.random, game.level);
  game.rows = game.track ? game.track.advance(game.distance) : [];
  game.weather = createWeather(game.diff, Math.random, game.level ? LEVEL_SECONDS - 1.5 : Infinity);
  game.lastWarningBeat = -1;
  game.lightningHit = 0;
  game.field = null;
  game.hp = MAX_HP;
  game.invuln = 0.9;
  game.repairTimer = 0;
  game.smokeAccum = 0;
  game.runScore = 0;
  game.runSeconds = 0;
  game.coinsCollected = 0;
  game.coinFlights = [];
  game.coinGain = 0;
  game.coinGainUntil = 0;
  game.lastCoinSound = -Infinity;
  game.magnetTimer = 0;
  game.shieldTimer = 0;
  game.boostTimer = 0;
  game.boostView = 0;
  game.boostLanding = 0;
  game.itemFlash = 0;
  game.rotorAngle = 0;
  game.rotorSpeed = 0;
  game.intro = null;
  game.player.targetLane = 2;
  game.player.x = LANE_CENTERS[2];
  game.player.y = 0;
  game.player.vy = 0;
  game.player.bank = 0;
  game.player.grounded = true;
  game.player.hitKick = 0;
  game.camX = 0;
  game.viewOffsetX = game.state === STATE.READY ? game.startPan : 0;
  game.viewHorizon = game.horizonBase;
  game.particles = [];
  game.bolts = [];
  game.shockwaves = [];
  game.birdWarnings = [];
  game.crash = null;
  game.shake = 0;
  game.shakeX = 0;
  game.shakeY = 0;
  game.flash = 0;
  game.repairHealPulse = 0;
  dom.vignette.classList.remove('danger', 'heal');
  updateHud();
  updateLightningHud();
}

function consumeStunInput() {
  if (game.state !== STATE.PLAYING || game.boss?.phase !== 'tvStun') return false;
  if (televisionTap(game.boss)) sound.tone(425 + game.boss.tvTaps * 32, 0.055, 'square', 0.035, 135);
  return true;
}

function changeLane(dir) {
  if (game.state !== STATE.PLAYING) return;
  const inset = Number(narrowInsectArena(game.boss));
  const next = clamp(game.player.targetLane + dir, inset, LANE_COUNT - 1 - inset);
  if (next === game.player.targetLane) return;
  if (bossCrushInsect(game.boss, game.player, next)) {
    sound.elbow();
    sound.tone(1720, 0.07, 'sine', 0.053, -980);
    sound.tone(335, 0.085, 'triangle', 0.17, -240);
    sound.noise(0.064, 0.22, 2450, 'bandpass', 0.012);
    sound.noise(0.115, 0.09, 3900, 'highpass', 0.025);
    game.shake = Math.max(game.shake, 5);
    if (game.boss.phase === 'insectAnger') {
      sound.tone(216, 0.27, 'triangle', 0.083, 205, 0.10);
      sound.tone(587, 0.34, 'triangle', 0.075, -332, 0.24);
      sound.noise(0.36, 0.074, 990, 'bandpass', 0.19);
    }
    updateBossHud();
  } else if (game.boss && bossScoutElbow(game.boss, game.player, next)) {
    sound.elbow();
    game.shake = 4;
    updateHud();
  }
  game.player.targetLane = next;
  sound.lane();
  spawnLanePuff(dir);
}

function tryJump(insectStrike = true) {
  if (game.state !== STATE.PLAYING || game.boostTimer > 0) return;
  if (game.boss?.kind === 'insect') {
    if (insectStrike && bossInsectStrike(game.boss)) {
      sound.tone(285, 0.054, 'triangle', 0.085, -145);
      sound.noise(0.038, 0.063, 1850, 'bandpass');
      game.shake = Math.max(game.shake, 2.5);
      if (!game.boss.hp) {
        const { x, y } = project(game.boss.x, 1.1, game.boss.z);
        createExplosion(x, y);
        sound.hit();
      }
      updateBossHud();
    }
    if (narrowInsectArena(game.boss)) return;
  }
  if (game.player.grounded && game.player.y <= 0.025) {
    game.player.vy = JUMP_VELOCITY;
    game.player.grounded = false;
    game.player.hitKick = 0;
    sound.jump();
    spawnJumpWave();
  }
}

function tryDefense() {
  if (game.state !== STATE.PLAYING) return;
  if (game.boss) {
    if (game.boss.kind === 'insect') {
      if (bossInsectParry(game.boss, game.player)) {
        game.invuln = Math.max(game.invuln, 0.17);
        sound.tone(1910, 0.082, 'triangle', 0.17, -145);
        sound.tone(2935, 0.065, 'sine', 0.13, -90);
        sound.tone(1055, 0.10, 'sine', 0.084, -135);
        sound.noise(0.032, 0.13, 3150, 'bandpass');
        game.shake = Math.max(game.shake, 7);
        updateBossHud();
      }
      return;
    }
    const result = bossParry(game.boss, game.player);
    if (result === 'parry') {
      sound.elbow();
      sound.defense();
      if (game.boss.perfectParry) sound.tone(1080,0.25,'sine',0.11,650,0.04);
    }
    if (result) updateHud();
    return;
  }
  if (game.diff.lightning === false) return;
  const field = activateField(game.field, game.runSeconds);
  if (field === game.field) return;
  game.field = field;
  sound.defense();
  updateLightningHud();
}

function tryBossAction(fromKeyboard = false) {
  if (game.state !== STATE.PLAYING || !game.boss ||
      (dom.bossAction.hidden && game.boss.kind !== 'television')) return;
  const result = bossAction(game.boss, game.player);
  if (!result) return;
  if (result === 'launch') sound.defense();
  else if (!fromKeyboard) sound.elbow();
  updateHud();
}

function setDifficulty(key, persist = true) {
  if (!Object.hasOwn(DIFFICULTIES, key)) return;
  game.difficultyKey = key;
  game.diff = DIFFICULTIES[key];
  if (persist) {
    try { localStorage.setItem('skyRunnerDifficulty', key); } catch (_) {}
  }
  updateDifficultyUI();
}

function setMode(view, focus = true) {
  const previousView = game.menuView;
  cancelShowcaseDrag();
  game.menuView = view;
  if (view === 'levels' || view === 'endless') {
    game.mode = view;
    sound.init();
  }
  dom.startScreen.dataset.view = view;
  dom.homeMenu.hidden = view !== 'home';
  dom.aircraftGrip.hidden = view !== 'home' && view !== 'wardrobe';
  dom.menuTopbar.hidden = view === 'home';
  dom.levelMenu.hidden = view !== 'levels';
  dom.endlessMenu.hidden = view !== 'endless';
  dom.settingsMenu.hidden = view !== 'settings';
  dom.wardrobeMenu.hidden = view !== 'wardrobe';
  dom.startScreen.scrollTop = 0;
  if (view === 'levels') levelMap.open();
  if (view === 'wardrobe') wardrobe.open();
  if ((view === 'home' || view === 'settings' || view === 'wardrobe') && game.W > 1) {
    layoutShowcaseGrip();
    paintShowcase();
  }
  if (!focus) return;
  if (view === 'home') {
    const entry = { levels: dom.levelMode, endless: dom.endlessMode, settings: dom.settingsMode, wardrobe: dom.wardrobeMode };
    entry[previousView]?.focus({ preventScroll: true });
  } else if (view === 'levels') {
    dom.levelGrid.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  } else if (view === 'settings') {
    dom.settingsMenu.querySelector('summary')?.focus({ preventScroll: true });
  } else if (view === 'wardrobe') {
    dom.liveryCards.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  } else {
    dom.difficultyOptions.querySelector('.active')?.focus({ preventScroll: true });
  }
}

function exitGame() {
  cancelShowcaseDrag();
  cancelAnimationFrame(frameId);
  sound.pauseMusic(true);
  sound.stopCrashEffect();
  if (window.opener) window.close();
  if (!window.closed) window.location.replace('about:blank');
}

function renderLevelMenu() {
  const number = game.selectedLevel;
  levelMap.update(number, game.levelProgress);
  const briefing = {
    1: ['低云', '用 ← / → 变道，或按 ↑ / 空格飞越低云。'],
    2: ['高云'],
    3: ['海鸟'],
    4: ['雷雨航线'],
    18: ['高云警戒']
  };
  const [topic, tip] = briefing[number] ?? ['云海巡航'];
  const boss = BOSSES[number];
  dom.levelBriefTitle.textContent = '第 ' + number + ' 关  ' + (boss?.name ?? topic);
  dom.levelBriefTip.textContent = boss ? '直接进入战斗，击败 Boss 即可通关。' : tip ?? '';
  dom.levelBriefTip.hidden = !dom.levelBriefTip.textContent;
  dom.levelStartTitle.textContent = boss ? '挑战 Boss' : '起飞';
  dom.starGuide.hidden = Boolean(boss);
  const stars = game.levelProgress[number - 1];
  dom.levelBriefStars.textContent = stars ? '★'.repeat(stars) : '尚未通关';
  dom.levelBriefStars.setAttribute('aria-label', stars ? stars + ' 星' : '尚未通关');
  dom.levelMapProgress.textContent = '已通关 ' + game.levelProgress.filter(Boolean).length + ' / ' + LEVEL_COUNT;
}

function selectLevel(number) {
  if (!Number.isInteger(number) || number < 1 || number > LEVEL_COUNT) return;
  game.selectedLevel = number;
  renderLevelMenu();
}

function returnToMenu() {
  sound.pauseMusic(true);
  sound.stopCrashEffect();
  game.state = STATE.READY;
  game.level = null;
  game.diff = DIFFICULTIES[game.difficultyKey];
  dom.gameoverScreen.classList.add('hidden');
  dom.pauseScreen.classList.add('hidden');
  dom.startScreen.classList.remove('hidden');
  dom.hud.classList.add('hidden');
  document.body.classList.remove('is-playing');
  resetWorld();
  updateStartBest();
  renderLevelMenu();
  setMode(game.mode);
}

function startDeveloperMode() {
  if (game.state === STATE.READY && Object.hasOwn(BOSSES, game.selectedLevel)) {
    beginRun({ practice: true });
    return;
  }
  game.fastClearEnabled = true;
  if (game.state === STATE.READY) beginRun();
  else startFastClear();
}

function startFastClear() {
  const newFlight = game.state !== STATE.PLAYING;
  const finish = levelDistance(game.level, LEVEL_SECONDS);
  game.fastClear = { start: game.distance, finish, remaining: FAST_CLEAR_SECONDS };
  cancelStory();
  cancelGuide();
  game.intro = null;
  game.state = STATE.PLAYING;
  game.speed = (finish - game.distance) / FAST_CLEAR_SECONDS;
  game.rotorSpeed = 49;
  game.weather.charge = null;
  game.weather.flash = null;
  game.lightningHit = 0;
  game.bolts = [];
  game.birdWarnings = [];
  dom.restartFromPause.textContent = '重新起飞';
  document.body.classList.add('is-playing');
  if (newFlight) sound.playMusic(true);
  game.lastT = performance.now();
  updateLightningHud();
  updateHud();
}

function restartResult() {
  beginRun({ retry: true });
}

function advanceToNextLevel() {
  if (!game.levelCleared || game.level.number >= LEVEL_COUNT) return;
  selectLevel(game.level.number + 1);
  beginRun();
}

function beginRun({ retry = false, practice = false } = {}) {
  cancelShowcaseDrag();
  const retryPractice = retry && game.bossPractice && game.level?.number === game.selectedLevel;
  game.level = game.mode === 'levels' ? getLevel(game.selectedLevel) : null;
  game.diff = game.level ?? DIFFICULTIES[game.difficultyKey];
  sound.pauseMusic(true);
  sound.stopCrashEffect();
  dom.startScreen.classList.add('hidden');
  dom.gameoverScreen.classList.add('hidden');
  dom.pauseScreen.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  dom.vignette.classList.remove('danger', 'heal');
  document.body.classList.remove('is-playing');
  const bossLevel = Object.hasOwn(BOSSES, game.level?.number);
  resetWorld(bossLevel);
  if (bossLevel) {
    game.bossPractice = practice || retryPractice;
    enterBoss(retry || game.bossPractice);
    return;
  }
  if (game.level && game.fastClearEnabled) {
    startFastClear();
    return;
  }
  game.state = STATE.TAKEOFF;
  dom.restartFromPause.textContent = '重新起飞';
  game.intro = { time: 0, climb: 0 };
  game.speed = 0;
  const sequence = FLIGHT_STORIES[game.level?.number];
  const lessons = sequence?.lesson ? [sequence.lesson] : game.level ? [] : ['tall', 'bird', 'lightning'];
  prepareRun(sequence, lessons, () => {
    game.lastT = performance.now();
    sound.playMusic(true);
    sound.start();
  }, Boolean(sequence?.lesson));
}

function render() {
  renderScene(dom.storyDialog.open && dom.storyDialog.dataset.scene === 'boss');
}

function prepareRun(sequence, lessons, start, replayLessons = false) {
  let index = 0;
  function next() {
    while (index < lessons.length) {
      if (showGuide(lessons[index++], next, replayLessons)) return;
    }
    start();
  }
  if (!openStory(sequence, next)) next();
  if (dom.storyDialog.open || dom.encounterGuide.open) render();
}

function enterBoss(skipStory) {
  game.boss = createBoss(game.level.number);
  const { kind } = game.boss;
  const music = { birdKing: 'ram', television: 'missile', insect: 'carrier' };
  game.state = STATE.PLAYING;
  game.weather = createWeather({ ...game.diff, lightning: false });
  game.invuln = 0;
  game.speed = flightSpeed(game.level, LEVEL_SECONDS);
  game.rotorSpeed = 37;
  game.viewOffsetX = 0;
  dom.restartFromPause.textContent = '重试 Boss 战';
  document.body.classList.add('is-playing');
  updateLightningHud();
  updateHud();
  const sequence = !skipStory && kind === 'laser' ? LASER_BOSS_STORY : null;
  prepareRun(sequence, [kind], () => {
    game.lastT = performance.now();
    sound.playBossMusic(music[kind] ?? kind);
  });
}

function pauseGame() {
  if (game.state !== STATE.PLAYING || dom.storyDialog.open || dom.encounterGuide.open) return;
  game.state = STATE.PAUSED;
  sound.pauseMusic();
  dom.pauseScreen.classList.remove('hidden');
  document.body.classList.remove('is-playing');
}

function resumeGame() {
  if (game.state !== STATE.PAUSED) return;
  game.state = STATE.PLAYING;
  sound.playMusic();
  document.body.classList.add('is-playing');
  dom.pauseScreen.classList.add('hidden');
  game.lastT = performance.now();
  updateLightningHud();
}

function updateStartBest() {
  game.bestDistance = loadBest();
  dom.startBest.textContent = game.bestDistance.toLocaleString('en-US') + ' m';
  dom.bestText.textContent = game.bestDistance.toLocaleString('en-US');
}

function finishGameOver(cleared = false) {
  if (game.state === STATE.OVER) return;
  game.state = STATE.OVER;
  sound.pauseMusic(true);
  sound.stopCrashEffect();
  game.runScore = Math.floor(game.distance * 0.72);
  const level = game.level;
  const boss = game.boss;
  const earnedStars = game.levelCleared = Boolean(level && cleared && !game.bossPractice);
  const stars = earnedStars ? boss ? 1 : levelStars(game.coinsCollected, level.coins) : 0;
  if (earnedStars) {
    game.levelProgress[level.number - 1] = Math.max(game.levelProgress[level.number - 1], stars);
    saveLevelStars(game.levelProgress);
    renderLevelMenu();
  } else if (!level) {
    game.bestDistance = Math.max(game.bestDistance, game.runScore);
    saveBest(game.bestDistance);
  }
  dom.resultTitle.textContent = cleared ? (game.bossPractice ? '练习完成' : boss ? 'Boss 已击败' : '关卡通过') : '坠机';
  dom.resultStars.classList.toggle('hidden', !earnedStars);
  dom.resultStars.textContent = earnedStars ? '★'.repeat(stars) + (stars === 4 ? '  全金币' : '') : '';
  dom.crashReason.textContent = cleared ? boss?.name ?? '' : game.crash?.reason ?? '机体坠毁';
  dom.crashReason.hidden = !dom.crashReason.textContent;
  const hasNext = earnedStars && level.number < LEVEL_COUNT;
  dom.restartTitle.textContent = earnedStars ? '重玩本关' : boss ? (cleared ? '再战 Boss' : '重试 Boss 战') : '再次起飞';
  dom.restartBtn.className = hasNext ? 'ghost-btn' : 'primary-btn';
  dom.restartKey.hidden = hasNext;
  dom.nextLevel.hidden = !hasNext;
  dom.resultCoinsCard.hidden = dom.resultExtraCard.hidden = Boolean(boss);
  dom.resultExtraLabel.textContent = level ? '金币目标' : '最佳纪录';
  dom.finalDistance.innerHTML = game.runScore.toLocaleString('en-US') + '<em>m</em>';
  dom.finalCoins.textContent = level ? game.coinsCollected + ' / ' + level.coins : game.coinsCollected.toLocaleString('en-US');
  dom.finalTime.textContent = (boss?.time ?? game.runSeconds).toFixed(1) + ' s';
  dom.finalBest.textContent = level ? Math.floor(game.coinsCollected * 100 / level.coins) + '%' : game.bestDistance.toLocaleString('en-US') + ' m';
  dom.bestText.textContent = game.bestDistance.toLocaleString('en-US');
  dom.startBest.textContent = game.bestDistance.toLocaleString('en-US') + ' m';
  dom.gameoverScreen.classList.remove('hidden');
  dom.coinGain.hidden = true;
  document.body.classList.remove('is-playing');
  dom.vignette.classList.remove('danger');
  updateHud();
  if (cleared) sound.heal();
  else sound.gameover();
  (hasNext ? dom.nextLevel : dom.restartBtn).focus({ preventScroll: true });
}

function damageHalf(reason, sourceCell, hitSound) {
  if (game.state !== STATE.PLAYING || game.invuln > 0) return false;
  game.hp = Math.max(0, game.hp - 1);
  game.invuln = INVULN_TIME;
  game.shake = Math.max(game.shake, 10);
  game.flash = Math.max(game.flash, sourceCell === 'lightning' ? 0.3 : 0.22);
  game.flashColor = sourceCell === 'lightning' ? '139,112,255' : '255,115,102';
  game.player.hitKick = 1;
  spawnDamageBurst(sourceCell === 'lightning' ? '201,179,255' : '255,178,142');
  const cloud = sourceCell?.type === 'low' || sourceCell?.type === 'tall';
  if (hitSound) playBattleHit(sound, hitSound);
  if (game.hp <= 0) {
    startCrash(reason);
    return true;
  }
  if (!cloud && !hitSound) sound.hit();
  game.repairTimer = game.boss ? 0 : sourceCell === 'lightning' ? 6.2 : RECOVERY_TIME;
  game.smokeAccum = 0;
  dom.vignette.classList.add('danger');
  updateHud(true);
  return true;
}

function startCrash(reason) {
  if (game.state === STATE.CRASHING || game.state === STATE.OVER) return;
  game.state = STATE.CRASHING;
  game.coinFlights.length = 0;
  game.coinGainUntil = 0;
  game.hp = 0;
  game.repairTimer = 0;
  game.invuln = 999;
  const impact = camera.crashLanding();
  game.crash = {
    t: 0,
    reason: reason || '飞鱼号撞上了障碍。',
    startX: game.player.x,
    startY: game.player.y + 0.56,
    startZ: game.distance,
    impactX: impact.x,
    impactY: impact.y,
    impactZ: impact.z,
    horizonShift: game.viewHorizon - camera.landView().horizon,
    offsetX: game.viewOffsetX,
    exploded: false,
    smokeAccum: 0
  };
  dom.vignette.classList.remove('danger');
  document.body.classList.remove('is-playing');
  sound.crashFall();
  updateHud();
}

function updateRepair(dt) {
  if (game.state !== STATE.PLAYING) return;
  if (game.hp > 0 && game.hp < MAX_HP) {
    game.repairTimer -= dt;
    if (game.repairTimer <= 0) {
      game.hp = MAX_HP;
      game.repairTimer = 0;
      game.repairHealPulse = 1;
      dom.vignette.classList.remove('danger');
      dom.vignette.classList.add('heal');
      setTimeout(() => dom.vignette.classList.remove('heal'), 700);
      sound.heal();
      spawnRepairSparkles();
      updateHud(true);
    }
  }
}

function updateIntro(dt) {
  const intro = game.intro;
  const previousTime = intro.time;
  intro.time += dt;
  if (previousTime < ROTOR_START_TIME && intro.time >= ROTOR_START_TIME) {
    sound.takeoff();
    spawnTakeoffVapor();
  }
  const climb = clamp((intro.time - ROTOR_START_TIME) / TAKEOFF_TIME, 0, 1);
  intro.climb = easeInOutCubic(climb);
  game.speed = game.diff.baseSpeed * intro.climb;
  game.rotorSpeed = 37 * clamp(intro.time / (ROTOR_START_TIME + 0.28), 0, 1);
  updateParticles(dt);
  if (climb < 1) return;

  game.state = STATE.PLAYING;
  game.intro = null;
  game.prevDistance = game.distance;
  document.body.classList.add('is-playing');
  updateHud();
}

function updateBuffs(dt) {
  if (game.state !== STATE.PLAYING) return;

  if (game.magnetTimer > 0) game.magnetTimer = Math.max(0, game.magnetTimer - dt);
  if (game.shieldTimer > 0) game.shieldTimer = Math.max(0, game.shieldTimer - dt);

  if (game.boostTimer > 0) {
    game.boostTimer = Math.max(0, game.boostTimer - dt);
    if (game.boostTimer <= 0) endBoost();
  }

  if (game.boostLanding > 0) game.boostLanding = Math.max(0, game.boostLanding - dt);
  game.boostView = damp(game.boostView, game.boostTimer > 0 ? 1 : 0, game.boostTimer > 0 ? 5.5 : 3.4, dt);
}

function startBoost() {
  game.boostTimer = BOOST_TIME;
  game.boostLanding = 0;
  game.invuln = Math.max(game.invuln, 0.6);
  game.flash = Math.max(game.flash, 0.42);
  game.flashColor = '255,208,108';
  game.itemFlash = 0.75;
  game.itemFlashColor = '255,196,94';
  game.shake = Math.max(game.shake, 9);
  sound.boost();
  spawnBoostBurst();
  updateHud(true);
  updateBuffHud(true);
}

function endBoost() {
  if (game.boostLanding > 0) return;
  game.boostTimer = 0;
  game.boostLanding = 0.9;
  game.invuln = Math.max(game.invuln, 2.2);
  game.flash = Math.max(game.flash, 0.5);
  game.flashColor = '176,241,255';
  game.shake = Math.max(game.shake, 24);
  sound.boostLand();
  shatterNearbyObstacles();
  spawnBoostSlam();
  updateBuffHud(true);
}

function shatterNearbyObstacles() {
  let broken = 0;
  for (const row of game.rows) {
    const z = row.wz - game.distance;
    if (z < -3 || z > 34) continue;
    for (let l = 0; l < LANE_COUNT; l++) {
      const cell = row.cells[l];
      if (!cell) continue;
      row.cells[l] = null;
      broken++;
      if (broken <= 16) {
        const p = project(laneCenter(l), 1.4, z);
        spawnCloudShatter(p);
      }
    }
  }
}

function absorbWithShield(target) {
  if (game.shieldTimer <= 0) return false;
  game.shieldTimer = 0;
  game.invuln = Math.max(game.invuln, 1.25);
  game.shake = Math.max(game.shake, 13);
  game.flash = Math.max(game.flash, 0.36);
  game.flashColor = '91,230,255';
  game.itemFlash = 0.55;
  game.itemFlashColor = '104,235,255';
  spawnShieldBurst();
  if (target) {
    target.shattered = true;
  }
  sound.shieldBreak();
  updateBuffHud(true);
  return true;
}

function collectCoin(coin, point) {
  coin.collected = true;
  game.coinsCollected += coin.value;
  spawnCoinSparkle(point);
  showCoinGain(coin.value);
  if (game.worldTime - game.lastCoinSound > 0.04) {
    game.lastCoinSound = game.worldTime;
    sound.coin();
  }
}

function collectItem(item, row) {
  item.collected = true;
  const p = project(laneCenter(item.lane), item.y + 0.3, row.wz - game.distance + item.relZ);
  spawnItemBurst(p, item.kind);
  sound.pickup();
  game.itemFlash = 0.7;
  game.itemFlashColor = item.kind === 'shield' ? '100,236,255' : item.kind === 'boost' ? '255,199,93' : '255,118,157';

  if (item.kind === 'magnet') {
    game.magnetTimer = MAGNET_TIME;
  } else if (item.kind === 'shield') {
    game.shieldTimer = SHIELD_TIME;
  } else if (item.kind === 'boost') {
    startBoost();
  }
  updateHud(true);
  updateBuffHud(true);
}

function attractCoin(coin, z) {
  const bob = Math.sin(game.worldTime * 4.8 + coin.seed) * 0.07;
  const point = project(laneCenter(coin.lane), coin.y + bob, z);
  coin.attracted = true;
  game.coinFlights.push({
    coin,
    fromX: point.x / game.W, fromY: point.y / game.H, scale: point.s / game.H,
    elapsed: 0, duration: 0.32 + Math.max(0, z) * 0.007
  });
}

function updateCoinFlights(dt) {
  if (game.coinFlights.length === 0) return;
  for (const flight of game.coinFlights) {
    flight.elapsed += dt;
    if (flight.elapsed >= flight.duration) collectCoin(flight.coin, getPlayerScreen());
  }
  game.coinFlights = game.coinFlights.filter(flight => !flight.coin.collected);
}

function checkPickups(previousX, previousY) {
  const step = game.distance - game.prevDistance;
  for (const row of game.rows) {
    const zBase = row.wz - game.distance;
    if (zBase > 30 || zBase + step < -ROW_GAP) continue;

    for (const coin of row.coins) {
      if (coin.collected || coin.attracted) continue;
      const z = zBase + coin.relZ;
      if (z > 24 || z + step < -1.25) continue;
      const laneX = laneCenter(coin.lane);
      const hit = coinPickupFraction(z + step, z, previousX, previousY, game.player, laneX, coin.minAltitude);
      if (hit !== null) {
        collectCoin(coin, project(laneX, coin.y, z + (1 - hit) * step));
      } else if (game.magnetTimer > 0 && z >= -1.25 && Math.abs(coin.lane - game.player.targetLane) <= 2) {
        attractCoin(coin, z);
      }
    }

    for (const item of row.items) {
      if (item.collected) continue;
      const z = zBase + item.relZ;
      if (z <= 1.2 && z + step >= -1.2 && item.lane === game.player.targetLane) {
        collectItem(item, row);
      }
    }
  }
}

function updatePlayer(dt) {
  const targetX = laneCenter(game.player.targetLane);
  const oldX = game.player.x;
  game.player.x = damp(game.player.x, targetX, Math.max(16.5, game.speed * 0.39), dt);
  if (Math.abs(game.player.x - targetX) < 0.004) game.player.x = targetX;
  const vx = dt > 0 ? (game.player.x - oldX) / dt : 0;
  game.player.bank = damp(game.player.bank, clamp(vx * 0.026, -0.32, 0.32), 11, dt);
  game.player.hitKick = damp(game.player.hitKick, 0, 5, dt);

  if (!game.player.grounded || game.player.y > 0) {
    game.player.y += (game.player.vy - GRAVITY * dt / 2) * dt;
    game.player.vy -= GRAVITY * dt;
    if (game.player.y <= 0) {
      if (game.player.vy < -4.0) spawnLandingPuff();
      game.player.y = 0;
      game.player.vy = 0;
      game.player.grounded = true;
    }
  } else {
    game.player.y = 0;
    game.player.vy = 0;
  }

  game.camX = damp(game.camX, game.player.x * 0.58, 5.4, dt);
}

function checkRowCollisions(previousX, previousY) {
  if (game.state !== STATE.PLAYING || game.boostTimer > 0 || game.distance <= game.prevDistance) return;
  const distanceStep = game.distance - game.prevDistance;
  const deltaX = game.player.x - previousX;
  for (const row of game.rows) {
    const tileStart = (row.wz - ROW_GAP / 2 - game.prevDistance) / distanceStep;
    const tileEnd = (row.wz + ROW_GAP / 2 - game.prevDistance) / distanceStep;
    if (tileStart > 1 || tileEnd <= 0) continue;
    const crossing = (row.wz - game.prevDistance) / distanceStep;
    for (const cell of row.cells) {
      if (!cell || cell.shattered) continue;
      const isBird = cell.type === 'bird';
      const high = cell.type === 'tall';
      const centerX = isBird ? birdAt(cell, 0).x : laneCenter(cell.lane);
      if (high) {
        let start = Math.max(tileStart, 0);
        let end = Math.min(tileEnd, 1);
        if (deltaX === 0) {
          if (Math.abs(centerX - previousX) >= 1.06) continue;
        } else {
          const a = (centerX - 1.06 - previousX) / deltaX;
          const b = (centerX + 1.06 - previousX) / deltaX;
          start = Math.max(start, Math.min(a, b));
          end = Math.min(end, Math.max(a, b));
        }
        if (start >= end || Math.min(
          lerp(previousY, game.player.y, start), lerp(previousY, game.player.y, end)
        ) >= HIGH_CLEAR_HEIGHT) continue;
      } else {
        if (crossing <= 0 || crossing > 1) continue;
        const x = lerp(previousX, game.player.x, crossing);
        const y = lerp(previousY, game.player.y, crossing);
        if (Math.abs(centerX - x) >= 1.06 || y >= LOW_CLEAR_HEIGHT) continue;
      }

      const reason = isBird ? '与海鸟相撞' : high ? '撞上高云' : '擦过低云';
      if (game.invuln > 0 || absorbWithShield(cell)) continue;
      if (damageHalf(reason, cell) && isBird) {
        cell.shattered = true;
        spawnFeathers(birdAt(cell, 0));
      }
      if (game.state !== STATE.PLAYING) return;
    }
  }
}

function updateBirds(previousX) {
  game.birdWarnings = [];
  for (const row of game.rows) {
    const z = row.wz - game.distance;
    if (z < 0 || z > BIRD_ATTACK_DISTANCE) continue;
    const cell = row.cells.find(candidate => candidate?.type === 'bird' && !candidate.shattered);
    if (!cell) continue;
    if (!cell.flightDirection) {
      const step = game.distance - game.prevDistance;
      const fraction = step > 0 ? clamp((row.wz - BIRD_ATTACK_DISTANCE - game.prevDistance) / step, 0, 1) : 1;
      cell.flightDirection = birdDirection(cell.lane, lerp(previousX, game.player.x, fraction));
    }
    if (game.boss?.kind === 'birdKing' || game.birdWarnings.length === 0) game.birdWarnings.push({ row, cell });
  }
}

function updateLightning(dt) {
  const now = game.runSeconds;
  const weather = game.weather;
  weather.update(now, dt);
  const charge = weather.charge;
  if (!charge) {
    game.lastWarningBeat = -1;
    return;
  }
  const cue = warningPulse(charge, now);
  if (cue && cue.beat !== game.lastWarningBeat) {
    game.lastWarningBeat = cue.beat;
    sound.lightningWarning(cue.progress);
  }
  const result = resolveCharge(charge, now, game.field, game.boostTimer > 0);
  if (result) game.lastWarningBeat = -1;
  if (result === 'strike') {
    triggerLightning();
    if (!absorbWithShield(null)) damageHalf('被闪电击中', 'lightning');
  }
}

function triggerLightning() {
  const dst = getPlayerScreen();
  const fromX = clamp(dst.x + (Math.random() < 0.5 ? -1 : 1) * rand(0.16, 0.34) * game.W,
    game.W * 0.08, game.W * 0.92);
  game.bolts.push({
    life: 0.63,
    maxLife: 0.63,
    fromX,
    fromY: game.viewHorizon - game.H * 0.1,
    toX: dst.x,
    toY: dst.y,
    seed: Math.random() * 1000,
    color: '218,198,255'
  });
  game.lightningHit = 0.66;
  game.flash = Math.max(game.flash, 0.68);
  game.flashColor = '181,143,255';
  game.shake = Math.max(game.shake, 24);
  sound.thunder();
  spawnLightningSparks(dst.x, dst.y);
  spawnLightningSparks(dst.x, dst.y);
}

function updateBossFight(dt) {
  game.prevDistance = game.distance;
  game.distance += game.speed * dt;
  game.invuln = Math.max(0, game.invuln - dt);
  const { x: previousX, y: previousY } = game.player;
  updatePlayer(dt);
  const boss = game.boss;
  const event = advanceBoss(boss, dt, game.player, game.speed, previousX);
  if (narrowInsectArena(boss)) {
    game.player.targetLane = clamp(game.player.targetLane, 1, 3);
    if (boss.insect.arena === 1) game.player.x = clamp(game.player.x, LANE_CENTERS[1], LANE_CENTERS[3]);
  }
  if (boss.kind === 'birdKing') {
    if (boss.kingRows.length) {
      for (const { depth, ...row } of boss.kingRows) game.rows.push({ ...row, wz: game.distance + depth });
      boss.kingRows.length = 0;
    }
    game.rows = game.rows.filter(row => row.wz > game.distance - 8);
    updateBirds(previousX);
    checkRowCollisions(previousX, previousY);
    const wind = boss.kingAttack?.kind === 'tornado';
    game.weather.blend = damp(game.weather.blend, wind ? 0.67 : 0, 2, dt);
  }
  if (event === 'scoutCollision') {
    playBattleHit(sound, event);
    startCrash(impactReason(event));
  } else if (impactReason(event)) {
    damageHalf(impactReason(event), null, event);
  }
  switch (event) {
    case 'insectBugHit':
      damageHalf('撞上黑虫');
      break;
    case 'insectSlash':
    case 'insectSlashHit':
      sound.noise(0.14, 0.13, 1580, 'bandpass');
      sound.tone(208, 0.19, 'triangle', 0.074, -142);
      if (event === 'insectSlashHit') damageHalf('被虫皇的镰刀击中');
      break;
    case 'insectRamCue':
      sound.tone(278, 0.21, 'triangle', 0.07, 115);
      break;
    case 'insectRam':
      sound.noise(0.13, 0.09, 1050, 'bandpass');
      break;
    case 'insectRamHit':
      damageHalf('未能弹反虫皇的冲撞');
      break;
    case 'tvStun':
      game.player.targetLane = Math.round(game.player.x / LANE_WIDTH) + 2;
      sound.noise(0.36, 0.11, 2250, 'bandpass');
      break;
    case 'tvStatic':
      sound.noise(0.37, 0.1, 2700, 'highpass');
      break;
    case 'tvThrow':
      sound.tone(240, 0.19, 'triangle', 0.1, -108);
      break;
    case 'kingCue':
      if (boss.kingAttack.kind === 'flock') {
        sound.tone(615, 0.66, 'triangle', 0.13, -390);
        sound.tone(1040, 0.48, 'sine', 0.055, -280, 0.08);
      } else {
        sound.noise(0.6, 0.1, 950, 'bandpass');
      }
      break;
    case 'kingTornadoBeat':
    case 'kingCloudBeat':
    case 'kingRelease':
      if (boss.kingAttack.kind !== 'flock') sound.noise(0.83, 0.14, 670, 'lowpass');
      break;
    case 'specialWarning':
      sound.tone(295 + boss.special.beat * 83,0.17,'triangle',0.09,185);
      break;
    case 'specialFire':
      playBossDischarge(sound, boss.kind);
      break;
    case 'parryWindow':
      sound.tone(820,0.09,'sine',0.10,225);
      break;
    case 'warning':
      sound.tone(boss.kind === 'laser' && boss.salvo % 2 ? 545 : 325, 0.17, 'triangle', 0.11, 170);
      break;
    case 'fire':
    case 'laserCollision':
      playBossDischarge(sound, boss.kind);
      break;
    case 'dodgeFire':
      sound.noise(0.18, 0.075, 530, 'bandpass');
      break;
    case 'lock':
      sound.tone(690, 0.135, 'square', 0.05, 135);
      break;
    case 'carrierWarning':
      sound.tone(360, 0.12, 'sine', 0.12, 240);
      sound.tone(520, 0.16, 'sine', 0.11, 220, 0.16);
      break;
    case 'carrierFire':
      playBossDischarge(sound, boss.kind);
      break;
    case 'scoutWave':
      sound.tone(680, 0.135, 'triangle', 0.053, -340);
      break;
    case 'weak':
      sound.tone(270, 0.36, 'triangle', 0.07, -150);
      break;
    case 'breakaway':
      sound.noise(0.37, 0.11, 880, 'bandpass');
      break;
    case 'bossHit':
      game.shake = boss.hp ? 7 : 14;
      sound.hit();
      if (boss.kind === 'television' && boss.tvBursts.length) {
        sound.noise(0.16, 0.12, 2850, 'highpass');
        sound.tone(580, 0.13, 'triangle', 0.06, -360);
      }
      if (!boss.hp) {
        const point = project(boss.x, 1.1, boss.z);
        createExplosion(point.x, point.y);
      }
      break;
    case 'victory': finishGameOver(true); break;
  }
  updateParticles(dt);
  if (event || game.worldTime - game.lastHudSync > 0.045) {
    updateHud();
    game.lastHudSync = game.worldTime;
  } else {
    updateBossHud();
  }
}

function updateFastClear(dt, elapsed) {
  const sprint = game.fastClear;
  const step = Math.min(sprint.remaining, elapsed);
  sprint.remaining -= step;
  game.runSeconds += step;
  game.prevDistance = game.distance;
  game.distance = lerp(sprint.start, sprint.finish, 1 - sprint.remaining / FAST_CLEAR_SECONDS);
  updatePlayer(dt);
  game.rows = game.track.advance(game.distance);
  updateParticles(dt);
  if (sprint.remaining === 0) finishGameOver(true);
  else updateHud();
}

function update(dt, elapsed = dt) {
  if (dom.storyDialog.open || dom.encounterGuide.open) return;
  game.worldTime += dt;
  sound.rotorSpeed(game.rotorSpeed);
  game.rotorAngle = (game.rotorAngle + game.rotorSpeed * dt) % TAU;
  updateScreenEffects(dt);
  game.lightningHit = Math.max(0, game.lightningHit - dt);

  if (game.state === STATE.READY) {
    updateParticles(dt);
    return;
  }

  if (game.state === STATE.TAKEOFF) {
    updateIntro(dt);
    return;
  }

  if (game.state === STATE.PAUSED) {
    return;
  }

  if (game.state === STATE.OVER) {
    updateParticles(dt);
    return;
  }

  if (game.state === STATE.CRASHING) {
    updateCrash(dt);
    updateParticles(dt);
    spawnSmoke(dt);
    return;
  }

  if (game.state !== STATE.PLAYING) return;
  if (game.boss) {
    updateBossFight(dt);
    return;
  }
  if (game.fastClear) {
    updateFastClear(dt, elapsed);
    return;
  }

  if (game.level) dt = Math.min(dt, Math.max(0, LEVEL_SECONDS - game.runSeconds));
  const previousSeconds = game.runSeconds;
  game.runSeconds += dt;
  game.rotorSpeed = game.boostTimer > 0 ? 49 : 37;
  game.prevDistance = game.distance;
  const boostSpeedMult = game.boostTimer > 0 ? 1.58 : 1;
  const naturalSpeed = flightSpeed(game.diff, game.runSeconds);
  const naturalDistance = levelDistance(game.diff, game.runSeconds);
  if (game.level) {
    game.speed = naturalSpeed;
    game.distance = naturalDistance;
  } else {
    game.speed = game.boostTimer > 0 || game.boostView > 0.01
      ? damp(game.speed, naturalSpeed * boostSpeedMult, game.boostTimer > 0 ? 2.8 : 2.2, dt)
      : naturalSpeed;
    // Use the same base distance as the track validator, plus any boost movement.
    game.distance += naturalDistance - levelDistance(game.diff, previousSeconds) + (game.speed - naturalSpeed) * dt;
  }
  game.runScore = Math.floor(game.distance * 0.72);

  const { x: previousX, y: previousY } = game.player;
  updatePlayer(dt);
  game.rows = game.track.advance(game.distance);
  updateCoinFlights(dt);
  checkPickups(previousX, previousY);
  game.invuln = Math.max(0, game.invuln - dt);
  updateRepair(dt);
  updateBuffs(dt);
  if (game.state !== STATE.PLAYING) {
    updateParticles(dt);
    spawnSmoke(dt);
    return;
  }

  updateLightning(dt);
  updateBirds(previousX);
  checkRowCollisions(previousX, previousY);
  if (game.state !== STATE.PLAYING) {
    updateParticles(dt);
    spawnSmoke(dt);
    return;
  }

  spawnSmoke(dt);
  updateParticles(dt);
  updateLightningHud();

  if (game.level && game.runSeconds >= LEVEL_SECONDS) {
    finishGameOver(true);
    return;
  }

  if (game.worldTime - game.lastHudSync > 0.055) {
    updateHud();
    game.lastHudSync = game.worldTime;
  }
}

function updateCrash(dt) {
  if (!game.crash) return;
  game.crash.t += dt;
  game.rotorSpeed = damp(game.rotorSpeed, 0, 2.4, dt);
  game.speed = 0;

  if (!game.crash.exploded && game.crash.t >= CRASH_DIVE_TIME) {
    game.crash.exploded = true;
    const scale = clamp(Math.min(game.W / 650, game.H / 690), 0.55, 1.6);
    game.crash.plume = makeCrashPlume(scale, game.player.bank * 36);
    game.flash = 0.42;
    game.flashColor = '255,164,94';
    game.shake = 29;
    sound.crashImpact();
  }

  if (game.crash.plume) advanceCrashPlume(game.crash.plume, dt);
  if (game.crash.t > CRASH_DIVE_TIME + 1.9) {
    finishGameOver();
  }
}


function loadBest() {
  try {
    return Math.max(0, parseInt(localStorage.getItem('skyRunnerBest') || '0', 10) || 0);
  } catch (_) {
    return 0;
  }
}

function saveBest(value) {
  try { localStorage.setItem('skyRunnerBest', String(value)); } catch (_) {}
}

function frame(now) {
  const interval = now - game.lastT;
  const elapsed = Math.max(0, interval / 1000);
  const dt = Math.min(elapsed, 0.05);
  game.lastT = now;
  if (game.state === STATE.READY) {
    const showingAircraft = ['home', 'settings', 'wardrobe'].includes(game.menuView);
    if (showingAircraft) {
      const animate = !reducedMotion.matches;
      if (animate) menuTime += dt;
      showcaseOrbit.advance(dt, animate);
      const menuInterval = showcaseOrbit.held ? 15 : 32;
      if ((animate || showcaseOrbit.angle !== lastMenuAngle) && now - lastMenuRender >= menuInterval) paintShowcase(now);
    }
  } else {
    const active = !dom.storyDialog.open && !dom.encounterGuide.open && game.state !== STATE.PAUSED &&
      (game.state !== STATE.OVER || game.particles.length > 0);
    if (active) update(dt, elapsed);
    if (game.state === STATE.PLAYING && game.graphicsMode === 'standard') {
      slowFlightFrames = interval > 27 ? slowFlightFrames + 1 : Math.max(0, slowFlightFrames - 1);
      if (slowFlightFrames >= 16) game.graphicsMode = 'smooth';
    } else {
      slowFlightFrames = 0;
    }
    if (active || game.state !== lastFrameState) render();
  }
  lastFrameState = game.state;
  frameId = requestAnimationFrame(frame);
}

function init() {
  try {
    sound.muted = localStorage.getItem('skyRunnerMuted') === '1';
    const savedDifficulty = localStorage.getItem('skyRunnerDifficulty');
    if (Object.hasOwn(DIFFICULTIES, savedDifficulty)) game.difficultyKey = savedDifficulty;
  } catch (_) {
    sound.muted = false;
  }
  game.diff = DIFFICULTIES[game.difficultyKey];
  wardrobe.load();
  game.levelProgress = loadLevelStars();
  const firstIncomplete = game.levelProgress.indexOf(0);
  game.selectedLevel = firstIncomplete < 0 ? LEVEL_COUNT : firstIncomplete + 1;
  renderLevelMenu();
  setMode('home', false);
  updateDifficultyUI();
  updateMuteButton();
  updateStartBest();
  resize();
  window.addEventListener('resize', resize);
  bindInput(game, canvas, dom, audio, {
    beginRun, restartResult, advanceToNextLevel, startDeveloperMode, resumeGame, pauseGame, consumeStunInput, changeLane, tryJump, tryDefense, tryBossAction,
    setDifficulty, setMode, selectLevel, returnToMenu, exitGame
  });
  game.state = STATE.READY;
  resetWorld();
  dom.hud.classList.add('hidden');
  dom.gameoverScreen.classList.add('hidden');
  dom.pauseScreen.classList.add('hidden');
  dom.startScreen.classList.remove('hidden');
  document.body.classList.remove('is-playing');
  paintShowcase();
  game.lastT = performance.now();
  frameId = requestAnimationFrame(frame);
}

init();
