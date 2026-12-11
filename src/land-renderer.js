import { CHUNK } from './geography.js';
import { buildTown, createLandTexture } from './land-use.js';

const FAR = 740;
const GRID = 18;
const STRIDE = 6 * Float32Array.BYTES_PER_ELEMENT;
const CHUNKS_PER_FRAME = 4;

const VERTEX = `
  attribute vec3 aPosition;
  attribute vec3 aSurface;
  uniform vec2 uRelative;
  uniform vec2 uTile;
  uniform vec3 uCamera;
  uniform vec2 uFocal;
  uniform vec2 uOffset;
  varying vec3 vSurface;
  varying vec3 vLocal;
  varying float vDepth;
  void main() {
    float x = aPosition.x + uRelative.x;
    float y = aPosition.y - uCamera.x;
    float z = aPosition.z + uRelative.y;
    float depth = z * uCamera.y - y * uCamera.z;
    float vertical = y * uCamera.y + z * uCamera.z;
    gl_Position = vec4(x * uFocal.x + uOffset.x * depth,
      vertical * uFocal.y + uOffset.y * depth, depth * 1.00217 - 1.60173, depth);
    vDepth = depth;
    vSurface = aSurface;
    vLocal = vec3(aPosition.xz, aPosition.y);
  }
`;

const FRAGMENT = `
  precision highp float;
  uniform sampler2D uLand;
  uniform vec2 uTile;
  uniform float uTerrain;
  uniform float uStorm;
  uniform float uLightOriginal;
  uniform vec3 uLightShadow;
  uniform vec3 uLightRange;
  uniform vec3 uPanorama;
  varying vec3 vSurface;
  varying vec3 vLocal;
  varying float vDepth;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 13.13);
    return fract((q.x + q.y) * q.z);
  }

  float grain(vec2 p) {
    vec2 cell = floor(p);
    vec2 uv = fract(p);
    uv = uv * uv * (3.0 - 2.0 * uv);
    return mix(mix(hash(cell), hash(cell + vec2(1,0)), uv.x),
      mix(hash(cell + vec2(0,1)), hash(cell + vec2(1,1)), uv.x), uv.y);
  }

  void main() {
    vec3 color = vSurface;
    if (uTerrain > 0.5) {
      vec2 uv = (vLocal.xy / 72.0 * 248.0 + 4.0) / 256.0;
      vec3 land = texture2D(uLand, uv).rgb;
      vec2 p = vLocal.xy + uTile;
      float mottling = grain(p * 0.37) * 0.50 + grain(p * 0.083) * 0.5;
      float fine = (grain(p * 1.5) - 0.5) * (1.0 - smoothstep(80.0, 230.0, vDepth));
      float slope = length(vSurface.xy);
      float upland = smoothstep(-6.0, 19.0, vLocal.z);
      float scree = smoothstep(0.25, 0.98, slope + mottling * 0.6) * upland;
      vec3 forest = mix(vec3(0.26, 0.34, 0.232), vec3(0.44, 0.46, 0.31), mottling);
      vec3 stone = mix(vec3(0.34, 0.35, 0.32), vec3(0.57, 0.55, 0.48), mottling);
      color = mix(land, mix(forest, stone, scree), upland * 0.99);
      color *= 0.93 + mottling * 0.17 + fine * 0.14;
      color *= clamp(0.95 + vSurface.x * 0.25 - vSurface.y * 0.30, 0.60, 1.20);
    }

    vec3 air = mix(vec3(0.66, 0.72, 0.75), vec3(0.275, 0.20, 0.32), uStorm);
    float haze = 1.0 - exp(-vDepth * (0.00142 + uStorm * 0.0011));
    float opacity = 1.0 - smoothstep(540.0, 715.0, vDepth);
    // Only replace geometry far away where the illustration covers the sky.
    // At that distance buildings and their supporting ground fade together.
    float paintedSky = smoothstep(uPanorama.y, uPanorama.y + uPanorama.z, gl_FragCoord.y);
    opacity *= 1.0 - uPanorama.x * paintedSky * smoothstep(105.0, 220.0, vDepth);
    color = mix(color * mix(vec3(1.0), vec3(0.60, 0.43, 0.69), uStorm), air, haze);
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    vec3 lit = uLightOriginal * color + uLightShadow + uLightRange * luma;
    color = mix(lit, color, uStorm);
    gl_FragColor = vec4(color, opacity);
  }
`;

