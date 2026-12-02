import { LANE_CENTERS, LANE_COUNT, LANE_WIDTH, ROW_GAP } from './config.js';
import { clamp, damp, easeInOutCubic, lerp } from './math.js';
import { SPECIALS, makeSpecial, setSpecialBeat, specialConnects } from './boss-specials.js';

export const BOSSES = Object.freeze({
  5: { kind: 'laser', name: '棱镜巡猎机', hp: 4, color: '#ff648d',
    guide: '变道躲避激光或光阵。每套攻击结束后，追到侧面按 F。' },
  10: { kind: 'missile', name: '琥珀武装机', hp: 4, color: '#ffbb57',
    guide: '第一发锁定后按 S，将它沿原航道弹回。击中机身才扣血，后两发变道或飞跃躲开。' },
  15: { kind: 'ram', name: '赤翼突击机', hp: 4, color: '#ff7961',
    guide: '变道躲开冲撞，飞跃尾流。突击机力竭后，追到侧面按 F。' },
  20: { kind: 'carrier', name: '云鲸运输机', hp: 5, color: '#87f4e1',
    guide: '从相邻航道肘击侦察机收集零件。运输机虚弱时，每 3 个零件可按 F 发射导弹。' }
});

const CHECKPOINT_KEY = 'skyRunnerBossCheckpoints';
export const ELBOW_IMPACT_TIME = 0.28;
const ELBOW_TIME = 0.62;
const ELBOW_REQUIRED_TIME = ELBOW_IMPACT_TIME + 0.05;
const FAR_Z = 34;
const FORMATION_Z = 0.26;
const ELBOW_Z = 0.74;
const RAM_END_Z = 8.8;
const PARRY_WINDOW = 0.49;
const PERFECT_PARRY_WINDOW = 0.16;
const MISSILE_PLAYER_RADIUS = 1.05;
const MISSILE_BOSS_RADIUS = 0.94;
const LASER_PULSES = 6;
const LASER_LANES = [[0, 2, 4], [1, 3]];
const SHOCKWAVE_CLEARANCE = 0.97;
const SCOUT_SPEED = 27;
const SCOUT_REACH = ROW_GAP / 2;
const SCOUT_FORMATIONS = [[0, 2], [0, 3], [0, 4], [1, 3], [1, 4], [2, 4]];
const CARRIER_IMPACT_TIME = 1.22;
const CARRIER_SCOUT_WAVES = 3;
const CARRIER_WEAK_TIME = 2.7;

export function loadBossCheckpoints() {
  const checkpoints = {};
  try {
    const saved = JSON.parse(localStorage.getItem(CHECKPOINT_KEY) ?? '{}');
    for (const key of Object.keys(BOSSES)) {
      if (Number.isInteger(saved?.[key]) && saved[key] >= 0) checkpoints[key] = saved[key];
    }
  } catch (_) {}
  return checkpoints;
}

export function saveBossCheckpoints(checkpoints) {
  try { localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(checkpoints)); } catch (_) {}
}

export function createBoss(number, random = Math.random) {
  const spec = BOSSES[number];
  return {
    ...spec, maxHp: spec.hp, random, time: 0, phase: 'arrival', age: 0, duration: 2.65,
    x: 0, z: spec.kind === 'carrier' ? 42 : FAR_Z, lanes: [], weakLane: 2, hitPlayer: false,
    salvo: 0, missile: null, missileResult: null, round: 0,
    special: null, specialCount: 0, perfectParry: false,
    scouts: [], nextScoutAt: 0, carrierWave: 0, wavesThisRound: 0, carrierStrike: null, parts: 0, elbow: null,
    hitAt: -Infinity, parryAt: -Infinity, earlyUntil: 0, bodyContact: false
  };
}

function phase(boss, name, duration) {
  boss.previousPhase = boss.phase;
  boss.phase = name;
  boss.age = 0;
  boss.duration = duration;
  boss.fromZ = boss.z;
}

