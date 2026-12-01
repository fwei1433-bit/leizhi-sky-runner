import { DIFFICULTIES, LEVEL_SECONDS, LEVEL_COUNT, ROW_GAP } from './config.js';
import { lerp } from './math.js';

const firstLevelSpeed = { baseSpeed: 23, maxSpeed: 35, rampSeconds: 50 };
const fifteenthLevelSpeed = { baseSpeed: 34, maxSpeed: 56, rampSeconds: 29 };

export function getLevel(number) {
  const normal = DIFFICULTIES.normal;
  const expert = DIFFICULTIES.expert;
  const progress = Math.min((number - 1) / 14, 1);
  const late = Math.max(0, (number - 15) / 5);
  const totalProgress = (number - 1) / (LEVEL_COUNT - 1);
  const profile = {
    severity: lerp(normal.severity, expert.severity, progress) + 0.19 * late,
    baseSpeed: lerp(firstLevelSpeed.baseSpeed, fifteenthLevelSpeed.baseSpeed, progress) + 5 * late,
    maxSpeed: lerp(firstLevelSpeed.maxSpeed, fifteenthLevelSpeed.maxSpeed, progress) + 10 * late,
    rampSeconds: lerp(firstLevelSpeed.rampSeconds, fifteenthLevelSpeed.rampSeconds, progress) - 5 * late,
    obstacleFactor: lerp(normal.obstacleFactor, expert.obstacleFactor, progress) + 0.2 * late,
    laneChangeChance: lerp(normal.laneChangeChance, expert.laneChangeChance, progress) + 0.07 * late,
    birdStart: lerp(normal.birdStart, expert.birdStart, progress) - 12 * late,
    birdGap: lerp(normal.birdGap, expert.birdGap, progress) - 10 * late,
    stormStart: lerp(normal.stormStart, expert.stormStart, progress) - late,
  };
  const finish = levelDistance(profile, LEVEL_SECONDS);
  return {
    ...profile, number, name: '第 ' + number + ' 关',
    highClouds: number >= 2, birds: number >= 3, lightning: number >= 5,
    fatalTallCloud: number >= 11,
    coins: 100 + Math.round(200 * totalProgress),
    bigCoins: 6 + Math.floor(8 * totalProgress),
    highCoins: 9 + Math.round(9 * totalProgress),
    finish, clearStart: finish - ROW_GAP * 7
  };
}

export function flightSpeed(profile, seconds) {
  const { baseSpeed, maxSpeed, timeToMaxSpeed, rampSeconds } = profile;
  if (timeToMaxSpeed) return lerp(baseSpeed, maxSpeed, Math.min(seconds / timeToMaxSpeed, 1));
  return baseSpeed - (maxSpeed - baseSpeed) * Math.expm1(-seconds / rampSeconds);
}

export function levelDistance(profile, seconds) {
  const { baseSpeed, maxSpeed, timeToMaxSpeed, rampSeconds } = profile;
  if (timeToMaxSpeed) {
    const accelerating = Math.min(seconds, timeToMaxSpeed);
    const averageSpeed = (baseSpeed + flightSpeed(profile, accelerating)) / 2;
    return averageSpeed * accelerating + maxSpeed * (seconds - accelerating);
  }
  return maxSpeed * seconds + (maxSpeed - baseSpeed) * rampSeconds * Math.expm1(-seconds / rampSeconds);
}

export function levelStars(collected, total) {
  if (collected >= total) return 4;
  if (collected * 10 >= total * 9) return 3;
  if (collected * 10 >= total * 7) return 2;
  return 1;
}

export function loadLevelStars() {
  try {
    const saved = JSON.parse(localStorage.getItem('skyRunnerLevelStars') ?? '[]');
    return Array.from({ length: LEVEL_COUNT }, (_, i) => {
      const stars = saved?.[i];
      return Number.isInteger(stars) && stars >= 1 && stars <= 4 ? stars : 0;
    });
  } catch (_) {
    return Array(LEVEL_COUNT).fill(0);
  }
}

export function saveLevelStars(stars) {
  try { localStorage.setItem('skyRunnerLevelStars', JSON.stringify(stars)); } catch (_) {}
}
