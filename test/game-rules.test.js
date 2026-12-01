import assert from 'node:assert/strict';
import test from 'node:test';
import { DIFFICULTIES, GRAVITY, JUMP_VELOCITY, LANE_COUNT, LANE_WIDTH, ROW_GAP } from '../src/config.js';
import { createTrack, birdDirection, birdAt } from '../src/track.js';
import { getLevel, flightSpeed, levelDistance, levelStars } from '../src/levels.js';
import { coinPickupFraction } from '../src/coins.js';
import { LEVEL_ROUTE, projectMapPoint } from '../src/level-map.js';
import { createWeather, warningPulse } from '../src/weather.js';
import { activateField, chargeStrength, fieldStatus, resolveCharge, scheduleCharge } from '../src/lightning.js';

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

test('campaign map orders all 20 projected waypoints between the exact endpoints', () => {
  assert.equal(LEVEL_ROUTE.length, 20);
  assert.deepEqual(LEVEL_ROUTE[0], [33.6758833, -117.8723529]);
  assert.deepEqual(LEVEL_ROUTE.at(-1), [34.2118631, -119.0808475]);
  let previous = { x: 1, y: 1 };
  for (const coords of LEVEL_ROUTE) {
    const point = projectMapPoint(coords);
    assert.ok(point.x > 0 && point.y > 0);
    assert.ok(point.x < previous.x && point.y < previous.y);
    previous = point;
  }
});

test('endless tracks retain a floor route and favor low clouds', () => {
  for (const difficulty of Object.values(DIFFICULTIES)) {
    let high = 0, low = 0, birds = 0, big = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const track = createTrack(difficulty, seededRandom(seed));
      let previousSafeLane = 2;
      let visited = -1;
      for (let distance = 0; distance < 3800; distance += ROW_GAP * 2) {
        for (const row of track.advance(distance)) {
          if (row.index <= visited) continue;
          visited = row.index;
          assert.ok(Math.abs(row.safeLane - previousSafeLane) <= 1);
          assert.ok(!row.cells[previousSafeLane] || row.cells[previousSafeLane].type === 'bird');
          assert.ok(!row.cells[row.safeLane] || row.cells[row.safeLane].type === 'bird');
          previousSafeLane = row.safeLane;
          const bird = row.cells.find(cell => cell?.type === 'bird');
          if (bird) {
            birds++;
            assert.equal(bird.lane, row.safeLane);
            assert.equal(row.cells.filter(cell => !cell || cell.type === 'bird').length, 3);
            for (const lane of [bird.lane - 1, bird.lane + 1].filter(lane => lane >= 0 && lane < LANE_COUNT)) {
              assert.equal(row.cells[lane], null);
            }
          }
          high += row.cells.filter(cell => cell?.type === 'tall').length;
          low += row.cells.filter(cell => cell?.type === 'low').length;
          big += row.coins.filter(coin => coin.value === 5).length;
          assert.ok(row.items.every(item => ['shield', 'magnet', 'boost'].includes(item.kind)));
        }
      }
    }
    assert.ok(high / (high + low) >= 0.33 && high / (high + low) <= 0.49);
    assert.ok(birds > 0 && big > 0);
  }
});

test('bird travels one lane between takeoff and the exact row crossing', () => {
  const cell = { lane: 2, seed: 0.25 };
  assert.equal(birdDirection(2, -LANE_WIDTH), -1);
  assert.equal(birdDirection(2, LANE_WIDTH), 1);
  assert.equal(birdDirection(2, 0, () => 0.2), -1);
  assert.equal(birdDirection(2, 0, () => 0.8), 1);
  for (const direction of [-1, 1]) {
    cell.flightDirection = direction;
    assert.equal(birdAt(cell, ROW_GAP * 2).x, 0);
    assert.equal(birdAt(cell, ROW_GAP).x, direction * LANE_WIDTH / 2);
    assert.equal(birdAt(cell, 0).x, direction * LANE_WIDTH);
  }
});