function laneAt(x) {
  return clamp(Math.round(x / LANE_WIDTH + (LANE_COUNT - 1) / 2), 0, LANE_COUNT - 1);
}

function attackCenter(boss) {
  return (LANE_CENTERS[boss.lanes[0]] + LANE_CENTERS[boss.lanes.at(-1)]) / 2;
}

function contiguousLanes(lane, width, random) {
  const min = Math.max(0, lane - width + 1);
  const max = Math.min(lane, LANE_COUNT - width);
  const start = min + Math.floor(random() * (max - min + 1));
  return Array.from({ length: width }, (_, i) => start + i);
}

function warnLaser(boss) {
  boss.hitPlayer = false;
  boss.lanes = LASER_LANES[boss.salvo % 2];
  phase(boss, 'warning', boss.salvo === 0 ? 0.99 : boss.hp <= 2 ? 0.61 : 0.71);
  return 'warning';
}

function warnRam(boss, player) {
  boss.hitPlayer = false;
  const wide = boss.hp <= 2;
  boss.lanes = contiguousLanes(laneAt(player.x), wide ? 4 : 3, boss.random);
  const center = attackCenter(boss);
  boss.weakLane = laneAt(center - Math.sign(center) * 0.01);
  phase(boss, 'warning', wide ? 1.43 : 1.15);
  return 'warning';
}

function startRound(boss, player) {
  boss.round++;
  boss.salvo = 0;
  boss.perfectParry = false;
  if (boss.kind === 'carrier') {
    boss.wavesThisRound = 0;
    boss.nextScoutAt = boss.time + 0.15;
    phase(boss, 'patrol', Infinity);
    return null;
  }
  if (boss.kind !== 'missile' && boss.round % 3 !== 1) {
    boss.weakLane = laneAt(player.x);
    return startSpecial(boss, player);
  }
  return startSalvo(boss, player);
}

function startSpecial(boss, player) {
  boss.special = makeSpecial(boss.kind, boss.specialCount++, laneAt(player.x));
  return nextSpecialBeat(boss, player);
}

function nextSpecialBeat(boss, player) {
  setSpecialBeat(boss.special, laneAt(player.x));
  phase(boss, 'specialWarn', SPECIALS[boss.special.key].lead);
  return 'specialWarning';
}

function startSalvo(boss, player) {
  if (boss.kind === 'laser') {
    boss.weakLane = laneAt(player.x);
    return warnLaser(boss);
  }
  if (boss.kind === 'ram') return warnRam(boss, player);
  boss.lanes = [laneAt(player.x)];
  boss.missileResult = null;
  boss.parryAt = -Infinity;
  phase(boss, 'warning', 0.76);
  return 'warning';
}

function finishAssault(boss) {
  boss.bodyContact = false;
  const weakTime = boss.kind === 'ram' ? 4.72 : boss.hp <= 2 ? 6.31 : 6.65;
  phase(boss, 'vulnerable', weakTime);
  return 'weak';
}

function hitBoss(boss) {
  boss.hp = Math.max(0, boss.hp - (boss.perfectParry ? 2 : 1));
  boss.hitAt = boss.time;
  boss.hitPosition = { x: boss.x, z: boss.z, side: boss.phase === 'vulnerable' ? boss.elbow.direction : 0 };
  if (boss.hp === 0) phase(boss, 'victory', 1.25);
  else if (boss.kind === 'laser' || boss.kind === 'ram') phase(boss, 'breakaway', 0.46);
  else if (boss.kind === 'carrier') phase(boss, 'carrierRecovery', 0.52);
  return 'bossHit';
}

function missileInPlayerLane(missile, player) {
  return Math.abs(missile.x - player.x) < MISSILE_PLAYER_RADIUS && (player.y ?? 0) < missile.clearance;
}

export function bossCanParry(boss, player) {
  return boss.phase === 'inbound' && boss.missile.locked && boss.time >= boss.earlyUntil &&
    missileInPlayerLane(boss.missile, player);
}

