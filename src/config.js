export const LANE_COUNT = 5;
export const LANE_WIDTH = 2.5;
export const TRACK_HALF = LANE_COUNT * LANE_WIDTH / 2;
export const LANE_CENTERS = Array.from({ length: LANE_COUNT }, (_, i) => -TRACK_HALF + LANE_WIDTH * (i + 0.5));
export const CAM_DIST = 9.4;
export const PITCH = 0.46;
export const ROW_GAP = 5.6;
export const BIRD_ENTRY_DISTANCE = ROW_GAP * 9;
export const BIRD_ATTACK_DISTANCE = ROW_GAP * 2;
export const RENDER_Z = 128;
export const VIEW_AHEAD = 150;
export const JUMP_VELOCITY = 9.9;
export const GRAVITY = 23.5;
export const LOW_CLEAR_HEIGHT = 0.82;
export const HIGH_CLEAR_HEIGHT = 1.42;
export const LEVEL_SECONDS = 60;
export const LEVEL_COUNT = 20;
export const RECOVERY_TIME = 4.2;
export const INVULN_TIME = 1.05;
export const MAX_HP = 2;
export const MAGNET_TIME = 30;
export const SHIELD_TIME = 30;
export const BOOST_TIME = 5;
export const ROTOR_START_TIME = 0.45;
export const TAKEOFF_TIME = 2.85;
export const TAKEOFF_HEIGHT = 20;
export const CRASH_DIVE_TIME = 2.0;
export const DIFFICULTIES = Object.freeze({
  starter: {
    key: 'starter', name: '新手', tag: '入门练习', severity: 0,
    itemFactor: 1.38, baseSpeed: 16, maxSpeed: 25, timeToMaxSpeed: 180,
    obstacleFactor: 0.48, laneChangeChance: 0.4, birdStart: 200, birdGap: 94, stormStart: 13,
    fatalTallCloud: false, summary: '低速起飞，沿途有连续障碍'
  },
  easy: {
    key: 'easy', name: '悠闲', tag: '轻松巡航',
    severity: 0.24, itemFactor: 1.26,
    baseSpeed: 19, maxSpeed: 32, timeToMaxSpeed: 175,
    obstacleFactor: 0.68, laneChangeChance: 0.45, birdStart: 167, birdGap: 90, stormStart: 11,
    fatalTallCloud: false, summary: '每行障碍较少 · 撞云扣半血'
  },
  normal: {
    key: 'normal', name: '标准', tag: '均衡航程',
    severity: 0.54, itemFactor: 1.04,
    baseSpeed: 22, maxSpeed: 39, timeToMaxSpeed: 170,
    obstacleFactor: 0.9, laneChangeChance: 0.51, birdStart: 145, birdGap: 83, stormStart: 9,
    fatalTallCloud: false, summary: '连续障碍 · 撞云扣半血'
  },
  hard: {
    key: 'hard', name: '困难', tag: '高速飞行',
    severity: 0.97, itemFactor: 0.73,
    baseSpeed: 26, maxSpeed: 51, timeToMaxSpeed: 165,
    obstacleFactor: 1.28, laneChangeChance: 0.63, birdStart: 118, birdGap: 70, stormStart: 6,
    fatalTallCloud: true, summary: '更快升速 · 频繁变道 · 撞上高云会坠机'
  },
  expert: {
    key: 'expert', name: '极限', tag: '高压航线',
    severity: 1.28, itemFactor: 0.56,
    baseSpeed: 29, maxSpeed: 61, timeToMaxSpeed: 160,
    obstacleFactor: 1.57, laneChangeChance: 0.74, birdStart: 96, birdGap: 58, stormStart: 4,
    fatalTallCloud: true, summary: '最高航速 · 密集障碍与雷雨 · 补给稀少'
  }
});
export const DEFAULT_DIFFICULTY = 'normal';
export const STATE = Object.freeze({
  READY: 'ready',
  TAKEOFF: 'takeoff',
  PLAYING: 'playing',
  PAUSED: 'paused',
  CRASHING: 'crashing',
  OVER: 'over'
});
