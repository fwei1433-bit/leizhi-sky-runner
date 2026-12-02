import { BIRD_ENTRY_DISTANCE, LANE_CENTERS, LANE_COUNT, ROW_GAP } from './config.js';
import { clamp, lerp } from './math.js';
import { createBirdCell } from './track.js';

export const KING_PATTERNS = ['flock', 'clouds', 'tornado'];
export const KING_FLOCK_TIME = 7;
export const CLOUD_LENGTH = 5;
const CLOUD_SECOND_DELAY = 0.71;
const CLOUD_START = 24;

export function kingTier(boss) {
  return clamp(boss.maxHp - boss.hp, 0, 3);
}

export function createKingAttack(kind, tier, random, x = 0, z = 34) {
  if (kind === 'flock') {
    const count = [10, 13, 17, 20][tier];
    const spacing = 6.9 / count;
    let previousLane = -1;
    const flock = Array.from({ length: count }, (_, index) => {
      const choices = LANE_CENTERS.map((_, lane) => lane).filter(lane => lane !== previousLane);
      const lane = choices[Math.floor(random() * choices.length)];
      previousLane = lane;
      return {
        at: 0.035 + (index + 0.18 + random() * 0.62) * spacing,
        cell: createBirdCell(lane, random)
      };
    });
    return { kind, windup: 1.08, flock, released: 0 };
  }
  if (kind === 'clouds') {
    const width = tier >= 2 ? 4 : 3;
    const gap = tier === 0 ? 6 : tier === 1 ? 5 : 4;
    return { kind, windup: 1.24, width, gap, leftFirst: random() < 0.5, traveled: 0, secondPatch: [] };
  }
  const amplitude = 4.55 + tier * 0.13;
  const direction = random() < 0.5 ? -1 : 1;
  return {
    kind, windup: 1.15, amplitude, direction, fromZ: z - 1.8,
    phase: Math.asin(clamp(x / amplitude, -1, 1)),
    period: [2.35, 2.17, 1.98, 1.81][tier],
    duration: 3.32 - tier * 0.11, radius: 1.25 + tier * 0.11,
    crossed: false
  };
}

export function tornadoAt(attack, time) {
  return {
    x: attack.amplitude * Math.sin(attack.phase + attack.direction * time * 2 * Math.PI / attack.period),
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
  for (let patch = 0; patch < 2; patch++) {
    const left = patch === 0 ? attack.leftFirst : !attack.leftFirst;
    const first = left ? 0 : LANE_COUNT - attack.width;
    for (let tile = 0; tile < CLOUD_LENGTH; tile++) {
      const depth = CLOUD_START + (patch * (CLOUD_LENGTH + attack.gap) + tile) * ROW_GAP;
      const cells = Array.from({ length: attack.width }, (_, i) =>
        ({ type: 'low', lane: first + i, seed: random() }));
      rows.push(row(depth, cells));
    }
  }
  return rows;
}

export function kingAttackDuration(attack, speed) {
  if (attack.kind === 'flock') return KING_FLOCK_TIME + BIRD_ENTRY_DISTANCE / speed + 0.2;
  if (attack.kind === 'clouds') {
    const last = CLOUD_START + (2 * CLOUD_LENGTH + attack.gap - 1) * ROW_GAP;
    return last / speed + 0.26;
  }
  return attack.duration + 0.25;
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
    }
    return null;
  }
  if (attack.kind === 'clouds') {
    attack.traveled += distanceStep;
    if (attack.secondPatch.length && boss.age >= CLOUD_SECOND_DELAY) {
      boss.kingRows.push(...attack.secondPatch.map(row => ({ ...row, depth: row.depth - attack.traveled })));
      attack.secondPatch.length = 0;
      return 'kingCloudBeat';
    }
    return null;
  }
  if (attack.crossed) return null;
  const crossing = tornadoCrossingTime(attack);
  if (boss.age < crossing) return null;
  attack.crossed = true;
  const fraction = clamp((crossing - (boss.age - dt)) / Math.max(0.001, dt), 0, 1);
  const position = tornadoAt(attack, crossing);
  return Math.abs(lerp(previousX, player.x, fraction) - position.x) < position.radius ? 'tornadoCollision' : null;
}
