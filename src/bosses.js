import { advanceTelevision, advanceTelevisionParts, shatterTelevisionObjects, startTelevision, televisionInReach, TV_SHATTER_TIME } from './television.js';
import { advanceInsect, createInsect, hitRedBug, insectPrompt, parryInsect, strikeInsect } from './insect-boss.js';
import { LANE_CENTERS, LANE_COUNT, LANE_WIDTH, ROW_GAP } from './config.js';
import { clamp, damp, easeInOutCubic, lerp } from './math.js';
import { CLOUD_LENGTH, chooseKingPatterns, createKingAttack, kingTier, launchKingAttack, releaseKingCloudPatch, kingAttackDuration, advanceKingAttack } from './bird-king.js';
import { SPECIALS, makeSpecial, setSpecialBeat, specialConnects } from './boss-specials.js';

export const BOSSES = Object.freeze({
  5: { kind: 'laser', name: '棱镜巡猎机', hp: 4, color: '#ff648d',
    guide: '避开正在聚光的航道。每套激光结束后，追到侧面按 F。' },
  10: { kind: 'television', name: '狂频电视机', hp: 4, color: '#e7a95d',
    guide: '避开齿轮和零件。挣脱两次眩晕后，飞到电视机附近按 F。' },
  15: { kind: 'birdKing', name: '鸟王', hp: 4, color: '#f6bd77',
    guide: '留意鸟群、交替封路的高云和蛇形龙卷风。鸟王力竭后，从侧面追近按 F。' },
  20: { kind: 'insect', name: '镰翼虫皇', hp: 50, color: '#d7a6fc',
    guide: '变道撞碎身侧红虫，避开挥爪红圈。虫皇冲来时按 S，弹反三次后连按 W。' }
});

const CHECKPOINT_KEY = 'skyRunnerBossCheckpoints';
export const ELBOW_IMPACT_TIME = 0.28;
const ELBOW_TIME = 0.62;
const ELBOW_REQUIRED_TIME = ELBOW_IMPACT_TIME + 0.05;
const FAR_Z = 34;
const FORMATION_Z = 0.26;
const ELBOW_Z = 0.74;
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

export function chooseLaserLanes(previous, fired, random, target) {
  const regular = LASER_LANES[fired % LASER_LANES.length];
  const reachable = mask => LANE_CENTERS.every((_, lane) => previous.includes(lane) ||
    [lane - 1, lane, lane + 1].some(next => next >= 0 && next < LANE_COUNT && !mask.includes(next)));
  if (fired < 3 || (reachable(regular) && random() > Math.min(1, (fired - 2) / 7))) return regular;
  const eligible = laserMasks.filter(mask => {
    if (mask.length === previous.length && mask.every((lane, i) => lane === previous[i])) return false;
    // A player in any previous gap can reach a new gap with at most one lane change.
    return reachable(mask);
  });
  const aimed = target === undefined ? [] : eligible.filter(mask => mask.includes(target));
  const options = aimed.length && random() < 0.78 ? aimed : eligible;
  return options[Math.floor(random() * options.length)];
}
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
    x: 0, z: FAR_Z, lanes: [], weakLane: 2, hitPlayer: false,
    insect: spec.kind === 'insect' ? createInsect() : null,
    salvo: 0, tvGears: [], tvParts: [], tvBursts: [], tvPartTimer: 0.8, tvEscapes: 0, laserShots: 0, missedDodge: false, missile: null, reflectedHit: false, round: 0,
    special: null, specialCount: 0, perfectParry: false,
    kingAttack: null, kingCursor: 0, kingPatterns: [], kingLastCloudWidth: 0, kingRecentBirdLanes: [], kingRows: [], scouts: [], nextScoutAt: 0, carrierWave: 0, wavesThisRound: 0, carrierStrike: null, parts: 0, elbow: null,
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

function contiguousLanes(lane, width, random) {
  const min = Math.max(0, lane - width + 1);
  const max = Math.min(lane, LANE_COUNT - width);
  const start = min + Math.floor(random() * (max - min + 1));
  return Array.from({ length: width }, (_, i) => start + i);
}

function warnLaser(boss, player) {
  boss.hitPlayer = false;
  boss.lanes = chooseLaserLanes(boss.salvo > 0 ? boss.lanes : [], boss.laserShots, boss.random, laneAt(player.x));
  const positions = LASER_BODY_LANES.filter(lane => lane !== boss.weakLane);
  boss.weakLane = positions[Math.floor(boss.random() * positions.length)];
  phase(boss, 'warning', laserCadence(boss.laserShots) - LASER_FLASH_TIME);
  return 'warning';
}

