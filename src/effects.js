import { LANE_COUNT, STATE, CRASH_DIVE_TIME } from './config.js';
import { TAU, clamp, lerp, rand, pick, easeOutCubic, easeInCubic } from './math.js';

export function createEffects(game, camera) {
  const { getPlayerScreen, laneCenter, project } = camera;

  function addParticle(p) {
    if (game.particles.length > 340) game.particles.splice(0, game.particles.length - 340);
    game.particles.push(p);
  }

  function spawnLanePuff(dir) {
    const p = getPlayerScreen();
    for (let i = 0; i < 5; i++) {
      addParticle({
        x: p.x - dir * 25 + rand(-8, 8),
        y: p.y + rand(19, 33),
        vx: -dir * rand(20, 65) + rand(-18, 18),
        vy: rand(-8, 18),
        life: rand(0.22, 0.45),
        maxLife: 0.45,
        size: rand(6, 13),
        color: '125,228,255',
        type: 'streak',
        drag: 3.6
      });
    }
  }

  function spawnJumpWave() {
    const p = getPlayerScreen();
    game.shockwaves.push({
      x: p.x, y: p.y + p.s * 0.48,
      r: 8, maxR: 72, life: 0.45, maxLife: 0.45,
      color: '100,240,255', width: 3
    });
    for (let i = 0; i < 12; i++) {
      addParticle({
        x: p.x + rand(-34, 34),
        y: p.y + rand(18, 43),
        vx: rand(-24, 24),
        vy: rand(15, 55),
        life: rand(0.25, 0.55),
        maxLife: 0.55,
        size: rand(2, 6),
        color: '115,240,255',
        type: 'spark',
        drag: 2.4
      });
    }
  }

  function spawnLandingPuff() {
    const p = project(game.player.x, 0, 0);
    game.shockwaves.push({
      x: p.x, y: p.y + p.s * 0.12,
      r: 4, maxR: 50, life: 0.36, maxLife: 0.36,
      color: '210,250,255', width: 2
    });
    for (let i = 0; i < 8; i++) {
      addParticle({
        x: p.x + rand(-28, 28),
        y: p.y + rand(-2, 9),
        vx: rand(-38, 38),
        vy: rand(-18, 2),
        life: rand(0.3, 0.55),
        maxLife: 0.55,
        size: rand(7, 15),
        color: '190,235,245',
        type: 'smoke',
        drag: 2.2
      });
    }
  }

  function spawnDamageBurst(color = '#ffb28e') {
    const p = getPlayerScreen();
    for (let i = 0; i < 22; i++) {
      const a = rand(0, TAU);
      const sp = rand(25, 150);
      addParticle({
        x: p.x,
        y: p.y + rand(-12, 12),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp + 20,
        life: rand(0.35, 0.9),
        maxLife: 0.9,
        size: rand(2, 7),
        color,
        type: i % 3 === 0 ? 'smoke' : 'spark',
        drag: 2.8
      });
    }
  }

  function spawnRepairSparkles() {
    const p = getPlayerScreen();
    for (let i = 0; i < 28; i++) {
      addParticle({
        x: p.x + rand(-50, 50),
        y: p.y + rand(-22, 30),
        vx: rand(-18, 18),
        vy: rand(-58, -12),
        life: rand(0.5, 1.1),
        maxLife: 1.1,
        size: rand(1.5, 4.5),
        color: i % 2 ? '94,255,218' : '172,250,255',
        type: 'spark',
        drag: 1.1,
        glow: true
      });
    }
  }

  function spawnLightningSparks(x, y) {
    for (let i = 0; i < 28; i++) {
      const a = rand(0, TAU);
      const sp = rand(30, 180);
      addParticle({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: rand(0.2, 0.62),
        maxLife: 0.62,
        size: rand(1.5, 4.5),
        color: i % 3 ? '205,186,255' : '255,255,255',
        type: 'spark',
        drag: 2.6,
        glow: true
      });
    }
  }

  function spawnCoinSparkle(p) {
    for (let i = 0; i < 8; i++) {
      const a = rand(0, TAU);
      const sp = rand(35, 120);
      addParticle({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 28,
        life: rand(0.22, 0.55),
        maxLife: 0.55,
        size: rand(1.2, 3.4),
        color: i % 2 ? '255,226,129' : '255,251,211',
        type: 'spark',
        drag: 2.4,
        glow: true
      });
    }
    game.shockwaves.push({
      x: p.x, y: p.y, r: 2, maxR: clamp(p.s * 0.25, 16, 42),
      life: 0.22, maxLife: 0.22, color: '255,216,106', width: 2
    });
  }

  function spawnItemBurst(p, kind) {
    const palettes = {
      magnet: ['255,110,148', '255,206,213', '255,236,200'],
      shield: ['105,239,255', '193,253,255', '78,173,255'],
      boost: ['255,208,107', '255,250,206', '255,156,71']
    };
    const palette = palettes[kind] || palettes.boost;
    for (let i = 0; i < 30; i++) {
      const a = rand(0, TAU);
      const sp = rand(35, 180);
      addParticle({
        x: p.x + rand(-8, 8),
        y: p.y + rand(-8, 8),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: rand(0.35, 0.9),
        maxLife: 0.9,
        size: rand(2, 6.5),
        color: pick(palette),
        type: i % 4 === 0 ? 'streak' : 'spark',
        drag: 2.2,
        glow: true
      });
    }
    game.shockwaves.push({
      x: p.x, y: p.y, r: 6, maxR: clamp(p.s * 0.9, 40, 110),
      life: 0.5, maxLife: 0.5, color: palette[0], width: 3
    });
  }

  function spawnBoostBurst() {
    const p = getPlayerScreen();
    game.shockwaves.push({
      x: p.x, y: p.y, r: 10, maxR: game.H * 0.24,
      life: 0.65, maxLife: 0.65, color: '255,215,122', width: 4
    });
    for (let i = 0; i < 42; i++) {
      const a = rand(0, TAU);
      const sp = rand(60, 260);
      addParticle({
        x: p.x + rand(-20, 20),
        y: p.y + rand(-25, 20),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp + 35,
        life: rand(0.35, 1.0),
        maxLife: 1.0,
        size: rand(2, 7),
        color: i % 3 ? '255,213,111' : '137,241,255',
        type: 'spark',
        drag: 2.1,
        glow: true
      });
    }
  }

  function spawnBoostSlam() {
    const p = project(game.player.x, 0, 1.2);
    game.shockwaves.push(
      { x: p.x, y: p.y, r: 10, maxR: game.H * 0.55, life: 0.8, maxLife: 0.8, color: '170,249,255', width: 6 },
      { x: p.x, y: p.y, r: 4, maxR: game.H * 0.34, life: 0.55, maxLife: 0.55, color: '255,255,233', width: 3 }
    );
    for (let i = 0; i < 60; i++) {
      const a = rand(0, TAU);
      const sp = rand(80, 360);
      addParticle({
        x: p.x + rand(-12, 12),
        y: p.y + rand(-8, 8),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.45 - rand(20, 70),
        life: rand(0.3, 0.9),
        maxLife: 0.9,
        size: rand(2, 7),
        color: i % 2 ? '238,255,255' : '126,230,255',
        type: i % 5 === 0 ? 'streak' : 'spark',
        drag: 2.3,
        glow: true
      });
    }
    sparkCloudShatterAll();
  }

  function spawnShieldBurst() {
    const p = getPlayerScreen();
    game.shockwaves.push({
      x: p.x, y: p.y, r: p.s * 0.4, maxR: p.s * 2.5,
      life: 0.55, maxLife: 0.55, color: '103,242,255', width: 5
    });
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * TAU;
      addParticle({
        x: p.x + Math.cos(a) * p.s * 0.75,
        y: p.y + Math.sin(a) * p.s * 0.5,
        vx: Math.cos(a) * rand(50, 170),
        vy: Math.sin(a) * rand(35, 130) - 25,
        life: rand(0.3, 0.75),
        maxLife: 0.75,
        size: rand(2, 5),
        color: i % 2 ? '112,243,255' : '231,255,255',
        type: 'spark',
        drag: 2,
        glow: true
      });
    }
  }

  function spawnCloudShatter(p) {
    for (let i = 0; i < 16; i++) {
      addParticle({
        x: p.x + rand(-p.s * 0.35, p.s * 0.35),
        y: p.y + rand(-p.s * 0.45, p.s * 0.16),
        vx: rand(-90, 90),
        vy: rand(-150, 35),
        life: rand(0.45, 1.0),
        maxLife: 1.0,
        size: rand(5, 14),
        color: '230,246,255',
        type: 'smoke',
        drag: 1.8,
        alpha: 0.7
      });
    }
  }

  function sparkCloudShatterAll() {
    for (const row of game.rows) {
      const z = row.wz - game.distance;
      if (z < -3 || z > 26) continue;
      for (let l = 0; l < LANE_COUNT; l++) {
        if (!row.cells[l]) continue;
        const p = project(laneCenter(l), 1.1, z);
        for (let i = 0; i < 4; i++) {
          addParticle({
            x: p.x + rand(-p.s * 0.3, p.s * 0.3),
            y: p.y + rand(-p.s * 0.4, p.s * 0.1),
            vx: rand(-70, 70),
            vy: rand(-120, 20),
            life: rand(0.35, 0.75),
            maxLife: 0.75,
            size: rand(3, 9),
            color: '232,249,255',
            type: 'smoke',
            drag: 1.8,
            alpha: 0.6
          });
        }
      }
    }
  }

  function spawnFeathers(b) {
    const p = project(b.x, b.y, b.z);
    for (let i = 0; i < 16; i++) {
      addParticle({
        x: p.x + rand(-22, 22),
        y: p.y + rand(-12, 12),
        vx: rand(-80, 80),
        vy: rand(-20, 80),
        life: rand(0.45, 1.15),
        maxLife: 1.15,
        size: rand(3, 8),
        color: b.hue ? '255,220,170' : '232,251,255',
        type: 'feather',
        drag: 1.9,
        rot: rand(0, TAU),
        spin: rand(-7, 7)
      });
    }
  }

  function spawnTakeoffVapor() {
    const p = getPlayerScreen();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        addParticle({
          x: p.x + side * p.s * 0.43 + rand(-3, 3),
          y: p.y + p.s * 0.27 + rand(-3, 3),
          vx: side * rand(10, 33),
          vy: rand(24, 88),
          life: rand(0.48, 0.92),
          maxLife: 0.92,
          size: rand(6, 14),
          color: '229,249,255',
          type: 'smoke',
          drag: 1.2,
          alpha: 0.52
        });
      }
    }
  }

  function spawnSmoke(dt) {
    if (game.state === STATE.PLAYING && game.hp === 1 && game.repairTimer > 0) {
      game.smokeAccum += dt;
      const p = getPlayerScreen();
      const interval = 0.046;
      while (game.smokeAccum > interval) {
        game.smokeAccum -= interval;
        const side = Math.random() < 0.5 ? -1 : 1;
        addParticle({
          x: p.x + side * p.s * 0.31 + rand(-7, 7),
          y: p.y + p.s * 0.17 + rand(-4, 5),
          vx: rand(-18, 18) - game.player.bank * 19 + side * 8,
          vy: rand(-58, -27),
          life: rand(0.8, 1.5),
          maxLife: 1.5,
          size: rand(9, 20),
          color: Math.random() < 0.26 ? '91,99,110' : '27,31,39',
          type: 'smoke',
          drag: 0.92,
          alpha: 0.7,
          dark: true
        });
      }
    }

    if (game.state === STATE.CRASHING && game.crash && !game.crash.exploded) {
      game.crash.smokeAccum += dt;
      const dive = easeInCubic(clamp(game.crash.t / CRASH_DIVE_TIME, 0, 1));
      const px = lerp(game.crash.startX, game.crash.impactX, dive);
      const py = lerp(game.crash.startY, game.crash.impactY, dive);
      while (game.crash.smokeAccum > 0.035) {
        game.crash.smokeAccum -= 0.035;
        addParticle({
          x: px + rand(-24, 24),
          y: py + rand(-16, 18),
          vx: rand(-50, 50),
          vy: rand(-15, 65),
          life: rand(0.5, 1.1),
          maxLife: 1.1,
          size: rand(7, 18),
          color: Math.random() < 0.35 ? '255,124,76' : '35,40,49',
          type: Math.random() < 0.28 ? 'spark' : 'smoke',
          drag: 1.6,
          alpha: 0.8
        });
      }
    }
  }

  function updateParticles(dt) {
    for (const p of game.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      if (p.type === 'smoke') {
        p.vy -= 10 * dt;
        p.size += 12 * dt;
      } else if (p.type === 'feather') {
        p.vy += 22 * dt;
        p.vx *= (1 - 0.8 * dt);
        p.rot += p.spin * dt;
      } else if (p.type === 'spark') {
        p.vy += 9 * dt;
      }
    }
    game.particles = game.particles.filter(p => p.life > 0);

    for (const b of game.bolts) b.life -= dt;
    game.bolts = game.bolts.filter(b => b.life > 0);

    for (const s of game.shockwaves) {
      s.life -= dt;
      const t = 1 - s.life / s.maxLife;
      s.r = lerp(6, s.maxR, easeOutCubic(clamp(t, 0, 1)));
    }
    game.shockwaves = game.shockwaves.filter(s => s.life > 0);
  }

  function updateScreenEffects(dt) {
    game.shake = Math.max(0, game.shake - dt * 36);
    const s = game.shake;
    game.shakeX = rand(-s, s) * 0.55;
    game.shakeY = rand(-s, s) * 0.42;
    game.flash = Math.max(0, game.flash - dt * 2.6);
    game.itemFlash = Math.max(0, game.itemFlash - dt * 3.2);
    game.repairHealPulse = Math.max(0, game.repairHealPulse - dt * 2);
  }

  function createExplosion(x, y) {
    game.shockwaves.push(
      { x, y, r: 10, maxR: game.H * 0.28, life: 0.85, maxLife: 0.85, color: '255,179,95', width: 5 },
      { x, y, r: 4, maxR: game.H * 0.15, life: 0.58, maxLife: 0.58, color: '255,248,209', width: 3 },
      { x, y, r: 18, maxR: game.H * 0.4, life: 1.2, maxLife: 1.2, color: '255,92,78', width: 2 }
    );
    for (let i = 0; i < 120; i++) {
      const a = rand(0, TAU);
      const sp = rand(45, 390);
      const fire = Math.random() < 0.6;
      addParticle({
        x: x + rand(-18, 18),
        y: y + rand(-15, 15),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rand(25, 125),
        life: rand(0.5, 1.75),
        maxLife: 1.75,
        size: rand(fire ? 4 : 12, fire ? 16 : 34),
        color: fire ? (Math.random() < 0.5 ? '255,210,115' : '255,102,62') : (Math.random() < 0.5 ? '31,34,42' : '54,47,50'),
        type: fire ? 'spark' : 'smoke',
        drag: fire ? 1.9 : 1.15,
        glow: fire,
        alpha: fire ? 1 : 0.78
      });
    }
    for (let i = 0; i < 28; i++) {
      addParticle({
        x, y,
        vx: rand(-240, 240),
        vy: rand(-300, -70),
        life: rand(1.0, 2.0),
        maxLife: 2.0,
        size: rand(3, 11),
        color: i % 2 ? '69,78,92' : '148,111,86',
        type: 'debris',
        drag: 0.9,
        rot: rand(0, TAU),
        spin: rand(-9, 9)
      });
    }
  }

  return {
    spawnLanePuff, spawnJumpWave, spawnLandingPuff, spawnDamageBurst, spawnRepairSparkles,
    spawnLightningSparks, spawnCoinSparkle, spawnItemBurst, spawnBoostBurst,
    spawnBoostSlam, spawnShieldBurst, spawnCloudShatter, spawnFeathers, spawnTakeoffVapor,
    spawnSmoke, updateParticles, updateScreenEffects, createExplosion
  };
}
