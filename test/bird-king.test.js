import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceBoss, bossAction, bossCanMelee, createBoss } from '../src/bosses.js';
import { bossTelegraph } from '../src/boss-telegraph.js';
import { advanceKingAttack, chooseKingPatterns, createKingAttack, kingCloudWingbeat, launchKingAttack, tornadoAt, tornadoCrossingTime } from '../src/bird-king.js';
import { BIRD_ENTRY_DISTANCE, LANE_CENTERS, LANE_WIDTH, ROW_GAP } from '../src/config.js';
import { birdAt, createBirdCell } from '../src/track.js';

test('each health tier releases its scheduled flock within seven seconds using ordinary bird cells', () => {
  let seed = 123;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (const [tier, count] of [10, 13, 17, 20].entries()) {
    const attack = createKingAttack('flock', tier, random);
    assert.equal(attack.flock.length, count);
    assert.ok(attack.flock.every((bird, i) =>
      bird.at >= 0 && bird.at < 7 && (!i || bird.at > attack.flock[i - 1].at)));
    const king = { kingRows: [], kingRecentBirdLanes: [], kingAttack: attack, age: 0 };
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

test('a bird cannot spawn on either of the last two lanes, even across flocks', () => {
  const recentBirdLanes = [3, 2];
  const king = { kingRows: [], kingRecentBirdLanes: recentBirdLanes.slice(), age: 7 };
  const all = recentBirdLanes.slice();
  for (let tier = 0; tier < 4; tier++) {
    king.kingAttack = createKingAttack('flock', tier, () => 0.79, 0, 34, {
      recentBirdLanes: king.kingRecentBirdLanes
    });
    advanceKingAttack(king, 1 / 60, { x: 0 }, 0, 0);
    all.push(...king.kingRows.map(row => row.cells[0].lane));
    king.kingRows.length = 0;
  }
  assert.equal(all.length, 62);
  assert.ok(all.slice(2).every((lane, i) => lane !== all[i] && lane !== all[i + 1]));
});

test('four high-cloud patches each have five rows and alternate sides', () => {
  for (const [tier, gap] of [5, 4, 4, 3].entries()) {
    for (const roll of [0.18, 0.81]) {
      const attack = createKingAttack('clouds', tier, () => roll);
      const rows = launchKingAttack(attack, () => roll);
      assert.equal(rows.length, 20);
      assert.ok(Math.abs(rows[5].depth - rows[4].depth - (gap + 1) * ROW_GAP) < 1e-9);
      for (const [index, row] of rows.entries()) {
        assert.equal(row.cells.length, attack.widths[Math.floor(index / 5)]);
        assert.ok(row.cells.every(cell => cell.type === 'tall'));
      }
      assert.ok(attack.widths.every(width => width === 3 || width === 4));
      assert.ok(attack.widths.every((width, i) => width !== 4 || attack.widths[i - 1] !== 4));
      const firstLanes = [0, 5, 10, 15].map(index => {
        const lanes = rows[index].cells.map(cell => cell.lane);
        return lanes[0] === 0 ? 'left' : 'right';
      });
      assert.notEqual(firstLanes[0], firstLanes[1]);
      assert.equal(firstLanes[0], firstLanes[2]);
      assert.equal(firstLanes[1], firstLanes[3]);
      const left = firstLanes[0] === 'left';
      assert.equal(left, roll < 0.5);
    }
  }
});

test('cloud width sampling covers every sequence without adjacent four-wide patches', () => {
  let seed = 98;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const sequences = new Set();
  let previous = 0;
  for (let i = 0; i < 160; i++) {
    const attack = createKingAttack('clouds', 2, random, 0, 34, { lastCloudWidth: previous });
    assert.ok(attack.widths.every((width, index) =>
      width !== 4 || (index === 0 ? previous : attack.widths[index - 1]) !== 4));
    sequences.add(attack.widths.join(''));
    previous = attack.widths.at(-1);
  }
  assert.equal(sequences.size, 8);
});

test('the second cloud wingbeat releases later without changing the world-space gap', () => {
  const boss = createBoss(15, () => 0.2);
  const attack = createKingAttack('clouds', 2, () => 0.2);
  Object.assign(boss, { phase: 'kingWindup', kingAttack: attack, age: 0, duration: attack.windup });
  const player = { x: 0, y: 0 };
  assert.equal(advanceBoss(boss, attack.windup, player, 40), 'kingRelease');
  assert.equal(boss.kingRows.length, 5);
  const firstStart = boss.kingRows[0].depth;
  const firstEnd = boss.kingRows.at(-1).depth;
  assert.ok(firstStart >= 50);
  assert.equal(boss.kingRows[0].cells[0].kingCloudAt, boss.time);
  boss.kingRows.length = 0;
  const strideTime = (5 + attack.gap) * ROW_GAP / 40;
  advanceBoss(boss, strideTime - 0.01, player, 40);
  assert.equal(boss.kingRows.length, 0);
  assert.ok(kingCloudWingbeat(boss).time < 0);
  assert.equal(advanceBoss(boss, 0.01, player, 40), 'kingCloudBeat');
  assert.equal(boss.kingRows.length, 5);
  assert.ok(Math.abs(boss.kingRows[0].depth - firstStart) < 1e-9);
  assert.equal(boss.kingRows[0].cells[0].kingCloudAt, boss.time);
  const secondStart = boss.kingRows[0].depth + strideTime * 40;
  assert.ok(Math.abs(secondStart - firstEnd - 5 * ROW_GAP) < 1e-9);
});

test('three tornadoes launch in succession and hit the independently selected lanes once', () => {
  const rolls = [0.2, 0.04, 0.1, 0.8, 0.93, 0.8, 0.2, 0.45, 0.1];
  const attack = createKingAttack('tornado', 3, () => rolls.shift(), 1, 34);
  assert.deepEqual(attack.tornadoes.map(tornado => tornado.destination), [-5, 5, 0]);
  const boss = { kingAttack: attack, age: 0 };
  const launches = [];
  for (const tornado of attack.tornadoes) {
    if (tornado.at > 0) {
      boss.age = tornado.at;
      assert.equal(advanceKingAttack(boss, 0.01, { x: 0 }, 0, 0.5), 'kingTornadoBeat');
      launches.push(boss.age);
    }
    const impact = tornadoCrossingTime(tornado);
    const point = tornadoAt(tornado, impact);
    assert.ok(Math.abs(point.z) < 1e-9);
    assert.equal(point.radius * 2, 2 * LANE_WIDTH);
    assert.ok(Math.abs(point.x - tornado.destination) < 1e-9);
    assert.ok(Math.abs(tornadoAt(tornado, 0).x - 1) < 1e-9);
  }
  assert.equal(launches.length, 2);
  for (const [index, tornado] of attack.tornadoes.entries()) {
    boss.age = tornado.at + tornadoCrossingTime(tornado) + 0.001;
    const evaded = index === 1;
    const x = evaded ? -5 : tornado.destination;
    assert.equal(advanceKingAttack(boss, 0.02, { x }, x, 0.5), evaded ? null : 'tornadoCollision');
    assert.equal(advanceKingAttack(boss, 0.02, { x: tornado.destination }, tornado.destination, 0.5), null);
  }
});

test('a round drafts two distinct attacks with all three possible pairs', () => {
  const pairs = [];
  for (const [first, next] of [[0, 0], [0, 0.9], [0.4, 0.9]]) {
    const rolls = [first, next];
    pairs.push(chooseKingPatterns(() => rolls.shift()));
  }
  assert.deepEqual(pairs, [['flock', 'clouds'], ['flock', 'tornado'], ['clouds', 'tornado']]);
});

test('bird king uses the two selected windups before opening an elbow window, without a lane overlay', () => {
  const boss = createBoss(15, () => 0.78);
  const player = { x: 0, y: 0 };
  const patterns = new Set();
  for (let i = 0; i < 1800 && boss.phase !== 'vulnerable'; i++) {
    advanceBoss(boss, 1 / 60, player, 35);
    if (boss.phase === 'kingWindup') patterns.add(boss.kingAttack.kind);
    if (boss.kingAttack?.kind === 'tornado') assert.equal(bossTelegraph(boss), null);
  }
  assert.deepEqual([...patterns], ['tornado', 'clouds']);
  assert.equal(boss.phase, 'vulnerable');
  player.x = LANE_CENTERS[boss.weakLane + 1];
  for (let i = 0; i < 320 && !bossCanMelee(boss, player); i++) advanceBoss(boss, 1 / 60, player, 35);
  assert.equal(bossAction(boss, player), 'elbow');
  for (let i = 0; i < 20; i++) advanceBoss(boss, 1 / 60, player, 35);
  assert.equal(boss.hp, 3);
});
