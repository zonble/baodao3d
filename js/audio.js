// Retro Web Audio API Synthesizer for 寶島風情畫
import { TMD_BGM } from './bgmData.js';

export function spatialMix(x, left, width, listener) {
  return {
    pan: Math.max(-.85, Math.min(.85, (x - left) / width * 1.7 - .85)),
    volume: 1 / (1 + Math.abs(x - listener) / width),
  };
}

export function shotPitch(random) {
  return .95 + random * .1;
}

class SoundSystem {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.muted = false;
    this.bgmPlaying = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.currentStageIndex = 0;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.5;
    this.masterGain.connect(this.ctx.destination);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.6;
    this.sfxGain.connect(this.masterGain);

  }

  ensureContext() {
    if (!this.ctx) this.init();
    return this.ctx;
  }

  resume() {
    // Page lifecycle events may fire before any user gesture. Do not create
    // an AudioContext from those events; Safari blocks that as autoplay.
    if (!this.ctx || this.ctx.state === 'running') return Promise.resolve();
    const resumeResult = this.ctx.resume?.();
    return resumeResult?.catch(() => {}) || Promise.resolve();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : 0.5;
    }
    return this.muted;
  }

  combatBus(source) {
    if (!source || !this.listener) return this.sfxGain;
    const { left, width, player } = this.listener;
    const mix = spatialMix(source.x + source.w / 2, left, width, player.x + player.w / 2);
    const bus = this.ctx.createGain();
    bus.gain.value = mix.volume;
    if (this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = mix.pan;
      bus.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      bus.connect(this.sfxGain);
    }
    return bus;
  }

  playLaser(source) {
    if (this.muted) return;
    this.ensureContext();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const pitch = shotPitch(Math.random());
    osc.frequency.setValueAtTime(880 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(160 * pitch, t + 0.12);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.12);

    osc.connect(gain);
    gain.connect(this.combatBus(source));

    osc.start(t);
    osc.stop(t + 0.12);
  }

  playEnemyLaser(source) {
    if (this.muted) return;
    this.ensureContext();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    const pitch = shotPitch(Math.random());
    osc.frequency.setValueAtTime(420 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(140 * pitch, t + 0.15);

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);

    osc.connect(gain);
    gain.connect(this.combatBus(source));

    osc.start(t);
    osc.stop(t + 0.15);
  }

  sweep(type, start, end, volume, duration, swell = false, output = this.sfxGain) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const time = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(start, time);
    osc.frequency.exponentialRampToValueAtTime(end, time + duration);
    gain.gain.setValueAtTime(swell ? 0.001 : volume, time);
    if (swell) gain.gain.exponentialRampToValueAtTime(volume, time + duration * 0.86);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(gain);
    gain.connect(output ?? this.sfxGain);
    osc.start(time);
    osc.stop(time + duration);
  }

  playHit(source) {
    if (this.muted) return;
    const time = this.ensureContext().currentTime;
    if (time < (this.nextHitTime ?? 0)) return;
    const output = this.combatBus(source);
    this.nextHitTime = time + 0.045;
    this.sweep('triangle', 1640, 510, 0.15, 0.056, false, output);
    this.sweep('square', 2730, 1180, 0.032, 0.028, false, output);
  }

  playPlayerExplosion(source) {
    this.playExplosion(true, source);
    this.sweep('triangle', 730, 58, 0.32, 0.23);
  }

  playBobaCharge(duration, phase) {
    this.sweep('triangle', 75 + phase * 26, 290 + phase * 85, 0.24, duration, true);
    this.sweep('sine', 125 + phase * 38, 520 + phase * 114, 0.12, duration, true);
  }

  duckMusic(duration) {
    if (!this.bgmGain || this.muted) return;
    const now = this.ctx.currentTime;
    const gain = this.bgmGain.gain;
    if (this.duckTarget !== gain || now >= this.duckEnd) {
      this.duckTarget = gain;
      this.duckLevel = gain.value;
      this.duckEnd = now;
    }
    this.duckEnd = Math.max(this.duckEnd, now + duration);
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const current = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current, now);
    }
    gain.linearRampToValueAtTime(this.duckLevel * .45, now + .025);
    gain.linearRampToValueAtTime(this.duckLevel, this.duckEnd);
  }

  playExplosion(large = false, source) {
    if (this.muted) return;
    this.ensureContext();
    if (large) this.duckMusic(.6);
    const output = this.combatBus(source);
    this.sweep('sine', large ? 106 : 126, 33, large ? 0.34 : 0.19, large ? 0.46 : 0.19, false, output);
    const duration = large ? 0.6 : 0.25;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(large ? 400 : 800, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + duration);

    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(large ? 0.6 : 0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(output);

    noise.start(t);
  }

  playTrapRumble() {
    if (this.muted) return;
    this.ensureContext();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.linearRampToValueAtTime(160, t + 0.3);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.35);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 0.35);
  }

  playTrapCrash() {
    if (this.muted) return;
    this.playExplosion(true);
  }

  playWarning() {
    if (this.muted) return;
    this.duckMusic(0.45);
    this.ensureContext();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(800, t);
    osc.frequency.setValueAtTime(500, t + 0.15);

    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.3);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 0.3);
  }

  playPowerup() {
    if (this.muted) return;
    this.ensureContext();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const t = this.ctx.currentTime + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.12);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  playBomb() {
    if (this.muted) return;
    this.duckMusic(0.8);
    this.ensureContext();
    this.playExplosion(true);
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.9);

    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.9);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.9);
  }

  playVictory() {
    if (this.muted) return;
    this.ensureContext();
    const fanfare = [
      { f: 523.25, d: 0.15 },
      { f: 659.25, d: 0.15 },
      { f: 783.99, d: 0.15 },
      { f: 1046.5, d: 0.4 },
      { f: 880, d: 0.2 },
      { f: 1046.5, d: 0.6 }
    ];
    let offset = 0;
    fanfare.forEach((n) => {
      const t = this.ctx.currentTime + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(n.f, t);

      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + n.d);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(t);
      osc.stop(t + n.d);
      offset += n.d * 0.9;
    });
  }

  playGameOver() {
    if (this.muted) return;
    this.ensureContext();
    const seq = [440, 415.3, 392, 349.23];
    seq.forEach((f, idx) => {
      const t = this.ctx.currentTime + idx * 0.22;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  // BGM Dispatcher: Prefers TMD Score if available, otherwise falls back to FM Chiptune
  startBgm(stageIndex = 0) {
    if (this.bgmPlaying && this.currentStageIndex === stageIndex) return;
    this.stopBgm();
    this.ensureContext();
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.82;
    this.bgmGain.connect(this.masterGain);
    this.bgmPlaying = true;
    this.currentStageIndex = stageIndex;

    if (TMD_BGM && TMD_BGM[stageIndex]) {
      this.startTmdBgm(stageIndex);
    } else {
      this.startDefaultChiptuneBgm();
    }
  }

  // TMD-Driven Web Audio Polyphonic Synthesizer
  startTmdBgm(stageIndex) {
    const bgmData = TMD_BGM[stageIndex];
    if (!bgmData || !bgmData.notes || bgmData.notes.length === 0) {
      this.startDefaultChiptuneBgm();
      return;
    }

    const totalDur = bgmData.duration;
    const startCtxTime = this.ctx.currentTime + 0.035;
    let scheduledUpTo = startCtxTime - 0.001;

    const scheduleLoop = () => {
      if (!this.bgmPlaying || this.currentStageIndex !== stageIndex) return;

      if (this.ctx) {
        const now = this.ctx.currentTime;
        const lookAhead = 0.28;
        const windowEnd = now + lookAhead;

        // Relative timeline since startCtxTime
        const relScheduledUpTo = Math.max(scheduledUpTo, now - 0.005) - startCtxTime;
        const relWindowEnd = Math.max(0, windowEnd - startCtxTime);

        const startCycle = Math.max(0, Math.floor(relScheduledUpTo / totalDur));
        const endCycle = Math.floor(relWindowEnd / totalDur);

        for (let c = startCycle; c <= endCycle; c++) {
          const cycleOffset = c * totalDur;
          for (const n of bgmData.notes) {
            const noteRelTime = cycleOffset + n.t;
            if (noteRelTime > relScheduledUpTo && noteRelTime <= relWindowEnd) {
              const noteAbsTime = startCtxTime + noteRelTime;
              this.playTmdNote(n, noteAbsTime);
            }
          }
        }

        scheduledUpTo = windowEnd;
      }

      this.bgmTimer = setTimeout(scheduleLoop, 90);
    };

    scheduleLoop();
  }

  // Synthesize individual TMD note events with retro arcade tones
  playTmdNote(n, t) {
    if (!this.ctx) return;
    const dur = Math.max(0.08, n.dur);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    if (n.trk === 1) {
      // Track 1: Lead Melody Piano (Warm 8-bit square pulse with resonant filter)
      osc.type = 'square';
      osc.frequency.setValueAtTime(n.freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, t);

      const peakGain = (n.vel || 0.6) * 0.24;
      gain.gain.setValueAtTime(peakGain, t);
      gain.gain.exponentialRampToValueAtTime(0.003, t + dur);

      osc.connect(filter);
      filter.connect(gain);
    } else {
      // Track 2: Harmony / Bass Piano 2 (Warm triangle waves with round low end)
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, t);

      const peakGain = (n.vel || 0.5) * 0.27;
      gain.gain.setValueAtTime(peakGain, t);
      gain.gain.exponentialRampToValueAtTime(0.004, t + dur);

      osc.connect(filter);
      filter.connect(gain);
    }

    gain.connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // 8-bit FM Chiptune Background Music Generator (Fallback)
  startDefaultChiptuneBgm() {
    this.bgmStep = 0;

    // Fast 16-step bassline & arpeggio in D minor
    const bassNotes = [
      146.83, 146.83, 146.83, 146.83, // D3
      174.61, 174.61, 196.00, 196.00, // F3, G3
      220.00, 220.00, 196.00, 196.00, // A3, G3
      174.61, 164.81, 146.83, 130.81  // F3, E3, D3, C3
    ];

    const leadNotes = [
      293.66, 349.23, 440.00, 523.25,
      587.33, 523.25, 440.00, 349.23,
      440.00, 523.25, 587.33, 698.46,
      659.25, 587.33, 523.25, 440.00
    ];

    const stepInterval = 135; // ~111 BPM sixteenth notes

    const tick = () => {
      if (!this.bgmPlaying) return;
      if (!this.muted && this.ctx) {
        const t = this.ctx.currentTime;
        const step = this.bgmStep % 16;

        // Bass channel
        const bassOsc = this.ctx.createOscillator();
        const bassGain = this.ctx.createGain();
        bassOsc.type = 'triangle';
        bassOsc.frequency.setValueAtTime(bassNotes[step], t);
        bassGain.gain.setValueAtTime(0.18, t);
        bassGain.gain.exponentialRampToValueAtTime(0.01, t + 0.11);
        bassOsc.connect(bassGain);
        bassGain.connect(this.bgmGain);
        bassOsc.start(t);
        bassOsc.stop(t + 0.12);

        // Lead / Arp channel
        if (step % 2 === 0 || step === 7 || step === 15) {
          const leadOsc = this.ctx.createOscillator();
          const leadGain = this.ctx.createGain();
          leadOsc.type = 'square';
          leadOsc.frequency.setValueAtTime(leadNotes[step], t);
          leadGain.gain.setValueAtTime(0.1, t);
          leadGain.gain.exponentialRampToValueAtTime(0.005, t + 0.14);
          leadOsc.connect(leadGain);
          leadGain.connect(this.bgmGain);
          leadOsc.start(t);
          leadOsc.stop(t + 0.14);
        }

        // Percussion / Hi-hat (noise pulse on off-beats)
        if (step % 4 === 2) {
          const bSize = Math.floor(this.ctx.sampleRate * 0.04);
          const buf = this.ctx.createBuffer(1, bSize, this.ctx.sampleRate);
          const chData = buf.getChannelData(0);
          for (let i = 0; i < bSize; i++) chData[i] = Math.random() * 2 - 1;
          const noiseSrc = this.ctx.createBufferSource();
          noiseSrc.buffer = buf;
          const pGain = this.ctx.createGain();
          pGain.gain.setValueAtTime(0.08, t);
          pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
          noiseSrc.connect(pGain);
          pGain.connect(this.bgmGain);
          noiseSrc.start(t);
        }
      }

      this.bgmStep++;
      this.bgmTimer = setTimeout(tick, stepInterval);
    };

    tick();
  }

  stopBgm() {
    this.bgmPlaying = false;
    this.bgmGain?.disconnect();
    this.bgmGain = null;
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const sounds = new SoundSystem();
