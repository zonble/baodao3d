import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, triangles } from '../scripts/renderSample.mjs';

test('benchmark reuses world coordinates and triangulates colored faces', () => {
  assert.deepEqual(sample(4), sample(4));
  assert.equal(sample(0).length, 85);
  const data = triangles(sample(0)[0].model);
  assert.equal(data.positions.length, 108);
  assert.equal(data.colors.length, data.positions.length);
});
