import { LANE_CENTERS, LANE_WIDTH } from './config.js';
import { bossCanElbowScout, carrierCanLaunch, laneAt, PARRY_WINDOW, PERFECT_PARRY_WINDOW } from './bosses.js';
import { bossTelegraph, cueProgress, telegraphResponse } from './boss-telegraph.js';
import { TAU, clamp } from './math.js';

const INK = '#102138';
const SAFE = '#91ffeb';
const PLASMA = '#fff9f2';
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

  function ellipseAt(x, y, z, width, depth) {
    const points = [];
    for (let i = 0; i < 28; i++) {
      const angle = i * TAU / 28;
      points.push(project(x + Math.cos(angle) * width, y, z + Math.sin(angle) * depth));
    }
    return points;
  }

  function illuminated(points, color, core, width) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    line(points, color + 'a0', width * 2.5);
    ctx.shadowBlur = 0;
    line(points, core, width);
    ctx.restore();
  }

  function drawImpactRing(x, height, z, cue, strength) {
    const width = 0.42 + strength * 0.47;
    const rim = ellipseAt(x, height, z, width, width * 0.86);
    polygon(rim);
    ctx.fillStyle = cue.color + (cue.active ? '68' : '24');
    ctx.fill();
    const p = project(x, height, z);
    ctx.setLineDash(cue.active ? [] : [Math.max(3, p.s * 0.16), Math.max(3, p.s * 0.12)]);
    illuminated([...rim, rim[0]], cue.color, cue.color, cue.active ? 2.8 : 1.7);
    ctx.setLineDash([]);
  }

  function drawLightGate(x, z, cue, power) {
    const half = LANE_WIDTH * 0.485;
    const bottom = cue.height === 'high' ? cue.clearance : 0;
    const top = cue.height === 'low' ? cue.clearance : 2.1;
    const face = [project(x - half, bottom, z), project(x + half, bottom, z),
      project(x + half, top, z), project(x - half, top, z)];
    const current = cue.active ? PLASMA : cue.color;
    const gradient = ctx.createLinearGradient(face[0].x, face[0].y, face[3].x, face[3].y + 0.01);
    gradient.addColorStop(0, cue.color + (cue.active ? '53' : '17'));
    gradient.addColorStop(0.55, cue.color + (cue.active ? 'ba' : '52'));
    gradient.addColorStop(1, cue.color + (cue.active ? '45' : '24'));
    polygon(face);
    ctx.fillStyle = gradient;
    ctx.fill();
    illuminated([face[0], face[3], face[2], face[1]], cue.color, current, 1.3 + power * 1.1);
    for (const side of [-1, 1]) {
      const edge = x + side * half;
      const thread = [project(edge, bottom + (top - bottom) * 0.32, z),
        project(edge - side * 0.23, bottom + (top - bottom) * 0.5, z),
        project(edge, bottom + (top - bottom) * 0.68, z)];
      line(thread, PLASMA, 1.35);
    }
  }

  function drawWake(cue, depth, power) {
    // A low rolling front curls as it closes, with open air above it.
    const lower = [];
    const upper = [];
    const left = LANE_CENTERS[cue.lanes[0]] - LANE_WIDTH * 0.5;
    const right = LANE_CENTERS[cue.lanes.at(-1)] + LANE_WIDTH * 0.5;
    for (let i = 0; i <= 32; i++) {
      const x = left + (right - left) * i / 32;
      const z = depth + Math.sin(i * 0.66 - power * 4) * 0.36;
      lower.push(project(x, 0.05, z - 0.28));
      upper.push(project(x, 0.33 + Math.sin(i * 0.61 + power * 8) ** 2 * 0.42, z));
    }
    polygon([...upper, ...lower.reverse()]);
    ctx.fillStyle = cue.color + '72';
    ctx.fill();
    illuminated(upper, cue.color, PLASMA, 1.5 + power * 2.1);
  }

  function drawBurst(x, z, cue, power) {
    const high = cue.height === 'high';
    const base = high ? cue.clearance : 0.03;
    const p = project(x, base + (high ? 0.74 : 0.22), z);
    const radius = Math.max(4, p.s * (0.24 + power * 0.36));
    drawImpactRing(x, base, z, cue, power);
    const bloom = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 1.7);
    bloom.addColorStop(0, cue.active ? PLASMA : cue.color + 'ad');
    bloom.addColorStop(0.48, cue.color + '58');
    bloom.addColorStop(1, cue.color + '00');
    ctx.fillStyle = bloom;
    ctx.fillRect(p.x - radius * 2, p.y - radius * 2, radius * 4, radius * 4);
    const rays = cue.active ? 8 : 4;
    for (let i = 0; i < rays; i++) {
      const angle = i / rays * TAU + power * 0.85;
      const dx = Math.cos(angle) * radius;
      const dy = Math.sin(angle) * radius;
      line([{ x: p.x + dx * 0.46, y: p.y + dy * 0.46 },
        { x: p.x + dx * 1.33, y: p.y + dy * 1.33 }], cue.color, 1.65);
    }
  }

  function chargeLaser(x, cue, power) {
    const z = 3.4;
    const p = project(x, 0.72, z);
    const radius = Math.max(4, p.s * (0.11 + 0.17 * power));
    const outer = p.s * (0.91 - power * 0.52);
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 2.6);
    glow.addColorStop(0, '#fff5fa');
    glow.addColorStop(0.35, cue.color);
    glow.addColorStop(1, cue.color + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - radius * 3, p.y - radius * 3, radius * 6, radius * 6);
    const ring = ellipseAt(x, 0.05, z, 0.63, 0.7);
    illuminated([...ring, ring[0]], cue.color, power > 0.78 ? PLASMA : cue.color, 1.3);
    for (let i = 0; i < 20; i++) {
      const flow = (game.worldTime * (1.18 + power * 2.2) + i * 0.618) % 1;
      const angle = i * 2.399 + game.worldTime * 1.6 + power * 2.1;
      const distance = radius * 0.42 + outer * (1 - flow) ** 1.25;
      const dx = Math.cos(angle), dy = Math.sin(angle) * 0.79;
      const tail = distance + 3 + power * 7;
      line([{ x: p.x + dx * tail, y: p.y + dy * tail },
        { x: p.x + dx * distance, y: p.y + dy * distance }], i % 3 ? cue.color + 'b8' : PLASMA,
      1 + power * 0.75);
    }
  }

  function drawFormation(boss) {
    const far = Math.max(0.25, boss.z - 0.25);
    for (const lane of [boss.weakLane - 1, boss.weakLane + 1]) {
      const x = LANE_CENTERS[lane];
      if (x === undefined) continue;
      const rim = ellipseAt(x, 0.14, far, 0.7, 0.86);
      ctx.setLineDash([5, 5]);
      illuminated([...rim, rim[0]], SAFE, SAFE, 1.7);
      ctx.setLineDash([]);
    }
  }

  function world(boss, cue) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (boss.phase === 'vulnerable' && !boss.elbow?.pending) drawFormation(boss);
    if (cue?.lanes) {
      const power = cueProgress(cue);
      const depth = cue.active ? 0 : 24 * (1 - power) ** 1.18;
      const flame = cue.symbol === 'wake' || (cue.symbol === 'vortex' && cue.height === 'low');
      if (flame) drawWake(cue, depth, power);
      else for (const lane of cue.lanes) {
        const x = LANE_CENTERS[lane];
        switch (cue.symbol) {
          case 'laser':
            if (!cue.active) chargeLaser(x, cue, power);
            break;
          case 'wings':
            drawLightGate(x, depth, cue, power);
            break;
          case 'vortex':
            drawBurst(x, depth, cue, power);
            break;
          case 'mine':
          case 'burst':
            drawBurst(x, depth, cue, power);
            break;
          case 'missile':
            if (!cue.tracking) drawImpactRing(x, 0.045, 0, cue, power);
            break;
          case 'cannon':
          case 'ram':
            drawImpactRing(x, 0.045, 0, cue, cue.symbol === 'ram' ? 0.6 + power * 0.4 : power);
            break;
        }
      }
    }
    ctx.restore();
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
      ctx.fillStyle = PLASMA;
      ctx.font = '700 12px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(key, bx + (width + 29) / 2, y);
    }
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
      if (response) {
        const x = clamp(player.x, 32, game.W - 32);
        const y = player.y - clamp(player.s * 1.09, 43, 76);
        const ready = response.ready ?? true;
        const color = response.kind === 'jump' && !ready ? '#d5e0ea' : SAFE;
        if (response.kind === 'side') {
          const target = project(LANE_CENTERS[response.lane], 0.1, 0.15);
          const rim = ellipseAt(LANE_CENTERS[response.lane], 0.1, 0.15, 0.64, 0.72);
          illuminated([...rim, rim[0]], SAFE, SAFE, 1.9);
          icon('side', target.x, target.y - 12, 19, PLASMA, response.direction);
          const near = clamp(player.x + response.direction * clamp(player.s * 0.92, 34, 56), 18, game.W - 18);
          badge('side', near, player.y - 7, SAFE, { direction: response.direction });
        } else badge(response.kind, x, y, color, {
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
