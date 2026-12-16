import test from 'node:test';
import assert from 'node:assert/strict';
import { EnemyX, TILE_SIZE } from '../js/entities.js';
import { LEVELS } from '../js/levelData.js';
import { sounds } from '../js/audio.js?v=5';

test('front enemies clear solid tiles while bobbing and chasing across every stage', () => {
  sounds.muted = true;
  for (const [stage, level] of LEVELS.entries()) {
    const terrain = Array.from({ length: level.rows }, () => Array(level.cols).fill(false));
    for (const { r, c } of level.terrain) terrain[r][c] = true;
    for (const { r, c } of level.enemiesX) {
      for (const y of [10, 240, 440]) {
        const enemy = new EnemyX(r, c);
        const camera = enemy.x - 800;
        const player = { x: camera + 100, y };
        for (let frame = 0; frame < 400 && enemy.alive; frame++) {
          enemy.update(1 / 60, camera, player, [], [], terrain);
          for (let row = Math.floor(enemy.y / TILE_SIZE); row * TILE_SIZE < enemy.y + enemy.h; row++) {
            for (let col = Math.floor(enemy.x / TILE_SIZE); col * TILE_SIZE < enemy.x + enemy.w; col++) {
              if (terrain[row][col]) assert.fail(
                `Stage ${stage + 1}, spawn (${r},${c}), target ${y}, frame ${frame} hit (${row},${col})`
              );
            }
          }
        }
      }
    }
  }
});
