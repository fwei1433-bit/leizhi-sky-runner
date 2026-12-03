import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceBoss, bossCrushInsect, bossInsectParry, bossInsectStrike, createBoss } from '../src/bosses.js';
import { LANE_CENTERS } from '../src/config.js';
import { narrowInsectArena, redBugInReach } from '../src/insect-boss.js';

const STEP = 1 / 120;

function until(boss, player, condition) {
  for (let frame = 0; frame < 2400; frame++) {
    if (condition()) return;
    advanceBoss(boss, STEP, player);
  }
  assert.fail('Condition never reached in ' + boss.phase);
}

function center(player, lane) {
  player.x = LANE_CENTERS[lane];
  player.targetLane = lane;
}

test('red bugs break on a neighboring lane change at contact depth and four trigger the three-lane arena', () => {
  const boss = createBoss(20, () => 0.4);
  const player = { x: 0 };
  assert.equal(boss.maxHp, 100);
  assert.equal(narrowInsectArena(boss), false);
  until(boss, player, () => boss.phase === 'insectSwarm');
  for (let index = 0; index < 4; index++) {
    let red;
    until(boss, player, () => (red = boss.insect.bugs.find(redBugInReach)));
    center(player, red.lane);
    assert.equal(bossCrushInsect(boss, player, red.lane), false);
    center(player, red.lane === 0 ? 1 : red.lane - 1);
    assert.equal(bossCrushInsect(boss, { ...player, y: 1.5 }, red.lane), false);
    assert.equal(bossCrushInsect(boss, player, red.lane), true);
    assert.ok(boss.insect.bursts.some(burst => burst.seed === red.seed));
  }
  assert.equal(boss.phase, 'insectAnger');
  assert.equal(boss.insect.bugs.length, 0);
  until(boss, player, () => narrowInsectArena(boss));
  until(boss, player, () => boss.phase === 'insectShift');
  assert.ok(boss.z < 15);
});

test('black bugs on the player lane connect once as they cross the player plane', () => {
  const boss = createBoss(20, () => 0.2);
  const player = { x: 0, y: 0 };
  until(boss, player, () => boss.insect.bugs.some(bug => !bug.red));
  const bug = boss.insect.bugs.find(bug => !bug.red);
  boss.insect.bugs = [bug];
  center(player, bug.lane);
  bug.z = 0.05;
  assert.equal(bossCrushInsect(boss, { x: player.x + 2.5 }, bug.lane), false);
  assert.equal(advanceBoss(boss, STEP, player), 'insectBugHit');
  assert.equal(advanceBoss(boss, STEP, player), null);
});

test('mirrored attacks strike the lane beside the head and early or late parries fail', () => {
  const boss = createBoss(20, () => 0.7);
  const player = { x: 0 };
  boss.z = 6.3;
  const state = boss.insect;
  for (const [head, attack, side] of [[1, 2, 1], [3, 2, -1]]) {
    Object.assign(boss, { phase: 'insectShift', age: 0, duration: STEP });
    state.moveLane = head;
    advanceBoss(boss, STEP, player);
    assert.equal(boss.phase, 'insectLift');
    assert.deepEqual([state.headLane, state.attackLane, state.side], [head, attack, side]);
    center(player, attack);
    assert.equal(advanceBoss(boss, boss.duration, player), 'insectSlashHit');
  }
  until(boss, player, () => boss.phase === 'insectRamCoil');
  center(player, state.headLane);
  assert.equal(state.attackLane, state.headLane);
  assert.equal(bossInsectParry(boss, player), false);
  assert.equal(advanceBoss(boss, boss.duration, player), 'insectRam');
  center(player, state.headLane === 1 ? 2 : 1);
  assert.equal(bossInsectParry(boss, player), false);
  center(player, state.headLane);
  assert.equal(advanceBoss(boss, boss.duration, player), 'insectRamHit');
  assert.equal(bossInsectParry(boss, player), false);
});

test('three parries stun once, W preserves health across stuns and 30 HP switches tempo immediately', () => {
  const boss = createBoss(20, () => 0.4);
  const player = { x: 0 };
  Object.assign(boss, { phase: 'insectShift', age: 0, duration: 0.2, z: 6.3 });
  boss.insect.arena = 1;
  assert.equal(bossInsectStrike(boss), false);
  for (let index = 0; index < 3; index++) {
    until(boss, player, () => boss.phase === 'insectRam');
    center(player, boss.insect.headLane);
    assert.equal(bossInsectParry(boss, player), true);
    assert.equal(bossInsectParry(boss, player), false);
  }
  assert.equal(boss.phase, 'insectStun');
  assert.equal(boss.duration, 1.5);
  assert.equal(boss.hp, 100);
  for (let tap = 0; tap < 8; tap++) assert.equal(bossInsectStrike(boss), true);
  assert.equal(boss.hp, 92);
  advanceBoss(boss, 1.5, player);
  assert.equal(boss.insect.parries, 0);
  assert.equal(bossInsectStrike(boss), false);
  Object.assign(boss, { phase: 'insectStun', age: 0, duration: 1.5, hp: 31 });
  assert.equal(bossInsectStrike(boss), true);
  assert.equal(boss.hp, 30);
  assert.equal(boss.phase, 'insectRetreat');
  assert.equal(boss.insect.tier, 1);
  assert.equal(bossInsectStrike(boss), false);
  until(boss, player, () => boss.phase === 'insectSwarm');
  assert.equal(narrowInsectArena(boss), false);
  assert.equal(boss.insect.redKills, 0);
  Object.assign(boss, { phase: 'insectStun', age: 0, duration: 1.5, hp: 1 });
  assert.equal(bossInsectStrike(boss), true);
  assert.equal(advanceBoss(boss, boss.duration, player), 'victory');
});
