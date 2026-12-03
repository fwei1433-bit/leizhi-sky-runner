import { MAX_HP, DIFFICULTIES, STATE, LEVEL_SECONDS } from './config.js';
import { FIELD_TIME, chargeCountdown, fieldStatus } from './lightning.js';
import { bossPrompt } from './bosses.js';

const COIN_GAIN_DURATION = 0.74;
const COIN_GAIN_GROUP_WINDOW = 0.14;

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

export function createHud(game, dom) {
  function updateBuffHud(force = false) {
    const magnetOn = game.magnetTimer > 0;
    const shieldOn = game.shieldTimer > 0;
    const boostOn = game.boostTimer > 0;
    dom.buffMagnet.classList.toggle('hidden', !magnetOn);
    dom.buffShield.classList.toggle('hidden', !shieldOn);
    dom.buffBoost.classList.toggle('hidden', !boostOn);
    if (magnetOn) setText(dom.magnetTime, Math.ceil(game.magnetTimer) + 's');
    if (shieldOn) setText(dom.shieldTime, Math.ceil(game.shieldTimer) + 's');
    if (boostOn) setText(dom.boostTime, Math.ceil(game.boostTimer) + 's');
  }

  function updateHud(force = false) {
    const boss = game.boss;
    setText(dom.distanceLabel, boss ? '交战时间' : game.level ? '剩余时间' : '航程');
    setText(dom.distanceUnit, game.level ? 's' : 'm');
    setText(dom.distanceText, boss ? boss.time.toFixed(1) : game.level
      ? Math.max(0, LEVEL_SECONDS - game.runSeconds).toFixed(1)
      : game.runScore.toLocaleString('en-US'));
    setText(dom.coinText, game.coinsCollected.toLocaleString('en-US'));
    dom.coinGain.hidden = game.worldTime >= game.coinGainUntil;
    setText(dom.coinGoal, game.level ? '/ ' + game.level.coins : '枚');
    dom.bestLine.classList.toggle('hidden', Boolean(game.level));
    setText(dom.bestText, Math.max(game.bestDistance, game.runScore).toLocaleString('en-US'));
    setText(dom.difficultyBadge, game.diff.name);

    const pct = Math.round(game.hp / MAX_HP * 100);
    setText(dom.healthText, pct + '%');
    dom.hpSeg0.classList.toggle('on', game.hp >= 1);
    dom.hpSeg1.classList.toggle('on', game.hp >= 2);
    dom.hpSeg0.classList.toggle('damaged', game.hp === 1);
    dom.hpSeg1.classList.toggle('damaged', game.hp === 0);
    const status = game.hp >= 2 ? '所有系统正常' : game.hp === 0 ? '机体失效' :
      game.repairTimer > 0 ? '机尾冒烟 · 正在自动维修' : '机体受损';
    setText(dom.healthStatus, status);
    dom.healthStatus.classList.toggle('warn', status === '机体受损' || status === '机体失效');
    if (game.hp > 0 && game.hp < MAX_HP && game.repairTimer > 0 && game.state === STATE.PLAYING) {
      dom.repairPill.classList.remove('hidden');
      setText(dom.repairText, '自动维修 ' + game.repairTimer.toFixed(1) + 's');
    } else {
      dom.repairPill.classList.add('hidden');
    }
    if (game.state === STATE.PLAYING) {
      dom.vignette.classList.toggle('danger', game.hp === 1);
    } else {
      dom.vignette.classList.remove('danger');
    }

    updateBuffHud(force);
    updateBossHud();
  }

  function updateBossHud() {
    const boss = game.boss;
    const fighting = Boolean(boss && game.state === STATE.PLAYING);
    dom.bossHud.hidden = !fighting;
    if (!fighting) {
      dom.bossAction.hidden = true;
      return;
    }
    const prompt = bossPrompt(boss, game.player);
    const insect = boss.kind === 'insect';
    const showHp = !insect || boss.phase === 'insectStun';
    if (dom.bossHud.style.getPropertyValue('--boss-color') !== boss.color) dom.bossHud.style.setProperty('--boss-color', boss.color);
    dom.bossHud.classList.toggle('insect-hud', insect);
    setText(dom.bossName, boss.name);
    dom.bossHp.hidden = dom.bossMeter.hidden = !showHp;
    if (showHp) {
      setText(dom.bossHp, boss.hp + ' / ' + boss.maxHp);
      const cells = insect ? 1 : boss.maxHp;
      if (dom.bossMeter.childElementCount !== cells) {
        dom.bossMeter.replaceChildren(...Array.from({ length: cells }, () => document.createElement('span')));
      }
      if (insect) dom.bossMeter.style.setProperty('--health', boss.hp / boss.maxHp);
      for (let index = 0; index < cells; index++) {
        dom.bossMeter.children[index].classList.toggle('filled', index < boss.hp);
      }
    }
    if (dom.bossPrompt.textContent !== prompt.text) dom.bossPrompt.textContent = prompt.text;
    dom.bossCharge.hidden = prompt.charge === undefined;
    if (!dom.bossCharge.hidden) {
      dom.bossChargeMeter.value = prompt.charge;
      dom.bossChargeMeter.setAttribute('aria-label', insect ? '眩晕剩余时间' : 'Boss 充能');
    }
    dom.bossParts.hidden = boss.kind !== 'carrier';
    if (!dom.bossParts.hidden) {
      const count = Math.min(3, boss.parts);
      dom.bossParts.dataset.count = count;
      dom.bossParts.setAttribute('aria-label', '零件 ' + count + ' / 3');
    }
    dom.bossAction.hidden = !prompt.action;
    if (prompt.action) {
      dom.bossAction.classList.toggle('insect-action', insect);
      dom.bossAction.dataset.ready = String(prompt.ready ?? true);
      setText(dom.bossActionLabel, prompt.action);
      setText(dom.bossActionKey, prompt.key);
      dom.bossAction.setAttribute('aria-keyshortcuts', prompt.key);
    }
  }

  function showCoinGain(amount) {
    const nextExpiry = game.worldTime + COIN_GAIN_DURATION;
    const closePickup = nextExpiry - game.coinGainUntil <= COIN_GAIN_GROUP_WINDOW;
    game.coinGain = closePickup ? game.coinGain + amount : amount;
    game.coinGainUntil = nextExpiry;
    dom.coinText.textContent = game.coinsCollected.toLocaleString('en-US');
    dom.coinGain.hidden = false;
    dom.coinGain.textContent = '拾取金币 +' + game.coinGain;
  }

  function updateDifficultyUI() {
    if (!dom.difficultyOptions) return;
    dom.difficultyOptions.querySelectorAll('[data-difficulty]').forEach(btn => {
      const active = btn.dataset.difficulty === game.difficultyKey;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const cfg = DIFFICULTIES[game.difficultyKey];
    if (dom.difficultyHint) {
      dom.difficultyHint.textContent = cfg.name + ' · ' + cfg.tag;
    }
    if (dom.difficultySummary) dom.difficultySummary.textContent = cfg.summary;
    if (dom.difficultyBadge) dom.difficultyBadge.textContent = cfg.name;
  }

  function updateLightningHud() {
    const now = game.runSeconds;
    const enabled = !game.boss && game.diff.lightning !== false;
    dom.defenseBtn.hidden = !enabled;
    const { phase, progress, remaining } = fieldStatus(game.field, now);
    if (dom.defenseBtn.dataset.phase !== phase) {
      dom.defenseBtn.dataset.phase = phase;
      dom.defenseBtn.setAttribute('aria-disabled', String(phase !== 'ready'));
    }
    const width = (100 * progress).toFixed(2) + '%';
    if (dom.defenseBtn.style.getPropertyValue('--field-progress') !== width) dom.defenseBtn.style.setProperty('--field-progress', width);
    setText(dom.defenseStatus, phase === 'ready' ? '已就绪' :
      (phase === 'active' ? '防御中 ' : '冷却 ') + remaining.toFixed(1) + 's');

    const warning = enabled ? chargeCountdown(game.weather.charge, now) : null;
    const urgent = Boolean(warning && warning.remaining <= FIELD_TIME - 0.12);
    dom.lightningCue.classList.toggle('hidden', !warning);
    dom.lightningCue.classList.toggle('urgent', urgent);
    dom.defenseBtn.classList.toggle('lightning-urgent', urgent);
    if (!warning) return;

    dom.lightningCue.style.setProperty('--cue-progress', (warning.progress * 100).toFixed(2) + '%');
    const seconds = Math.ceil(warning.remaining * 10 - 1e-8) / 10;
    const text = seconds.toFixed(1) + 's';
    if (dom.lightningCountdown.textContent !== text) dom.lightningCountdown.textContent = text;
  }

  return { updateBuffHud, updateHud, updateBossHud, showCoinGain, updateDifficultyUI, updateLightningHud };
}
