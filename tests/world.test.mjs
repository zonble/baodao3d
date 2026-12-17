import test from 'node:test';
import assert from 'node:assert/strict';
import * as world from '../js/world.js';

test('depth changes scale while pitched projection round trips on each plane', () => {
  const camera = world.view(1, 1, false);
  for (const z of [-900, 0, 250]) {
    const point = world.project(camera, 681, 102, z);
    const local = world.unproject(camera, point.x, point.y, z);
    assert.ok(Math.hypot(local.x - 681, local.y - 102) < 1e-8);
  }
  const level = {...camera, pitch: 0};
  for (const z of [-900, 0, 250]) {
    assert.equal(Math.sign(world.project(level, 681, 102, z).k - 1), Math.sign(z));
  }
  assert.deepEqual(world.project(level, 0, 480, 0), {x:0,y:480,k:1});
  assert.deepEqual(world.view(1,1,true), world.view(0,0,true));
});

import { Player, EnemyX } from '../js/entities.js';
import { sounds } from '../js/audio.js?v=5';

test('a barrage rolls once without affecting the hitbox; damage and wreck reset', () => {
  sounds.muted = true;
  const p = new Player(50, 80);
  const hitbox = p.getHitbox();
  p.startBarrage();
  p.pose.advance(.32, 0, 0);
  p.startBarrage();
  assert.ok(p.pose.angles(false).pitch > Math.PI);
  assert.deepEqual(p.getHitbox(), hitbox);
  p.pose.advance(.4, 0, 0);
  assert.equal(p.pose.spin, 0);
  p.invulnerableTimer = 0;
  p.takeDamage(1, []);
  assert.ok(p.pose.kick > 0);
  const debris = [];
  p.destroy(debris);
  assert.equal(p.pose.kick, 0);
  assert.ok(debris.every(item => !item.update(1)));
});

test('approach and evasive rolls are harmless and only one kill is possible', () => {
  const e = new EnemyX(1, 4);
  const grid = Array.from({length:4}, () => Array(8).fill(false));
  const player = {x:20,y:10,w:46,h:24};
  const tick = () => e.update(1/60, 0, player, [], [], grid);
  tick();
  assert.equal(e.engaged, false);
  e.takeDamage(2, []);
  assert.equal(e.hp, 2);
  for (let i=0; i<65; i++) tick();
  assert.equal(e.engaged, true);
  e.takeDamage(1, []);
  assert.equal(e.engaged, false);
  for (let i=0; i<55; i++) tick();
  assert.equal(e.engaged, true);
  assert.ok(e.takeDamage(1, []));
  assert.equal(e.takeDamage(1, []), false);
});

test('traffic wraps and near pylons fade across the playfield', () => {
  assert.equal(world.wrap(-1, 800), 799);
  assert.equal(world.wrap(800, 800), 0);
  assert.ok(world.occlusion(200, 210) < world.occlusion(200, 650));
});

test('directional light, fog and flashes fall off by angle and distance', () => {
  assert.ok(world.sun(0, -1, 0) > world.sun(0, 1, 0));
  assert.ok(world.fog(-800) > world.fog(-10));
  assert.equal(world.fog(400), 0);
  assert.equal(world.lightAt([{x:0,y:0,r:100}], 100, 0), 0);
  assert.equal(world.lightAt([{x:0,y:0,r:100}], 0, 0), 1);
});

import { createBoss } from '../js/entities.js';

test('all bosses transition once through entrance, battle, breakup and settlement', () => {
  sounds.muted = true;
  for (let stage = 0; stage < 7; stage++) {
    for (const b of createBoss(stage, 3, 90)) {
      b.activate(0);
      const particles = [];
      let count = 0;
      const tick = () => b.update(1/60, 0, new Player(30, 90), [], particles, () => count++);
      assert.equal(world.bossPhase(b), 'enter');
      assert.equal(b.takeDamage(999, particles), false);
      for (let i=0; i<400 && b.entering; i++) tick();
      assert.equal(world.bossPhase(b), 'fight');
      b.takeDamage(9999, particles);
      assert.equal(world.bossPhase(b), 'break');
      for (let i=0; i<300; i++) tick();
      assert.equal(count, 1);
      assert.equal(world.bossPhase(b), 'off');
    }
  }
});

import { drawStructures } from '../js/scene.js';

test('distant photo remains unobstructed by synthetic skyline buildings', () => {
  const fills = [];
  const ctx = {
    save(){}, restore(){}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){}, fill(){}, fillRect(x,y,w,h){fills.push([x,y,w,h]);},
  };
  drawStructures(ctx, 1200, 0, world.view(0,0,false), 0);
  assert.ok(!fills.some(([,y]) => y < 383));
});

test('background follows the aircraft in the opposite vertical direction', () => {
  const center = world.backgroundOffset(240, 24, 480, 640, false);
  const high = world.backgroundOffset(40, 24, 480, 640, false);
  const low = world.backgroundOffset(440, 24, 480, 640, false);
  assert.ok(high > center);
  assert.ok(low < center);
  assert.equal(world.backgroundOffset(40, 24, 480, 640, true), 0);
});

test('background offset never exceeds the cropped image edges', () => {
  const travel = world.backgroundOffset(0, 24, 480, 500, false);
  assert.ok(Math.abs(travel) <= 8);
  assert.equal(world.backgroundOffset(0, 24, 480, 480, false), 0);
});

test('scene pitch follows vertical flight and respects reduced motion', () => {
  assert.ok(world.flightScenePitch(.8, false) > 0);
  assert.ok(world.flightScenePitch(-.8, false) < 0);
  assert.equal(world.flightScenePitch(1, true), 0);
  assert.ok(Math.abs(world.flightScenePitch(4, false)) <= 2.2 * Math.PI / 180);
});
