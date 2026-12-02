import { HELICOPTER_LIVERIES } from './helicopter-livery.js';
import { createLiveryPreview } from './home-scene.js';

const STORAGE_KEY = 'skyRunnerLivery';

export function createWardrobe(game, dom, repaint) {
  function load() {
    try {
      const key = localStorage.getItem(STORAGE_KEY);
      if (Object.hasOwn(HELICOPTER_LIVERIES, key)) game.liveryKey = key;
    } catch (_) {}
  }

  function updateSelection() {
    for (const button of dom.liveryCards.children) {
      button.setAttribute('aria-pressed', String(button.dataset.livery === game.liveryKey));
    }
    const title = HELICOPTER_LIVERIES[game.liveryKey].title;
    dom.wardrobeCurrent.textContent = '当前涂装 · ' + title;
  }

  function open() {
    if (!dom.liveryCards.childElementCount) {
      const drawPreview = createLiveryPreview();
      for (const [key, livery] of Object.entries(HELICOPTER_LIVERIES)) {
        const button = document.createElement('button');
        const preview = document.createElement('canvas');
        const label = document.createElement('span');
        button.type = 'button';
        button.dataset.livery = key;
        button.style.setProperty('--paint-a', livery.swatches[0]);
        button.style.setProperty('--paint-b', livery.swatches[1]);
        preview.width = 154;
        preview.height = 79;
        preview.setAttribute('aria-hidden', 'true');
        label.textContent = livery.title;
        button.append(preview, label);
        dom.liveryCards.append(button);
        drawPreview(preview, livery);
      }
    }
    updateSelection();
  }

  dom.liveryCards.addEventListener('click', event => {
    const key = event.target.closest('button[data-livery]')?.dataset.livery;
    if (!Object.hasOwn(HELICOPTER_LIVERIES, key) || key === game.liveryKey) return;
    game.liveryKey = key;
    try { localStorage.setItem(STORAGE_KEY, key); } catch (_) {}
    updateSelection();
    repaint();
  });

  return { load, open };
}