export function bossCanElbowScout(scout) {
  return Math.abs(scout.z) <= SCOUT_REACH;
}

function isAlongside(boss, player) {
  const dx = Math.abs(boss.x - player.x);
  return boss.z <= ELBOW_Z && Math.abs(player.y ?? 0) <= 0.44 &&
    Math.abs(boss.weakLane - laneAt(player.x)) === 1 && dx >= 1.68 && dx <= 2.92;
}

export function bossCanMelee(boss, player) {
  return boss.phase === 'vulnerable' && boss.duration - boss.age > ELBOW_REQUIRED_TIME &&
    !boss.elbow?.pending && boss.time >= (boss.elbow?.at ?? -Infinity) + ELBOW_TIME &&
    isAlongside(boss, player);
}

function carrierCanLaunch(boss) {
  return boss.phase === 'carrierWeak' && boss.parts >= 3 && !boss.missile && boss.age < boss.duration;
}

export function bossAction(boss, player) {
  if (boss.kind === 'carrier' && carrierCanLaunch(boss)) {
    boss.parts -= 3;
    boss.missile = { kind: 'player', originX: player.x, x: player.x, z: 0, age: 0, duration: 0.82 };
    return 'launch';
  }
  if (!bossCanMelee(boss, player)) return null;
  boss.elbow = { at: boss.time, direction: Math.sign(boss.x - player.x), duration: ELBOW_TIME,
    pending: true, targetX: boss.x, targetZ: boss.z };
  return 'elbow';
}

export function bossParry(boss, player) {
  if (boss.kind !== 'missile' || boss.phase !== 'inbound' || boss.time < boss.earlyUntil) return null;
  if (!boss.missile.locked) {
    boss.earlyUntil = boss.time + 0.21;
    return 'early';
  }
  if (!bossCanParry(boss, player)) return null;
  const { x, y, z } = boss.missile;
  boss.parryAt = boss.time;
  boss.perfectParry = boss.duration - boss.age <= PERFECT_PARRY_WINDOW;
  const speed = boss.perfectParry ? 90 : 44;
  boss.missile = { kind: 'reflected', x, y, z, speed };
  phase(boss, 'reflecting', (boss.z + 6 - z) / speed);
  return 'parry';
}

export function bossScoutElbow(boss, player, nextLane) {
  if (boss.kind !== 'carrier' || boss.phase !== 'patrol') return null;
  const from = laneAt(player.x);
  if (Math.abs(from - nextLane) !== 1) return null;
  const index = boss.scouts.findIndex(scout => scout.lane === nextLane && bossCanElbowScout(scout));
  if (index < 0) return null;
  const [scout] = boss.scouts.splice(index, 1);
  boss.elbow = { at: boss.time, direction: Math.sign(nextLane - from), duration: ELBOW_TIME, scout };
  boss.parts++;
  return scout;
}

function advanceCarrierMissile(boss, dt) {
  const missile = boss.missile;
  missile.age += dt;
  const progress = clamp(missile.age / missile.duration, 0, 1);
  missile.z = lerp(0, boss.z, progress);
  missile.x = lerp(missile.originX, boss.x, progress);
  if (progress < 1) return null;
  boss.missile = null;
  return hitBoss(boss);
}

function warnDodgeMissile(boss) {
  boss.salvo++;
  boss.lanes = [];
  phase(boss, 'dodgeWarning', 0.42);
}

function launchIncomingMissile(boss, player) {
  const first = boss.salvo === 0;
  const low = boss.salvo === 2;
  const lane = laneAt(player.x);
  const side = (boss.round + boss.salvo) % 2 ? 1 : -1;
  boss.lanes = [lane];
  boss.missile = {
    kind: first ? 'incoming' : low ? 'low' : 'dart',
    originX: boss.x, originZ: boss.z, x: boss.x, y: low ? 0.38 : 0.94, z: boss.z,
    aimX: LANE_CENTERS[lane], bend: side * (low ? 3.5 : 2.4), previousX: boss.x,
    previousZ: boss.z, locked: false, clearance: low ? 0.90 : 1.23
  };
  phase(boss, first ? 'inbound' : 'dodge', first ? 1.40 : low ? 1.40 : 1.25);
  return first ? 'fire' : 'dodgeFire';
}

