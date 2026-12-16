import test from 'node:test';
import assert from 'node:assert/strict';
import { sounds, spatialMix, shotPitch } from '../js/audio.js?v=5';

test('pan follows the screen, gain follows the player and pitch stays within 5%', () => {
  const mix = x => spatialMix(x, 100, 800, 300);
  assert.equal(mix(500).pan, 0);
  assert.ok(mix(100).pan < 0 && mix(900).pan > 0);
  assert.ok(mix(300).volume > mix(900).volume && mix(2000).volume > 0);
  assert.equal(shotPitch(0), .95);
  assert.equal(shotPitch(1), 1.05);
});

test('overlapping explosions restore original music gain and respect mute', () => {
  const ramps = [];
  sounds.ctx = { currentTime: 0 };
  sounds.bgmGain = { gain: { value: .7, cancelAndHoldAtTime() {},
    linearRampToValueAtTime(v,t) { ramps.push([v,t]); }
  }};
  sounds.duckMusic(1);
  sounds.ctx.currentTime = .1;
  sounds.bgmGain.gain.value = .3;
  sounds.duckMusic(.5);
  assert.deepEqual(ramps.at(-1), [.7, 1]);
  sounds.muted = true;
  sounds.duckMusic(2);
  assert.equal(ramps.length, 4);
});
