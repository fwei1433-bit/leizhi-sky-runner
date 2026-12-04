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
  assert.equal(boss.maxHp, 50);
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
    assert.equal(boss.elbow.direction, Math.sign(LANE_CENTERS[red.lane] - player.x));
    assert.ok(boss.insect.bursts.some(burst => burst.seed === red.seed));
  }
  assert.equal(boss.phase, 'insectAnger');
  assert.equal(boss.insect.bugs.length, 0);
  until(boss, player, () => narrowInsectArena(boss));
  until(boss, player, () => boss.phase === 'insectShift');
  assert.ok(boss.z < 15);
});

test('red bug elbows mirror to the struck side and only start on a hit', () => {
  for (const direction of [-1, 1]) {
    const boss = createBoss(20);
    const player = { x: 0, y: 0 };
    const lane = 2 + direction;
    boss.phase = 'insectSwarm';
    boss.insect.bugs.push({ lane, z: 8, red: true, seed: 0.4 });
    assert.equal(bossCrushInsect(boss, player, lane), false);
    assert.equal(boss.elbow, null);
    boss.insect.bugs[0].z = 0.6;
    assert.equal(bossCrushInsect(boss, player, lane), true);
    assert.equal(boss.elbow.direction, direction);
    assert.ok(boss.time > boss.elbow.at && boss.time < boss.elbow.at + boss.elbow.duration);
  }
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

test('a claw can target the head lane and locks its warning through the dodge window', () => {
  for (const [head, side, tier] of [[1, 1, 0], [3, -1, 1]]) {
    const boss = createBoss(20, () => 0.25);
    const player = { x: 0 };
    Object.assign(boss, { phase: 'insectShift', age: 0, duration: STEP, z: 6.3 });
    Object.assign(boss.insect, { moveLane: head, tier });
    center(player, head);
    assert.equal(advanceBoss(boss, STEP, player), null);
    assert.equal(boss.phase, 'insectLift');
    assert.equal(boss.insect.side, side);
    assert.ok(boss.duration >= 0.9);
    assert.equal(advanceBoss(boss, boss.duration - STEP, player), null);
    assert.equal(boss.insect.attackLane, head);
    center(player, head + side);
    assert.equal(advanceBoss(boss, 2 * STEP, player), 'insectSlash');
    assert.equal(advanceBoss(boss, boss.duration, player), null);
    assert.equal(boss.phase, 'insectClawRecover');
    assert.ok(boss.duration >= 0.45);
  }
});

test('three parries stun once, W preserves health across stuns and 15 HP switches tempo immediately', () => {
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
  assert.equal(boss.hp, 50);
  for (let tap = 0; tap < 8; tap++) assert.equal(bossInsectStrike(boss), true);
  assert.equal(boss.hp, 42);
  advanceBoss(boss, 1.5, player);
  assert.equal(boss.insect.parries, 0);
  assert.equal(bossInsectStrike(boss), false);
  Object.assign(boss, { phase: 'insectStun', age: 0, duration: 1.5, hp: 16 });
  assert.equal(bossInsectStrike(boss), true);
  assert.equal(boss.hp, 15);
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