function advanceIncomingMissile(boss, player, dt, elapsed) {
  const missile = boss.missile;
  const first = missile.kind === 'incoming';
  const remaining = boss.duration - boss.age;
  const lockWindow = first ? PARRY_WINDOW : 0.50;
  const locking = !missile.locked && remaining <= lockWindow;
  const alignTime = 0.18;
  missile.previousX = missile.x;
  missile.previousZ = missile.z;
  if (!missile.locked) {
    // Settle onto a lane before lock so the final course stays exactly straight.
    if (remaining > lockWindow + alignTime) boss.lanes[0] = laneAt(player.x);
    const target = LANE_CENTERS[boss.lanes[0]];
    missile.aimX = damp(missile.aimX, target, 14, dt);
    const align = clamp(1 - (remaining - lockWindow) / alignTime, 0, 1);
    const curve = clamp(boss.age / (boss.duration - lockWindow), 0, 1);
    const aim = lerp(missile.aimX, target, align);
    missile.x = lerp(missile.originX, aim, easeInOutCubic(curve)) + missile.bend * Math.sin(Math.PI * curve) ** 2;
    if (locking) {
      missile.x = target;
      missile.locked = true;
    }
  }
  missile.z = missile.originZ * Math.max(0, remaining / boss.duration);
  if (first) boss.x = damp(boss.x, LANE_CENTERS[boss.lanes[0]], 12, dt);
  if (!elapsed) return locking ? (first ? 'parryWindow' : 'lock') : null;

  const struck = missileInPlayerLane(missile, player);
  boss.missile = null;
  if (boss.salvo < 2) warnDodgeMissile(boss);
  else phase(boss, 'salvoEnd', 0.65);
  if (struck) return first ? 'missileCollision' : missile.kind === 'low' ? 'lowMissileCollision' : 'dodgeCollision';
  return boss.phase === 'salvoEnd' ? 'weak' : 'dodgeClear';
}

function advanceReflectedMissile(boss, dt) {
  const missile = boss.missile;
  // The gunship periodically sidesteps after a short delay. A faster perfect
  // parry can land before the dodge, but the rocket never follows that turn.
  if (boss.round % 3 === 2 && boss.age > 0.37) {
    const lane = laneAt(missile.x);
    const escape = lane <= 2 ? lane + 1 : lane - 1;
    boss.x = damp(boss.x, LANE_CENTERS[escape], 13, dt);
  }
  const previousZ = missile.z;
  missile.z += missile.speed * dt;
  if (previousZ < boss.z && missile.z >= boss.z && Math.abs(missile.x - boss.x) <= MISSILE_BOSS_RADIUS) {
    boss.missile = null;
    boss.missileResult = 'hit';
    const impact = hitBoss(boss);
    if (boss.hp > 0) warnDodgeMissile(boss);
    return impact;
  }
  if (missile.z < boss.z + 6) return null;
  boss.missile = null;
  boss.missileResult = 'miss';
  warnDodgeMissile(boss);
  return null;
}

function launchCarrierWave(boss, player) {
  boss.carrierWave++;
  boss.wavesThisRound++;
  const enraged = boss.hp <= 3;
  boss.nextScoutAt = boss.time + (enraged ? 1.17 : 1.45) + boss.random() * 0.13;
  const lane = laneAt(player.x);
  const patterns = boss.carrierWave % 2 ? SCOUT_FORMATIONS.filter(formation => formation.includes(lane)) : SCOUT_FORMATIONS;
  const lanes = enraged && boss.carrierWave % 3 === 1 ? LASER_LANES[0] : patterns[Math.floor(boss.random() * patterns.length)];
  for (const scoutLane of lanes) boss.scouts.push({ lane: scoutLane, z: boss.z - 4, seed: boss.random(), formation: boss.carrierWave });
  return 'scoutWave';
}

