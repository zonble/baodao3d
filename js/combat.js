import { Shard } from './entities.js?v=12';

export class Combat {
  time = 0;
  freeze = 0;
  flashes = new WeakMap();

  advance(dt) {
    const paused = Math.min(dt, this.freeze);
    this.freeze -= paused;
    this.time += dt - paused;
    return dt - paused;
  }

  flashing(enemy) {
    return this.flashes.get(enemy) > this.time;
  }

  hit(enemy, damage, particles, large, shot) {
    if (!enemy.alive || enemy.dying || enemy.entering) return false;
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
    if (large && killed) this.freeze = .04;
    return killed;
  }
}
