import { LEVEL_SECONDS, LEVEL_COUNT, ROW_GAP } from './config.js';
import { lerp } from './math.js';

const campaignStart = {
  severity: 0.12, baseSpeed: 18, maxSpeed: 27, rampSeconds: 58,
  obstacleFactor: 0.52, laneChangeChance: 0.33, birdStart: 200, birdGap: 100, stormStart: 14
};

// The old campaign scaled its first 15 levels between these two endpoints.
const oldLevel14Progress = 13 / 14;
const campaignPeak = {
  severity: lerp(0.54, 1.28, oldLevel14Progress),
  baseSpeed: lerp(23, 34, oldLevel14Progress),
  maxSpeed: lerp(35, 56, oldLevel14Progress),
  rampSeconds: lerp(50, 29, oldLevel14Progress),
  obstacleFactor: lerp(0.90, 1.57, oldLevel14Progress),
  laneChangeChance: lerp(0.51, 0.74, oldLevel14Progress),
  birdStart: lerp(145, 96, oldLevel14Progress),
  birdGap: lerp(83, 58, oldLevel14Progress),
  stormStart: lerp(9, 4, oldLevel14Progress)
};

export function getLevel(number) {
  const progress = (number - 1) / (LEVEL_COUNT - 1);
  const difficulty = progress ** 1.25;
  const profile = {};
  for (const [key, start] of Object.entries(campaignStart)) {
    profile[key] = lerp(start, campaignPeak[key], difficulty);
  }
  const finish = levelDistance(profile, LEVEL_SECONDS);
  const bigCoins = 10;
  const smallCoins = 45 + Math.round(75 * progress);
  return {
    ...profile, number, name: '第 ' + number + ' 关',
    highClouds: number >= 2, birds: number >= 3, lightning: number >= 5,
    fatalTallCloud: number >= 18,
    coins: bigCoins * 5 + smallCoins,
    bigCoins,
    highCoins: 6 + Math.round(6 * progress),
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
