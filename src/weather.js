import { clamp, lerp, damp } from './math.js';
import { scheduleCharge, WARNING_TIME } from './lightning.js';

export function createWeather(profile, random = Math.random, deadline = Infinity) {
  const intensity = clamp(profile.severity / 1.28, 0, 1);
  const gap = lerp(20, 7, intensity);
  const span = lerp(10, 19, intensity);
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
      if (weather.stormy && now >= nextStrike - WARNING_TIME && nextStrike < weather.endsAt) {
        weather.charge = scheduleCharge(nextStrike - WARNING_TIME, 0);
        nextStrike += lerp(4.03, 3.42, intensity) + random() * 0.09;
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
  if (!charge || now < charge.warnsAt || charge.result) return null;
  const progress = clamp((now - charge.warnsAt) / WARNING_TIME, 0, 1);
  const phase = 2.55 * progress + 5.35 * progress ** 2.7;
  return { progress, beat: Math.floor(phase), glow: (0.5 + 0.5 * Math.cos(phase * Math.PI * 2)) ** 1.6 };
}
