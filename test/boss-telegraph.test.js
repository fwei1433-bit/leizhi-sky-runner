import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceBoss, createBoss } from '../src/bosses.js';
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
  const boss = createBoss(10);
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
  Object.assign(boss, { phase: 'shockwave', duration: 0.96, age: 0 });
  assert.deepEqual(telegraphResponse(bossTelegraph(boss), player), { kind: 'jump', ready: false });
  boss.age = 0.59;
  assert.deepEqual(telegraphResponse(bossTelegraph(boss), player), { kind: 'jump', ready: true });
  boss.age = 0.94;
  assert.deepEqual(telegraphResponse(bossTelegraph(boss), player), { kind: 'jump', ready: false });
  const carrier = createBoss(20);
  carrier.special = { key: 'flak', beat: 0, height: 'high', lanes: [0, 1, 2, 3, 4] };
  assert.deepEqual(telegraphResponse(bossTelegraph(carrier), player), { kind: 'stayLow' });
});

test('ram and deck cannon cues remain aligned with the instant damage starts', () => {
  const ram = createBoss(15);
  const player = { x: 0, y: 0 };
  Object.assign(ram, { phase: 'attack', lanes: [1, 2, 3], age: 0, fromZ: 34, duration: 0.8 });
  const cue = bossTelegraph(ram);
  assert.equal(cue.active, false);
  assert.equal(advanceBoss(ram, cue.remaining - 0.002, player, 25), null);
  assert.equal(advanceBoss(ram, 0.004, player, 25), 'ramCollision');
  assert.equal(bossTelegraph(ram).resolved, true);

  const carrier = createBoss(20);
  Object.assign(carrier, { phase: 'patrol', time: 7, carrierStrike: { lanes: [1, 2], warnedAt: 7, impactAt: 8.22, firing: false } });
  assert.ok(Math.abs(bossTelegraph(carrier).remaining - 1.22) < 1e-9);
  advanceBoss(carrier, 1.19, player, 25);
  assert.equal(bossTelegraph(carrier).active, false);
  assert.equal(advanceBoss(carrier, 0.04, player, 25), 'carrierCollision');
  assert.equal(bossTelegraph(carrier).resolved, true);
});
