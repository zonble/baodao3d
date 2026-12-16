import { Shard } from './entities.js';

export class Combat {
  blasts = [];
  time = 0;
  freeze = 0;
  flashes = new WeakMap();

  advance(dt) {
    const paused = Math.min(dt, this.freeze);
    this.freeze -= paused;
    this.time += dt - paused;
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const blast = this.blasts[i];
      blast.age += dt - paused;
      if (blast.age >= blast.duration) this.blasts.splice(i, 1);
    }
    return dt - paused;
  }

  flashing(enemy) {
    return this.flashes.get(enemy) > this.time;
  }

  hit(enemy, damage, particles, large, shot) {
    if (!enemy.alive || enemy.engaged === false || enemy.dying || enemy.entering) return false;
    const killed = enemy.takeDamage(damage, particles);
    this.flashes.set(enemy, this.time + .05);
    if (shot) {
      const back = Math.atan2(-shot.vy, -shot.vx);
      for (let i = -1; i <= 1; i++) {
        const angle = back + i * .65;
        particles.push(new Shard(shot.x, shot.y, Math.cos(angle) * 145,
          Math.sin(angle) * 145, i ? '#ffb647' : '#fffadc', 3, .12));
      }
    }
    if (killed) {
      if (large) this.freeze = .04;
      if (this.blasts.length >= 16) this.blasts.shift();
      this.blasts.push(new Blast(enemy, large));
    }
    return killed;
  }
}

// One bounded visual per explosion. Debris follows ballistic arcs without physics bodies.
class Blast {
  age = 0;

  constructor(enemy, large) {
    this.x = enemy.x + enemy.w / 2;
    this.y = enemy.y + enemy.h / 2;
    this.duration = large ? .72 : .36;
    this.radius = large ? 52 : 26;
    this.seed = Math.random() * Math.PI;
  }

  get phase() {
    const t = this.age / this.duration;
    return t < .06 ? 'flash' : t < .15 ? 'fire' : t < .45 ? 'shock' : 'smoke';
  }

  draw(ctx, cameraX, reduced) {
    const t = this.age / this.duration;
    const r = this.radius;
    const phase = this.phase;
    ctx.save();
    ctx.translate(this.x - cameraX, this.y);
    ctx.globalAlpha = (1 - t) * (reduced ? .45 : 1);
    if (phase === 'shock' && !reduced) {
      ctx.strokeStyle = '#ffdb99';
      ctx.lineWidth = 3 - t * 6;
      ctx.beginPath();
      ctx.arc(0, 0, r * t * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const angle = this.seed + i * Math.PI / 3;
      const dx = Math.cos(angle) * r;
      const dy = Math.sin(angle) * r;
      const smoke = phase === 'smoke';
      ctx.fillStyle = smoke ? '#39354896' : phase === 'flash' ? '#fffceb' : '#ff6726';
      ctx.beginPath();
      ctx.arc(dx * t * .68, dy * t * .55 - (smoke ? t * r : 0),
        r * (.19 + t * .43), 0, Math.PI * 2);
      ctx.fill();
      if (t < .15 || reduced) continue;
      ctx.save();
      const flight = t * (1.4 + i % 3 * .45);
      ctx.translate(dx * flight, dy * flight + r * t * t);
      ctx.rotate(angle + t * 9);
      ctx.fillStyle = '#ff9925';
      ctx.fillRect(-5, -1, 8, 2);
      ctx.fillStyle = '#fff1a4';
      ctx.fillRect(0, -2, 3, 3);
      ctx.restore();
    }
    if (phase === 'fire' || phase === 'shock') {
      ctx.fillStyle = '#ffe98e';
      ctx.beginPath();
      ctx.arc(0, 0, r * (.45 - t), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