function finishCarrierAssault(boss) {
  phase(boss, 'carrierWeak', boss.parts >= 3 ? CARRIER_WEAK_TIME : 0.9);
  return 'weak';
}

function carrierCannon(boss, player) {
  const strike = boss.carrierStrike;
  if (boss.time < strike.impactAt) return null;
  if (boss.time >= strike.impactAt + 0.25) {
    boss.carrierStrike = null;
    return finishCarrierAssault(boss);
  }
  const firstFrame = !strike.firing;
  strike.firing = true;
  if (!strike.hit && strike.lanes.includes(laneAt(player.x))) {
    strike.hit = true;
    return 'carrierCollision';
  }
  return firstFrame ? 'carrierFire' : null;
}

function patrol(boss, dt, player) {
  if (boss.carrierStrike) return carrierCannon(boss, player);
  let collision = false;
  for (const scout of boss.scouts) {
    const previous = scout.z;
    scout.z -= SCOUT_SPEED * dt;
    if (previous > 0 && scout.z <= 0 && Math.abs(player.x - LANE_CENTERS[scout.lane]) < 0.95) collision = true;
  }
  boss.scouts = boss.scouts.filter(scout => scout.z > -5);
  if (collision) return 'scoutCollision';
  if (boss.parts < 3 && boss.wavesThisRound < CARRIER_SCOUT_WAVES) {
    return boss.time >= boss.nextScoutAt ? launchCarrierWave(boss, player) : null;
  }
  if (boss.scouts.length) return null;
  if (boss.round % 3 !== 1) return startSpecial(boss, player);

  const lanes = contiguousLanes(laneAt(player.x), boss.hp <= 3 ? 3 : 2, boss.random);
  boss.carrierStrike = { lanes, warnedAt: boss.time, impactAt: boss.time + CARRIER_IMPACT_TIME, firing: false, hit: false };
  return 'carrierWarning';
}

function advanceWeakFlight(boss, dt, player, forwardSpeed) {
  if (boss.age >= boss.duration) {
    if (boss.elbow) boss.elbow.pending = false;
    phase(boss, 'breakaway', 0.46);
    return 'breakaway';
  }

  boss.x = damp(boss.x, LANE_CENTERS[boss.weakLane], 7, dt);
  // Offset in the player's frame of reference. At formation distance both
  // aircraft travel at the same speed, so the enemy never drifts behind.
  const closingSpeed = Math.min(forwardSpeed * (boss.kind === 'ram' ? 0.105 : 0.29),
    Math.max(1.25, (boss.z - FORMATION_Z) * 5));
  boss.z = Math.max(FORMATION_Z, boss.z - closingSpeed * dt);

  const contact = boss.z < 2.05 && Math.abs(player.x - boss.x) < 1.14 && Math.abs(player.y ?? 0) < 0.77;
  const newContact = contact && !boss.bodyContact;
  boss.bodyContact = contact;
  if (newContact) {
    if (boss.elbow) boss.elbow.pending = false;
    return 'bodyCollision';
  }

  const swing = boss.elbow;
  if (!swing?.pending) return null;
  swing.targetX = boss.x;
  swing.targetZ = boss.z;
  if (boss.time - swing.at < ELBOW_IMPACT_TIME) return null;
  swing.pending = false;
  const stillBeside = isAlongside(boss, player) && swing.direction === Math.sign(boss.x - player.x);
  return stillBeside ? hitBoss(boss) : 'elbowMiss';
}

function advanceLaneAttack(boss, player, elapsed) {
  const ram = boss.kind === 'ram';
  if (ram) boss.z = lerp(boss.fromZ, RAM_END_Z, (clamp(boss.age / boss.duration, 0, 1)) ** 1.45);
  const contact = !ram || boss.z < RAM_END_Z + 1.5;
  const struck = contact && !boss.hitPlayer && boss.lanes.includes(laneAt(player.x));
  if (struck) boss.hitPlayer = true;
  let transition = null;
  if (elapsed) {
    boss.salvo++;
    if (ram) {
      phase(boss, 'shockwave', boss.hp <= 2 ? 0.83 : 0.96);
      transition = 'shockWarning';
    } else {
      transition = boss.salvo < LASER_PULSES ? warnLaser(boss) : finishAssault(boss);
    }
  }
  return struck ? (ram ? 'ramCollision' : 'laserCollision') : transition;
}

