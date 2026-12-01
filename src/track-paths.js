import { LANE_COUNT, ROW_GAP, JUMP_VELOCITY, GRAVITY, LOW_CLEAR_HEIGHT, HIGH_CLEAR_HEIGHT } from './config.js';
import { flightSpeed, levelDistance } from './levels.js';

const lanes = Array.from({ length: LANE_COUNT }, (_, lane) => lane);
const neighbors = lanes.map(lane => lanes.filter(next => Math.abs(next - lane) === 1));
const apexTime = JUMP_VELOCITY / GRAVITY;
// This lets the existing lateral easing cover more than 94% of one lane.
const switchTime = 0.18;

function timeAt(profile, distance) {
  let time = distance / profile.baseSpeed;
  for (let i = 0; i < 7; i++) {
    time += (distance - levelDistance(profile, time)) / flightSpeed(profile, time);
  }
  return time;
}

export function trackTimeline(profile, startZ, count) {
  const boundaries = Array.from({ length: count + 1 }, (_, i) =>
    timeAt(profile, startZ + (i - 0.5) * ROW_GAP));
  return boundaries.slice(0, -1).map((start, i) => ({
    start, center: timeAt(profile, startZ + i * ROW_GAP), end: boundaries[i + 1]
  }));
}

export function jumpWindow(timeline, index) {
  const launch = timeline[index].center - apexTime;
  const land = timeline[index].center + apexTime;
  // Use at least one earlier row boundary to get into the jumping lane.
  const takeoffRow = timeline.findIndex(row => row.end > launch);
  const first = Math.min(takeoffRow - 1, timeline.findIndex(row => row.end > launch - switchTime));
  const last = timeline.findIndex(row => row.end >= land + switchTime);
  if (launch - switchTime <= timeline[0].start || last < 0 || first < 0) return null;
  return { first, last, takeoffRow, launch, land, center: index };
}

export function routeQuota(profile) {
  if (profile.severity < 0.15) return 5;
  if (profile.severity < 0.45) return 4;
  if (profile.severity < 0.8) return 3;
  return profile.severity < 1.2 ? 2 : 1;
}

function jumpY(time, launch) {
  const t = time - launch;
  return Math.max(0, t * (JUMP_VELOCITY - GRAVITY * t / 2));
}

function hazardAt(row, lane) {
  const cell = row.cells[lane];
  if (cell && cell.type !== 'bird') return cell.type;
  // Either landing lane of a bird can be unsafe at the row crossing.
  return row.cells.some(other => other?.type === 'bird' && Math.abs(other.lane - lane) === 1) ? 'bird' : null;
}

function cleared(type, row, launch) {
  if (!type) return true;
  if (type === 'tall') {
    return Math.min(jumpY(row.start, launch), jumpY(row.end, launch)) >= HIGH_CLEAR_HEIGHT;
  }
  return jumpY(row.center, launch) >= LOW_CLEAR_HEIGHT;
}

export function checkTrackPaths(rows, timeline, entryLane, exitLane, quota) {
  const hazards = rows.map(row => lanes.map(lane => hazardAt(row, lane)));
  const jumpEdges = rows.map(() => lanes.map(() => []));
  for (const [index, row] of rows.entries()) {
    if (!row.cells.some(cell => cell && cell.type !== 'bird')) continue;
    const span = jumpWindow(timeline, index);
    if (!span) continue;
    const { takeoffRow, last, launch, land } = span;
    for (const lane of lanes) {
      const type = hazards[index][lane];
      if (type !== 'low' && type !== 'tall') continue;
      let clear = true;
      for (let i = takeoffRow; i <= last; i++) {
        if (!cleared(hazards[i][lane], timeline[i], launch)) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;

      for (const next of neighbors[lane]) {
        // Keep the requested destination lane clear from landing through the
        // end of the switch, including any tile touched in that interval.
        const canExit = hazards.every((row, i) =>
          i > last || timeline[i].end <= land || !row[next]);
        if (canExit) jumpEdges[takeoffRow][lane].push({ row: last + 1, lane: next });
      }
    }
  }

  // States sit at row boundaries. Ground transitions conservatively require
  // both lanes to be clear, and jump edges span the original ballistic flight.
  const paths = Array.from({ length: rows.length + 1 }, () => lanes.map(() => [0, 0]));
  paths[0][entryLane][0] = 1;
  for (const [i, row] of hazards.entries()) {
    for (const lane of lanes) {
      const [ground, jumped] = paths[i][lane];
      if (!ground && !jumped) continue;
      if (!row[lane]) {
        for (const next of [lane, ...neighbors[lane]]) {
          if (row[next]) continue;
          paths[i + 1][next][0] = Math.min(quota, paths[i + 1][next][0] + ground);
          paths[i + 1][next][1] = Math.min(quota, paths[i + 1][next][1] + jumped);
        }
      }
      for (const exit of jumpEdges[i][lane]) {
        paths[exit.row][exit.lane][1] = Math.min(quota, paths[exit.row][exit.lane][1] + ground + jumped);
      }
    }
  }
  const [ground, jumped] = paths[rows.length][exitLane];
  return { count: Math.min(quota, ground + jumped), ground, jumped };
}
