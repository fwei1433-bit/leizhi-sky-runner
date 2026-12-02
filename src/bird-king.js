import { BIRD_ENTRY_DISTANCE, LANE_CENTERS, LANE_COUNT, LANE_WIDTH, ROW_GAP } from './config.js';
import { clamp, lerp } from './math.js';
import { createBirdCell } from './track.js';

export const KING_PATTERNS = ['flock', 'clouds', 'tornado'];
export const KING_FLOCK_TIME = 7;
export const CLOUD_LENGTH = 5;
export const KING_CLOUD_PATCHES = 4;
const CLOUD_START = 57;
export const KING_CLOUD_FORM_TIME = 0.64;

export function chooseKingPatterns(random) {
  const pool = KING_PATTERNS.slice();
  return [pool.splice(Math.floor(random() * pool.length), 1)[0],
    pool[Math.floor(random() * pool.length)]];
}

export function kingTier(boss) {
  return clamp(boss.maxHp - boss.hp, 0, 3);
}

export function createKingAttack(kind, tier, random, x = 0, z = 34, { lastCloudWidth = 0, recentBirdLanes = [] } = {}) {
  if (kind === 'flock') {
    const count = [10, 13, 17, 20][tier];
    const spacing = 6.9 / count;
    const recent = recentBirdLanes.slice(-2);
    const flock = Array.from({ length: count }, (_, index) => {
      const choices = LANE_CENTERS.map((_, lane) => lane).filter(lane => !recent.includes(lane));
      const lane = choices[Math.floor(random() * choices.length)];
      recent.push(lane);
      if (recent.length > 2) recent.shift();
      return {
        at: 0.035 + (index + 0.18 + random() * 0.62) * spacing,
        cell: createBirdCell(lane, random)
      };
    });
    return { kind, windup: 1.08, flock, released: 0 };
  }
  if (kind === 'clouds') {
    let previous = lastCloudWidth;
    const widths = Array.from({ length: KING_CLOUD_PATCHES }, () => {
      previous = previous !== 4 && random() < 0.5 ? 4 : 3;
      return previous;
    });
    const gap = [5, 4, 4, 3][tier];
    return {
      kind, windup: 1.24, widths, gap, leftFirst: random() < 0.5, traveled: 0,
      pendingPatches: [], released: 1
    };
  }
  const tornadoes = Array.from({ length: 3 }, (_, i) => {
    const direction = random() < 0.5 ? -1 : 1;
    const destination = LANE_CENTERS[Math.floor(random() * LANE_COUNT)];
    const tornado = {
      fromZ: z - 1.8, fromX: x, destination, direction, amplitude: 5.05 + tier * 0.04,
      at: i * [1.4, 1.25, 1.1, 0.98][tier],
      period: [2.35, 2.17, 1.98, 1.81][tier],
      duration: 3.32 - tier * 0.11, radius: LANE_WIDTH, crossed: false
    };
    const angle = Math.asin(clamp(destination / tornado.amplitude, -1, 1));
    const arrivalAngle = random() < 0.5 ? angle : Math.PI - angle;
    tornado.phase = arrivalAngle - direction * tornadoCrossingTime(tornado) * 2 * Math.PI / tornado.period;
    return tornado;
  });
  return { kind, windup: 1.15, direction: tornadoes[0].direction, tornadoes, released: 1 };
}

export function tornadoAt(attack, time) {
  const blend = clamp(time / 0.54, 0, 1);
  const wave = attack.amplitude * Math.sin(attack.phase + attack.direction * time * 2 * Math.PI / attack.period);
  return {
    x: lerp(attack.fromX, wave, blend ** 2 * (3 - 2 * blend)),
    z: lerp(attack.fromZ, -7, time / attack.duration),
    radius: attack.radius
  };
}

function row(depth, cells) {
  return { depth, cells, coins: [], items: [] };
}

export function launchKingAttack(attack, random) {
  if (attack.kind !== 'clouds') return [];
  const rows = [];
  for (let patch = 0; patch < KING_CLOUD_PATCHES; patch++) {
    const width = attack.widths[patch];
    const left = patch % 2 === 0 ? attack.leftFirst : !attack.leftFirst;
    const first = left ? 0 : LANE_COUNT - width;
    for (let tile = 0; tile < CLOUD_LENGTH; tile++) {
      const depth = CLOUD_START + (patch * (CLOUD_LENGTH + attack.gap) + tile) * ROW_GAP;
      const cells = Array.from({ length: width }, (_, i) =>
        ({ type: 'tall', lane: first + i, seed: random() }));
      rows.push(row(depth, cells));
    }
  }
  return rows;
}