export function advanceBoss(boss, dt, player, forwardSpeed) {
  boss.time += dt;
  boss.age += dt;
  const elapsed = boss.age >= boss.duration;
  if (boss.kind === 'carrier') {
    boss.x = Math.sin(boss.time * 0.53) * LANE_WIDTH * 0.82;
  } else if (boss.phase === 'warning' || boss.phase === 'attack') {
    const aim = boss.kind === 'ram' ? attackCenter(boss) :
      LANE_CENTERS[boss.kind === 'laser' ? boss.weakLane : boss.lanes[0]] * (boss.kind === 'missile' ? 0.55 : 1);
    boss.x = damp(boss.x, aim, 6, dt);
  }

  switch (boss.phase) {
    case 'specialWarn': {
      const special = boss.special;
      if (boss.kind === 'ram' && special.beat === SPECIALS[special.key].beats - 1) {
        boss.z = lerp(boss.fromZ, RAM_END_Z, clamp(boss.age / boss.duration, 0, 1) ** 1.45);
      }
      if (!elapsed) return null;
      phase(boss, 'specialFire', 0.21);
      if (!specialConnects(special, laneAt(player.x), player.y ?? 0)) return 'specialFire';
        return special.key + 'Collision';
    }
    case 'specialFire':
      if (!elapsed) return null;
      if (++boss.special.beat < SPECIALS[boss.special.key].beats) return nextSpecialBeat(boss, player);
      boss.special = null;
      if (boss.kind === 'carrier') return finishCarrierAssault(boss);
      return finishAssault(boss);
    case 'arrival':
      if (!elapsed) return null;
      return startRound(boss, player);
    case 'warning':
      if (!elapsed) return null;
      if (boss.kind === 'missile') return launchIncomingMissile(boss, player);
      const flashTime = boss.kind === 'laser' ? 0.31 : boss.hp <= 2 ? 0.71 : 0.80;
      phase(boss, 'attack', flashTime);
      return 'fire';
    case 'attack': return advanceLaneAttack(boss, player, elapsed);
    case 'shockwave': {
      if (!elapsed) return null;
      const struck = (player.y ?? 0) < SHOCKWAVE_CLEARANCE;
      const transition = finishAssault(boss);
      return struck ? 'shockCollision' : transition;
    }
    case 'inbound':
    case 'dodge':
      return advanceIncomingMissile(boss, player, dt, elapsed);
    case 'reflecting':
      return advanceReflectedMissile(boss, dt);
    case 'dodgeWarning':
      return elapsed ? launchIncomingMissile(boss, player) : null;
    case 'salvoEnd':
      return elapsed ? startRound(boss, player) : null;
    case 'vulnerable': return advanceWeakFlight(boss, dt, player, forwardSpeed);
    case 'breakaway':
      boss.z = lerp(boss.fromZ, FAR_Z, 1 - (1 - clamp(boss.age / boss.duration, 0, 1)) ** 3);
      if (!elapsed) return null;
      return startRound(boss, player);
    case 'patrol':
      return patrol(boss, dt, player);
    case 'carrierWeak':
      if (boss.missile) return advanceCarrierMissile(boss, dt);
      return elapsed ? startRound(boss, player) : null;
    case 'carrierRecovery':
      return elapsed ? startRound(boss, player) : null;
    case 'victory':
      return elapsed ? 'victory' : null;
    default:
      return null;
  }
}

