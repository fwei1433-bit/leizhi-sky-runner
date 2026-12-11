import { LANE_CENTERS, LANE_WIDTH, ROW_GAP } from './config.js';
import { clamp, easeInOutCubic, lerp } from './math.js';

const MIDDLE = [1, 2, 3];
const LANES = [0, ...MIDDLE, 4];
const FAR = 33;
const NEAR = 6.3;
const RED_REQUIRED = 4;
const PARRIES_REQUIRED = 3;
const RED_FRONT = 2.3;
const RED_BACK = -1.35;
const RAGE_BELOW_HP = 30;

export function createInsect() {
  return {
    bugs: [], bursts: [], redKills: 0, parries: 0, tier: 0, arena: 0,
    headLane: 2, attackLane: 2, side: 0, slashes: 0, nextWave: 0, redGap: 0, nextFastBug: 0,
    parryAt: -Infinity, strikeAt: -Infinity, angerAt: -Infinity,
    moveFrom: 0, moveAt: 0, moveLane: 2
  };
}

function atLane(x, lane) {
  return Math.abs(x - LANE_CENTERS[lane]) < LANE_WIDTH / 2;
}

function pick(list, random) {
  return list[Math.floor(random() * list.length)];
}

export function narrowInsectArena(boss) {
  return boss?.kind === 'insect' && boss.insect.arena >= 0.20;
}

export function redBugInReach(bug) {
  return bug.red && bug.z >= RED_BACK && bug.z <= RED_FRONT;
}

function moveTo(boss, lane) {
  Object.assign(boss.insect, { moveFrom: boss.x, moveAt: boss.time, moveLane: lane });
}

function moveHead(boss, duration) {
  const { moveFrom, moveAt, moveLane } = boss.insect;
  boss.x = lerp(moveFrom, LANE_CENTERS[moveLane], easeInOutCubic(clamp((boss.time - moveAt) / duration, 0, 1)));
}

function startSwarm(boss, phase) {
  boss.z = FAR;
  Object.assign(boss.insect, { nextWave: boss.time, redGap: 1, nextFastBug: boss.time });
  phase(boss, 'insectSwarm', Infinity);
}

function spawnWave(boss, player, forwardSpeed) {
  const state = boss.insect;
  const normalSpeed = state.tier ? 24 : 18;
  const origin = { z: FAR - 3, releasedAt: boss.time, originX: boss.x, speed: normalSpeed };
  const red = state.redGap >= 3 || (state.redGap > 0 && boss.random() < 0.58);
  state.redGap = red ? 0 : state.redGap + 1;
  let candidates = LANES.slice();
  if (red) {
    const playerLane = LANES.find(lane => atLane(player.x, lane)) ?? 2;
    const adjacent = LANES.filter(lane => Math.abs(playerLane - lane) === 1);
    const redLane = boss.random() < 0.72 ? pick(adjacent, boss.random) : pick(LANES, boss.random);
    const staging = redLane === playerLane ? pick(adjacent, boss.random) : redLane + Math.sign(playerLane - redLane);
    candidates = candidates.filter(lane => lane !== redLane && lane !== staging);
    state.bugs.push({ ...origin, lane: redLane, red: true, seed: boss.random() });
  }
  const fast = !red && boss.time >= state.nextFastBug && boss.random() < 0.28;
  if (fast) state.nextFastBug = boss.time + 0.65;
  const count = !fast && boss.random() < (state.tier ? 0.42 : 0.22) ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const [lane] = candidates.splice(Math.floor(boss.random() * candidates.length), 1);
    state.bugs.push({ ...origin, lane, red: false, fast, speed: fast ? normalSpeed * 1.62 : normalSpeed, seed: boss.random() });
  }
  // Leave room for one rendered frame before the three-row limit.
  const gap = state.tier ? lerp(1.9, 2.2, boss.random()) : lerp(2.15, 2.45, boss.random());
  state.nextWave = boss.time + gap * ROW_GAP / forwardSpeed;
}

