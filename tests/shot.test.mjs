import test from 'node:test';
import assert from 'node:assert/strict';
import { Bullet, Player } from '../js/entities.js?v=12';
import { sounds } from '../js/audio.js?v=5';

test('each fired round starts at its muzzle and trails opposite its velocity', () => {
  sounds.muted = true;
  const player = new Player(20, 50);
  player.weaponLevel = 5;
  const bullets = [];
  player.shoot(bullets, []);
  assert.equal(bullets.length, 5);
  const particles = [];
  for (const b of bullets) {
    assert.deepEqual(b.muzzle, { x:b.x, y:b.y });
    b.update(.02, particles);
    const tail = b.trail();
    assert.ok((tail.x - b.x) * b.vx < 0);
    if (b.vy) assert.ok((tail.y - b.y) * b.vy < 0);
    b.update(.06, particles);
    assert.equal(b.muzzle, null);
  }
  assert.deepEqual(particles, []);
  assert.equal(new Bullet(0, 0, 1, 0, true).muzzle, null);
});
