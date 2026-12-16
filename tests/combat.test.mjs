import test from 'node:test';
import assert from 'node:assert/strict';
import { Combat } from '../js/combat.js';

test('hits refresh flash and only a large kill consumes simulation time once', () => {
  const fx = new Combat();
  const target = { alive: true, hp: 2, takeDamage(n) {
    this.hp -= n;
    this.dying = this.hp <= 0;
    return this.dying;
  }};
  const shot = { x: 42, y: 14, vx: 200, vy: 0 };
  const sparks = [];
  assert.equal(fx.hit(target, 1, sparks, true, shot), false);
  assert.ok(sparks.length && sparks.every(p => p.x === 42 && p.vx < 0));
  assert.equal(fx.advance(.03), .03);
  assert.ok(fx.flashing(target));
  assert.equal(fx.hit(target, 1, sparks, true, shot), true);
  assert.equal(fx.hit(target, 1, sparks, true, shot), false);
  assert.equal(target.hp, 0);
  assert.equal(fx.advance(.025), 0);
  assert.ok(Math.abs(fx.advance(.025) - .01) < 1e-8);
  fx.advance(.05);
  assert.equal(fx.flashing(target), false);
  fx.hit({alive:true, takeDamage: () => true}, 1, [], false);
  assert.equal(fx.advance(.02), .02);
});

test('explosions stagger flash, shock, smoke and expire under sustained fire', () => {
  const fx = new Combat();
  const kill = large => fx.hit({alive:true, x:10, y:20, w:40, h:30, takeDamage:()=>true}, 1, [], large);
  kill(false);
  kill(true);
  const [small, big] = fx.blasts;
  assert.equal(big.phase, 'flash');
  fx.advance(.09);
  assert.equal(big.phase, 'fire');
  fx.advance(.07);
  assert.equal(big.phase, 'shock');
  fx.advance(.35);
  assert.equal(big.phase, 'smoke');
  assert.ok(!fx.blasts.includes(small));
  for (let i = 0; i < 100; i++) kill(true);
  assert.equal(fx.blasts.length, 16);
  fx.advance(1);
  assert.equal(fx.blasts.length, 0);
});
