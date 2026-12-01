import { LANE_COUNT, LANE_CENTERS, LANE_WIDTH, ROW_GAP, VIEW_AHEAD } from './config.js';
import { clamp, lerp, TAU } from './math.js';

const CENTER_LANE = Math.floor(LANE_COUNT / 2);
const FIRST_ROW = 45;
const LANES = Array.from({ length: LANE_COUNT }, (_, lane) => lane);

export function createTrack(difficulty, random = Math.random, level = null) {
  const rows = [];
  let nextWz = FIRST_ROW;
  let nextSpecialRow = 14;
  let route = CENTER_LANE;
  let lastBirdWz = -Infinity;
  let special = null;
  let specialCount = 0;
  let index = 0;
  const between = (min, max) => lerp(min, max, random());
  const choose = list => list[Math.floor(random() * list.length)];
  const highChance = clamp(0.35 + 0.09 * difficulty.severity, 0.35, 0.47);

  function cloud(lane) {
    const high = difficulty.highClouds !== false && random() < highChance;
    return { type: high ? 'tall' : 'low', lane, seed: random() };
  }

  function addCoin(row, lane, value = 1, minAltitude = 0) {
    row.coins.push({
      lane, value, relZ: 0, y: 1.08 + minAltitude,
      minAltitude, collected: false, seed: random() * TAU
    });
  }

  function addItem(row, kind, lane) {
    if (kind === 'bigCoin') {
      addCoin(row, lane, 5);
      return;
    }
    row.items.push({ kind, lane, relZ: 0, y: 1.12, collected: false, seed: random() * TAU });
  }

  // Keep the full coin route clear of collisions and space its high coins
  // far enough apart for a complete takeoff and landing between them.
  const levelCoinSlots = new Map();
  if (level) {
    const slots = level.coins - level.bigCoins * 4;
    const rowCount = Math.floor((level.clearStart - FIRST_ROW) / ROW_GAP) + 1;
    const highSlots = new Set(Array.from({ length: level.highCoins }, (_, i) =>
      Math.floor((i + 0.5) * slots / level.highCoins)));
    for (let i = 0; i < slots; i++) {
      const first = Math.floor(i * rowCount / slots);
      const end = Math.floor((i + 1) * rowCount / slots);
      const slot = first + Math.floor(random() * (end - first));
      const big = Math.floor((i + 1) * level.bigCoins / slots) > Math.floor(i * level.bigCoins / slots);
      levelCoinSlots.set(slot, { value: big ? 5 : 1, minAltitude: highSlots.has(i) ? between(1.55, 1.75) : 0 });
    }
  }

  function populateSpecial(row) {
    if (!special && row.index < nextSpecialRow) return false;
    if (!special) {
      const roll = random();
      const kind = specialCount === 0 || roll < 0.38 ? 'bigCoin' :
        roll < 0.6 ? 'magnet' : roll < 0.82 ? 'shield' : 'boost';
      special = { kind, fork: specialCount % 2 === 1, remaining: 4, coinLane: choose([1, 3]) };
      specialCount++;
    }

    row.fork = special.fork;
    row.reward = !row.fork;
    if (row.reward) {
      if (special.remaining !== 2 || special.kind !== 'bigCoin') addCoin(row, CENTER_LANE);
      if (special.remaining % 2 === 0) addCoin(row, special.coinLane);
      if (special.remaining === 2) addItem(row, special.kind, CENTER_LANE);
    } else {
      addCoin(row, special.coinLane);
      if (special.remaining >= 2) {
        for (const lane of [0, 2, 4]) {
          if (lane !== route) row.cells[lane] = cloud(lane);
        }
      }
      if (special.remaining === 2) addItem(row, 'bigCoin', 4 - special.coinLane);
    }

    special.remaining--;
    if (special.remaining === 0) {
      special = null;
      nextSpecialRow = row.index + Math.round(between(17, 25) / difficulty.itemFactor);
    }
    return true;
  }

  function populateObstacles(row) {
    const progress = clamp((row.wz - FIRST_ROW) / 5000, 0, 1);
    const previousLane = route;
    const firstBirdDue = lastBirdWz === -Infinity && row.wz >= difficulty.birdStart + 75;
    const bird = difficulty.birds !== false && row.wz >= difficulty.birdStart &&
      row.wz - lastBirdWz >= difficulty.birdGap && (firstBirdDue || random() < 0.12 + 0.04 * difficulty.severity);

    if (bird) {
      // Keep the approach lane, the bird's origin and both possible landing
      // lanes open. At an edge, the third open lane is two lanes away.
      const open = LANES.slice(clamp(route - 1, 0, LANE_COUNT - 3), clamp(route - 1, 0, LANE_COUNT - 3) + 3);
      row.cells[route] = { type: 'bird', lane: route, seed: random() };
      for (const lane of LANES) {
        if (!open.includes(lane)) row.cells[lane] = cloud(lane);
      }
      lastBirdWz = row.wz;
      return;
    }

    if (row.index > 3 && random() < difficulty.laneChangeChance) {
      route = choose(LANES.filter(lane => Math.abs(lane - route) === 1));
    }
    row.safeLane = route;
    const available = LANES.filter(lane => lane !== route && lane !== previousLane);
    const roll = random();
    const density = clamp(difficulty.obstacleFactor, 0.4, 1.8);
    let count = roll < 0.22 ? 1 : roll < 0.62 ? 2 : 3;
    if (random() < Math.abs(density - 1) * 1.2) count += Math.sign(density - 1);
    if (random() < progress * 0.16) count++;
    if (row.index < 6) count = Math.min(count, row.index < 3 ? 1 : 2);
    count = clamp(count, 1, available.length);
    for (let i = 0; i < count; i++) {
      const lane = choose(available);
      available.splice(available.indexOf(lane), 1);
      row.cells[lane] = cloud(lane);
    }
  }

  function makeRow(wz) {
    const row = { wz, index: index++, cells: Array(LANE_COUNT).fill(null), coins: [], items: [], safeLane: route };
    if (!level && populateSpecial(row)) return row;
    populateObstacles(row);
    if (level) {
      const coin = levelCoinSlots.get(row.index);
      if (coin) addCoin(row, route, coin.value, coin.minAltitude);
    } else if (row.index % 2 === 0) {
      addCoin(row, route);
    }
    return row;
  }

  function advance(distance) {
    while (nextWz - distance < VIEW_AHEAD && (!level || nextWz <= level.clearStart)) {
      rows.push(makeRow(nextWz));
      nextWz += ROW_GAP;
    }
    while (rows.length && rows[0].wz - distance < -16) rows.shift();
    return rows;
  }

  return { advance };
}

export function birdDirection(lane, playerX, random = Math.random) {
  const playerLane = clamp(Math.round(playerX / LANE_WIDTH) + CENTER_LANE, 0, LANE_COUNT - 1);
  return Math.sign(playerLane - lane) || (random() < 0.5 ? -1 : 1);
}

export function birdAt(cell, z) {
  const direction = cell.flightDirection;
  const progress = direction ? clamp(1 - z / (ROW_GAP * 2), 0, 1.65) : 0;
  return {
    x: LANE_CENTERS[cell.lane] + (direction ?? 0) * LANE_WIDTH * progress,
    y: progress * 0.48,
    z,
    dir: direction ?? (cell.seed > 0.5 ? 1 : -1),
    age: progress * 0.84 + cell.seed * TAU,
    flapSpeed: 17,
    scale: 0.95,
    hue: Number(cell.seed > 0.5)
  };
}
