import { LANE_CENTERS, LANE_COUNT, LANE_WIDTH, LOW_CLEAR_HEIGHT } from './config.js';
import { lerp } from './math.js';

export const TV_SHATTER_TIME = 0.58;

export function televisionInReach(boss, player) {
  return Math.hypot((boss.x - player.x) / 4, boss.z / 5.4) <= 1;
}

export function shatterTelevisionObjects(boss) {
  boss.tvBursts = [
    ...boss.tvParts.map(part => ({ ...part, gear: false })),
    ...boss.tvGears.map(gear => ({ ...gear, gear: true }))
  ];
  boss.tvParts.length = 0;
  boss.tvGears.length = 0;
  boss.tvPartTimer = 0.55;
}

export function televisionTap(boss) {
  if (boss?.phase !== 'tvStun' || boss.age >= boss.duration) return false;
  if (++boss.tvTaps < boss.tvRequired) return true;
  boss.tvEscapes++;
  boss.tvCleared = true;
  boss.age = boss.duration;
  return true;
}

export function startTelevision(boss, phase) {
  boss.tvVolley = 0;
  boss.tvSpawns = 0;
  phase(boss, 'tvGears', 4.85);
  return 'tvGearCue';
}

export function advanceTelevisionParts(boss, dt, player, previousX, speed) {
  if (boss.time - boss.hitAt < TV_SHATTER_TIME) return null;
  let event = null;
  const stunned = boss.phase === 'tvStun';
  boss.tvPartTimer -= dt;
  while (boss.tvPartTimer <= 0) {
    boss.tvPartTimer += 0.55 - (boss.maxHp - boss.hp) * 0.045;
    const lanes = LANE_CENTERS.map((_, lane) => lane);
    const count = 1 + Math.floor(boss.random() * 3);
    for (let i = 0; i < count; i++) {
      const [lane] = lanes.splice(Math.floor(boss.random() * lanes.length), 1);
      boss.tvParts.push({ lane, z: 34, seed: boss.random() });
    }
  }
  for (const part of boss.tvParts) {
    const before = part.z;
    part.z -= speed * dt * (stunned ? 0.44 : 1);
    if (before <= 0 || part.z > 0) continue;
    const t = before / (before - part.z);
    if (Math.abs(lerp(previousX, player.x, t) - LANE_CENTERS[part.lane]) < LANE_WIDTH * 0.43 &&
        lerp(boss.tvPreviousY ?? player.y ?? 0, player.y ?? 0, t) < LOW_CLEAR_HEIGHT) {
      part.hit = true;
      event = 'tvPartCollision';
    }
  }
  boss.tvParts = boss.tvParts.filter(part => !part.hit && part.z > -4);
  return event;
}

export function advanceTelevision(boss, dt, player, previousX, speed, phase, finish) {
  const priorY = boss.tvPreviousY ?? player.y ?? 0;
  const event = advanceTelevisionParts(boss, dt, player, previousX, speed);
  boss.tvPreviousY = player.y ?? 0;
  const stunned = boss.phase === 'tvStun';
  let result = event;
  for (const gear of boss.tvGears) {
    const { z } = gear;
    gear.z -= gear.speed * dt;
    if (z > 0 && gear.z <= 0) {
      const t = z / (z - gear.z);
      if (Math.abs(lerp(previousX, player.x, t) - LANE_CENTERS[gear.lane]) < LANE_WIDTH * 0.43 &&
          lerp(priorY, player.y ?? 0, t) < 1.25) result = 'gearCollision';
    }
  }
  boss.tvGears = boss.tvGears.filter(gear => gear.z > -6);

  if (boss.phase === 'tvGears') {
    const cadence = 0.78 - (boss.maxHp - boss.hp) * 0.07;
    if (boss.tvSpawns < 5 && boss.age >= 0.45 + boss.tvSpawns * cadence) {
      const lane = Math.floor(boss.random() * LANE_COUNT);
      boss.tvGears.push({ lane, z: boss.z - 2, speed: speed * 1.46, seed: boss.random(), thrownAt: boss.time });
      boss.tvSpawns++;
      if (!result) result = 'tvThrow';
    }
    if (boss.age >= boss.duration && !boss.tvGears.length) {
      phase(boss, 'tvSignal', 0.95);
      return result ?? 'tvSignal';
    }
  } else if (boss.phase === 'tvSignal' && boss.age >= boss.duration) {
    boss.tvTaps = 0;
    boss.tvCleared = false;
    boss.tvRequired = 8 + (boss.maxHp - boss.hp);
    phase(boss, 'tvStun', 2.7);
    return result ?? 'tvStun';
  } else if (stunned && boss.age >= boss.duration) {
    if (boss.tvEscapes >= 2) {
      boss.tvEscapes = 0;
      phase(boss, 'tvStatic', 0.85);
      return 'tvStatic';
    }
    startTelevision(boss, phase);
    return boss.tvCleared ? 'tvEscape' : 'tvStunCollision';
  } else if (boss.phase === 'tvStatic' && boss.age >= boss.duration) {
    return finish(boss);
  }
  return result;
}
