import { LANE_CENTERS, LANE_WIDTH } from './config.js';
import { bossCanElbowScout, carrierCanLaunch, laneAt, PARRY_WINDOW, PERFECT_PARRY_WINDOW } from './bosses.js';
import { bossTelegraph, cueProgress, telegraphResponse } from './boss-telegraph.js';
import { TAU, clamp } from './math.js';

const INK = '#102138';
const SAFE = '#91ffeb';
const WHITE = '#fff9f2';
const WALL = 'rgba(10,20,37,.88)';

export function createBossCues(game, ctx, camera) {
  const { project, getPlayerScreen } = camera;

  function polygon(points) {
    ctx.beginPath();
    for (const { x, y } of points) ctx.lineTo(x, y);
    ctx.closePath();
  }

  function line(points, color, width) {
    ctx.beginPath();
    for (const { x, y } of points) ctx.lineTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function quad(lane, near, far, height, fraction = 0.47) {
    const x = LANE_CENTERS[lane];
    const w = LANE_WIDTH * fraction;
    return [project(x - w, height, near), project(x - w, height, far),
      project(x + w, height, far), project(x + w, height, near)];
  }

  function world(boss, cue) {
    ctx.save();
    ctx.lineJoin = 'round';
    if (boss.phase === 'vulnerable' && !boss.elbow?.pending) {
      const far = Math.max(4, Math.min(boss.z + 3, 36));
      for (const lane of [boss.weakLane - 1, boss.weakLane + 1]) {
        if (LANE_CENTERS[lane] === undefined) continue;
        const x = LANE_CENTERS[lane];
        polygon(quad(lane, 0.1, far, 0.025, 0.34));
        ctx.fillStyle = '#48f7d326';
        ctx.fill();
        ctx.setLineDash([5, 6]);
        line([project(x, 0.04, 0.2), project(x, 0.04, far)], SAFE, 2);
        ctx.setLineDash([]);
      }
    }

    if (cue?.lanes) {
      const response = telegraphResponse(cue, game.player);
      if (response?.kind === 'side' && !cue.active) drawEscapeLane(response.lane);
      const far = Math.min(38, Math.max(6, boss.z));
      const height = cue.height === 'high' ? cue.clearance + 0.035 : 0.035;
      const rush = cueProgress(cue);
      const front = Math.max(0, far * (1 - rush ** 1.36));
      for (const lane of cue.lanes) {
        const corners = quad(lane, -2.2, far, height);
        polygon(corners);
        const wash = ctx.createLinearGradient(0, corners[1].y, 0, corners[0].y + 1);
        wash.addColorStop(0, cue.color + '0d');
        wash.addColorStop(1, cue.color + (cue.active ? '89' : cue.tracking ? '22' : '61'));
        ctx.fillStyle = wash;
        ctx.fill();

        const x = LANE_CENTERS[lane];
        const left = x - LANE_WIDTH * 0.47, right = x + LANE_WIDTH * 0.47;
        ctx.setLineDash(cue.active ? [] : cue.tracking ? [2, 6] : [6, 5]);
        for (const edge of [left, right]) {
          const rail = [project(edge, height, -1.8), project(edge, height, far)];
          line(rail, '#152237b0', 4);
          line(rail, cue.color, 1.6);
        }
        ctx.setLineDash([]);

        if (cue.height === 'high') {
          // Show the open space beneath the raised hazard.
          const gate = [project(left, 0.04, front), project(left, height, front),
            project(right, height, front), project(right, 0.04, front)];
          line(gate, '#16253c', 5);
          line(gate, cue.color, 2);
        }

        if (!cue.tracking && !cue.resolved) {
          const across = [project(left, height, front), project(right, height, front)];
          line(across, INK, 5);
          line(across, WHITE, cue.active ? 3.8 : 2.6);
        }

        if (!cue.resolved) {
          // Diagonal marks read as blocked lanes even when hue is hard to distinguish.
          for (let z = 1; z <= far - 1; z += 6) {
            const p = [project(left + 0.26, height, z), project(right - 0.26, height, z + 1.1)];
            line(p, cue.color + '9a', 1.15);
          }
        }
      }
    }
    ctx.restore();
  }

  function drawEscapeLane(lane) {
    const x = LANE_CENTERS[lane];
    for (const z of [1, 5, 11]) {
      const points = [project(x - 0.34, 0.04, z - 0.6), project(x, 0.04, z),
        project(x + 0.34, 0.04, z - 0.6)];
      line(points, '#123548a0', 4);
      line(points, '#b4ffeccc', 1.65);
    }
  }

  function rounded(x, y, w, h, radius, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function icon(kind, x, y, size, color, direction = 1) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'side') ctx.rotate(direction * Math.PI / 2);
    if (kind === 'stayLow') ctx.rotate(Math.PI);
    if (kind === 'jump' || kind === 'stayLow' || kind === 'side') {
      const count = kind === 'stayLow' ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const offset = count === 1 ? 1 : (i - 0.25) * size * 0.42;
        line([{ x: -size * 0.43, y: offset }, { x: 0, y: offset - size * 0.37 },
          { x: size * 0.43, y: offset }], color, 2.3);
      }
    } else if (kind === 'shield') {
      const r = size * 0.54;
      polygon([{ x: -r, y: -r * 0.7 }, { x: 0, y: -r }, { x: r, y: -r * 0.7 },
        { x: r * 0.78, y: r * 0.42 }, { x: 0, y: r }, { x: -r * 0.78, y: r * 0.42 }]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (kind === 'launch') {
      const r = size * 0.52;
      polygon([{x: 0, y: -r}, {x: r * 0.42, y: -r * 0.25}, {x: r * 0.42, y: r * 0.36},
        {x: r * 0.72, y: r * 0.78}, {x: -r * 0.72, y: r * 0.78}, {x: -r * 0.42, y: r * 0.36},
        {x: -r * 0.42, y: -r * 0.25}]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      const r = size * 0.34;
      polygon([{ x: 0, y: -r }, { x: r, y: 0 }, { x: 0, y: r }, { x: -r, y: 0 }]);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  function badge(kind, x, y, color, { direction, key, ready = true } = {}) {
    const width = key ? (key.length > 1 ? 83 : 62) : 38;
    const bx = clamp(x, width / 2 + 8, game.W - width / 2 - 8) - width / 2;
    rounded(bx, y - 17, width, 34, 9, ready ? WALL : '#152641bd', color, ready ? 1.8 : 1.1);
    icon(kind, bx + 19, y, 18, color, direction);
    if (key) {
      ctx.fillStyle = WHITE;
      ctx.font = '700 12px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(key, bx + (width + 29) / 2, y);
    }
  }

  function laneRail(cue, response) {
    const { W, H } = game;
    const tile = clamp(W * 0.112, 32, 48);
    const spacing = tile + 4;
    const x = W / 2 - spacing * 2;
    const y = H * 0.817;
    const own = laneAt(game.player.x);
    const outer = (spacing * 5 + 12) / 2;
    rounded(W / 2 - outer, y - 27, outer * 2, 59, 11, WALL, '#a5c9e978');
    for (let lane = 0; lane < LANE_CENTERS.length; lane++) {
      const danger = cue.lanes.includes(lane);
      const color = danger ? cue.color : SAFE;
      const center = x + spacing * lane;
      rounded(center - tile / 2, y - 15, tile, 25, 5,
        danger ? color + (cue.active ? 'ad' : '47') : '#133940', color + (cue.tracking && danger ? '85' : 'd9'));
      const mark = danger && cue.height === 'low' ? 'jump' :
        danger && cue.height === 'high' ? 'stayLow' : 'diamond';
      if (danger && cue.height === 'any') {
        line([{ x: center - 5, y: y + 3 }, { x: center + 5, y: y - 7 }], color, 2.1);
        line([{ x: center - 1, y: y + 3 }, { x: center + 9, y: y - 7 }], color, 2.1);
      } else {
        icon(mark, center, y - 2, danger ? 14 : 13, color);
      }
      if (own === lane) {
        polygon([{ x: center - 5, y: y - 22 }, { x: center + 5, y: y - 22 }, { x: center, y: y - 17 }]);
        ctx.fillStyle = WHITE;
        ctx.fill();
      }
      if (response?.lane === lane) rounded(center - tile / 2, y - 15, tile, 25, 5, '#ffffff00', WHITE, 2.2);
    }
    const width = outer * 2 - 18;
    rounded(W / 2 - width / 2, y + 17, width, 4, 2, '#35536c');
    const fill = width * cueProgress(cue);
    if (fill > 0.5) rounded(W / 2 - width / 2, y + 17, fill, 4, 2, cue.color);
    if (cue.beats > 1) {
      for (let beat = 0; beat < cue.beats; beat++) {
        const px = W / 2 + (beat - (cue.beats - 1) / 2) * 10;
        ctx.fillStyle = beat === cue.beat ? WHITE : beat < cue.beat ? cue.color : '#7994ac';
        ctx.beginPath();
        ctx.arc(px, y + 27, beat === cue.beat ? 2.5 : 1.65, 0, TAU);
        ctx.fill();
      }
    }
    return y;
  }

  function drawParry(cue, player) {
    const r = clamp(player.s * 0.83, 30, 61);
    const color = cue.perfect ? '#ffe28b' : cue.ready ? SAFE : cue.early ? '#ff806f' : '#ffc67e';
    const start = -Math.PI / 2;
    function arc(from, to, tint, width) {
      if (from >= to) return;
      ctx.beginPath();
      ctx.ellipse(player.x, player.y, r, r * 0.78, 0, start + from * TAU, start + to * TAU);
      ctx.strokeStyle = tint;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    arc(0, 1, INK, 8);
    if (!cue.acquiring) {
      arc(1 - PARRY_WINDOW / cue.lead, 1 - PERFECT_PARRY_WINDOW / cue.lead, '#5eced1', 3.4);
      arc(1 - PERFECT_PARRY_WINDOW / cue.lead, 1, '#e5b45c', 3.4);
    }
    arc(0, cueProgress(cue), color, 4.5);
    badge('shield', player.x, player.y - r * 0.78 - 25, color, { key: 'S', ready: cue.ready });
  }

  function screen(boss) {
    const cue = bossTelegraph(boss);
    const player = getPlayerScreen();
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (cue?.symbol === 'parry') {
      drawParry(cue, player);
    } else if (cue?.lanes) {
      const response = telegraphResponse(cue, game.player);
      const rail = laneRail(cue, response);
      if (response) {
        const x = clamp(player.x, 32, game.W - 32);
        const y = Math.min(player.y - 47, rail - 66);
        const ready = response.ready ?? true;
        const color = response.kind === 'jump' && !ready ? '#d5e0ea' : SAFE;
        badge(response.kind, x, y, color, {
          direction: response.direction, ready, key: response.kind === 'jump' ? '↑' : undefined
        });
      }
    } else if (carrierCanLaunch(boss)) {
      const target = project(boss.x, 1.1, boss.z);
      badge('launch', target.x, target.y - 42, SAFE, { key: 'F' });
    }

    if (boss.phase === 'patrol') {
      for (const scout of boss.scouts) {
        if (Math.abs(scout.lane - laneAt(game.player.x)) !== 1 || scout.z > 13 || scout.z < -2.8) continue;
        const ready = bossCanElbowScout(scout);
        const target = project(LANE_CENTERS[scout.lane], 0.82, scout.z);
        badge('side', target.x, target.y - 31, ready ? SAFE : '#adbacd', {
          direction: Math.sign(scout.lane - laneAt(game.player.x)), ready
        });
      }
    }
    ctx.restore();
  }

  return { world, screen };
}
