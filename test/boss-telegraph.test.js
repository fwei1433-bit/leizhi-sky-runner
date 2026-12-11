import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceBoss, chooseLaserLanes, createBoss, LASER_FLASH_TIME, laserCadence } from '../src/bosses.js';
import { bossTelegraph, cueProgress, telegraphResponse } from '../src/boss-telegraph.js';
import { LANE_CENTERS } from '../src/config.js';

test('the laser alternates warning masks and only recommends an unblocked lane', () => {
  const boss = createBoss(5);
  const player = { x: 0, y: 0 };
  advanceBoss(boss, boss.duration, player, 25);
  const first = bossTelegraph(boss);
  assert.deepEqual(first.lanes, [0, 2, 4]);
  assert.equal(cueProgress(first), 0);
  const evade = telegraphResponse(first, player);
  assert.equal(evade.kind, 'side');
  assert.ok(!first.lanes.includes(evade.lane));
  advanceBoss(boss, boss.duration, player, 25);
  player.x = LANE_CENTERS[evade.lane];
  advanceBoss(boss, boss.duration, player, 25);
  const next = bossTelegraph(boss);
  assert.deepEqual(next.lanes, [1, 3]);
  assert.equal(next.beat, 1);
});

test('a tracking missile withholds directions until lock and parry uses the real input window', () => {
  const boss = Object.assign(createBoss(10), { kind: 'missile' });
  const player = { x: 0, y: 0 };
  Object.assign(boss, { phase: 'inbound', age: 0.65, duration: 1.4, time: 5 });
  assert.equal(bossTelegraph(boss).ready, false);
  boss.age = 1;
  assert.equal(bossTelegraph(boss).ready, true);
  boss.age = 1.3;
  assert.equal(bossTelegraph(boss).perfect, true);
  boss.earlyUntil = 6;
  assert.equal(bossTelegraph(boss).ready, false);
  Object.assign(boss, { phase: 'dodge', lanes: [2, 3], missile: { locked: false, clearance: 0.9 } });
  assert.equal(telegraphResponse(bossTelegraph(boss), player), null);
  boss.missile.locked = true;
  assert.equal(telegraphResponse(bossTelegraph(boss), player).lane, 1);
});

test('whole-track floor and ceiling attacks show different responses and floor attacks time the jump', () => {
  const boss = createBoss(15);
  const player = { x: 0, y: 0 };
  Object.assign(boss, { phase: 'specialWarn', duration: 0.96, age: 0, special: {key: 'flak', beat: 1, height: 'low', lanes: [0, 1, 2, 3, 4]} });
  assert.deepEqual(telegraphResponse(bossTelegraph(boss), player), { kind: 'jump', ready: false });
  boss.age = 0.59;
  assert.deepEqual(telegraphResponse(bossTelegraph(boss), player), { kind: 'jump', ready: true });
  boss.age = 0.94;
  assert.deepEqual(telegraphResponse(bossTelegraph(boss), player), { kind: 'jump', ready: false });
  const carrier = Object.assign(createBoss(20), { kind: 'carrier' });
  carrier.special = { key: 'flak', beat: 0, height: 'high', lanes: [0, 1, 2, 3, 4] };
  assert.deepEqual(telegraphResponse(bossTelegraph(carrier), player), { kind: 'stayLow' });
});

test('deck cannon cues remain aligned with the instant damage starts', () => {
  const player = { x: 0, y: 0 };
  const carrier = Object.assign(createBoss(20), { kind: 'carrier', z: 42 });
  Object.assign(carrier, { phase: 'patrol', time: 7, carrierStrike: { lanes: [1, 2], warnedAt: 7, impactAt: 8.22, firing: false } });
  assert.ok(Math.abs(bossTelegraph(carrier).remaining - 1.22) < 1e-9);
  advanceBoss(carrier, 1.19, player, 25);
  assert.equal(bossTelegraph(carrier).active, false);
  assert.equal(advanceBoss(carrier, 0.04, player, 25), 'carrierCollision');
  assert.equal(bossTelegraph(carrier).resolved, true);
});

test('late laser sequences vary while keeping a neighboring gap from every previous safe lane', () => {
  let seed = 98;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  let previous = [];
  const patterns = new Set();
  for (let i = 0; i < 120; i++) {
    const next = chooseLaserLanes(previous, i, random);
    assert.ok(next.length >= 1 && next.length <= 3);
    for (let lane = 0; lane < LANE_CENTERS.length; lane++) {
      if (previous.includes(lane)) continue;
      assert.ok(LANE_CENTERS.some((_, gap) => Math.abs(gap - lane) <= 1 && !next.includes(gap)));
    }
    if (i > 12) patterns.add(next.join(','));
    previous = next;
  }
  assert.ok(patterns.size > 12);
  assert.equal(laserCadence(0), 1.85);
  assert.ok(Math.abs(laserCadence(23) - 0.47) < 1e-9);
  assert.ok(laserCadence(12) < laserCadence(6));
});

test('laser fire samples the lanes once and keeps the original three possible body positions', () => {
  const boss = createBoss(5, () => 0.8);
  const player = { x: LANE_CENTERS[1], y: 0 };
  advanceBoss(boss, boss.duration, player, 25);
  assert.equal(boss.duration + LASER_FLASH_TIME, laserCadence(0));
  assert.equal(advanceBoss(boss, boss.duration - 0.001, player, 25), null);
  assert.equal(advanceBoss(boss, 0.002, player, 25), 'fire');
  assert.equal(boss.duration, LASER_FLASH_TIME);
  assert.ok(LANE_CENTERS.slice(1, 4).includes(boss.x));
  player.x = LANE_CENTERS[0];
  assert.equal(advanceBoss(boss, 0.04, player, 25), null);
  assert.equal(boss.hitPlayer, false, 'entering a lane after the instantaneous pulse does not cause a hit');
});

test('random laser salvos preferentially contain the player lane', () => {
  let seed = 2489;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const masks = Array.from({ length: 400 }, () => chooseLaserLanes([0, 4], 23, random, 2));
  assert.ok(masks.filter(mask => mask.includes(2)).length > 280);
  assert.ok(masks.some(mask => !mask.includes(2)));
  assert.ok(masks.every(mask => mask.length < 5));
});