export function hitRedBug(boss, player, nextLane, phase) {
  if (boss?.kind !== 'insect' || boss.phase !== 'insectSwarm') return false;
  const state = boss.insect;
  const index = state.bugs.findIndex(bug => bug.lane === nextLane && redBugInReach(bug) &&
    Math.abs(player.x - LANE_CENTERS[nextLane]) < LANE_WIDTH * 1.28 && !atLane(player.x, nextLane) &&
    (player.y ?? 0) < 1.15);
  if (index === -1) return false;
  const [bug] = state.bugs.splice(index, 1);
  state.bursts.push({ ...bug, at: boss.time });
  state.angerAt = boss.time;
  if (++state.redKills === RED_REQUIRED) {
    state.bugs.length = 0;
    moveTo(boss, 2);
    phase(boss, 'insectAnger', 0.66);
  }
  return true;
}

function reposition(boss, phase) {
  const state = boss.insect;
  const next = pick(MIDDLE.filter(lane => lane !== state.headLane), boss.random);
  moveTo(boss, next);
  phase(boss, 'insectShift', state.tier ? 0.21 : 0.34);
}

function pickAttack(boss, phase) {
  const state = boss.insect;
  state.headLane = state.moveLane;
  boss.x = LANE_CENTERS[state.headLane];
  if (state.slashes >= 2 || (state.slashes === 1 && boss.random() < 0.56)) {
    state.slashes = 0;
    state.attackLane = state.headLane;
    phase(boss, 'insectRamCoil', state.tier ? 0.225 : 0.30);
    return 'insectRamCue';
  }
  state.slashes++;
  state.attackLane = pick(MIDDLE.filter(lane => Math.abs(lane - state.headLane) === 1), boss.random);
  state.side = Math.sign(state.attackLane - state.headLane);
  phase(boss, 'insectLift', state.tier ? 0.9 : 1.1);
  return null;
}

export function parryInsect(boss, player, phase) {
  if (boss.phase !== 'insectRam' || boss.age >= boss.duration ||
      !atLane(player.x, boss.insect.attackLane)) return false;
  const state = boss.insect;
  state.parryAt = boss.time;
  if (++state.parries === PARRIES_REQUIRED) {
    boss.z = NEAR;
    phase(boss, 'insectStun', 1.5);
  } else {
    phase(boss, 'insectRebound', state.tier ? 0.21 : 0.30);
  }
  return true;
}

export function strikeInsect(boss, phase) {
  if (boss.phase !== 'insectStun' || boss.age >= boss.duration) return false;
  const state = boss.insect;
  state.strikeAt = boss.time;
  if (--boss.hp === 0) {
    phase(boss, 'victory', 0.95);
  } else if (boss.hp < RAGE_BELOW_HP && !state.tier) phase(boss, 'insectRage', 1.25);
  return true;
}

