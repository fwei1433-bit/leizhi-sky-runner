import { LANE_CENTERS, LANE_WIDTH } from './config.js';
import { clamp, lerp } from './math.js';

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

export function advanceTelevision(boss, dt, player, previousX, speed, phase, finish) {
  const priorY = boss.tvPreviousY ?? player.y ?? 0;
  boss.tvPreviousY = player.y ?? 0;
  let event = null;
  const stunned = boss.phase === 'tvStun';
  boss.tvPartTimer -= dt;
  while (boss.tvPartTimer <= 0) {
    boss.tvPartTimer += 1.17;
    boss.tvParts.push({ lane: Math.floor(boss.random() * 5), z: 33, seed: boss.random() });
  }
  for (const part of boss.tvParts) {
    const before = part.z;
    part.z -= speed * dt * (stunned ? 0.44 : 1);
    if (before > 0 && part.z <= 0 && Math.abs(player.x - LANE_CENTERS[part.lane]) < 1.05) {
      part.collected = true;
      boss.parts++;
      event = 'tvPart';
    }
  }
  boss.tvParts = boss.tvParts.filter(part => !part.collected && part.z > -4);
  for (const gear of boss.tvGears) {
    const { z } = gear;
    gear.z -= gear.speed * dt;
    if (z > 0 && gear.z <= 0) {
      const t = z / (z - gear.z);
      if (Math.abs(lerp(previousX, player.x, t) - LANE_CENTERS[gear.lane]) < LANE_WIDTH * 0.43 &&
          lerp(priorY, player.y ?? 0, t) < 1.25) event = 'gearCollision';
    }
  }
  boss.tvGears = boss.tvGears.filter(gear => gear.z > -6);

  if (boss.phase === 'tvGears') {
    const cadence = 0.78 - (boss.maxHp - boss.hp) * 0.07;
    if (boss.tvSpawns < 5 && boss.age >= 0.45 + boss.tvSpawns * cadence) {
      const lane = Math.floor(boss.random() * 5);
      boss.tvGears.push({ lane, z: boss.z - 2, speed: speed * 1.46, seed: boss.random(), thrownAt: boss.time });
      boss.tvSpawns++;
      if (!event) event = 'tvThrow';
    }
    if (boss.age >= boss.duration && !boss.tvGears.length) {
      phase(boss, 'tvSignal', 0.95);
      return event ?? 'tvSignal';
    }
  } else if (boss.phase === 'tvSignal' && boss.age >= boss.duration) {
    boss.tvTaps = 0;
    boss.tvCleared = false;
    boss.tvRequired = 8 + (boss.maxHp - boss.hp);
    phase(boss, 'tvStun', 2.7);
    return event ?? 'tvStun';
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
  return event;
}
