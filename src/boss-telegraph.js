import { GRAVITY, JUMP_VELOCITY, LANE_CENTERS } from './config.js';
import { bossCanParry, laneAt, LASER_PULSES, PERFECT_PARRY_WINDOW, SCOUT_SPEED } from './bosses.js';
import { LOW_SPECIAL_CLEARANCE, HIGH_SPECIAL_CLEARANCE, SPECIALS } from './boss-specials.js';
import { clamp } from './math.js';

const ALL_LANES = LANE_CENTERS.map((_, lane) => lane);
const ageLeft = boss => Math.max(0, boss.duration - boss.age);

export function bossTelegraph(boss) {
  if (boss.special) {
    const { key, height, lanes, beat } = boss.special;
    const spec = SPECIALS[key];
    const clearance = height === 'high' ? HIGH_SPECIAL_CLEARANCE : LOW_SPECIAL_CLEARANCE;
    return {
      lanes, height, clearance, color: spec.color, symbol: spec.shape, beat, beats: spec.beats,
      remaining: ageLeft(boss), lead: spec.lead, active: boss.phase === 'specialFire',
      resolved: boss.phase === 'specialFire'
    };
  }
  if (boss.carrierStrike) {
    const strike = boss.carrierStrike;
    return {
      lanes: strike.lanes, height: 'any', color: '#bf85ff', symbol: 'cannon',
      remaining: Math.max(0, strike.impactAt - boss.time), lead: strike.impactAt - strike.warnedAt,
      active: strike.firing, resolved: strike.hit
    };
  }
  if (boss.phase === 'dodge' && boss.missile) {
    return {
      lanes: boss.lanes, height: 'low', clearance: boss.missile.clearance, color: '#ff986c',
      symbol: 'missile', remaining: ageLeft(boss), lead: boss.duration, tracking: !boss.missile.locked,
      beat: boss.salvo - 1, beats: 2, active: false
    };
  }
  if (boss.phase === 'inbound') {
    return {
      symbol: 'parry', remaining: ageLeft(boss), lead: boss.duration,
      ready: bossCanParry(boss), perfect: bossCanParry(boss) && ageLeft(boss) <= PERFECT_PARRY_WINDOW,
      early: boss.time < boss.earlyUntil
    };
  }
  if (boss.phase === 'warning' || boss.phase === 'attack') {
    if (boss.kind === 'missile') return { symbol: 'parry', ready: false, acquiring: true, remaining: ageLeft(boss), lead: boss.duration };
    const firing = boss.phase === 'attack';
    return {
      lanes: boss.lanes, height: 'any', color: '#ff78ac', symbol: 'laser',
      remaining: firing ? 0 : ageLeft(boss), lead: boss.duration,
      active: firing, resolved: firing, beat: boss.salvo, beats: LASER_PULSES
    };
  }
  if (boss.phase === 'dodgeWarning') return { symbol: 'incoming', remaining: ageLeft(boss), lead: boss.duration };
  if (boss.phase === 'patrol') {
    const approaching = boss.scouts.filter(scout => scout.z > 0 && scout.z <= 16);
    if (approaching.length) {
      const nearest = Math.min(...approaching.map(scout => scout.z));
      return {
        lanes: approaching.filter(scout => scout.z - nearest < 2).map(scout => scout.lane),
        height: 'any', color: '#ffbc71', symbol: 'scout', remaining: nearest / SCOUT_SPEED, lead: 16 / SCOUT_SPEED
      };
    }
  }
  return null;
}

export function telegraphResponse(cue, player) {
  if (!cue?.lanes || cue.resolved || cue.tracking) return null;
  const lane = laneAt(player.x);
  if (!cue.lanes.includes(lane)) return null;
  const safe = ALL_LANES.filter(candidate => !cue.lanes.includes(candidate));
  if (safe.length) {
    const preferred = safe.reduce((best, next) => Math.abs(next - lane) < Math.abs(best - lane) ? next : best);
    return { kind: 'side', lane: preferred, direction: Math.sign(preferred - lane) };
  }
  if (cue.height === 'high') return { kind: 'stayLow' };
  if (cue.height === 'low') {
    // The badge fills only during the interval where a jump from level flight would clear the attack.
    const span = Math.sqrt(Math.max(0, JUMP_VELOCITY ** 2 - 2 * GRAVITY * cue.clearance));
    const earliest = (JUMP_VELOCITY + span) / GRAVITY;
    const latest = (JUMP_VELOCITY - span) / GRAVITY;
    return { kind: 'jump', ready: cue.remaining >= latest && cue.remaining <= earliest };
  }
  return null;
}

export function cueProgress(cue) {
  return 1 - clamp(cue.remaining / cue.lead, 0, 1);
}
