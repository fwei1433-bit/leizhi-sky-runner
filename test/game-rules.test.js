import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DIFFICULTIES, GRAVITY, JUMP_VELOCITY, LANE_COUNT, LANE_WIDTH, ROW_GAP,
  BIRD_ENTRY_DISTANCE, BIRD_ATTACK_DISTANCE
} from '../src/config.js';
import { createTrack, birdDirection, birdAt } from '../src/track.js';
import { checkTrackPaths, jumpWindow, routeQuota, trackTimeline } from '../src/track-paths.js';
import { getLevel, flightSpeed, levelDistance, levelStars } from '../src/levels.js';
import { coinPickupFraction } from '../src/coins.js';
import { LEVEL_ROUTE, projectMapPoint } from '../src/level-map.js';
import { createWeather, warningPulse } from '../src/weather.js';
import { activateField, chargeCountdown, chargeStrength, fieldStatus, resolveCharge, scheduleCharge, FIELD_TIME } from '../src/lightning.js';
import { BOSSES } from '../src/bosses.js';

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
    assert.equal(birdAt(cell, BIRD_ATTACK_DISTANCE).x, 0);
    assert.equal(birdAt(cell, BIRD_ATTACK_DISTANCE / 2).x, direction * LANE_WIDTH / 2);
    assert.equal(birdAt(cell, 0).x, direction * LANE_WIDTH);
  }
});

test('track segments limit cloud stacks and connect both a jump route and a ground route', () => {
  const profiles = [...Object.values(DIFFICULTIES), ...Array.from({ length: 20 }, (_, i) => getLevel(i + 1))];
  assert.deepEqual(Object.values(DIFFICULTIES).map(routeQuota), [5, 4, 3, 2, 1]);
  for (const profile of profiles) {
    for (const seed of [7, 29, 271]) {
      const track = createTrack(profile, seededRandom(seed), profile.number ? profile : null);
      const segments = [];
      const cloudRuns = Array(LANE_COUNT).fill(0);
      let lastIndex = -1;
      const end = profile.finish ?? levelDistance(profile, profile.timeToMaxSpeed + 20);
      for (let distance = 0; distance < end; distance += ROW_GAP * 3) {
        for (const row of track.advance(distance)) {
          if (row.index <= lastIndex) continue;
          lastIndex = row.index;
          if (row.segmentStart) segments.push([]);
          segments.at(-1).push(row);
          assert.ok(row.cells.filter(Boolean).length <= 4);
          row.cells.forEach((cell, lane) => {
            cloudRuns[lane] = cell && cell.type !== 'bird' ? cloudRuns[lane] + 1 : 0;
            assert.ok(cloudRuns[lane] <= 2, `cloud stack on lane ${lane}, row ${row.index}`);
          });
        }
      }

      let entryLane = 2;
      for (const segment of segments) {
        const timeline = trackTimeline(profile, segment[0].wz, segment.length);
        const exitLane = segment.at(-1).safeLane;
        const proof = checkTrackPaths(segment, timeline, entryLane, exitLane, routeQuota(profile));
        assert.equal(proof.count, routeQuota(profile));
        assert.ok(proof.ground && proof.jumped);
        const hasIsolatedJump = segment.some((row, i) => {
          const span = jumpWindow(timeline, i);
          if (!span) return false;
          return row.cells.some((cell, lane) => cell && cell.type !== 'bird' && Math.abs(lane - row.safeLane) === 1 &&
            segment.slice(span.first, span.last + 1).every(other =>
              other.safeLane === row.safeLane && (other === row || !other.cells[lane]) &&
              !other.cells.some(candidate => candidate?.type === 'bird')));
        });
        assert.ok(hasIsolatedJump, 'expected a jumpable cloud with space to switch lanes after landing');
        entryLane = exitLane;
      }
    }
  }
});

