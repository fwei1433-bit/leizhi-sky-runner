import { clamp } from './math.js';

export function createShowcaseRenderer(highDetail = false) {
  const canvas = document.createElement('canvas');
  const painter = canvas.getContext('2d');
  let pixels;
  let colors;
  let depths;
  const geometry = new WeakMap();

  function prepare(width, height) {
    if (pixels?.width >= width && pixels.height >= height) return;
    canvas.width = Math.max(pixels?.width ?? 0, Math.ceil(width / 64) * 64);
    canvas.height = Math.max(pixels?.height ?? 0, Math.ceil(height / 64) * 64);
    pixels = painter.createImageData(canvas.width, canvas.height);
    colors = new Uint32Array(pixels.data.buffer);
    depths = new Float32Array(colors.length);
  }

  function prepareGeometry(triangles) {
    if (geometry.has(triangles)) return geometry.get(triangles);
    const vertices = new Map();
    function point(vertex) {
      if (!vertices.has(vertex)) {
        vertices.set(vertex, {
          vertex, x: 0, y: 0, inverseDepth: 0, light: 0, shine: 0,
          u: vertex.u, v: vertex.v, paint: null, red: 0, green: 0, blue: 0
        });
      }
      return vertices.get(vertex);
    }
    const faces = triangles.map(([a, b, c, slot]) => [point(a), point(b), point(c), slot]);
    const mesh = { faces, points: [...vertices.values()] };
    geometry.set(triangles, mesh);
    return mesh;
  }

  function shade(point, paint) {
    if (point.paint === paint) return;
    const sheen = point.shine * paint[3];
    point.red = Math.min(255, paint[0] * point.light + sheen);
    point.green = Math.min(255, paint[1] * point.light + sheen * 1.08);
    point.blue = Math.min(255, paint[2] * point.light + sheen * 1.18);
    point.paint = paint;
  }

  function draw(target, layers, project, yaw, pixelRatio) {
    const sine = Math.sin(yaw);
    const cosine = Math.cos(yaw);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;

    for (const { triangles, transform } of layers) {
      for (const p of prepareGeometry(triangles).points) {
        const { vertex } = p;
        const position = transform ? transform(vertex.position) : vertex.position;
        const [nx, ny, nz] = transform ? transform(vertex.normal, true) : vertex.normal;
        const view = project(position);
        const xLight = nx * cosine + nz * sine;
        const zLight = -nx * sine + nz * cosine;
        const diffuse = Math.max(0, -0.48 * xLight + 0.80 * ny + 0.36 * zLight);
        const glow = Math.max(0, -0.34 * xLight + 0.79 * ny - 0.51 * zLight) ** 22;
        p.x = view.x;
        p.y = view.y;
        p.inverseDepth = 1 / view.depth;
        p.light = 0.60 + 0.36 * diffuse + 0.12 * Math.max(0, ny);
        p.shine = glow * 70 + clamp(ny + 0.52, 0, 1) * 26;
        p.paint = null;
        left = Math.min(left, p.x);
        top = Math.min(top, p.y);
        right = Math.max(right, p.x);
        bottom = Math.max(bottom, p.y);
      }
    }
    if (!Number.isFinite(left)) return;

    // The depth buffer resolves skids, blades and overlapping fittings.
    left = Math.floor(left) - 2;
    top = Math.floor(top) - 2;
    const sample = highDetail ? Math.min(1.9, pixelRatio * 1.24) : Math.min(1.75, pixelRatio * 1.4);
    const width = Math.ceil((right - left + 2) * sample);
    const height = Math.ceil((bottom - top + 2) * sample);
    prepare(width, height);
    colors.fill(0, 0, height * canvas.width);
    depths.fill(0, 0, height * canvas.width);

    function raster(a, b, c, paint) {
      const ax = (a.x - left) * sample, ay = (a.y - top) * sample;
      const bx = (b.x - left) * sample, by = (b.y - top) * sample;
      const cx = (c.x - left) * sample, cy = (c.y - top) * sample;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 0.002) return;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
      const waStep = (by - cy) / area;
      const wbStep = (cy - ay) / area;
      const waSlope = (cx - bx) / area;
      const wbSlope = (ax - cx) / area;
      shade(a, paint);
      shade(b, paint);
      shade(c, paint);
      const texture = a.u === undefined ? undefined : paint[4];
      const da = a.inverseDepth - c.inverseDepth;
      const db = b.inverseDepth - c.inverseDepth;
      for (let y = y0; y <= y1; y++) {
        let index = y * canvas.width + x0;
        let wa = waStep * (x0 + 0.5 - cx) + waSlope * (y + 0.5 - cy);
        let wb = wbStep * (x0 + 0.5 - cx) + wbSlope * (y + 0.5 - cy);
        for (let x = x0; x <= x1; x++, index++, wa += waStep, wb += wbStep) {
          const wc = 1 - wa - wb;
          if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
          const depth = c.inverseDepth + wa * da + wb * db;
          if (depth <= depths[index]) continue;
          let r = wa * a.red + wb * b.red + wc * c.red;
          let g = wa * a.green + wb * b.green + wc * c.green;
          let bColor = wa * a.blue + wb * b.blue + wc * c.blue;
          if (texture) {
            const u = (wa * a.u * a.inverseDepth + wb * b.u * b.inverseDepth + wc * c.u * c.inverseDepth) / depth;
            const v = (wa * a.v * a.inverseDepth + wb * b.v * b.inverseDepth + wc * c.v * c.inverseDepth) / depth;
            const { width, height, data: rgba } = texture.image;
            const tx = clamp(Math.floor(u * width), 0, width - 1);
            const ty = clamp(Math.floor(v * height), 0, height - 1);
            const texel = (ty * width + tx) * 4;
            const alpha = rgba[texel + 3] / 255;
            if (texture.surface) {
              if (alpha) {
                const light = wa * a.light + wb * b.light + wc * c.light;
                const sheen = paint[3] * (wa * a.shine + wb * b.shine + wc * c.shine);
                r += (Math.min(255, rgba[texel] * light + sheen) - r) * alpha;
                g += (Math.min(255, rgba[texel + 1] * light + sheen * 1.08) - g) * alpha;
                bColor += (Math.min(255, rgba[texel + 2] * light + sheen * 1.18) - bColor) * alpha;
              }
            } else {
              const under = colors[index];
              if (!alpha || !under) continue;
              r = r * rgba[texel] / 255 * alpha + (under & 255) * (1 - alpha);
              g = g * rgba[texel + 1] / 255 * alpha + ((under >>> 8) & 255) * (1 - alpha);
              bColor = bColor * rgba[texel + 2] / 255 * alpha + ((under >>> 16) & 255) * (1 - alpha);
            }
          }
          depths[index] = depth;
          colors[index] = 0xff000000 | ((bColor + 0.5) << 16) | ((g + 0.5) << 8) | ((r + 0.5) | 0);
        }
      }
    }
    for (const { triangles, materials } of layers) {
      for (const [a, b, c, slot] of prepareGeometry(triangles).faces) {
        const paint = materials ? materials[slot] : slot;
        if (paint) raster(a, b, c, paint);
      }
    }
    painter.putImageData(pixels, 0, 0, 0, 0, width, height);
    target.drawImage(canvas, 0, 0, width, height, left, top, width / sample, height / sample);
  }

  return { draw };
}
