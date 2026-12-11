import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceBoss, bossAction, bossCanMelee, createBoss, ELBOW_IMPACT_TIME } from '../src/bosses.js';
import { televisionTap, TV_SHATTER_TIME } from '../src/television.js';

test('the television launches faster fixed-lane gears and keeps slower parts moving during stun', () => {
  const boss = createBoss(10, () => 0.15);
  const player = { x: 5, y: 0 };
  advanceBoss(boss, boss.duration, player, 32);
  assert.equal(boss.phase, 'tvGears');
  advanceBoss(boss, 0.46, player, 32);
  const gear = boss.tvGears[0], lane = gear.lane, start = gear.z;
  advanceBoss(boss, 0.12, player, 32);
  assert.equal(gear.lane, lane);
  assert.ok(start - gear.z > 32 * 0.12);
  const part = { lane: 0, z: 12 };
  Object.assign(boss, { phase: 'tvStun', age: 0, duration: 2.7, tvParts: [part], tvTaps: 0 });
  advanceBoss(boss, 0.5, player, 32);
  assert.ok(part.z > 0 && part.z < 12);
});

test('five taps break each stun at every health tier, and two escapes open the elbow window', () => {
  const boss = createBoss(10, () => 0.5);
  const player = { x: 2.5, y: 0 };
  for (const [health, successful] of [[4, true], [2, false], [1, true]]) {
    Object.assign(boss, { phase: 'tvSignal', age: 0, duration: 0.95, hp: health });
    advanceBoss(boss, 0.95, player, 32);
    assert.equal(boss.phase, 'tvStun');
    for (let i = 0; i < 4; i++) assert.equal(televisionTap(boss), true);
    assert.equal(boss.tvCleared, false);
    if (!successful) {
      boss.age = boss.duration - 0.01;
      assert.equal(advanceBoss(boss, 0.02, player, 32), 'tvStunCollision');
      assert.equal(boss.tvEscapes, 1);
      continue;
    }
    assert.equal(televisionTap(boss), true);
    assert.equal(boss.tvCleared, true);
    assert.equal(televisionTap(boss), false);
    advanceBoss(boss, 0.01, player, 32);
  }
  assert.equal(boss.phase, 'tvStatic');
  advanceBoss(boss, 0.9, player, 32);
  for (let i = 0; i < 250 && !bossCanMelee(boss, player); i++) advanceBoss(boss, 1 / 60, player, 32);
  assert.equal(bossAction(boss, player), 'elbow');
});

test('a nearby television can be elbowed without lining up, and all hazards shatter on impact', () => {
  const boss = createBoss(10, () => 0.25);
  const player = { x: 0, y: 1.3 };
  Object.assign(boss, { phase: 'vulnerable', age: 4.99, duration: 5, z: 6 });
  boss.tvParts.push({ lane: 2, z: 0.8, seed: 0.2 }, { lane: 4, z: 28, seed: 0.3 });
  boss.tvGears.push({ lane: 0, z: 12, seed: 0.4, speed: 44, thrownAt: 0 });
  assert.equal(bossAction(boss, player), null);
  assert.equal(boss.tvParts.length + boss.tvGears.length, 3);

  boss.z = 4.2;
  assert.equal(bossAction(boss, player), 'elbow');
  assert.ok(boss.elbow.direction);
  assert.equal(boss.tvParts.length + boss.tvGears.length, 3, 'the windup does not clear hazards');
  assert.equal(advanceBoss(boss, ELBOW_IMPACT_TIME + 0.01, { x: 4.8, y: 0 }, 30), 'bossHit');
  assert.equal(boss.hp, 3);
  assert.equal(boss.tvParts.length + boss.tvGears.length, 0);
  assert.deepEqual(boss.tvBursts.map(({ lane, z, gear }) => [lane, z, gear]), [
    [2, 0.8, false], [4, 28, false], [0, 12, true]
  ]);
  advanceBoss(boss, 0.1, player, 30);
  assert.equal(boss.tvParts.length, 0);
  assert.equal(boss.tvBursts.length, 3);
  advanceBoss(boss, TV_SHATTER_TIME, player, 30);
  assert.equal(boss.tvBursts.length, 0);
  advanceBoss(boss, 0.6, player, 30);
  assert.ok(boss.tvParts.length > 0);
});

test('the television does not cause body damage at melee distance and shatters hazards on the final hit', () => {
  const boss = createBoss(10, () => 0.2);
  const player = { x: 0, y: 0 };
  Object.assign(boss, { phase: 'vulnerable', age: 2, duration: 5, hp: 1, z: 0.6 });
  boss.tvParts.push({ lane: 0, z: 6, seed: 0.2 });
  assert.equal(advanceBoss(boss, 0.01, player, 30), null);
  assert.equal(bossAction(boss, player), 'elbow');
  assert.equal(advanceBoss(boss, ELBOW_IMPACT_TIME + 0.01, player, 30), 'bossHit');
  assert.equal(boss.phase, 'victory');
  assert.equal(boss.tvBursts.length, 1);
  assert.equal(boss.tvParts.length, 0);
  advanceBoss(boss, TV_SHATTER_TIME + 0.01, player, 30);
  assert.equal(boss.tvBursts.length, 0);
});

test('parts spawn in groups of one to three distinct lanes and hurt on contact', () => {
  for (const [roll, count] of [[0.1, 1], [0.45, 2], [0.9, 3]]) {
    const boss = createBoss(10, () => roll);
    boss.tvPartTimer = 0;
    const player = { x: 0, y: 0 };
    advanceBoss(boss, 0.01, player, 30);
    assert.equal(boss.tvParts.length, count);
    assert.equal(new Set(boss.tvParts.map(part => part.lane)).size, count);
  }
  for (const phase of ['tvGears', 'tvStun']) {
    const boss = createBoss(10, () => 0.1);
    Object.assign(boss, { phase, age: 0, duration: 2, tvParts: [{ lane: 2, z: 0.13 }] });
    assert.equal(advanceBoss(boss, 0.02, { x: 0, y: 0 }, 30), 'tvPartCollision');
    assert.equal(boss.parts, 0);
  }
});