test('birds fade in above and ahead of the track and finish entering before the attack', () => {
  for (const seed of [0.2, 0.8]) {
    const cell = { lane: 2, seed };
    const start = birdAt(cell, BIRD_ENTRY_DISTANCE);
    const middle = birdAt(cell, BIRD_ENTRY_DISTANCE - ROW_GAP * 4);
    const settled = birdAt(cell, BIRD_ATTACK_DISTANCE + ROW_GAP);
    assert.equal(start.alpha, 0);
    assert.ok(middle.alpha > 0);
    assert.equal(Math.sign(middle.x), seed < 0.5 ? -1 : 1);
    assert.ok(Math.abs(start.x) > Math.abs(middle.x) && Math.abs(middle.x) > 0);
    assert.ok(start.y > middle.y && middle.y > settled.y);
    assert.ok(middle.z > BIRD_ENTRY_DISTANCE - ROW_GAP * 4);
    assert.equal(settled.x, 0);
    assert.equal(settled.alpha, 1);
    assert.equal(settled.y, 0);
    assert.notEqual(birdAt(cell, BIRD_ATTACK_DISTANCE, 1).age, birdAt(cell, BIRD_ATTACK_DISTANCE, 2).age);
  }
});

test('endless speed builds steadily across five difficulties and stays at the cap', () => {
  const profiles = Object.values(DIFFICULTIES);
  for (const [index, profile] of profiles.entries()) {
    const { baseSpeed, maxSpeed, timeToMaxSpeed } = profile;
    assert.ok(timeToMaxSpeed >= 120 && timeToMaxSpeed <= 180);
    assert.equal(flightSpeed(profile, 0), baseSpeed);
    assert.equal(flightSpeed(profile, timeToMaxSpeed / 2), (baseSpeed + maxSpeed) / 2);
    assert.equal(flightSpeed(profile, timeToMaxSpeed), maxSpeed);
    assert.equal(flightSpeed(profile, 600), maxSpeed);
    assert.equal(levelDistance(profile, timeToMaxSpeed + 10) - levelDistance(profile, timeToMaxSpeed), 10 * maxSpeed);

    const earlyGain = flightSpeed(profile, 30) - baseSpeed;
    assert.ok(earlyGain / baseSpeed < 0.22);
    assert.ok(Math.abs(flightSpeed(profile, 60) - flightSpeed(profile, 30) - earlyGain) < 1e-9);
    for (const time of [0, 30, 60, 120, 160, 180, 600]) {
      if (index > 0) assert.ok(flightSpeed(profile, time) > flightSpeed(profiles[index - 1], time));
    }

    const capDistance = levelDistance(profile, timeToMaxSpeed);
    const [before, after] = trackTimeline(profile, capDistance - ROW_GAP / 2, 2);
    assert.ok(Math.abs(before.end - timeToMaxSpeed) < 1e-8);
    assert.ok(Math.abs(after.end - after.start - ROW_GAP / maxSpeed) < 1e-8);
  }
});

test('campaign difficulty climbs gradually to the old Level 14 settings', () => {
  const peak = getLevel(20);
  const oldScale = 13 / 14;
  const oldDifficulty = [
    ['severity', 0.54, 1.28], ['baseSpeed', 23, 34], ['maxSpeed', 35, 56],
    ['rampSeconds', 50, 29], ['obstacleFactor', 0.90, 1.57], ['laneChangeChance', 0.51, 0.74],
    ['birdStart', 145, 96], ['birdGap', 83, 58], ['stormStart', 9, 4]
  ];
  for (const [key, first, last] of oldDifficulty) {
    assert.ok(Math.abs(peak[key] - (first + (last - first) * oldScale)) < 1e-9, key);
  }
  assert.ok(getLevel(1).baseSpeed < 23 && getLevel(1).obstacleFactor < 0.90);
  for (let number = 2; number <= 20; number++) {
    const previous = getLevel(number - 1);
    const next = getLevel(number);
    for (const [key, first, last] of oldDifficulty) {
      assert.ok((next[key] - previous[key]) * Math.sign(last - first) > 0, key);
    }
    assert.ok(flightSpeed(next, 60) > flightSpeed(previous, 60));
  }
});

