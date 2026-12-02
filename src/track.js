import { LANE_COUNT, LANE_CENTERS, LANE_WIDTH, ROW_GAP, VIEW_AHEAD, BIRD_ENTRY_DISTANCE, BIRD_ATTACK_DISTANCE } from './config.js';
import { clamp, lerp, TAU } from './math.js';
import { checkTrackPaths, jumpWindow, routeQuota, trackTimeline } from './track-paths.js';

const CENTER_LANE = Math.floor(LANE_COUNT / 2);
const FIRST_ROW = 45;
const LANES = Array.from({ length: LANE_COUNT }, (_, lane) => lane);
const MAX_CLOUD_RUN = 2;

export function createTrack(difficulty, random = Math.random, level = null) {
  const rows = [];
  let nextWz = FIRST_ROW;
  let nextSpecialRow = 14;
  let route = CENTER_LANE;
  let lastBirdWz = -Infinity;
  let special = null;
  let specialCount = 0;
  let index = 0;
  let cloudShortfall = 0;
  const cloudRuns = LANES.map(() => 0);
  const rowCount = level ? Math.floor((level.clearStart - FIRST_ROW) / ROW_GAP) + 1 : Infinity;
  const segmentRows = Math.max(36, Math.ceil(difficulty.maxSpeed * 6.2 / ROW_GAP));
  const quota = routeQuota(difficulty);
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
          if (lane !== route && cloudRuns[lane] < MAX_CLOUD_RUN) row.cells[lane] = cloud(lane);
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

  function populateObstacles(row, window) {
    const progress = clamp((row.wz - FIRST_ROW) / 5000, 0, 1);
    const previousLane = route;
    const birdDue = lastBirdWz === -Infinity ? row.wz >= difficulty.birdStart + 75 :
      row.wz - lastBirdWz >= difficulty.birdGap + ROW_GAP * 4;
    const bird = !window && difficulty.birds !== false && row.wz >= difficulty.birdStart &&
      row.wz - lastBirdWz >= difficulty.birdGap && (birdDue || random() < 0.12 + 0.04 * difficulty.severity);

    if (bird) {
      // Keep the approach lane, the bird's origin and both possible landing
      // lanes open. At an edge, the third open lane is two lanes away.
      const openCenter = clamp(route, 1, LANE_COUNT - 2);
      const outer = LANES.filter(lane => Math.abs(lane - openCenter) > 1);
      if (outer.every(lane => cloudRuns[lane] < MAX_CLOUD_RUN)) {
        row.cells[route] = createBirdCell(route, random);
        for (const lane of outer) row.cells[lane] = cloud(lane);
        lastBirdWz = row.wz;
        return;
      }
    }

    const pressure = Math.max(0, difficulty.severity - 0.55);
    // Higher difficulties sometimes converge on a single open lane. Skip
    // these rows whenever the spacing rule would prevent placing four clouds.
    const narrowRow = !window && row.index >= 6 && pressure > 0 &&
      cloudRuns.every(run => run < MAX_CLOUD_RUN) && random() < pressure * 0.9;
    if (!window && !narrowRow && row.index > 3 && random() < difficulty.laneChangeChance) {
      const sides = LANES.filter(lane => Math.abs(lane - route) === 1);
      const atLimit = sides.filter(lane => cloudRuns[lane] === MAX_CLOUD_RUN);
      const keepLane = !atLimit.length && cloudShortfall > 0 && pressure > 0 && random() < pressure * 0.55;
      if (!keepLane) route = choose(atLimit.length && random() < pressure ? atLimit : sides);
    }
    row.safeLane = route;
    const forcedCloud = row.index === window?.center;
    const available = LANES.filter(lane => lane !== route && lane !== previousLane &&
      lane !== window?.lane && cloudRuns[lane] < MAX_CLOUD_RUN);
    const roll = random();
    const density = clamp(difficulty.obstacleFactor, 0.4, 1.8);
    let count = roll < 0.22 ? 1 : roll < 0.62 ? 2 : 3;
    if (random() < Math.abs(density - 1) * 1.2) count += Math.sign(density - 1);
    if (random() < progress * 0.16) count++;
    if (row.index < 6) count = Math.min(count, row.index < 3 ? 1 : 2);
    // Keep the original density rolls. Carry a small deficit to the following
    // rows so spacing clouds doesn't turn a dense stretch into a quiet one.
    const desired = narrowRow ? LANE_COUNT - 1 : clamp(count, 1, LANE_COUNT - (route === previousLane ? 1 : 2));
    const wanted = desired + cloudShortfall - Number(forcedCloud);
    const cloudCount = Math.min(available.length, wanted);
    cloudShortfall = clamp(wanted - cloudCount, 0, 2);
    const ranked = available.map(lane => ({
      lane, weight: random() + cloudRuns[lane] * 1.8 +
        Math.abs(lane - route) * pressure * 0.3
    })).sort((a, b) => a.weight - b.weight);
    for (const { lane } of ranked.slice(0, cloudCount)) {
      row.cells[lane] = cloud(lane);
    }
    if (forcedCloud) row.cells[window.lane] = cloud(window.lane);
  }

  function makeRow(wz, window, specialAllowed) {
    const row = { wz, index: index++, cells: Array(LANE_COUNT).fill(null), coins: [], items: [], safeLane: route };
    if (level || (!special && !specialAllowed) || !populateSpecial(row)) {
      populateObstacles(row, window);
      if (level) {
        const coin = levelCoinSlots.get(row.index);
        if (coin) addCoin(row, route, coin.value, coin.minAltitude);
      } else if (row.index % 2 === 0) {
        addCoin(row, route);
      }
    }
    for (const lane of LANES) {
      const type = row.cells[lane]?.type;
      cloudRuns[lane] = type === 'low' || type === 'tall' ? cloudRuns[lane] + 1 : 0;
    }
    return row;
  }

  function appendSegment(length) {
    const firstIndex = index;
    const timeline = trackTimeline(difficulty, nextWz, length);
    const entryLane = route;
    const center = Math.floor(length * between(0.41, 0.59));
    const span = jumpWindow(timeline, center);
    const segment = [];
    let window = null;
    for (let i = 0; i < length; i++) {
      if (i === span.first) {
        window = { center: firstIndex + center, lane: choose(LANES.filter(lane => Math.abs(lane - route) === 1)) };
      }
      const inWindow = i >= span.first && i <= span.last;
      const specialAllowed = i + 3 < span.first || i > span.last;
      segment.push(makeRow(nextWz, inWindow ? window : null, specialAllowed));
      nextWz += ROW_GAP;
    }
    segment[0].segmentStart = true;

    let proof = checkTrackPaths(segment, timeline, entryLane, route, quota);
    if (proof.count < quota) {
      // Give a narrow segment extra approach choices without clearing the
      // rest of the track or changing its reward placement.
      for (const row of segment.slice(0, 6)) row.cells.fill(null);
      proof = checkTrackPaths(segment, timeline, entryLane, route, quota);
    }
    if (proof.count < quota || !proof.ground || !proof.jumped) {
      throw new Error('Could not connect a safe ground route and jump route across the track segment.');
    }
    rows.push(...segment);
  }

  function advance(distance) {
    while (nextWz - distance < VIEW_AHEAD && index < rowCount) {
      const remaining = rowCount - index;
      appendSegment(remaining < segmentRows * 2 ? remaining : segmentRows);
    }
    while (rows.length && rows[0].wz - distance < -16) rows.shift();
    return rows;
  }

  return { advance };
}

