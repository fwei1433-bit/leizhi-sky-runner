import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceBoss, bossAction, bossCanMelee, createBoss } from '../src/bosses.js';
import { televisionTap } from '../src/television.js';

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
  Object.assign(boss, { phase: 'tvStun', age: 0, duration: 2.7, tvParts: [part], tvTaps: 0, tvRequired: 8 });
  advanceBoss(boss, 0.5, player, 32);
  assert.ok(part.z > 0 && part.z < 12);
});

test('two successful mash escapes open a side-by-side elbow; timing out does not count', () => {
  const boss = createBoss(10, () => 0.5);
  const player = { x: 2.5, y: 0 };
  for (const successful of [true, false, true]) {
    Object.assign(boss, { phase: 'tvStun', age: 0, duration: 2.7, tvCleared: false, tvTaps: 0, tvRequired: 8 });
    if (successful) for (let i = 0; i < 8; i++) assert.equal(televisionTap(boss), true);
    else {
      boss.age = 2.69;
      assert.equal(advanceBoss(boss, 0.02, player, 32), 'tvStunCollision');
      assert.equal(boss.tvEscapes, 1);
      continue;
    }
    advanceBoss(boss, 0.01, player, 32);
  }
  assert.equal(boss.phase, 'tvStatic');
  advanceBoss(boss, 0.9, player, 32);
  for (let i = 0; i < 250 && !bossCanMelee(boss, player); i++) advanceBoss(boss, 1 / 60, player, 32);
  assert.equal(bossAction(boss, player), 'elbow');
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
