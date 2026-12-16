import test from 'node:test';
import assert from 'node:assert/strict';
import * as world from '../js/world.js';

test('depth changes scale while projection round trips on each plane', () => {
  const camera = world.view(1, 1, false);
  for (const z of [-900, 0, 250]) {
    const point = world.project(camera, 681, 102, z);
    const local = world.unproject(camera, point.x, point.y, z);
    assert.ok(Math.hypot(local.x - 681, local.y - 102) < 1e-8);
    assert.equal(Math.sign(point.k - 1), Math.sign(z));
  }
  assert.deepEqual(world.project(camera, 0, 480, 0), {x:0,y:480,k:1});
  assert.deepEqual(world.view(1,1,true), world.view(0,0,true));
});
