import test from 'node:test';
import assert from 'node:assert/strict';
import { findRespawnY, isEntityVisible, playerViewportBounds, steerEnemyLeft } from '../js/gameplayRules.js';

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

test('front enemies steer through openings above and below a wall', () => {
  for (const opening of [0, 2]) {
    const terrain = [0, 1, 2].map(row => [false, row !== opening, false, false]);
    const enemy = { x: 180, y: 75, w: 34, h: 30 };
    for (let frame = 0; frame < 60; frame++) {
      steerEnemyLeft(enemy, terrain, 60, 185 / 60, 75, 1 / 60);
      if (enemy.x < 120 && enemy.x + enemy.w > 60) {
        assert.ok(enemy.y >= opening * 60 && enemy.y + enemy.h <= (opening + 1) * 60);
      }
    }
    assert.ok(enemy.x + enemy.w <= 60);
  }
});

test('a sealed wall stops forward motion even on a long frame', () => {
  const enemy = { x: 130, y: 15, w: 34, h: 30 };
  steerEnemyLeft(enemy, [[false, true, false]], 60, 120, 15, 1);
  assert.equal(enemy.x, 120);
});

test('drop items stop at terrain and relocate to the nearest opening', async () => {
  const { advanceDrop } = await import('../js/gameplayRules.js');
  const terrain = [[false, true, false], [false, true, false], [false, false, false]];
  const item = { x: 130, y: 18, baseY: 18, w: 24, h: 24, vx: -30, timer: 0 };
  advanceDrop(item, 1, terrain, 60);
  assert.equal(item.x, 120);
  assert.ok(item.baseY >= 60);
  assert.ok(!terrain[Math.floor(item.y / 60)][Math.floor(item.x / 60)]);
});