export function advanceInsect(boss, dt, player, previousX, phase, forwardSpeed = 24) {
  const state = boss.insect;
  const elapsed = boss.age >= boss.duration;
  const progress = clamp(boss.age / boss.duration, 0, 1);
  state.bursts = state.bursts.filter(burst => boss.time - burst.at < 0.48);
  switch (boss.phase) {
    case 'arrival':
      if (elapsed) startSwarm(boss, phase);
      break;
    case 'insectSwarm': {
      boss.x = Math.sin(boss.time * (state.tier ? 2.05 : 1.27)) * LANE_WIDTH * 1.24;
      if (boss.time >= state.nextWave) spawnWave(boss, player, forwardSpeed > 0 ? forwardSpeed : 24);
      const speed = state.tier ? 24 : 18;
      let hit = false;
      for (const bug of state.bugs) {
        const lastZ = bug.z;
        bug.z -= dt * (bug.speed ?? speed);
        if (!bug.red && lastZ >= 0 && bug.z < 0) {
          const x = lerp(previousX, player.x, lastZ / (lastZ - bug.z));
          if (Math.abs(x - LANE_CENTERS[bug.lane]) < LANE_WIDTH * 0.41 && (player.y ?? 0) < 1.05) {
            hit = true;
            bug.spent = true;
          }
        }
      }
      state.bugs = state.bugs.filter(bug => bug.z > -4 && !bug.spent);
      if (hit) return 'insectBugHit';
      break;
    }
    case 'insectAnger':
      moveHead(boss, 0.48);
      if (elapsed) phase(boss, 'insectApproach', 0.97);
      break;
    case 'insectApproach':
      state.arena = easeInOutCubic(progress);
      boss.z = lerp(FAR, NEAR, state.arena);
      if (elapsed) reposition(boss, phase);
      break;
    case 'insectShift':
      moveHead(boss, boss.duration);
      if (elapsed) return pickAttack(boss, phase);
      break;
    case 'insectLift':
      if (elapsed) {
        phase(boss, 'insectSlash', 0.13);
        return atLane(player.x, state.attackLane) ? 'insectSlashHit' : 'insectSlash';
      }
      break;
    case 'insectSlash':
      if (elapsed) phase(boss, 'insectClawRecover', state.tier ? 0.46 : 0.56);
      break;
    case 'insectClawRecover':
      if (elapsed) reposition(boss, phase);
      break;
    case 'insectRamCoil':
      boss.z = lerp(NEAR, NEAR + 2.05, progress ** 1.4);
      if (elapsed) {
        phase(boss, 'insectRam', state.tier ? 0.11 : 0.135);
        return 'insectRam';
      }
      break;
    case 'insectRam':
      boss.z = lerp(NEAR + 2.05, 1.16, progress ** 0.67);
      if (elapsed) {
        phase(boss, 'insectRebound', state.tier ? 0.21 : 0.30);
        if (atLane(player.x, state.attackLane)) return 'insectRamHit';
      }
      break;
    case 'insectRebound':
      boss.z = lerp(boss.fromZ, NEAR, easeInOutCubic(progress));
      if (elapsed) reposition(boss, phase);
      break;
    case 'insectStun':
      if (elapsed) {
        state.parries = 0;
        reposition(boss, phase);
      }
      break;
    case 'insectRage':
      if (elapsed) {
        Object.assign(state, { tier: 1, redKills: 0, parries: 0, slashes: 0 });
        boss.color = '#fa807d';
        moveTo(boss, 2);
        phase(boss, 'insectRetreat', 0.83);
      }
      break;
    case 'insectRetreat':
      state.arena = 1 - easeInOutCubic(progress);
      boss.z = lerp(NEAR, FAR, 1 - state.arena);
      moveHead(boss, boss.duration);
      if (elapsed) startSwarm(boss, phase);
      break;
    case 'victory':
      if (elapsed) return 'victory';
      break;
  }
  return null;
}

export function insectPrompt(boss) {
  switch (boss.phase) {
    case 'arrival':
    case 'insectSwarm':
    case 'insectAnger':
    case 'insectApproach':
    case 'insectRage':
    case 'insectRetreat':
    case 'victory': return {};
    case 'insectStun': return { action: '撞击', key: 'W' };
    default: return { action: '弹反', key: 'S' };
  }
}

export function insectPlayerFlight(boss, player) {
  if (boss?.kind !== 'insect') return null;
  const { strikeAt, parryAt } = boss.insect;
  const strike = (boss.time - strikeAt) / 0.09;
  const parry = (boss.time - parryAt) / 0.17;
  if (strike < 1 && strikeAt >= parryAt) {
    const z = 4.5 * (1 - strike ** 2);
    return { x: lerp(player.x, boss.x, z / 8), z };
  }
  if (parry < 1) return { x: player.x, z: 3.15 * (1 - parry ** 2) };
  return null;
}
