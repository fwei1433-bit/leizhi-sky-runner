import { clamp, lerp } from './math.js';

function makeGrade(original, dark, light) {
  return {
    original,
    shadow: dark.map(channel => channel * (1 - original)),
    range: light.map((channel, i) => (channel - dark[i]) * (1 - original))
  };
}

const MORNING = makeGrade(1, [0, 0, 0], [255, 255, 255]);
const SUNSET = makeGrade(0.08, [57, 23, 47], [255, 201, 166]);
const NIGHT = makeGrade(0.06, [12, 10, 34], [136, 153, 221]);
const STORM = makeGrade(0.06, [24, 13, 46], [166, 152, 209]);
const CLEAR_SKIES = [MORNING, SUNSET, NIGHT];

export function mixRgb(first, second, blend) {
  return first.map((channel, i) => lerp(channel, second[i], blend));
}

function mixGrades(first, second, blend) {
  if (blend <= 0) return first;
  if (blend >= 1) return second;
  return {
    original: lerp(first.original, second.original, blend),
    shadow: mixRgb(first.shadow, second.shadow, blend),
    range: mixRgb(first.range, second.range, blend)
  };
}

export function sceneLighting(game) {
  const clock = game.runSeconds / 90;
  const index = game.level ? (game.level.number <= 6 ? 0 : game.level.number <= 14 ? 1 : 2) : Math.floor(clock) % 3;
  const next = (index + 1) % CLEAR_SKIES.length;
  const blend = game.level ? 0 : clamp((clock % 1 - 0.91) / 0.09, 0, 1);
  const storm = clamp(game.weather?.blend ?? 0, 0, 1);
  const clear = mixGrades(CLEAR_SKIES[index], CLEAR_SKIES[next], blend);
  const surface = mixGrades(clear, STORM, storm);
  return { index, next, blend, storm, clear, surface };
}

export function relight(rgb, grade) {
  if (grade.original === 1) return rgb;
  const luma = (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722) / 255;
  return rgb.map((channel, i) => grade.original * channel + grade.shadow[i] + grade.range[i] * luma);
}

export function rgbChannels(rgb) {
  return rgb.map(Math.round).join(',');
}

export function colorCss(rgb, alpha) {
  const channels = rgbChannels(rgb);
  return alpha === undefined ? 'rgb(' + channels + ')' : 'rgba(' + channels + ',' + alpha + ')';
}
