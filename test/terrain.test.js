import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK, CHUNK, GROUND, createGeography } from '../src/geography.js';

test('the launch pad has flat terrain and elevation is continuous across chunks', () => {
  const geo = createGeography(42);
  for (const x of [-5.2, 0, 5.2]) {
    for (const z of [-4.9, 0, 4.9]) assert.equal(geo.terrain(x, z), GROUND);
  }

  for (const x of [-CHUNK, 0, CHUNK, CHUNK * 2]) {
    for (const z of [-CHUNK, 0, CHUNK, CHUNK * 3]) {
      assert.ok(Math.abs(geo.terrain(x - 0.001, z) - geo.terrain(x + 0.001, z)) < 0.02);
      assert.ok(Math.abs(geo.terrain(x, z - 0.001) - geo.terrain(x, z + 0.001)) < 0.02);
    }
  }
});

test('a route contains open farmland, a connected city and undeveloped mountain blocks', () => {
  const geo = createGeography(42);
  let farms = 0;
  let contiguousTown = 0;
  let mountains = 0;
  for (let iz = 1; iz < 22; iz++) {
    for (let ix = -11; ix <= 11; ix++) {
      const { type } = geo.block(ix, iz);
      if (type === 'field') farms++;
      if (type === 'urban' && geo.block(ix + 1, iz).type === 'urban') contiguousTown++;
      const altitude = geo.terrain((ix + 0.5) * BLOCK, (iz + 0.5) * BLOCK);
      if (altitude > GROUND + 18) {
        mountains++;
        assert.equal(type, 'wild');
      }
    }
  }

  assert.ok(farms > 40);
  assert.ok(contiguousTown > 20);
  assert.ok(mountains > 30);
});
