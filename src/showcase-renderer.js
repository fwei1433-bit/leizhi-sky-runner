import { clamp } from './math.js';

export function createShowcaseRenderer(highDetail = false) {
  const canvas = document.createElement('canvas');
  const painter = canvas.getContext('2d');
  let pixels;
  let colors;
  let depths;

  function prepare(width, height) {
    if (pixels?.width >= width && pixels.height >= height) return;
    canvas.width = Math.max(pixels?.width ?? 0, Math.ceil(width / 64) * 64);
    canvas.height = Math.max(pixels?.height ?? 0, Math.ceil(height / 64) * 64);
    pixels = painter.createImageData(canvas.width, canvas.height);
    colors = new Uint32Array(pixels.data.buffer);
    depths = new Float32Array(colors.length);
  }

  function draw(target, layers, project, yaw, pixelRatio) {
    const sine = Math.sin(yaw);
    const cosine = Math.cos(yaw);
    const projected = [];
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;

    for (const { triangles, transform, materials } of layers) {
      const cache = new Map();
      function point(vertex) {
        if (cache.has(vertex)) return cache.get(vertex);
        const position = transform ? transform(vertex.position) : vertex.position;
        const [nx, ny, nz] = transform ? transform(vertex.normal, true) : vertex.normal;
        const view = project(position);
        const xLight = nx * cosine + nz * sine;
        const zLight = -nx * sine + nz * cosine;
        const diffuse = Math.max(0, -0.48 * xLight + 0.80 * ny + 0.36 * zLight);
        const glow = Math.max(0, -0.34 * xLight + 0.79 * ny - 0.51 * zLight) ** 22;
        const p = { x: view.x, y: view.y, inverseDepth: 1 / view.depth,
          light: 0.60 + 0.36 * diffuse + 0.12 * Math.max(0, ny), glow,
          reflection: clamp(ny + 0.52, 0, 1),
          u: vertex.u, v: vertex.v };
        left = Math.min(left, p.x);
        top = Math.min(top, p.y);
        right = Math.max(right, p.x);
        bottom = Math.max(bottom, p.y);
        cache.set(vertex, p);
        return p;
      }
      for (const [a, b, c, slot] of triangles) {
        const paint = materials ? materials[slot] : slot;
        if (paint) projected.push([point(a), point(b), point(c), paint]);
      }
    }

    // The depth buffer resolves skids, blades and overlapping fittings.
    left = Math.floor(left) - 2;
    top = Math.floor(top) - 2;
    const sample = highDetail ? Math.min(2.5, pixelRatio * 1.5) : Math.min(1.75, pixelRatio * 1.4);
    const width = Math.ceil((right - left + 2) * sample);
    const height = Math.ceil((bottom - top + 2) * sample);
    prepare(width, height);
    colors.fill(0);
    depths.fill(0);

    function shade(vertex, paint) {
      const sheen = (vertex.glow * 70 + vertex.reflection * 26) * paint[3];
      return [
        Math.min(255, paint[0] * vertex.light + sheen),
        Math.min(255, paint[1] * vertex.light + sheen * 1.08),
        Math.min(255, paint[2] * vertex.light + sheen * 1.18)
      ];
    }

    for (const [a, b, c, paint] of projected) {
      const ax = (a.x - left) * sample, ay = (a.y - top) * sample;
      const bx = (b.x - left) * sample, by = (b.y - top) * sample;
      const cx = (c.x - left) * sample, cy = (c.y - top) * sample;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 0.002) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
      const waStep = (by - cy) / area;
      const wbStep = (cy - ay) / area;
      const waSlope = (cx - bx) / area;
      const wbSlope = (ax - cx) / area;
      const [ar, ag, ab] = shade(a, paint), [br, bg, bb] = shade(b, paint), [cr, cg, cb] = shade(c, paint);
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
          let r = wa * ar + wb * br + wc * cr;
          let g = wa * ag + wb * bg + wc * cg;
          let bColor = wa * ab + wb * bb + wc * cb;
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
                const sheen = paint[3] * (70 * (wa * a.glow + wb * b.glow + wc * c.glow) +
                  26 * (wa * a.reflection + wb * b.reflection + wc * c.reflection));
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
    painter.putImageData(pixels, 0, 0);
    target.drawImage(canvas, 0, 0, width, height, left, top, width / sample, height / sample);
  }

  return { draw };
}
