import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceBoss, bossAction, bossCanMelee, createBoss } from '../src/bosses.js';
import { bossTelegraph } from '../src/boss-telegraph.js';
import { advanceKingAttack, createKingAttack, launchKingAttack, tornadoAt, tornadoCrossingTime } from '../src/bird-king.js';
import { BIRD_ENTRY_DISTANCE, LANE_CENTERS, ROW_GAP } from '../src/config.js';
import { birdAt, createBirdCell } from '../src/track.js';

test('each health tier releases its scheduled flock within seven seconds using ordinary bird cells', () => {
  let seed = 123;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (const [tier, count] of [10, 13, 17, 20].entries()) {
    const attack = createKingAttack('flock', tier, random);
    assert.equal(attack.flock.length, count);
    assert.ok(attack.flock.every((bird, i) =>
      bird.at >= 0 && bird.at < 7 && (!i || bird.at > attack.flock[i - 1].at)));
    const king = { kingRows: [], kingAttack: attack, age: 0 };
    for (let i = 1; i <= 420; i++) {
      king.age = i / 60;
      advanceKingAttack(king, 1 / 60, { x: 0 }, 0, 35 / 60);
    }
    assert.equal(king.kingRows.length, count);
    for (const { depth, cells: [cell] } of king.kingRows) {
      assert.ok(depth <= BIRD_ENTRY_DISTANCE && depth > BIRD_ENTRY_DISTANCE - 1);
      const ordinary = createBirdCell(cell.lane, () => cell.seed);
      cell.flightDirection = ordinary.flightDirection = 1;
      assert.deepEqual(birdAt(cell, 0, 5), birdAt(ordinary, 0, 5));
    }
  }
});

test('cloud patches use normal low clouds, five rows each and alternating sides', () => {
  for (const [tier, gap] of [6, 5, 4, 4].entries()) {
    for (const roll of [0.18, 0.81]) {
      const attack = createKingAttack('clouds', tier, () => roll);
      const rows = launchKingAttack(attack, () => roll);
      assert.equal(rows.length, 10);
      assert.ok(Math.abs(rows[5].depth - rows[4].depth - (gap + 1) * ROW_GAP) < 1e-9);
      for (const row of rows) {
        assert.equal(row.cells.length, tier >= 2 ? 4 : 3);
        assert.ok(row.cells.every(cell => cell.type === 'low'));
      }
      assert.notEqual(rows[0].cells[0].lane, rows[5].cells[0].lane);
    }
  }
});

test('the second cloud wingbeat releases later without changing the world-space gap', () => {
  const boss = createBoss(15, () => 0.2);
  const attack = createKingAttack('clouds', 2, () => 0.2);
  Object.assign(boss, { phase: 'kingWindup', kingAttack: attack, age: 0, duration: attack.windup });
  const player = { x: 0, y: 0 };
  assert.equal(advanceBoss(boss, attack.windup, player, 40), 'kingRelease');
  assert.equal(boss.kingRows.length, 5);
  const firstEnd = boss.kingRows.at(-1).depth;
  boss.kingRows.length = 0;
  advanceBoss(boss, 0.64, player, 40);
  assert.equal(boss.kingRows.length, 0);
  assert.equal(advanceBoss(boss, 0.09, player, 40), 'kingCloudBeat');
  assert.equal(boss.kingRows.length, 5);
  const secondStart = boss.kingRows[0].depth + 0.73 * 40;
  assert.ok(Math.abs(secondStart - firstEnd - 5 * ROW_GAP) < 1e-9);
});

test('tornado uses the same moving center to draw and sample its swept impact', () => {
  for (const evaded of [false, true]) {
    const attack = createKingAttack('tornado', 3, () => 0.2, 1, 34);
    const impact = tornadoCrossingTime(attack);
    const at = tornadoAt(attack, impact);
    assert.ok(Math.abs(at.z) < 1e-9);
    assert.ok(Math.abs(tornadoAt(attack, 0).x - 1) < 1e-9);
    const boss = { kingAttack: attack, age: impact + 0.01 };
    const x = evaded ? (at.x > 0 ? -4.9 : 4.9) : at.x;
    assert.equal(advanceKingAttack(boss, 0.02, { x }, x, 0.5), evaded ? null : 'tornadoCollision');
    assert.equal(advanceKingAttack(boss, 0.02, { x: at.x }, at.x, 0.5), null);
  }
});

test('bird king uses all three windups before opening an elbow window, without a lane overlay', () => {
  const boss = createBoss(15, () => 0.35);
  const player = { x: 0, y: 0 };
  const patterns = new Set();
  for (let i = 0; i < 1800 && boss.phase !== 'vulnerable'; i++) {
    advanceBoss(boss, 1 / 60, player, 35);
    if (boss.phase === 'kingWindup') patterns.add(boss.kingAttack.kind);
    if (boss.kingAttack?.kind === 'tornado') assert.equal(bossTelegraph(boss), null);
  }
  assert.deepEqual([...patterns], ['flock', 'clouds', 'tornado']);
  assert.equal(boss.phase, 'vulnerable');
  player.x = LANE_CENTERS[boss.weakLane + 1];
  for (let i = 0; i < 320 && !bossCanMelee(boss, player); i++) advanceBoss(boss, 1 / 60, player, 35);
  assert.equal(bossAction(boss, player), 'elbow');
  for (let i = 0; i < 20; i++) advanceBoss(boss, 1 / 60, player, 35);
  assert.equal(boss.hp, 3);
});