function startRound(boss, player) {
  boss.round++;
  boss.salvo = 0;
  boss.missedDodge = false;
  boss.perfectParry = false;
  if (boss.kind === 'television') return startTelevision(boss, phase);
  if (boss.kind === 'carrier') {
    boss.wavesThisRound = 0;
    boss.nextScoutAt = boss.time + 0.15;
    phase(boss, 'patrol', Infinity);
    return null;
  }
  if (boss.kind === 'birdKing') {
    boss.kingCursor = 0;
    boss.kingPatterns = chooseKingPatterns(boss.random);
    boss.weakLane = clamp(laneAt(player.x), 1, 3);
    return startKingPattern(boss);
  }
  return startSalvo(boss, player);
}

function startKingPattern(boss) {
  const kind = boss.kingPatterns[boss.kingCursor];
  boss.kingAttack = createKingAttack(kind, kingTier(boss), boss.random, boss.x, boss.z, {
    lastCloudWidth: boss.kingLastCloudWidth, recentBirdLanes: boss.kingRecentBirdLanes
  });
  if (kind === 'clouds') boss.kingLastCloudWidth = boss.kingAttack.widths.at(-1);
  phase(boss, 'kingWindup', boss.kingAttack.windup);
  return 'kingCue';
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
  if (boss.kind === 'laser') return warnLaser(boss, player);
  boss.lanes = [laneAt(player.x)];
  boss.reflectedHit = false;
  phase(boss, 'warning', 0.76);
  return 'warning';
}

function finishAssault(boss) {
  boss.bodyContact = false;
  const weakTime = boss.hp <= 2 ? 6.31 : 6.65;
  phase(boss, 'vulnerable', weakTime);
  return 'weak';
}