test('every 60-second level has a clear finish and exactly ten reachable big coins', () => {
  assert.equal(getLevel(1).coins, 95);
  assert.equal(getLevel(19).coins, 166);

  for (let number = 1; number <= 20; number++) {
    if (BOSSES[number]) continue;
    const level = getLevel(number);
    if (number > 1) {
      assert.ok(level.coins > getLevel(number - 1).coins);
    }
    assert.equal(level.bigCoins, 10);
    assert.ok(Math.abs(levelDistance(level, 60) - level.finish) < 1e-8);
    assert.equal(level.lightning, number >= 4);
    for (let seed = 1; seed <= 20; seed++) {
      const track = createTrack(level, seededRandom(seed), level);
      let coins = 0, visited = -1, previousLane = 2;
      let lastHighCoin = -Infinity, highCoins = 0, bigCoins = 0, smallCoins = 0;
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
            if (coin.value === 5) bigCoins++;
            if (coin.value === 1) smallCoins++;
            coins += coin.value;
          }
          if (number === 1) assert.ok(row.cells.every(cell => !cell || cell.type === 'low'));
          if (number <= 2) assert.ok(row.cells.every(cell => cell?.type !== 'bird'));
        }
      }
      assert.equal(coins, level.coins);
      assert.equal(bigCoins, 10);
      assert.equal(smallCoins, level.coins - 50);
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
  const disabled = createWeather(getLevel(3), seededRandom(5), 60);
  disabled.update(50, 1);
  assert.equal(disabled.stormy, false);
  const firstStorm = createWeather(getLevel(4), seededRandom(5), 60);
  for (let now = 0; now < 60 && !firstStorm.charge; now += 0.25) firstStorm.update(now, 0.25);
  assert.ok(firstStorm.charge);
});

test('successive strikes in a storm vary in timing and leave the next shield window clear', () => {
  const dt = 1 / 60;
  for (const profile of [...Object.values(DIFFICULTIES), getLevel(4), getLevel(19)]) {
    const weather = createWeather(profile, seededRandom(91));
    const gaps = [];
    let previousStrike;
    let field = null;
    for (let frame = 0; frame < 180 * 60; frame++) {
      const now = frame * dt;
      weather.update(now, dt);
      if (!weather.stormy) previousStrike = undefined;
      const charge = weather.charge;
      if (!charge || charge.result || now < charge.strikeAt) continue;

      const strikeAt = charge.strikeAt;
      if (previousStrike !== undefined) {
        gaps.push(strikeAt - previousStrike);
        assert.equal(fieldStatus(field, strikeAt - FIELD_TIME).phase, 'ready');
      }
      // Use the shield as late as possible so the next cooldown ends at its latest.
      field = activateField(field, strikeAt);
      assert.equal(resolveCharge(charge, now, field), 'blocked');
      previousStrike = strikeAt;
    }
    assert.ok(gaps.length >= 3, profile.name);
    assert.ok(Math.min(...gaps) >= 4.5 - 1e-9, profile.name);
    assert.ok(Math.max(...gaps) <= 6 + dt + 1e-9, profile.name);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) >= 0.5, profile.name);
  }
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
  assert.equal(chargeCountdown(blocked, 3.39), null);
  const starting = chargeCountdown(blocked, blocked.warnsAt);
  assert.equal(starting.progress, 0);
  assert.ok(Math.abs(starting.remaining - 3) < 1e-9);
  const halfway = chargeCountdown(blocked, 4.9);
  assert.ok(Math.abs(halfway.remaining - 1.5) < 1e-9);
  assert.ok(Math.abs(halfway.progress - 0.5) < 1e-9);
  assert.equal(chargeCountdown(blocked, blocked.strikeAt), null);
  assert.equal(chargeStrength(blocked, 3.4), 0);
  assert.ok(Math.abs(chargeStrength(blocked, 4.9) - 0.5) < 1e-9);
  assert.equal(resolveCharge(blocked, 6.39, field), null);
  // The update sees the strike after the grace period due to frame timing.
  assert.equal(resolveCharge(blocked, 6.43, field), 'blocked');
  assert.equal(chargeCountdown(blocked, 6.43), null);
  assert.equal(resolveCharge(blocked, 6.44, field), null);
  assert.ok(chargeStrength(blocked, 6.45) > chargeStrength(blocked, 6.8));
  assert.equal(chargeStrength(blocked, 7), 0);

  const missed = scheduleCharge(3, 0.401);
  assert.equal(resolveCharge(missed, 6.44, field), 'strike');
  assert.equal(chargeStrength(missed, 6.44), 0);
  const late = scheduleCharge(3, 0.4);
  assert.equal(resolveCharge(late, 6.44, activateField(null, 6.41)), 'strike');
});
