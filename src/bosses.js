import { LANE_CENTERS, LANE_COUNT, LANE_WIDTH, ROW_GAP } from './config.js';
import { clamp, damp, easeInOutCubic, lerp } from './math.js';
import { SPECIALS, makeSpecial, setSpecialBeat, specialConnects } from './boss-specials.js';

export const BOSSES = Object.freeze({
  5: { kind: 'laser', name: '棱镜巡猎机', hp: 4, color: '#ff648d',
    guide: '避开正在聚光的航道。每套激光结束后，追到侧面按 F。' },
  10: { kind: 'missile', name: '琥珀武装机', hp: 4, color: '#ffbb57',
    guide: '第一发变蓝时按 S 弹反。避开后续攻势，待武装机降温时结算回击。' },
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
export const RAM_END_Z = 8.8;
export const PARRY_WINDOW = 0.49;
export const PERFECT_PARRY_WINDOW = 0.16;
export const LASER_PULSES = 6;
const LASER_LANES = [[0, 2, 4], [1, 3]];
export const LASER_FLASH_TIME = 0.105;
const LASER_FULL_SPEED_SHOT = LASER_PULSES * 4 - 1;
const LASER_BODY_LANES = [1, 2, 3];
const laserMasks = [];
for (let bits = 1; bits < 1 << LANE_COUNT; bits++) {
  const lanes = LANE_CENTERS.map((_, lane) => lane).filter(lane => bits & (1 << lane));
  if (lanes.length <= 3) laserMasks.push(lanes);
}

export function laserCadence(fired) {
  return lerp(2, 0.5, clamp(fired / LASER_FULL_SPEED_SHOT, 0, 1));
}

export function chooseLaserLanes(previous, fired, random) {
  const regular = LASER_LANES[fired % LASER_LANES.length];
  const reachable = mask => LANE_CENTERS.every((_, lane) => previous.includes(lane) ||
    [lane - 1, lane, lane + 1].some(next => next >= 0 && next < LANE_COUNT && !mask.includes(next)));
  if (fired < 3 || (reachable(regular) && random() > Math.min(1, (fired - 2) / 7))) return regular;
  const eligible = laserMasks.filter(mask => {
    if (mask.length === previous.length && mask.every((lane, i) => lane === previous[i])) return false;
    // A player in any previous gap can reach a new gap with at most one lane change.
    return reachable(mask);
  });
  return eligible[Math.floor(random() * eligible.length)];
}
export const SHOCKWAVE_CLEARANCE = 0.97;
export const SCOUT_SPEED = 27;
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
    salvo: 0, laserShots: 0, missedDodge: false, missile: null, reflectedHit: false, round: 0,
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

export function laneAt(x) {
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
  boss.lanes = chooseLaserLanes(boss.salvo > 0 ? boss.lanes : [], boss.laserShots, boss.random);
  const positions = LASER_BODY_LANES.filter(lane => lane !== boss.weakLane);
  boss.weakLane = positions[Math.floor(boss.random() * positions.length)];
  phase(boss, 'warning', laserCadence(boss.laserShots) - LASER_FLASH_TIME);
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
  boss.missedDodge = false;
  boss.perfectParry = false;
  if (boss.kind === 'carrier') {
    boss.wavesThisRound = 0;
    boss.nextScoutAt = boss.time + 0.15;
    phase(boss, 'patrol', Infinity);
    return null;
  }
  if (boss.kind === 'ram' && boss.round % 3 !== 1) {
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
  if (boss.kind === 'laser') return warnLaser(boss);
  if (boss.kind === 'ram') return warnRam(boss, player);
  boss.lanes = [laneAt(player.x)];
  boss.reflectedHit = false;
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
  const perfect = boss.kind === 'missile' && boss.perfectParry && !boss.missedDodge;
  boss.hp = Math.max(0, boss.hp - (perfect ? 2 : 1));
  boss.hitAt = boss.time;
  boss.hitPosition = { x: boss.x, z: boss.z, side: boss.phase === 'vulnerable' ? boss.elbow.direction : 0 };
  if (boss.hp === 0) phase(boss, 'victory', 1.25);
  else if (boss.kind === 'laser' || boss.kind === 'ram') phase(boss, 'breakaway', 0.46);
  else if (boss.kind === 'missile') phase(boss, 'retreat', 0.49);
  else phase(boss, 'carrierRecovery', 0.52);
  return 'bossHit';
}

export function bossCanParry(boss) {
  return boss.phase === 'inbound' && boss.time >= boss.earlyUntil && boss.duration - boss.age <= PARRY_WINDOW;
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

export function carrierCanLaunch(boss) {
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
  if (!bossCanParry(boss)) {
    boss.earlyUntil = boss.time + 0.21;
    return 'early';
  }
  boss.parryAt = boss.time;
  boss.perfectParry = boss.duration - boss.age <= PERFECT_PARRY_WINDOW;
  boss.missile = { kind: 'reflected', originX: player.x, x: player.x, z: 0, age: 0, duration: 0.56 };
  phase(boss, 'reflecting', 0.56);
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

function outbound(boss, dt, player) {
  if (!boss.missile) return null;
  const missile = boss.missile;
  missile.age += dt;
  const progress = clamp(missile.age / missile.duration, 0, 1);
  missile.z = lerp(0, boss.z, progress);
  missile.x = lerp(missile.originX, boss.x, progress);
  if (progress < 1) return null;
  boss.missile = null;
  if (missile.kind === 'reflected') {
    boss.reflectedHit = true;
    boss.hitAt = boss.time;
    boss.hitPosition = { x: boss.x, z: boss.z, side: 0 };
    return startMissileFollowup(boss, player) ?? 'reflectImpact';
  }
  return hitBoss(boss);
}

function startMissileFollowup(boss, player) {
  // Each attack uses one follow-up pattern, including the rounds with special attacks.
  if (boss.round % 3 !== 1) return startSpecial(boss, player);
  warnDodgeMissile(boss);
  return null;
}

function finishMissileAssault(boss) {
  phase(boss, 'salvoEnd', boss.reflectedHit ? 0.19 : 1.1);
  return 'weak';
}

function warnDodgeMissile(boss) {
  boss.salvo++;
  boss.lanes = [];
  phase(boss, 'dodgeWarning', boss.hp <= 2 ? 0.29 : 0.36);
}

function launchDodgeMissile(boss, player) {
  const lowPair = boss.salvo === 2;
  boss.missile = {
    kind: lowPair ? 'lowPair' : 'dart', x: boss.x, z: boss.z, locked: false,
    aimSide: boss.random(), clearance: lowPair ? 0.9 : 1.23
  };
  trackDodgeLanes(boss, player);
  phase(boss, 'dodge', lowPair ? 1.35 : boss.hp <= 2 ? 1.12 : 1.24);
  return 'dodgeFire';
}

function trackDodgeLanes(boss, player) {
  const lane = laneAt(player.x);
  const missile = boss.missile;
  boss.lanes = missile.kind === 'lowPair'
    ? contiguousLanes(lane, 2, () => missile.aimSide) : [lane];
}

function advanceDodgeMissile(boss, player) {
  const missile = boss.missile;
  const remaining = boss.duration - boss.age;
  const locking = !missile.locked && remaining <= (missile.kind === 'lowPair' ? 0.53 : 0.44);
  if (locking) missile.locked = true;
  else if (!missile.locked) trackDodgeLanes(boss, player);
  missile.z = boss.z * clamp(1 - boss.age / boss.duration, 0, 1) ** 0.86;
  if (remaining > 0) return locking ? 'lock' : null;
  const struck = boss.lanes.includes(laneAt(player.x)) && (player.y ?? 0) < missile.clearance;
  if (struck) boss.missedDodge = true;
  boss.missile = null;
  const last = boss.salvo === 2;
  if (!last) warnDodgeMissile(boss);
  else finishMissileAssault(boss);
  return struck ? (missile.kind === 'lowPair' ? 'pairCollision' : 'dodgeCollision') : last ? 'weak' : 'dodgeClear';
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

export function ramContactTime(boss) {
  const travel = Math.max(0, boss.fromZ - RAM_END_Z);
  return travel <= 1.5 ? 0 : boss.duration * (1 - 1.5 / travel) ** (1 / 1.45);
}

function advanceRam(boss, player, elapsed) {
  boss.z = lerp(boss.fromZ, RAM_END_Z, clamp(boss.age / boss.duration, 0, 1) ** 1.45);
  const struck = boss.age > ramContactTime(boss) && !boss.hitPlayer && boss.lanes.includes(laneAt(player.x));
  if (struck) boss.hitPlayer = true;
  if (elapsed) phase(boss, 'shockwave', boss.hp <= 2 ? 0.83 : 0.96);
  return struck ? 'ramCollision' : elapsed ? 'shockWarning' : null;
}

function fireLaser(boss, player) {
  const overflow = boss.age - boss.duration;
  phase(boss, 'attack', LASER_FLASH_TIME);
  boss.age = Math.min(overflow, LASER_FLASH_TIME * 0.5);
  boss.laserShots++;
  boss.hitPlayer = boss.lanes.includes(laneAt(player.x));
  return boss.hitPlayer ? 'laserCollision' : 'fire';
}

function finishLaser(boss) {
  if (++boss.salvo >= LASER_PULSES) return finishAssault(boss);
  const overflow = boss.age - boss.duration;
  const event = warnLaser(boss);
  boss.age = overflow;
  return event;
}

export function advanceBoss(boss, dt, player, forwardSpeed) {
  boss.time += dt;
  boss.age += dt;
  const elapsed = boss.age >= boss.duration;
  const easing = easeInOutCubic(clamp(boss.age / boss.duration, 0, 1));
  if (boss.kind === 'carrier') {
    boss.x = Math.sin(boss.time * 0.53) * LANE_WIDTH * 0.82;
  } else if (boss.kind === 'laser' && boss.phase === 'warning') {
    boss.x = damp(boss.x, LANE_CENTERS[boss.weakLane], 6.8, dt);
    if (elapsed) boss.x = LANE_CENTERS[boss.weakLane];
  } else if (boss.kind !== 'laser' && (boss.phase === 'warning' || boss.phase === 'attack')) {
    const aim = boss.kind === 'ram' ? attackCenter(boss) : LANE_CENTERS[boss.lanes[0]] * 0.55;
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
      if (boss.kind === 'missile') boss.missedDodge = true;
      return special.key + 'Collision';
    }
    case 'specialFire':
      if (!elapsed) return null;
      if (++boss.special.beat < SPECIALS[boss.special.key].beats) return nextSpecialBeat(boss, player);
      boss.special = null;
      if (boss.kind === 'carrier') return finishCarrierAssault(boss);
      if (boss.kind === 'missile') return finishMissileAssault(boss);
      return finishAssault(boss);
    case 'arrival':
      if (!elapsed) return null;
      return startRound(boss, player);
    case 'warning':
      if (!elapsed) return null;
      if (boss.kind === 'laser') return fireLaser(boss, player);
      if (boss.kind === 'missile') {
        boss.missile = { kind: 'incoming', x: boss.x, z: boss.z };
        phase(boss, 'inbound', 1.40);
      } else {
        const flashTime = boss.hp <= 2 ? 0.71 : 0.80;
        phase(boss, 'attack', flashTime);
      }
      return 'fire';
    case 'attack': return boss.kind === 'laser' ? elapsed ? finishLaser(boss) : null : advanceRam(boss, player, elapsed);
    case 'shockwave': {
      if (!elapsed) return null;
      const struck = (player.y ?? 0) < SHOCKWAVE_CLEARANCE;
      const transition = finishAssault(boss);
      return struck ? 'shockCollision' : transition;
    }
    case 'inbound':
      boss.missile.x = damp(boss.missile.x, player.x, 6.5, dt);
      boss.missile.z = boss.z * Math.max(0, 1 - boss.age / boss.duration);
      if (!elapsed) return boss.duration - boss.age <= PARRY_WINDOW && boss.duration - boss.age + dt > PARRY_WINDOW ? 'parryWindow' : null;
      boss.missile = null;
      startMissileFollowup(boss, player);
      return 'missileCollision';
    case 'reflecting':
      return outbound(boss, dt, player);
    case 'dodgeWarning':
      return elapsed ? launchDodgeMissile(boss, player) : null;
    case 'dodge':
      return advanceDodgeMissile(boss, player);
    case 'salvoEnd':
      if (!elapsed) return null;
      return boss.reflectedHit ? hitBoss(boss) : startRound(boss, player);
    case 'vulnerable': return advanceWeakFlight(boss, dt, player, forwardSpeed);
    case 'breakaway':
      boss.z = lerp(boss.fromZ, FAR_Z, 1 - (1 - clamp(boss.age / boss.duration, 0, 1)) ** 3);
      if (!elapsed) return null;
      return startRound(boss, player);
    case 'retreat':
      boss.z = lerp(boss.fromZ, 34, easing);
      return elapsed ? startRound(boss, player) : null;
    case 'patrol':
      return patrol(boss, dt, player);
    case 'carrierWeak':
      if (boss.missile) return outbound(boss, dt, player);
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
    const ready = bossCanParry(boss);
    return { text: boss.time < boss.earlyUntil ? '稍早了，等蓝光' : ready ? (boss.duration - boss.age <= PERFECT_PARRY_WINDOW ? '金环 · 完美弹反！' : '蓝环 · 可以弹反') : '等锁定框变蓝',
      action: '弹反', key: 'S', ready };
  }
  if (state === 'reflecting') return { text: (boss.perfectParry ? '完美弹反 · 双倍回击' : '弹反成功') + ' · 准备变道' };
  if (state === 'dodgeWarning' && boss.salvo === 1 && boss.reflectedHit) {
    return { text: '弹反已命中 · 躲避后续攻势' };
  }
  if (state === 'dodgeWarning' || state === 'dodge') {
    const index = boss.salvo + 1;
    const locked = boss.missile?.locked;
    return { text: '第 ' + index + ' 发 · ' + (locked ? '红色准星已锁定 · 变道或飞跃' : '红色导弹追踪中，等准星锁定') };
  }
  if (state === 'salvoEnd') return { text: boss.reflectedHit ? '武装机过热 · 回击命中' : '武装机过热 · 等待下一次弹反机会' };
  if (state === 'shockwave') return { text: '贴地冲击波 · ' + (boss.duration - boss.age <= 0.52 ? '现在飞跃！' : '准备飞跃') };
  return { text: '对方正在拉开距离' };
}