function hitBoss(boss) {
  const perfect = boss.kind === 'missile' && boss.perfectParry && !boss.missedDodge;
  boss.hp = Math.max(0, boss.hp - (perfect ? 2 : 1));
  boss.hitAt = boss.time;
  const swing = boss.phase === 'vulnerable' ? boss.elbow : null;
  boss.hitPosition = { x: boss.x, z: boss.z, side: swing?.direction ?? 0, playerX: swing?.playerX };
  if (boss.kind === 'television') shatterTelevisionObjects(boss);
  if (boss.hp === 0) phase(boss, 'victory', 1.25);
  else if (boss.kind === 'laser' || boss.kind === 'birdKing' || boss.kind === 'television') phase(boss, 'breakaway', 0.46);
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
  if (boss.phase !== 'vulnerable' || boss.elbow?.pending ||
      boss.time < (boss.elbow?.at ?? -Infinity) + ELBOW_TIME) return false;
  if (boss.kind === 'television') return boss.age < boss.duration && televisionInReach(boss, player);
  return boss.duration - boss.age > ELBOW_REQUIRED_TIME && isAlongside(boss, player);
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
  boss.elbow = { at: boss.time, direction: Math.sign(boss.x - player.x) || 1, duration: ELBOW_TIME,
    pending: true, targetX: boss.x, targetZ: boss.z, playerX: player.x };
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

export function bossCrushInsect(boss, player, nextLane) {
  if (!hitRedBug(boss, player, nextLane, phase)) return false;
  boss.elbow = {
    at: boss.time - ELBOW_IMPACT_TIME / 2,
    direction: Math.sign(LANE_CENTERS[nextLane] - player.x),
    duration: ELBOW_TIME
  };
  return true;
}

export function bossInsectParry(boss, player) {
  return parryInsect(boss, player, phase);
}

export function bossInsectStrike(boss) {
  return strikeInsect(boss, phase);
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
  const television = boss.kind === 'television';
  if (boss.age >= boss.duration && !(television && boss.elbow?.pending)) {
    if (boss.elbow) boss.elbow.pending = false;
    phase(boss, 'breakaway', 0.46);
    return 'breakaway';
  }

  boss.x = damp(boss.x, LANE_CENTERS[boss.weakLane], 7, dt);
  // Offset in the player's frame of reference. At formation distance both
  // aircraft travel at the same speed, so the enemy never drifts behind.
  const closingSpeed = Math.min(forwardSpeed * 0.29,
    Math.max(1.25, (boss.z - FORMATION_Z) * 5));
  boss.z = Math.max(FORMATION_Z, boss.z - closingSpeed * dt);

  const contact = !television && boss.z < 2.05 && Math.abs(player.x - boss.x) < 1.14 && Math.abs(player.y ?? 0) < 0.77;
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
  if (television) return hitBoss(boss);
  const stillBeside = isAlongside(boss, player) && swing.direction === Math.sign(boss.x - player.x);
  return stillBeside ? hitBoss(boss) : 'elbowMiss';
}

function fireLaser(boss, player) {
  const overflow = boss.age - boss.duration;
  phase(boss, 'attack', LASER_FLASH_TIME);
  boss.age = Math.min(overflow, LASER_FLASH_TIME * 0.5);
  boss.laserShots++;
  boss.hitPlayer = boss.lanes.includes(laneAt(player.x));
  return boss.hitPlayer ? 'laserCollision' : 'fire';
}

function finishLaser(boss, player) {
  if (++boss.salvo >= LASER_PULSES) return finishAssault(boss);
  const overflow = boss.age - boss.duration;
  const event = warnLaser(boss, player);
  boss.age = overflow;
  return event;
}

export function advanceBoss(boss, dt, player, forwardSpeed, previousX = player.x) {
  boss.time += dt;
  boss.age += dt;
  if (boss.kind === 'insect') return advanceInsect(boss, dt, player, previousX, phase);
  if (boss.kind === 'television' && boss.tvBursts.length && boss.time - boss.hitAt >= TV_SHATTER_TIME) {
    boss.tvBursts.length = 0;
  }
  const elapsed = boss.age >= boss.duration;
  const easing = easeInOutCubic(clamp(boss.age / boss.duration, 0, 1));
  if (boss.kind === 'birdKing' && (boss.phase === 'kingWindup' || boss.phase === 'kingAttack')) {
    if (boss.kingAttack.kind !== 'tornado') boss.x = damp(boss.x, LANE_CENTERS[boss.weakLane], 2.1, dt);
  } else if (boss.kind === 'carrier') {
    boss.x = Math.sin(boss.time * 0.53) * LANE_WIDTH * 0.82;
  } else if (boss.kind === 'laser' && boss.phase === 'warning') {
    boss.x = damp(boss.x, LANE_CENTERS[boss.weakLane], 6.8, dt);
    if (elapsed) boss.x = LANE_CENTERS[boss.weakLane];
  } else if (boss.kind === 'missile' && boss.phase === 'warning') {
    boss.x = damp(boss.x, LANE_CENTERS[boss.lanes[0]] * 0.55, 6, dt);
  }

  if (boss.phase.startsWith('tv')) {
    return advanceTelevision(boss, dt, player, previousX, forwardSpeed ?? 30, phase, finishAssault);
  }

  if (boss.kind === 'television' && boss.phase === 'vulnerable') {
    const event = advanceWeakFlight(boss, dt, player, forwardSpeed ?? 30);
    if (event === 'bossHit') return event;
    const part = advanceTelevisionParts(boss, dt, player, previousX, forwardSpeed ?? 30);
    boss.tvPreviousY = player.y ?? 0;
    return event ?? part;
  }

  const televisionPart = boss.kind === 'television' && boss.phase !== 'victory'
    ? advanceTelevisionParts(boss, dt, player, previousX, forwardSpeed ?? 30) : null;
  if (boss.kind === 'television') boss.tvPreviousY = player.y ?? 0;

  switch (boss.phase) {
    case 'kingWindup': {
      if (!elapsed) return null;
      const attack = boss.kingAttack;
      if (attack.kind === 'clouds') {
        const patches = launchKingAttack(attack, boss.random);
        releaseKingCloudPatch(boss, patches.slice(0, CLOUD_LENGTH));
        attack.speed = Math.max(1, forwardSpeed ?? 30);
        for (let i = CLOUD_LENGTH; i < patches.length; i += CLOUD_LENGTH) {
          attack.pendingPatches.push(patches.slice(i, i + CLOUD_LENGTH));
        }
      }
      phase(boss, 'kingAttack', kingAttackDuration(attack, Math.max(1, forwardSpeed ?? 30)));
      return 'kingRelease';
    }
    case 'kingAttack': {
      const event = advanceKingAttack(boss, dt, player, previousX, (forwardSpeed ?? 30) * dt);
      if (event || !elapsed) return event;
      boss.kingAttack = null;
      if (++boss.kingCursor < boss.kingPatterns.length) return startKingPattern(boss);
      return finishAssault(boss);
    }
    case 'specialWarn': {
      const special = boss.special;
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
      if (!elapsed) return televisionPart;
      return startRound(boss, player);
    case 'warning':
      if (!elapsed) return null;
      if (boss.kind === 'laser') return fireLaser(boss, player);
      boss.missile = { kind: 'incoming', x: boss.x, z: boss.z };
      phase(boss, 'inbound', 1.40);
      return 'fire';
    case 'attack': return elapsed ? finishLaser(boss, player) : null;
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
    case 'vulnerable': return advanceWeakFlight(boss, dt, player, forwardSpeed) ?? televisionPart;
    case 'breakaway':
      boss.z = lerp(boss.fromZ, FAR_Z, 1 - (1 - clamp(boss.age / boss.duration, 0, 1)) ** 3);
      if (!elapsed) return televisionPart;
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
  if (kind === 'insect') return insectPrompt(boss);
  if (state === 'arrival') return { text: boss.guide };
  if (state.startsWith('tv')) return { text: state === 'tvStun'
    ? '连按任意键挣脱，进度 ' + boss.tvTaps + ' / ' + boss.tvRequired : '注意电视机的攻击动作' };
  if (state === 'victory') return { text: '目标击败' };
  if (boss.kingAttack) {
    const text = { flock: '鸟群来袭', clouds: '交替高云', tornado: '蛇形龙卷风' }[boss.kingAttack.kind];
    return { text };
  }
  if (boss.special) {
    const special = boss.special, info = SPECIALS[special.key];
    const hint = special.height === 'high' ? '保持低空' : special.height === 'low' ? '准备飞跃' : info.hint;
    return { text: info.name + ' ' + (special.beat + 1) + '/' + info.beats + '，' + hint };
  }
  if (kind === 'carrier') {
    if (boss.missile) return { text: '导弹飞向运输机' };
    if (state === 'carrierWeak') {
      const charge = clamp(boss.age / boss.duration, 0, 1);
      if (carrierCanLaunch(boss)) return { text: '运输机虚弱，现在开火', action: '发射导弹', key: 'F', charge };
      return { text: '运输机虚弱，还差 ' + (3 - boss.parts) + ' 个零件', charge };
    }
    if (state === 'carrierRecovery') return { text: '运输机受创，正在恢复' };
    const strike = boss.carrierStrike;
    const text = strike ? (strike.firing ? '甲板炮正在扫射' : '甲板炮锁定，离开紫色航道') :
      boss.parts >= 3 ? '零件已集齐，等待运输机虚弱' :
      '青框亮起时，从相邻航道横移肘击侦察机';
    return { text };
  }
  if (state === 'vulnerable') {
    const charge = clamp(boss.age / boss.duration, 0, 1);
    if (kind === 'television') {
      if (bossCanMelee(boss, player)) return { text: '可以肘击', action: '肘击', key: 'F', charge };
      return { text: boss.elbow?.pending ? '肘击中' : '靠近电视机', charge };
    }
    if (bossCanMelee(boss, player)) return { text: '已并飞，可以肘击', action: '肘击', key: 'F', charge };
    if (boss.elbow?.pending) return { text: '肘击中，保持并飞', charge };
    if (boss.duration - boss.age <= ELBOW_REQUIRED_TIME) return { text: '充能完成，即将拉开距离', charge };
    if (boss.z <= ELBOW_Z && Math.abs(player.y ?? 0) > 0.44) return { text: '回到巡航高度后再肘击', charge };
    const text = boss.z > ELBOW_Z
      ? kind === 'laser' ? '充能减速，从侧面追近' : '力竭减速，从侧面追近'
      : '贴近左侧或右侧的相邻航道';
    return { text, charge };
  }
  if (state === 'warning' || state === 'attack') {
    if (kind === 'laser') return { text: '激光 ' + (boss.salvo + 1) + ' / ' + LASER_PULSES + '，离开粉红航道' };
    return { text: '第一发，追踪导弹正在锁定' };
  }
  if (state === 'inbound') {
    const ready = bossCanParry(boss);
    return { text: boss.time < boss.earlyUntil ? '稍早了，等蓝光' : ready ? (boss.duration - boss.age <= PERFECT_PARRY_WINDOW ? '金环，完美弹反！' : '蓝环，可以弹反') : '等锁定框变蓝',
      action: '弹反', key: 'S', ready };
  }
  if (state === 'reflecting') return { text: (boss.perfectParry ? '完美弹反，双倍回击' : '弹反成功') + '，准备变道' };
  if (state === 'dodgeWarning' && boss.salvo === 1 && boss.reflectedHit) {
    return { text: '弹反已命中，躲避后续攻势' };
  }
  if (state === 'dodgeWarning' || state === 'dodge') {
    const index = boss.salvo + 1;
    const locked = boss.missile?.locked;
    return { text: '第 ' + index + ' 发，' + (locked ? '红色准星已锁定，变道或飞跃' : '红色导弹追踪中，等准星锁定') };
  }
  if (state === 'salvoEnd') return { text: boss.reflectedHit ? '武装机过热，回击命中' : '武装机过热，等待下一次弹反机会' };
  return { text: '对方正在拉开距离' };
}
