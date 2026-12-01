import { LEVEL_COUNT } from './config.js';
import { clamp, lerp } from './math.js';

// Bounds of the downloaded EPSG:3857 image, expressed in WGS84 degrees.
const bounds = { north: 34.37, south: 33.55, west: -119.27, east: -117.66 };
const controlPoints = [
  [33.6758833, -117.8723529],
  [33.718, -118.054],
  [33.765, -118.201],
  [33.788, -118.311],
  [33.851, -118.402],
  [33.947, -118.465],
  [34.026, -118.539],
  [34.041, -118.687],
  [34.053, -118.830],
  [34.099, -118.975],
  [34.162, -119.044],
  [34.2118631, -119.0808475]
];
const zoomSteps = [1, 1.55, 2.2];
const mercatorY = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));

export function projectMapPoint([latitude, longitude]) {
  return {
    x: (longitude - bounds.west) / (bounds.east - bounds.west),
    y: (mercatorY(bounds.north) - mercatorY(latitude)) / (mercatorY(bounds.north) - mercatorY(bounds.south))
  };
}

function buildLevelRoute() {
  const mapPoints = controlPoints.map(projectMapPoint);
  const length = [0];
  for (let i = 1; i < mapPoints.length; i++) {
    const a = mapPoints[i - 1], b = mapPoints[i];
    // Recover the image aspect ratio for even spacing in the map plane.
    length.push(length[i - 1] + Math.hypot(b.x - a.x, (b.y - a.y) * 1258 / 2048));
  }
  return Array.from({ length: LEVEL_COUNT }, (_, i) => {
    if (i === 0) return controlPoints[0];
    if (i === LEVEL_COUNT - 1) return controlPoints.at(-1);
    const distance = length.at(-1) * i / (LEVEL_COUNT - 1);
    const end = length.findIndex(mark => mark >= distance);
    const t = (distance - length[end - 1]) / (length[end] - length[end - 1]);
    return controlPoints[end].map((value, axis) => lerp(controlPoints[end - 1][axis], value, t));
  });
}

export const LEVEL_ROUTE = buildLevelRoute();
const route = LEVEL_ROUTE.map(projectMapPoint);

export function createLevelMap(dom) {
  const { mapViewport: viewport, mapStage: stage, mapTrack: canvas } = dom;
  const ctx = canvas.getContext('2d');
  let zoom = 0;
  let unlocked = 1;
  let selected = 1;
  let drag = null;

  for (const [i, point] of route.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.level = i + 1;
    button.style.left = (point.x * 100).toFixed(5) + '%';
    button.style.top = (point.y * 100).toFixed(5) + '%';
    const number = document.createElement('b');
    number.textContent = String(i + 1).padStart(2, '0');
    const stars = document.createElement('small');
    stars.setAttribute('aria-hidden', 'true');
    button.append(number, stars);
    if (i === 0 || i === LEVEL_COUNT - 1) {
      const endpoint = document.createElement('span');
      endpoint.className = 'map-endpoint';
      endpoint.textContent = i === 0 ? '起点' : '终点';
      button.append(endpoint);
    }
    dom.levelGrid.append(button);
  }

  function draw() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    function stroke(count, color, width, dash = []) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (const { x, y } of route.slice(0, count)) ctx.lineTo(x * w, y * h);
      ctx.stroke();
    }

    stroke(LEVEL_COUNT, '#101b225e', 6);
    stroke(LEVEL_COUNT, '#e4f2f6b5', 1.7, [3, 5]);
    if (unlocked > 1) stroke(unlocked, '#8ef7e5', 2.4);
  }

  function applyZoom(next, center) {
    const oldWidth = stage.clientWidth;
    const oldHeight = stage.clientHeight;
    const anchor = center ?? {
      x: oldWidth ? (viewport.scrollLeft + viewport.clientWidth / 2) / oldWidth : 0.5,
      y: oldHeight ? (viewport.scrollTop + viewport.clientHeight / 2) / oldHeight : 0.5
    };
    zoom = clamp(next, 0, zoomSteps.length - 1);
    stage.style.setProperty('--route-zoom', zoomSteps[zoom]);
    viewport.classList.toggle('map-fit', zoom === 0);
    dom.mapZoomOut.disabled = zoom === 0;
    dom.mapZoomIn.disabled = zoom === zoomSteps.length - 1;
    viewport.scrollLeft = anchor.x * stage.clientWidth - viewport.clientWidth / 2;
    viewport.scrollTop = anchor.y * stage.clientHeight - viewport.clientHeight / 2;
    draw();
  }

  function reveal() {
    const { x, y } = route[selected - 1];
    const left = x * stage.clientWidth - viewport.scrollLeft;
    const top = y * stage.clientHeight - viewport.scrollTop;
    if (left < 24 || left > viewport.clientWidth - 24 || top < 24 || top > viewport.clientHeight - 24) {
      viewport.scrollLeft += left - viewport.clientWidth / 2;
      viewport.scrollTop += top - viewport.clientHeight / 2;
    }
  }

  dom.mapZoomIn.addEventListener('click', () => applyZoom(zoom + 1, route[selected - 1]));
  dom.mapZoomOut.addEventListener('click', () => applyZoom(zoom - 1));
  dom.mapZoomFit.addEventListener('click', () => applyZoom(0));
  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('button')) return;
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (!drag) return;
    viewport.scrollLeft = drag.left + drag.x - event.clientX;
    viewport.scrollTop = drag.top + drag.y - event.clientY;
  });
  viewport.addEventListener('lostpointercapture', () => { drag = null; });
  new ResizeObserver(draw).observe(stage);

  return {
    open() {
      applyZoom(viewport.clientWidth < 660 ? 2 : 0, route[selected - 1]);
    },
    update(number, progress) {
      selected = number;
      const firstIncomplete = progress.indexOf(0);
      unlocked = firstIncomplete < 0 ? LEVEL_COUNT : firstIncomplete + 1;
      for (const [i, button] of Array.from(dom.levelGrid.children).entries()) {
        const stars = progress[i];
        button.disabled = i + 1 > unlocked;
        button.classList.toggle('cleared', stars > 0);
        button.setAttribute('aria-pressed', String(i + 1 === selected));
        button.querySelector('small').textContent = stars ? '★' + stars : '';
        const desc = '第 ' + (i + 1) + ' 关' + (button.disabled ? '，未解锁' : '，' + stars + ' 星');
        button.setAttribute('aria-label', desc);
        button.title = desc;
      }
      reveal();
      draw();
    }
  };
}
