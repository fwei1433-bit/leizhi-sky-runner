import { clamp, lerp, damp } from './math.js';
import { chargeCountdown, scheduleCharge, WARNING_TIME, FIELD_TIME, RECHARGE_TIME } from './lightning.js';

// Even a last-second block must leave the full activation window for the next strike.
const MIN_STRIKE_GAP = FIELD_TIME + RECHARGE_TIME + FIELD_TIME + 0.1;

export function createWeather(profile, random = Math.random, deadline = Infinity) {
  const intensity = clamp(profile.severity / 1.28, 0, 1);
  const gap = lerp(20, 7, intensity);
  const span = lerp(10, 19, intensity);
  const minStrikeGap = MIN_STRIKE_GAP + lerp(0.4, 0, intensity);
  const strikeGapVariation = lerp(1.1, 1.2, intensity);
  let nextStart = profile.lightning === false ? Infinity : profile.stormStart + random() * 2;
  let nextStrike = Infinity;
  let nextFlash = Infinity;
  const weather = {
    stormy: false, blend: 0, endsAt: 0, charge: null, flash: null,
    update(now, dt) {
      if (!weather.stormy && now >= nextStart && now + WARNING_TIME < deadline) {
        weather.stormy = true;
        weather.endsAt = Math.min(now + span + random() * 4, deadline);
        nextStrike = now + WARNING_TIME + 0.55;
        nextFlash = now + 0.8;
      }
      if (weather.stormy && now >= weather.endsAt && (!weather.charge || weather.charge.result)) {
        weather.stormy = false;
        nextStart = now + gap * lerp(0.8, 1.16, random());
        weather.charge = null;
        weather.flash = null;
      }
      if (weather.stormy && (!weather.charge || weather.charge.result) &&
          now >= nextStrike - WARNING_TIME && now + WARNING_TIME < weather.endsAt) {
        weather.charge = scheduleCharge(now, 0);
        nextStrike = weather.charge.strikeAt + minStrikeGap + random() * strikeGapVariation;
      }
      if (weather.stormy && now >= nextFlash) {
        weather.flash = { startedAt: now, x: lerp(0.10, 0.87, random()), seed: random() * 1000 };
        nextFlash = now + lerp(1.9, 4.5, random());
      }
      weather.blend = damp(weather.blend, Number(weather.stormy), 1.35, dt);
    }
  };
  return weather;
}

export function warningPulse(charge, now) {
  const countdown = chargeCountdown(charge, now);
  if (!countdown) return null;
  const { progress } = countdown;
  const phase = 2.55 * progress + 5.35 * progress ** 2.7;
  return { progress, beat: Math.floor(phase) };
}