export function releaseKingCloudPatch(boss, patch, traveled = 0) {
  for (const { depth, cells, ...row } of patch) {
    boss.kingRows.push({
      ...row, depth: depth - traveled,
      cells: cells.map(cell => ({ ...cell, kingCloudAt: boss.time }))
    });
  }
}

export function kingCloudWingbeat(boss) {
  const attack = boss.kingAttack;
  if (attack?.kind !== 'clouds') return null;
  const stride = (CLOUD_LENGTH + attack.gap) * ROW_GAP;
  const index = boss.phase === 'kingWindup' ? 0 : clamp(Math.round(attack.traveled / stride), 0, KING_CLOUD_PATCHES - 1);
  const time = boss.phase === 'kingWindup' ? boss.age - boss.duration : (attack.traveled - index * stride) / attack.speed;
  if (time < -0.44 || time > KING_CLOUD_FORM_TIME) return null;
  const left = index % 2 === 0 ? attack.leftFirst : !attack.leftFirst;
  const width = attack.widths[index];
  const center = (left ? -1 : 1) * (LANE_COUNT - width) * LANE_WIDTH / 2;
  return { time, side: left ? -1 : 1, center, width, depth: CLOUD_START - Math.max(0, time) * (attack.speed || 0) };
}

export function kingAttackDuration(attack, speed) {
  if (attack.kind === 'flock') return KING_FLOCK_TIME + BIRD_ENTRY_DISTANCE / speed + 0.2;
  if (attack.kind === 'clouds') {
    const last = CLOUD_START + (KING_CLOUD_PATCHES * CLOUD_LENGTH + (KING_CLOUD_PATCHES - 1) * attack.gap - 1) * ROW_GAP;
    return last / speed + 0.26;
  }
  const last = attack.tornadoes.at(-1);
  return last.at + last.duration + 0.25;
}

export function tornadoCrossingTime(attack) {
  return attack.duration * attack.fromZ / (attack.fromZ + 7);
}

export function advanceKingAttack(boss, dt, player, previousX, distanceStep) {
  const attack = boss.kingAttack;
  if (attack.kind === 'flock') {
    while (attack.released < attack.flock.length && attack.flock[attack.released].at <= boss.age) {
      const bird = attack.flock[attack.released++];
      const step = clamp((boss.age - bird.at) / Math.max(0.001, dt), 0, 1);
      boss.kingRows.push(row(BIRD_ENTRY_DISTANCE - step * distanceStep, [bird.cell]));
      const recent = boss.kingRecentBirdLanes;
      recent.push(bird.cell.lane);
      if (recent.length > 2) recent.shift();
    }
    return null;
  }
  if (attack.kind === 'clouds') {
    attack.traveled += distanceStep;
    let released = false;
    const stride = (CLOUD_LENGTH + attack.gap) * ROW_GAP;
    while (attack.pendingPatches.length && attack.traveled + 1e-8 >= attack.released * stride) {
      releaseKingCloudPatch(boss, attack.pendingPatches.shift(), attack.traveled);
      attack.released++;
      released = true;
    }
    return released ? 'kingCloudBeat' : null;
  }

  let event = null;
  while (attack.released < attack.tornadoes.length && boss.age >= attack.tornadoes[attack.released].at) {
    attack.released++;
    event = 'kingTornadoBeat';
  }
  for (const tornado of attack.tornadoes) {
    const crossing = tornado.at + tornadoCrossingTime(tornado);
    if (tornado.crossed || boss.age < crossing) continue;
    tornado.crossed = true;
    const fraction = clamp((crossing - (boss.age - dt)) / Math.max(0.001, dt), 0, 1);
    const position = tornadoAt(tornado, crossing - tornado.at);
    if (Math.abs(lerp(previousX, player.x, fraction) - position.x) < position.radius) event = 'tornadoCollision';
  }
  return event;
}
