import test from 'node:test';
import assert from 'node:assert/strict';
import { Corridor, gateClear, gates, shouldEnter } from '../js/corridor.js';

test('only the first stage enters once, then restores side view', () => {
  assert.equal(shouldEnter(1, 2400, false), false);
  assert.equal(shouldEnter(0, 2400, true), false);
  assert.equal(shouldEnter(0, 2400, false), true);
  const route = new Corridor();
  const phases = new Set();
  for (let i = 0; i < 900; i++) {
    phases.add(route.phase);
    route.update(1/60, {}, 260);
  }
  assert.deepEqual([...phases], ['turn', 'flight', 'return', 'done']);
});

test('touch and keyboard use the same local plane, with one contact per gate', () => {
  const a = new Corridor(), b = new Corridor();
  let hits = 0;
  for (let i = 0; i < 900; i++) {
    if (a.update(1/60, {left:true}, 260)) hits++;
    b.update(1/60, {touchMove:{x:-1,y:0}}, 260);
    assert.equal(a.x, b.x);
  }
  assert.equal(hits, gates.length);
  for (const gate of gates) {
    assert.ok(gateClear(gate, gate.x, gate.y));
    assert.ok(!gateClear(gate, gate.x + 140, gate.y));
  }
});