test('every 60-second level has a clear finish and a fixed reachable coin budget', () => {
  assert.equal(getLevel(1).coins, 100);
  assert.equal(getLevel(20).coins, 300);
  assert.equal(getLevel(1).obstacleFactor, DIFFICULTIES.normal.obstacleFactor);
  for (const time of [0, 10, 30, 60]) {
    assert.equal(flightSpeed(getLevel(15), time), flightSpeed(DIFFICULTIES.expert, time));
  }
  for (const parameter of ['severity', 'obstacleFactor', 'laneChangeChance', 'birdGap', 'birdStart', 'stormStart']) {
    assert.equal(getLevel(15)[parameter], DIFFICULTIES.expert[parameter]);
  }

  for (let number = 1; number <= 20; number++) {
    const level = getLevel(number);
    if (number > 1) {
      const easier = getLevel(number - 1);
      assert.ok(level.coins > easier.coins);
      assert.ok(flightSpeed(level, 60) > flightSpeed(easier, 60));
    }
    assert.ok(Math.abs(levelDistance(level, 60) - level.finish) < 1e-8);
    assert.equal(level.lightning, number >= 5);
    for (let seed = 1; seed <= 20; seed++) {
      const track = createTrack(level, seededRandom(seed), level);
      let coins = 0, visited = -1, previousLane = 2;
      let lastHighCoin = -Infinity, highCoins = 0;
      for (let distance = 0; distance <= level.finish; distance += ROW_GAP) {
        for (const row of track.advance(distance)) {
          if (row.index <= visited) continue;
          visited = row.index;
          assert.ok(row.wz <= level.clearStart && row.items.length === 0);
          assert.ok(Math.abs(previousLane - row.safeLane) <= 1);
          for (const lane of [previousLane, row.safeLane]) {
            assert.ok(!row.cells[lane] || row.cells[lane].type === 'bird');
          }
          previousLane = row.safeLane;
          for (const coin of row.coins) {
            assert.equal(coin.lane, row.safeLane);
            if (coin.minAltitude > 0) {
              assert.ok(coin.minAltitude < JUMP_VELOCITY ** 2 / (2 * GRAVITY));
              assert.ok(row.wz - lastHighCoin >= level.maxSpeed * 2 * JUMP_VELOCITY / GRAVITY);
              lastHighCoin = row.wz;
              highCoins++;
            }
            coins += coin.value;
          }
          if (number === 1) assert.ok(row.cells.every(cell => !cell || cell.type === 'low'));
          if (number <= 2) assert.ok(row.cells.every(cell => cell?.type !== 'bird'));
        }
      }
      assert.equal(coins, level.coins);
      assert.equal(highCoins, level.highCoins);
    }
  }
  assert.deepEqual([69, 70, 89, 90, 99, 100].map(amount => levelStars(amount, 100)), [1, 2, 2, 3, 3, 4]);
});

test('coin pickups detect fast crossings and require the right lane and jump height', () => {
  assert.notEqual(coinPickupFraction(2.4, -2.4, 0, 0, { x: 0, y: 0 }, 0, 0), null);
  assert.equal(coinPickupFraction(2.4, -2.4, 0, 0, { x: 0, y: 0 }, 0, 1.6), null);
  assert.notEqual(coinPickupFraction(2.4, -2.4, 0, 1.4, { x: 0, y: 1.85 }, 0, 1.6), null);
  assert.equal(coinPickupFraction(2.4, -2.4, 2.5, 1.99, { x: 2.5, y: 1.99 }, 0, 1.6), null);
});

test('storms telegraph two damaging strikes closer together than lightning repair time', () => {
  for (const profile of Object.values(DIFFICULTIES)) {
    const weather = createWeather(profile, seededRandom(2));
    const strikes = [];
    for (let frame = 0; frame < 3600; frame++) {
      const now = frame / 60;
      weather.update(now, 1 / 60);
      if (!weather.stormy) assert.equal(weather.charge, null);
      if (weather.charge && resolveCharge(weather.charge, now, null) === 'strike') strikes.push(now);
    }
    assert.ok(strikes.length >= 2);
    assert.ok(strikes[1] - strikes[0] >= 3.2 && strikes[1] - strikes[0] < 6.2);
  }
  const charge = scheduleCharge(0, 0);
  assert.ok(warningPulse(charge, 2.9).beat - warningPulse(charge, 2.4).beat >
    warningPulse(charge, 0.5).beat - warningPulse(charge, 0).beat);
  const disabled = createWeather(getLevel(4), seededRandom(5), 60);
  disabled.update(50, 1);
  assert.equal(disabled.stormy, false);
});

test('field lasts 1.2 s and recharges for 2 s after expiring', () => {
  const field = activateField(null, 5);
  assert.equal(fieldStatus(field, 5).phase, 'active');
  assert.ok(Math.abs(fieldStatus(field, 5.6).progress - 0.5) < 1e-9);
  assert.equal(fieldStatus(field, 6.2).phase, 'recharging');
  assert.ok(Math.abs(fieldStatus(field, 7.2).progress - 0.5) < 1e-9);
  assert.equal(activateField(field, 8.19), field);
  assert.equal(fieldStatus(field, 8.2).phase, 'ready');
  assert.notEqual(activateField(field, 8.2), field);
});

test('a charge warns for 3 s, resolves once, and fades only if blocked', () => {
  const field = activateField(null, 5);
  const blocked = scheduleCharge(3, 0.4);
  assert.ok(Math.abs(blocked.strikeAt - blocked.warnsAt - 3) < 1e-9);
  assert.equal(chargeStrength(blocked, 3.4), 0);
  assert.ok(Math.abs(chargeStrength(blocked, 4.9) - 0.5) < 1e-9);
  assert.equal(resolveCharge(blocked, 6.39, field), null);
  // The update sees the strike after the grace period due to frame timing.
  assert.equal(resolveCharge(blocked, 6.43, field), 'blocked');
  assert.equal(resolveCharge(blocked, 6.44, field), null);
  assert.ok(chargeStrength(blocked, 6.45) > chargeStrength(blocked, 6.8));
  assert.equal(chargeStrength(blocked, 7), 0);

  const missed = scheduleCharge(3, 0.401);
  assert.equal(resolveCharge(missed, 6.44, field), 'strike');
  assert.equal(chargeStrength(missed, 6.44), 0);
  const late = scheduleCharge(3, 0.4);
  assert.equal(resolveCharge(late, 6.44, activateField(null, 6.41)), 'strike');
});
