import { LANE_CENTERS, LANE_WIDTH } from './config.js';
import { carrierCanLaunch, PARRY_WINDOW, PERFECT_PARRY_WINDOW } from './bosses.js';
import { bossTelegraph, cueProgress, telegraphResponse } from './boss-telegraph.js';
import { TAU, clamp } from './math.js';

const INK = '#102138';
const PARRY = '#91dbff';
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

  function paintLaserLane(x, power) {
    const edge = LANE_WIDTH * 0.48;
    const near = -4.6;
    const far = 28;
    const nearLeft = project(x - edge, 0.04, near), nearRight = project(x + edge, 0.04, near);
    const farLeft = project(x - edge, 0.04, far), farRight = project(x + edge, 0.04, far);
    const fill = ctx.createLinearGradient(0, farLeft.y, 0, nearLeft.y);
    fill.addColorStop(0, 'rgba(190,11,38,.18)');
    fill.addColorStop(0.5, 'rgba(223,22,47,' + (0.24 + power * 0.19) + ')');
    fill.addColorStop(1, 'rgba(171,8,32,' + (0.48 + power * 0.17) + ')');
    polygon([farLeft, farRight, nearRight, nearLeft]);
    ctx.fillStyle = fill;
    ctx.fill();

    for (const [a, b] of [[farLeft, nearLeft], [farRight, nearRight]]) {
      line([a, b], '#83132ac4', 3.8);
      line([a, b], '#ff8b8e', 1.45);
    }

    // A short cross-hatched collar sits at the actual player crossing plane.
    for (let i = 0; i < 6; i++) {
      const x0 = x - edge + i * (edge / 3);
      const x1 = x0 + edge * 0.18;
      polygon([project(x0, 0.05, -0.65), project(x1, 0.05, -0.65),
        project(x1 + edge * 0.14, 0.05, 0.16), project(x0 + edge * 0.14, 0.05, 0.16)]);
      ctx.fillStyle = '#ffe1cda6';
      ctx.fill();
    }
  }

  function world(cue) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (cue?.lanes) {
      const power = cueProgress(cue);
      const depth = cue.active ? 0 : 24 * (1 - power) ** 1.18;
      const flame = cue.symbol === 'wake' || (cue.symbol === 'vortex' && cue.height === 'low');
      if (flame) drawWake(cue, depth, power);
      else for (const lane of cue.lanes) {
        const x = LANE_CENTERS[lane];
        switch (cue.symbol) {
          case 'laser':
            if (!cue.active) paintLaserLane(x, power);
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

  function icon(kind, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'stayLow') ctx.rotate(Math.PI);
    if (kind === 'jump' || kind === 'stayLow') {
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

  function badge(kind, x, y, color, { key, ready = true } = {}) {
    const width = key ? (key.length > 1 ? 83 : 62) : 38;
    const bx = clamp(x, width / 2 + 8, game.W - width / 2 - 8) - width / 2;
    rounded(bx, y - 17, width, 34, 9, ready ? WALL : '#152641bd', color, ready ? 1.8 : 1.1);
    icon(kind, bx + 19, y, 18, color);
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
    const color = cue.perfect ? '#ffe28b' : cue.ready ? PARRY : cue.early ? '#ff806f' : '#ffc67e';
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
      if (response && response.kind !== 'side') {
        const x = clamp(player.x, 32, game.W - 32);
        const y = player.y - clamp(player.s * 1.09, 43, 76);
        const ready = response.ready ?? true;
        badge(response.kind, x, y, ready ? '#ffe0a4' : '#d5e0ea', {
          ready, key: response.kind === 'jump' ? '↑' : undefined
        });
      }
    } else if (carrierCanLaunch(boss)) {
      const target = project(boss.x, 1.1, boss.z);
      badge('launch', target.x, target.y - 42, '#ffe0a4', { key: 'F' });
    }
    ctx.restore();
  }

  return { world, screen };
}