export function bossPrompt(boss, player) {
  const { kind, phase: state } = boss;
  if (state === 'arrival') return { text: boss.guide };
  if (state === 'victory') return { text: '目标击败' };
  if (boss.special) {
    const special = boss.special, info = SPECIALS[special.key];
    const hint = special.height === 'high' ? '保持低空' : special.height === 'low' ? '准备飞跃' : info.hint;
    return { text: info.name + ' ' + (special.beat + 1) + '/' + info.beats + ' · ' + hint };
  }
  if (kind === 'carrier') {
    if (boss.missile) return { text: '导弹飞向运输机' };
    if (state === 'carrierWeak') {
      const charge = clamp(boss.age / boss.duration, 0, 1);
      if (carrierCanLaunch(boss)) return { text: '运输机虚弱 · 现在开火', action: '发射导弹', key: 'F', charge };
      return { text: '运输机虚弱 · 还差 ' + (3 - boss.parts) + ' 个零件', charge };
    }
    if (state === 'carrierRecovery') return { text: '运输机受创 · 正在恢复' };
    const strike = boss.carrierStrike;
    const text = strike ? (strike.firing ? '甲板炮正在扫射' : '甲板炮锁定 · 离开紫色航道') :
      boss.parts >= 3 ? '零件已集齐 · 等待运输机虚弱' :
      '青框亮起时，从相邻航道横移肘击侦察机';
    return { text };
  }
  if (state === 'vulnerable') {
    const charge = clamp(boss.age / boss.duration, 0, 1);
    if (bossCanMelee(boss, player)) return { text: '已并飞 · 可以肘击', action: '肘击', key: 'F', charge };
    if (boss.elbow?.pending) return { text: '肘击中 · 保持并飞', charge };
    if (boss.duration - boss.age <= ELBOW_REQUIRED_TIME) return { text: '充能完成，即将拉开距离', charge };
    if (boss.z <= ELBOW_Z && Math.abs(player.y ?? 0) > 0.44) return { text: '回到巡航高度后再肘击', charge };
    const text = boss.z > ELBOW_Z
      ? kind === 'laser' ? '充能减速 · 从侧面追近' : '力竭减速 · 从侧面追近'
      : '贴近左侧或右侧的相邻航道';
    return { text, charge };
  }
  if (state === 'warning' || state === 'attack') {
    if (kind === 'laser') return { text: '激光 ' + (boss.salvo + 1) + ' / ' + LASER_PULSES + ' · 离开粉红航道' };
    if (kind === 'ram') return { text: '突击机锁定 · 离开橙色航道' };
    return { text: '第一发 · 追踪导弹正在锁定' };
  }
  if (state === 'inbound') {
    const ready = bossCanParry(boss, player);
    const perfect = boss.duration - boss.age <= PERFECT_PARRY_WINDOW;
    const text = ready ? (perfect ? '金环 · 完美弹反！' : '蓝环 · 按 S 弹反') :
      boss.missile.locked ? '已锁定第 ' + (boss.lanes[0] + 1) + ' 道 · 可变道躲开' : '先等导弹锁定航道';
    return { text, action: '弹反', key: 'S', ready };
  }
  if (state === 'reflecting') return { text: '导弹沿原航道返回 · 命中机身才扣血' };
  if (state === 'dodgeWarning' && boss.salvo === 1 && boss.missileResult) {
    return { text: (boss.missileResult === 'hit' ? '弹反命中' : 'Boss 已变道 · 弹反落空') + ' · 准备躲第 2 发' };
  }
  if (state === 'dodgeWarning' || state === 'dodge') {
    const instruction = boss.missile?.locked ? '轨迹已锁定 · 变道或飞跃' : '红色导弹接近 · 等待锁定';
    return { text: '第 ' + (boss.salvo + 1) + ' 发 · ' + instruction };
  }
  if (state === 'salvoEnd') return { text: '武装机冷却中 · 准备下一轮弹反' };
  if (state === 'shockwave') return { text: '贴地冲击波 · ' + (boss.duration - boss.age <= 0.52 ? '现在飞跃！' : '准备飞跃') };
  return { text: '对方正在拉开距离' };
}
