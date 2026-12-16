import test from 'node:test';
import assert from 'node:assert/strict';
import { findRespawnY, isEntityVisible, playerViewportBounds } from '../js/gameplayRules.js';

test('respawn clears every column along the entry path and fits the whole ship', () => {
  const terrain = [
    [false, false, false],
    [false, true, false],
    [false, false, false],
  ];
  assert.equal(findRespawnY(terrain, 60, -20, 170, 24, 10, 165, 75), 36);
});

test('respawn waits when no lane fits in the viewport', () => {
  const terrain = [[false], [true], [false]];
  assert.equal(findRespawnY(terrain, 60, 0, 60, 24, 45, 135, 75), null);
});

test('an entity is not visible before it enters the camera viewport', () => {
  const entity = { x: 820, w: 40 };

  assert.equal(isEntityVisible(entity, 0, 800), false);
  assert.equal(isEntityVisible(entity, 40, 800), true);
});

test('an entity partially overlapping the viewport is visible', () => {
  const entity = { x: -20, w: 40 };

  assert.equal(isEntityVisible(entity, 0, 800), true);
});

test('mobile players can reach the same bottom edge as desktop players', () => {
  assert.deepEqual(playerViewportBounds(0, 800, 480, true), {
    minX: 34,
    maxX: 766,
    minY: 18,
    maxY: 470
  });
});