export function createBirdCell(lane, random = Math.random) {
  return { type: 'bird', lane, seed: random() };
}

export function birdDirection(lane, playerX, random = Math.random) {
  const playerLane = clamp(Math.round(playerX / LANE_WIDTH) + CENTER_LANE, 0, LANE_COUNT - 1);
  return Math.sign(playerLane - lane) || (random() < 0.5 ? -1 : 1);
}

export function birdAt(cell, z, time = 0) {
  const direction = cell.flightDirection;
  const attack = direction ? clamp(1 - z / BIRD_ATTACK_DISTANCE, 0, 1.65) : 0;
  const entryEnd = ROW_GAP * 3.25;
  const approach = clamp((BIRD_ENTRY_DISTANCE - z) / (BIRD_ENTRY_DISTANCE - entryEnd), 0, 1);
  const entry = approach ** 2 * (3 - 2 * approach);
  const fade = clamp(approach / 0.24, 0, 1);
  const side = cell.seed < 0.5 ? -1 : 1;
  const remaining = 1 - entry;
  return {
    x: LANE_CENTERS[cell.lane] + side * 15.5 * remaining + (direction ?? 0) * LANE_WIDTH * attack,
    y: 9.4 * remaining + attack * 0.48,
    z: z + 14 * remaining,
    dir: direction ?? -side,
    age: time + cell.seed * TAU,
    flapSpeed: 17,
    scale: lerp(0.73, 0.95, entry),
    alpha: fade ** 2 * (3 - 2 * fade),
    entry,
    hue: Number(cell.seed > 0.5)
  };
}