function makeProgram(gl) {
  const shaders = [gl.createShader(gl.VERTEX_SHADER), gl.createShader(gl.FRAGMENT_SHADER)];
  gl.shaderSource(shaders[0], VERTEX);
  gl.shaderSource(shaders[1], FRAGMENT);
  const program = gl.createProgram();
  for (const shader of shaders) {
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  for (const shader of shaders) gl.deleteShader(shader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function terrainMesh(geo, baseX, baseZ) {
  const step = CHUNK / GRID;
  // Include a sample on either side of the tile for identical shared-edge normals.
  const heights = Array.from({ length: GRID + 3 }, (_, iz) =>
    Array.from({ length: GRID + 3 }, (_, ix) => geo.terrain(baseX + (ix - 1) * step, baseZ + (iz - 1) * step)));
  const vertices = new Float32Array((GRID + 1) ** 2 * 6);
  let i = 0;
  for (let iz = 1; iz <= GRID + 1; iz++) {
    for (let ix = 1; ix <= GRID + 1; ix++) {
      const dx = (heights[iz][ix + 1] - heights[iz][ix - 1]) / (2 * step);
      const dz = (heights[iz + 1][ix] - heights[iz - 1][ix]) / (2 * step);
      vertices.set([(ix - 1) * step, heights[iz][ix], (iz - 1) * step, -dx, -dz, 0], i);
      i += 6;
    }
  }
  return vertices;
}

function terrainIndices() {
  const indices = [];
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const a = z * (GRID + 1) + x;
      const b = a + GRID + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return new Uint16Array(indices);
}

export function createLandRenderer(game, camera) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', {
    alpha: true, antialias: false, premultipliedAlpha: false, failIfMajorPerformanceCaveat: true
  });
  if (!gl) return null;
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  if (renderer && /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(renderer)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }

  const atlas = document.createElement('canvas');
  const chunks = new Map();
  let state;

  function buffer(data, target = gl.ARRAY_BUFFER) {
    const handle = gl.createBuffer();
    gl.bindBuffer(target, handle);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return handle;
  }

  function setup() {
    const program = makeProgram(gl);
    const uniforms = Object.fromEntries(
      ['Relative', 'Tile', 'Camera', 'Focal', 'Offset', 'Land', 'Terrain', 'Storm', 'Panorama', 'LightOriginal', 'LightShadow', 'LightRange']
        .map(name => [name, gl.getUniformLocation(program, 'u' + name)])
    );
    const indices = terrainIndices();
    return {
      program, uniforms, position: gl.getAttribLocation(program, 'aPosition'),
      surface: gl.getAttribLocation(program, 'aSurface'),
      index: buffer(indices, gl.ELEMENT_ARRAY_BUFFER), count: indices.length
    };
  }

  try {
    state = setup();
  } catch (error) {
    console.warn('3D landscape is unavailable.', error);
    return null;
  }

  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    chunks.clear();
    state = setup();
  });

  function createChunk(ix, iz) {
    const x = ix * CHUNK;
    const z = iz * CHUNK;
    const geo = game.geography;
    const ground = buffer(terrainMesh(geo, x, z));
    const blocks = createLandTexture(atlas, geo, ix, iz);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const town = buildTown(geo, blocks, ix, iz);
    return {
      x, z, ground, texture, count: town.length / 6,
      buildings: town.length ? buffer(town) : null
    };
  }

  function free(chunk) {
    gl.deleteBuffer(chunk.ground);
    gl.deleteBuffer(chunk.buildings);
    gl.deleteTexture(chunk.texture);
  }

  function bindVertices(handle) {
    gl.bindBuffer(gl.ARRAY_BUFFER, handle);
    gl.vertexAttribPointer(state.position, 3, gl.FLOAT, false, STRIDE, 0);
    gl.vertexAttribPointer(state.surface, 3, gl.FLOAT, false, STRIDE, 12);
  }

  function render(ctx, panorama, { clear, storm }) {
    if (gl.isContextLost()) return false;
    const smooth = game.graphicsMode === 'smooth';
    const ratio = Math.min(1, (smooth ? 720 : 1040) / game.W, (smooth ? 440 : 640) / game.H);
    const w = Math.max(1, Math.round(game.W * ratio));
    const h = Math.max(1, Math.round(game.H * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const { uniforms } = state;
    const view = camera.landView();
    const positionZ = game.distance - view.distance;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(state.program);
    gl.enableVertexAttribArray(state.position);
    gl.enableVertexAttribArray(state.surface);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, state.index);
    gl.uniform2f(uniforms.Focal, 2 * game.focal / game.W, 2 * game.focal / game.H);
    gl.uniform2f(uniforms.Offset, 2 * game.viewOffsetX / game.W, 2 * (view.horizon - game.viewHorizon) / game.H);
    gl.uniform3f(uniforms.Camera, view.height, view.cos, view.sin);
    gl.uniform1f(uniforms.Storm, storm);
    gl.uniform1f(uniforms.LightOriginal, clear.original);
    gl.uniform3fv(uniforms.LightShadow, clear.shadow.map(channel => channel / 255));
    gl.uniform3fv(uniforms.LightRange, clear.range.map(channel => channel / 255));
    const skyline = panorama ? h * (1 - panorama.bottom / game.H) : h;
    gl.uniform3f(uniforms.Panorama, panorama?.opacity ?? 0, skyline, h * 0.06);
    gl.uniform1i(uniforms.Land, 0);
    gl.activeTexture(gl.TEXTURE0);

    const visible = [];
    const missing = [];
    const rows = Math.ceil((FAR / view.cos) / CHUNK);
    const nearRow = Math.floor(positionZ / CHUNK);
    const slope = (game.W / 2 + Math.abs(game.viewOffsetX)) / game.focal;
    for (let iz = nearRow; iz <= nearRow + rows; iz++) {
      const z = iz * CHUNK - positionZ;
      const extent = slope * ((z + CHUNK) * view.cos + 38) + CHUNK;
      const left = Math.floor((game.camX - extent) / CHUNK);
      const right = Math.floor((game.camX + extent) / CHUNK);
      for (let ix = left; ix <= right; ix++) {
        // Fog makes outer tiles fully transparent. Avoid generating that geometry.
        const dx = Math.max(0, Math.abs((ix + 0.5) * CHUNK - game.camX) - CHUNK / 2);
        if (Math.hypot(dx * 0.52, Math.max(0, z) * view.cos) > FAR + 25) continue;
        const key = ix + '/' + iz;
        const chunk = chunks.get(key);
        if (!chunk) {
          missing.push({ key, ix, iz, distance: dx * dx + z * z });
          continue;
        }
        chunk.lastSeen = game.worldTime;
        visible.push(chunk);
      }
    }
    missing.sort((a, b) => a.distance - b.distance);
    for (const { key, ix, iz } of missing.slice(0, CHUNKS_PER_FRAME)) {
      const chunk = createChunk(ix, iz);
      chunk.lastSeen = game.worldTime;
      chunks.set(key, chunk);
      visible.push(chunk);
    }

    for (const chunk of visible) {
      gl.uniform2f(uniforms.Relative, chunk.x - game.camX, chunk.z - positionZ);
      gl.uniform2f(uniforms.Tile, chunk.x % 2040, chunk.z % 2040);
      gl.uniform1f(uniforms.Terrain, 1);
      gl.bindTexture(gl.TEXTURE_2D, chunk.texture);
      bindVertices(chunk.ground);
      gl.drawElements(gl.TRIANGLES, state.count, gl.UNSIGNED_SHORT, 0);
      if (chunk.count) {
        gl.uniform1f(uniforms.Terrain, 0);
        bindVertices(chunk.buildings);
        gl.drawArrays(gl.TRIANGLES, 0, chunk.count);
      }
    }

    for (const [key, chunk] of chunks) {
      if (game.worldTime - chunk.lastSeen < 3) continue;
      free(chunk);
      chunks.delete(key);
    }
    ctx.drawImage(canvas, 0, 0, game.W, game.H);
    return true;
  }

  function reset() {
    for (const chunk of chunks.values()) free(chunk);
    chunks.clear();
  }

  return { render, reset };
}
