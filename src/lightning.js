import { clamp } from './math.js';

export const WARNING_TIME = 3;
export const FIELD_TIME = 1.2;
export const FIELD_GRACE = 0.2;
export const RECHARGE_TIME = 2;
const FADE_TIME = 0.52;
const EPSILON = 1e-9;

export function activateField(previous, now) {
  if (previous && now < previous.readyAt - EPSILON) return previous;
  const endsAt = now + FIELD_TIME;
  return { startedAt: now, endsAt, readyAt: endsAt + RECHARGE_TIME };
}

export function fieldBlocks(field, strikeAt) {
  return !!field && strikeAt >= field.startedAt - EPSILON &&
    strikeAt <= field.endsAt + FIELD_GRACE + EPSILON;
}

export function fieldStatus(field, now) {
  if (!field || now >= field.readyAt - EPSILON) return { phase: 'ready', progress: 1, remaining: 0 };
  if (now < field.endsAt) {
    const remaining = field.endsAt - now;
    return { phase: 'active', progress: remaining / FIELD_TIME, remaining };
  }
  const remaining = field.readyAt - now;
  return { phase: 'recharging', progress: 1 - remaining / RECHARGE_TIME, remaining };
}

export function scheduleCharge(now, delay) {
  const warnsAt = now + delay;
  return { warnsAt, strikeAt: warnsAt + WARNING_TIME, result: null, fadeUntil: 0 };
}

export function chargeCountdown(charge, now) {
  if (!charge || charge.result || now < charge.warnsAt || now >= charge.strikeAt) return null;
  const remaining = charge.strikeAt - now;
  const progress = (now - charge.warnsAt) / (charge.strikeAt - charge.warnsAt);
  return { remaining, progress };
}

export function resolveCharge(charge, now, field, covered = false) {
  if (charge.result || now + EPSILON < charge.strikeAt) return null;
  charge.result = fieldBlocks(field, charge.strikeAt) || covered ? 'blocked' : 'strike';
  if (charge.result === 'blocked') charge.fadeUntil = charge.strikeAt + FADE_TIME;
  return charge.result;
}

export function chargeStrength(charge, now) {
  if (!charge) return 0;
  if (charge.result === 'blocked') return clamp((charge.fadeUntil - now) / FADE_TIME, 0, 1) ** 1.4;
  if (charge.result) return 0;
  return clamp((now - charge.warnsAt) / WARNING_TIME, 0, 1);
}
