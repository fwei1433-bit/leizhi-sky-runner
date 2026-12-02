import { createHullArtwork, HULL_DESIGNS } from './livery-art.js';

export const BRYANT_LIVERY = {
  title: '经典 24 号',
  swatches: ['#ffd24d', '#512a8b'],
  colors: {
    body: '#ffd24d',
    pinstripe: '#fff0a1',
    underside: '#c48b2e',
    stripe: '#512a8b',
    accent: '#8b5bc0',
    trim: '#2f2349',
    lettering: '#101019'
  },
  number: '24',
  name: 'BRYANT'
};

export const DEFAULT_LIVERY = 'bryant';
export const HELICOPTER_LIVERIES = {
  bryant: BRYANT_LIVERY,
  spring: {
    title: '恒大冰泉', swatches: ['#1469d8', '#e2f5ff'], artwork: HULL_DESIGNS.spring,
    colors: {
      body: '#1b68d1', pinstripe: '#f8fcff', underside: '#154b92',
      stripe: '#e2f5ff', accent: '#83d4ff', trim: '#123b78'
    }
  },
  split: {
    title: '雪碧 × 巧乐兹', swatches: ['#138254', '#25212a'], artwork: HULL_DESIGNS.split,
    colors: {
      body: '#25212a', pinstripe: '#ad7053', underside: '#19161e',
      stripe: '#583d38', accent: '#cf8d56', trim: '#24212a'
    },
    leftColors: {
      body: '#128554', pinstripe: '#c9fba5', underside: '#095542',
      stripe: '#32ab6d', accent: '#b6ea59', trim: '#153f36'
    }
  },
  tea: {
    title: '冰红茶', swatches: ['#ffcf3b', '#294777'], artwork: HULL_DESIGNS.tea,
    colors: {
      body: '#ffd44a', pinstripe: '#fff3ae', underside: '#c87d25',
      stripe: '#ef862b', accent: '#cf4932', trim: '#293d64'
    }
  }
};

const glyphs = {
  '2': ['01110','11011','00011','00110','01100','11000','11111'],
  '4': ['00011','00111','01111','11011','11111','00011','00011'],
  B: ['11110','11011','11011','11110','11011','11011','11110'],
  R: ['11110','11011','11011','11110','11100','11010','11011'],
  Y: ['11011','11011','11011','01110','00100','00100','00100'],
  A: ['01110','11011','11011','11111','11011','11011','11011'],
  N: ['11001','11101','11101','11011','11011','11011','11001'],
  T: ['11111','01110','00100','00100','00100','00100','00100']
};

function stencilTexture(text, color) {
  if (!text) return null;
  const letters = Array.from(text.toUpperCase());
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const pixel = 8;
  if (letters.every(letter => glyphs[letter])) {
    canvas.width = (letters.length * 6 - 1) * pixel;
    canvas.height = 7 * pixel;
    ctx.fillStyle = color;
    for (const [index, letter] of letters.entries()) {
      for (const [row, pattern] of glyphs[letter].entries()) {
        for (const run of pattern.matchAll(/1+/g)) {
          ctx.fillRect((index * 6 + run.index) * pixel, row * pixel, run[0].length * pixel, pixel);
        }
      }
    }
  } else {
    canvas.width = Math.max(64, letters.length * 48);
    canvas.height = 64;
    ctx.fillStyle = color;
    ctx.font = '900 58px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.toUpperCase(), canvas.width / 2, 31, canvas.width);
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function material(hex, sheen) {
  const rgb = Number.parseInt(hex.slice(1), 16);
  return [rgb >> 16, (rgb >> 8) & 255, rgb & 255, sheen];
}

const paintSlots = { body: 0.31, pinstripe: 0.31, underside: 0.22, stripe: 0.47, accent: 0.50, trim: 0.25 };
const materialCache = new WeakMap();

export function createHelicopterMaterials(livery) {
  if (materialCache.has(livery)) return materialCache.get(livery);
  const { colors, number, name } = livery;
  const numberTexture = livery.decals?.number ?? stencilTexture(number, colors.lettering);
  const nameTexture = livery.decals?.name ?? stencilTexture(name, colors.stripe);
  const materials = {
    metal: [134, 143, 163, 0.59],
    fastener: [175, 185, 203, 0.52],
    glass: [39, 74, 124, 1.33],
    glassEdge: [82, 125, 175, 0.72],
    glint: [175, 229, 238, 0.64],
    port: [247, 74, 69, 0.88],
    starboard: [77, 222, 180, 0.86],
    light: [255, 234, 162, 0.9],
    number: numberTexture && [255, 255, 255, 0, { image: numberTexture }],
    name: nameTexture && [255, 255, 255, 0, { image: nameTexture }]
  };
  for (const [slot, sheen] of Object.entries(paintSlots)) materials[slot] = material(colors[slot], sheen);
  for (const side of ['left', 'right']) {
    const surface = livery.artwork && { image: createHullArtwork(livery.artwork, side), surface: true };
    const palette = side === 'left' && livery.leftColors;
    for (const slot of Object.keys(paintSlots)) {
      const color = palette?.[slot];
      const base = color ? material(color, paintSlots[slot]) : materials[slot];
      materials[side + ':' + slot] = base;
      materials['hull:' + side + ':' + slot] = surface ? [...base, surface] : base;
    }
  }
  const variants = {
    lit: materials,
    dimmed: { ...materials, port: [124, 53, 76, 0.3], starboard: [31, 99, 110, 0.3] }
  };
  materialCache.set(livery, variants);
  return variants;
}
