import { FlightPose } from './world.js';
import { paint } from "./mesh.js";
import { isEntityVisible, steerEnemyLeft } from "./gameplayRules.js?v=9";
import * as models from "./models.js";
// Game Entities for 寶島風情畫
import { sounds } from './audio.js?v=5';

export const TILE_SIZE = 60;
export const RESPAWN_ENTRY_SECONDS = 0.65;

// Utility for AABB Collision
export function checkAABB(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

// Particle System
export class Particle {
  constructor(x, y, vx, vy, color, size, life, decay = 0.96) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.color = color;
    this.size = size;
    this.maxLife = life;
    this.life = life;
    this.decay = decay;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= this.decay;
    this.vy *= this.decay;
    this.life -= dt;
    return this.life > 0;
  }

  draw(ctx, camX) {
    const alpha = Math.max(0, this.life / this.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x - camX, this.y, Math.max(1, this.size * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export class Shard extends Particle {
  draw(ctx, camX) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
    ctx.translate(this.x - camX, this.y);
    ctx.rotate(Math.atan2(this.vy, this.vx) + this.life * 8);
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.moveTo(this.size, 0);
    ctx.lineTo(-this.size, -this.size * .28);
    ctx.lineTo(-this.size * .55, this.size * .43);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export class Shockwave extends Particle {
  draw(ctx, camX) {
    const remaining = Math.max(0, this.life / this.maxLife);
    ctx.save();
    ctx.globalAlpha = remaining * .75;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 1 + remaining * 4;
    ctx.beginPath();
    ctx.arc(this.x - camX, this.y, 4 + this.size * (1 - remaining ** 2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// Bullets
const trailColors = {
  normal: '#00f2fe', spread: '#6effb3', barrage: '#ed91ff', missile: '#ffac45',
};

export class Bullet {
  constructor(x, y, vx, vy, isEnemy = false, damage = 1, type = 'normal') {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.w = isEnemy ? 10 : 16;
    this.h = isEnemy ? 10 : 8;
    this.isEnemy = isEnemy;
    this.damage = damage;
    this.type = type; // 'normal', 'missile', 'boss_laser', 'spread'
    this.alive = true;
    this.life = 6.0;
    this.muzzle = isEnemy ? null : { x, y };
    this.trailTimer = 0;
  }

  update(dt, particles, target = this.target) {
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return;
    }

    if (this.type === 'missile' && target && target.alive && target.engaged !== false) {
      const targetCenterY = target.y + target.h / 2;
      const targetCenterX = target.x + target.w / 2;
      const angle = Math.atan2(targetCenterY - this.y, targetCenterX - this.x);
      const curSpeed = Math.hypot(this.vx, this.vy) || 380;
      this.vx = Math.cos(angle) * curSpeed;
      this.vy = Math.sin(angle) * curSpeed;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this.trailTimer += dt;
    if (this.isEnemy && this.trailTimer > .04) {
      this.trailTimer = 0;
      particles.push(new Particle(this.x, this.y, (Math.random() - .5) * 20,
        (Math.random() - .5) * 20, '#ff4757', 3, .25));
    }
    if (this.muzzle && this.trailTimer >= .055) this.muzzle = null;
  }

  trail() {
    const duration = Math.min(this.trailTimer, .065);
    return { x: this.x - this.vx * duration, y: this.y - this.vy * duration };
  }

  draw(ctx, camX, reduced = false) {
    const screenX = this.x - camX;
    ctx.save();
    if (this.isEnemy) {
      if (this.type === 'boba') {
        // Giant Boba (珍珠彈)
        ctx.fillStyle = '#1e1010';
        ctx.shadowColor = '#000000';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 7, 0, Math.PI * 2);
        ctx.fill();

        // Brown glossy ring
        ctx.strokeStyle = '#4a2818';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // White reflection specular dot
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(screenX - 2.5, this.y - 2.5, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'ice_cube') {
        // Rotating Ice Cube (冰塊彈)
        ctx.translate(screenX, this.y);
        ctx.rotate(Date.now() * 0.005);
        ctx.fillStyle = 'rgba(164, 225, 255, 0.85)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.shadowColor = '#00d2d3';
        ctx.shadowBlur = 8;
        ctx.fillRect(-6, -6, 12, 12);
        ctx.strokeRect(-6, -6, 12, 12);
      } else if (this.type === 'marinade') {
        // Dark-Gold Soy Marinade Bullet (黑金濃汁能量彈)
        ctx.fillStyle = '#b7791f';
        ctx.shadowColor = '#f6ad55';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fefcbf';
        ctx.beginPath();
        ctx.arc(screenX - 1.5, this.y - 1.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'iron_shard') {
        // Iron Egg Shell Fragment (鐵蛋硬化破片)
        ctx.translate(screenX, this.y);
        ctx.rotate(Date.now() * 0.008);
        ctx.fillStyle = '#2d1810';
        ctx.strokeStyle = '#f6ad55';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(6, 4);
        ctx.lineTo(-6, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (this.type === 'celery') {
        // Fresh Green Celery Fleck (芹菜末破片彈)
        ctx.translate(screenX, this.y);
        ctx.rotate(Date.now() * 0.007);
        ctx.fillStyle = '#2ed573';
        ctx.shadowColor = '#7bed9f';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1e824c';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (this.type === 'broth') {
        // Glowing Bone Broth Plasma (大骨高湯濃縮彈)
        ctx.fillStyle = '#f6e58d';
        ctx.shadowColor = '#f9ca24';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffbe76';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 11, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(screenX - 2, this.y - 2, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'pepper') {
        // Coarse Black Pepper Spark (黑胡椒碎火花彈)
        ctx.fillStyle = '#2f3542';
        ctx.shadowColor = '#ff4757';
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ff6b81';
        ctx.beginPath();
        ctx.arc(screenX, this.y, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'bullet' || this.type === 'qingji') {
        // High-velocity Brass Handgun Cartridge / 慶記子彈
        ctx.translate(screenX, this.y);
        ctx.rotate(Math.atan2(this.vy, this.vx));
        const bGrad = ctx.createLinearGradient(-8, 0, 8, 0);
        bGrad.addColorStop(0, '#f39c12');
        bGrad.addColorStop(0.5, '#f1c40f');
        bGrad.addColorStop(1, '#ffffff');
        ctx.fillStyle = bGrad;
        ctx.shadowColor = '#f39c12';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(2, -4);
        ctx.lineTo(-7, -4);
        ctx.lineTo(-7, 4);
        ctx.lineTo(2, 4);
        ctx.closePath();
        ctx.fill();

        // Primer rim
        ctx.fillStyle = '#d35400';
        ctx.fillRect(-8, -3, 2, 6);
      } else if (this.type === 'sniper_bullet') {
        // Heavy Armor-Piercing Mega Round (穿甲狙擊重彈)
        ctx.translate(screenX, this.y);
        ctx.rotate(Math.atan2(this.vy, this.vx));
        ctx.fillStyle = '#ff3838';
        ctx.shadowColor = '#ff3838';
        ctx.shadowBlur = 14;
        ctx.fillRect(-12, -4, 24, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-8, -2, 16, 4);
      } else if (this.type === 'turbo_ring') {
        // Jet Turbofan Vortex Ring (渦輪渦流噴射環)
        ctx.translate(screenX, this.y);
        ctx.rotate(Math.atan2(this.vy, this.vx));
        ctx.strokeStyle = '#00d2d3';
        ctx.lineWidth = 2.5;
        ctx.shadowColor = '#00f2fe';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'beacon') {
        // ILS Runway Navigation Guidance Pulse (跑道導航導引光球)
        ctx.fillStyle = '#2ed573';
        ctx.shadowColor = '#7bed9f';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(46, 213, 115, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 11, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(screenX, this.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'bauble') {
        // Christmas Bauble Ornament (耶誕燈球節慶彈)
        const colors = ['#eb4d4b', '#fbc531', '#2ecc71', '#00d2d3', '#e056fd'];
        const c = colors[Math.abs(Math.floor(this.x + this.y)) % colors.length];
        ctx.fillStyle = c;
        ctx.shadowColor = c;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 7, 0, Math.PI * 2);
        ctx.fill();

        // Shiny specular dot
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(screenX - 2.5, this.y - 2.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'star_spark') {
        // Prismatic Twinkling Star (星芒光雕旋轉彈)
        ctx.translate(screenX, this.y);
        ctx.rotate(Date.now() * 0.008);
        ctx.fillStyle = '#fbc531';
        ctx.shadowColor = '#ffa502';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(3, -3);
        ctx.lineTo(9, 0);
        ctx.lineTo(3, 3);
        ctx.lineTo(0, 9);
        ctx.lineTo(-3, 3);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-3, -3);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'sesame') {
        // Golden-white Sesame Seed (香脆白芝麻散彈)
        ctx.translate(screenX, this.y);
        ctx.rotate(Math.atan2(this.vy, this.vx));
        ctx.fillStyle = '#fff9e6';
        ctx.shadowColor = '#fbc531';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f5cd79';
        ctx.beginPath();
        ctx.ellipse(1, 0, 3, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'crispy_chunk') {
        // Golden Fried Chicken Crunch Shrapnel (香脆炸雞排破片彈)
        ctx.translate(screenX, this.y);
        ctx.rotate(Date.now() * 0.009);
        ctx.fillStyle = '#e67e22';
        ctx.shadowColor = '#d35400';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(-6, -7);
        ctx.lineTo(7, -4);
        ctx.lineTo(8, 5);
        ctx.lineTo(-2, 8);
        ctx.lineTo(-7, 2);
        ctx.closePath();
        ctx.fill();

        // Inner crunchy batter texture
        ctx.fillStyle = '#f39c12';
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'pork_chunk') {
        // Savory Tender Braised Pork Nugget (赤肉羹肉塊重彈)
        ctx.translate(screenX, this.y);
        ctx.fillStyle = '#c0392b';
        ctx.shadowColor = '#800000';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();

        // Juicy sheen highlight
        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.arc(-2, -2, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-2.5, -2.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'cilantro') {
        // Fresh Green Cilantro Leaf (翠綠香菜散彈)
        ctx.translate(screenX, this.y);
        ctx.rotate(Date.now() * 0.007);
        ctx.fillStyle = '#27ae60';
        ctx.shadowColor = '#2ecc71';
        ctx.shadowBlur = 8;
        // 3-leaf clover shape
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#a8e6cf';
        ctx.beginPath();
        ctx.arc(0, 0, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Standard energy bullet
        ctx.fillStyle = '#ff4757';
        ctx.shadowColor = '#ff6b81';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(screenX, this.y, 5, 0, Math.PI * 2);
        ctx.fill();

        // Bright inner core
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(screenX, this.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const color = trailColors[this.type] ?? trailColors.normal;
      const angle = Math.atan2(this.vy, this.vx);
      if (!reduced && this.muzzle) {
        ctx.save();
        ctx.translate(this.muzzle.x - camX, this.muzzle.y);
        ctx.rotate(angle);
        ctx.globalAlpha = 1 - this.trailTimer / .055;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        for (const side of [-1, 1]) {
          ctx.lineTo(6, side * 9);
          ctx.lineTo(5, side * 3);
          ctx.lineTo(22, 0);
        }
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(-2, -2, 13, 4);
        ctx.restore();
      }
      const tail = this.trail();
      const gradient = ctx.createLinearGradient(tail.x - camX, tail.y, screenX, this.y);
      gradient.addColorStop(0, color + '00');
      gradient.addColorStop(1, color);
      ctx.strokeStyle = gradient;
      ctx.lineWidth = reduced ? 2 : 5;
      ctx.beginPath();
      ctx.moveTo(tail.x - camX, tail.y);
      ctx.lineTo(screenX, this.y);
      ctx.stroke();
      ctx.translate(screenX, this.y);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.fillRect(-9, -3, 18, 6);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-6, -1.5, 12, 3);
    }
    ctx.restore();
  }
}

// Powerup Drop Items
export class DropItem {
  constructor(x, y, type = 'P', isStatic = false) {
    this.x = x;
    this.y = y;
    this.w = 24;
    this.h = 24;
    this.type = type;
    this.alive = true;
    this.isStatic = isStatic;
    this.vx = isStatic ? 0 : -30;
    this.vy = 0;
    this.baseY = y;
    this.timer = Math.random() * Math.PI * 2;
  }

  update(dt) {
    this.timer += dt * 3;
    this.x += this.vx * dt;
    this.y = this.baseY + Math.sin(this.timer) * 12;
  }

  draw(ctx, camX) {
    const sx = this.x - camX;
    ctx.save();
    ctx.translate(sx + 12, this.y + 12);
    ctx.rotate(Math.sin(this.timer) * 0.15);

    let bgColor = '#e056fd';
    if (this.type === 'P') bgColor = '#ffbe76';
    if (this.type === 'S') bgColor = '#22a6b3';
    if (this.type === 'B') bgColor = '#eb4d4b';
    if (this.type === 'H') bgColor = '#6ab04c';
    if (this.type === '1UP') bgColor = '#b8f96c';

    ctx.fillStyle = bgColor;
    ctx.shadowColor = bgColor;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(-12, -12, 24, 24, 6);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = this.type === '1UP' ? '#18341d' : '#ffffff';
    ctx.font = this.type === '1UP' ? 'bold 11px monospace' : 'bold 14px "Press Start 2P", monospace, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.type, 0, 1);
    ctx.restore();
  }
}

// Player Ship
class Wreck {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.age = 0;
  }

  update(dt) {
    this.age += dt;
    return this.age < .62;
  }

  draw(ctx, camX) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = this.age / .62;
    ctx.save();
    ctx.globalAlpha = 1 - t;
    for (let i = 0; i < 6; i++) {
      const u = Math.max(0, t - i * .07);
      const x = this.x - camX + u * 110;
      const y = this.y + u * u * 245;
      if (i === 0) {
        paint(ctx, models.ships[0], x, y, 46, 24, { z: -600 * u, pitch: u * 6, roll: u * 4 });
      } else {
        ctx.fillStyle = i < 3 ? '#ffab43' : '#463b4688';
        ctx.beginPath();
        ctx.arc(400 + (x - 400) / (1 + u * .72), 220 + (y - 220) / (1 + u * .72), i * 2, 0, 7);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

export class Player {
  pose = new FlightPose();

  startBarrage() {
    this.barrageTime = 8;
    if (!this.pose.spin) this.pose.spin = .64;
  }

  constructor(x, y, onLoadoutLost = null) {
    this.x = x;
    this.y = y;
    this.w = 46;
    this.h = 24;
    this.hitW = 26; // Tighter hitbox for precision dodging
    this.hitH = 14;
    this.vx = 0;
    this.vy = 0;
    this.speed = 260;
    this.lives = 3;
    this.maxShield = 3;
    this.shield = 3;
    this.bombs = 2;
    this.weaponLevel = 1;
    this.maxWeaponLevel = 5;
    this.shootTimer = 0;
    this.shootCooldown = 0.14;
    this.barrageTime = 0;
    this.invulnerableTimer = 2.0;
    this.respawnProgress = null;
    this.respawnRoute = null;
    this.alive = true;
    this.score = 0;
    this.flameTimer = 0;
    this.onLoadoutLost = onLoadoutLost;
  }

  getHitbox() {
    return {
      x: this.x + (this.w - this.hitW) / 2,
      y: this.y + (this.h - this.hitH) / 2,
      w: this.hitW,
      h: this.hitH
    };
  }

  get respawning() {
    return this.respawnProgress !== null;
  }

  update(dt, input, camX, viewW, viewH, particles, bullets, enemies, viewportBounds = null, respawnRoute = null) {
    if (!this.alive) return;

    if (this.respawning) {
      this.respawnRoute ??= respawnRoute;
      if (!this.respawnRoute) return;
      const { startX, endX, y } = this.respawnRoute;
      const progress = Math.min(1, this.respawnProgress + dt / RESPAWN_ENTRY_SECONDS);
      const easing = 1 - (1 - progress) ** 2;
      this.x = startX + (endX - startX) * easing;
      this.y = y;
      this.respawnProgress = progress;
      if (progress === 1) {
        this.respawnProgress = null;
        this.respawnRoute = null;
        this.invulnerableTimer = 5;
      }
      return;
    }

    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer -= dt;
    }
    this.barrageTime = Math.max(0, this.barrageTime - dt);

    // Input Movement
    let dx = input.touchMove?.x ?? 0;
    let dy = input.touchMove?.y ?? 0;
    if (input.left) dx -= 1;
    if (input.right) dx += 1;
    if (input.up) dy -= 1;
    if (input.down) dy += 1;

    const magnitude = Math.hypot(dx, dy);
    if (magnitude > 1) {
      dx /= magnitude;
      dy /= magnitude;
    }

    this.pose.advance(dt, dx, dy);
    this.vx = dx * this.speed;
    this.vy = dy * this.speed;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Viewport boundaries
    const minX = viewportBounds ? viewportBounds.minX : camX + 10;
    const maxX = (viewportBounds ? viewportBounds.maxX : camX + viewW - 10) - this.w;
    const minY = viewportBounds ? viewportBounds.minY : 10;
    const maxY = (viewportBounds ? viewportBounds.maxY : viewH - 10) - this.h;

    if (this.x < minX) this.x = minX;
    if (this.x > maxX) this.x = maxX;
    if (this.y < minY) this.y = minY;
    if (this.y > maxY) this.y = maxY;

    // Thruster Particles
    this.flameTimer += dt;
    if (this.flameTimer > 0.03) {
      this.flameTimer = 0;
      const flameX = this.x - 4;
      const flameY = this.y + this.h / 2;
      particles.push(new Particle(flameX, flameY + (Math.random() - 0.5) * 4, -120 - Math.random() * 50, (Math.random() - 0.5) * 30, '#00f2fe', 4, 0.22));
      particles.push(new Particle(flameX - 2, flameY + (Math.random() - 0.5) * 4, -80, (Math.random() - 0.5) * 20, '#ff9ff3', 3, 0.18));
    }

    // Shooting
    this.shootTimer -= dt;
    if (input.shoot && this.shootTimer <= 0) {
      this.shoot(bullets, enemies.filter(enemy => isEntityVisible(enemy, camX, viewW)));
      this.shootTimer = this.shootCooldown;
    }
  }

  shoot(bullets, enemies) {
    sounds.playLaser(this);
    const gunX = this.x + this.w;
    const gunY = this.y + this.h / 2;

    if (this.barrageTime > 0) {
      for (const angle of [-.66, -.46, -.26, .26, .46, .66]) {
        bullets.push(new Bullet(gunX, gunY, 650 * Math.cos(angle),
          650 * Math.sin(angle), false, 1, 'barrage'));
      }
    }

    if (this.weaponLevel === 1) {
      bullets.push(new Bullet(gunX, gunY, 650, 0, false, 1));
    } else if (this.weaponLevel === 2) {
      bullets.push(new Bullet(gunX, gunY - 7, 650, 0, false, 1));
      bullets.push(new Bullet(gunX, gunY + 7, 650, 0, false, 1));
    } else {
      const hasMissile = this.weaponLevel >= 4;
      bullets.push(new Bullet(gunX, gunY, 650, 0, false, hasMissile ? 2 : 1));
      bullets.push(new Bullet(gunX, gunY - 8, 630, -90, false, 1, 'spread'));
      bullets.push(new Bullet(gunX, gunY + 8, 630, 90, false, 1, 'spread'));
      if (!hasMissile) return;

      const missile = new Bullet(gunX, gunY, 500, 0, false, 2, 'missile');
      let minDist = Infinity;
      for (const e of enemies) {
        const targetX = e.x + e.w / 2;
        if (!e.alive || targetX <= gunX) continue;
        const distance = Math.hypot(targetX - gunX, e.y + e.h / 2 - gunY);
        if (distance < minDist) {
          minDist = distance;
          missile.target = e;
        }
      }
      bullets.push(missile);
      if (this.weaponLevel >= 5) {
        bullets.push(new Bullet(this.x, gunY, -650, 0, false, 1));
      }
    }
  }

  takeDamage(amount = 1, particles) {
    if (this.respawning || this.invulnerableTimer > 0 || !this.alive) return false;

    this.pose.kick = .32;
    this.shield -= amount;
    if (this.shield <= 0) return this.destroy(particles);

    sounds.playHit(this);
    for (let i = 0; i < 9; i++) {
      particles.push(new Shard(
        this.x + this.w / 2,
        this.y + this.h / 2,
        (Math.random() - 0.5) * 200,
        (Math.random() - 0.5) * 200,
        '#ff754e',
        4,
        0.4
      ));
    }

    this.invulnerableTimer = 1.2;
    return false;
  }

  destroy(particles) {
    if (!this.alive || this.respawning) return false;

    const x = this.x + this.w / 2;
    const y = this.y + this.h / 2;
    this.pose = new FlightPose();
    particles.push(new Wreck(x, y));
    sounds.playPlayerExplosion(this);
    particles.push(new Shockwave(x, y, 0, 0, '#ffc778', 96, .45));
    const colors = ['#fff1ba', '#ff9f43', '#ff5252'];
    for (let i = 0; i < 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 65 + Math.random() * 180;
      particles.push(new Shard(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed,
        colors[i % colors.length], 7, .4));
    }

    this.onLoadoutLost?.(x, y, this.weaponLevel - 1, this.bombs);
    this.weaponLevel = 1;
    this.bombs = 0;
    this.barrageTime = 0;
    this.lives--;
    this.invulnerableTimer = 0;
    if (this.lives <= 0) {
      this.shield = 0;
      this.alive = false;
      sounds.playGameOver();
      return true;
    }

    this.shield = this.maxShield;
    this.vx = 0;
    this.vy = 0;
    this.respawnProgress = 0;
    return false;
  }

  draw(ctx, camX, reduced = false, covered = false) {
    if (!this.alive || this.respawnProgress === 0) return;
    ctx.save();
    if (this.respawnRoute?.fadeIn) {
      ctx.globalAlpha *= Math.min(1, this.respawnProgress * 2);
    }
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    const angles = this.pose.angles(reduced);
    angles.shade = covered ? .69 : 1;
    ctx.fillStyle = this.weaponLevel >= 3 ? '#ffba63' : '#7ff9f5';
    ctx.beginPath();
    ctx.moveTo(x - 19, y - 3);
    ctx.lineTo(x - 30 - Math.sin(performance.now() * .05) * 6, y);
    ctx.lineTo(x - 19, y + 3);
    ctx.fill();
    paint(ctx, models.ships[0], x, y, this.w, this.h, angles);
    if (this.shield > 0) {
      const protectedShip = this.respawning || this.invulnerableTimer > 0;
      ctx.save();
      ctx.strokeStyle = protectedShip ? '#adfaff' : '#74e5efbd';
      ctx.fillStyle = protectedShip ? '#43ddff29' : '#43ddff13';
      ctx.lineWidth = protectedShip ? 2.5 : 1.4;
      ctx.beginPath();
      ctx.ellipse(x, y, protectedShip ? 32 : 29, protectedShip ? 19 : 17, angles.roll, 0, Math.PI * 2);
      ctx.fill();
      if (protectedShip) {
        ctx.shadowColor = '#31dfff';
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

// Enemy X: "會上下短暫移動然後往前移動的敵人，發射慢速子彈"
export class EnemyX {
  get engaged() {
    return this.alive && (this.state === 'BOBBING' || this.state === 'ADVANCING');
  }

  constructor(r, c, wing = null) {
    this.wing = wing;
    this.r = r;
    this.c = c;
    this.x = c * TILE_SIZE + 15;
    this.y = r * TILE_SIZE + 15;
    this.w = 34;
    this.h = 30;
    this.baseY = this.y;
    this.state = 'WAITING';
    this.hp = 2;
    this.alive = true;
    this.timer = 0;
    this.shotFired = false;
    this.bobDuration = 1.6; // 短暫上下移動約 1.6 秒
    this.scoreValue = 100;
  }

  update(dt, camX, player, bullets, particles, terrain) {
    if (!this.alive) return;

    // Activate when approaching viewport
    if (this.state === 'WAITING') {
      if (this.x <= camX + 850) {
        this.state = 'APPROACH';
        this.timer = 0;
      }
      return;
    }

    this.timer += dt;

    if (!this.engaged) {
      if (this.timer < .85) return;
      if (checkAABB(this, player)) {
        if (this.timer > 1.5) this.alive = false;
        return;
      }
      this.state = this.state === 'APPROACH' ? 'BOBBING' : 'ADVANCING';
      this.timer = 0;
      return;
    }

    if (this.state === 'BOBBING') {
      // Bob up and down along a sine wave while drifting slightly left
      const desiredY = this.baseY + Math.sin(this.timer * 5) * 36;
      steerEnemyLeft(this, terrain, TILE_SIZE, 30 * dt, desiredY, dt);

      // Shoot slow bullet towards player near end of bobbing phase
      if (!this.shotFired && this.timer >= 1.0) {
        this.shotFired = true;
        sounds.playEnemyLaser(this);
        const angle = Math.atan2(player.y - this.y, player.x - this.x);
        const speed = 150;
        bullets.push(new Bullet(this.x, this.y + this.h / 2, Math.cos(angle) * speed, Math.sin(angle) * speed, true));
      }

      if (this.timer >= this.bobDuration) {
        this.state = 'ADVANCING';
        this.timer = 0;
      }
    } else if (this.state === 'ADVANCING') {
      // Moves forward (leftward) rapidly towards the player
      const drift = Math.max(-45 * dt, Math.min(45 * dt, player.y - this.y));
      steerEnemyLeft(this, terrain, TILE_SIZE, 185 * dt, this.y + drift, dt);

      // Thruster particle
      if (Math.random() < 0.3) {
        particles.push(new Particle(this.x + this.w, this.y + this.h / 2, 40, (Math.random() - 0.5) * 15, '#e84118', 2.5, 0.2));
      }
    }

    // Out of bounds cleanup
    if (this.x < camX - 100) {
      this.alive = false;
    }
  }

  takeDamage(amount, particles) {
    if (!this.engaged) return false;
    this.hp -= amount;
    if (this.hp > 0) {
      this.state = 'EVADE';
      this.timer = 0;
    }
    if (this.hp > 0) sounds.playHit(this);
    for (let i = 0; i < 4; i++) {
      particles.push(new Shard(this.x + 15, this.y + 15, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80, '#fbc531', 2.5, 0.2));
    }
    if (this.hp <= 0) {
      this.alive = false;
      sounds.playExplosion(false, this);
      return true;
    }
    return false;
  }

  draw(ctx, camX, reduced = false) {
    if (!this.alive || this.state === 'WAITING' || this.x < camX - this.w || this.x > camX + 850) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    if (this.engaged) {
      paint(ctx, models.ships[1], x, y, this.w, this.h, { yaw: Math.PI + .23, pitch: .36 });
      return;
    }
    const t = Math.min(1, this.timer / .85);
    const u = reduced ? 0 : 1 - t * t * (3 - 2 * t);
    const evade = this.state === 'EVADE';
    const pass = this.wing === null && this.c % 4 === 1;
    const wing = this.wing ?? 0;
    const z = evade ? -570 * Math.sin(Math.PI * u) : pass ? 440 * u : -(650 + Math.abs(wing) * 85) * u;
    const startX = pass ? 205 : 570 + Math.abs(wing) * 95;
    const startY = this.wing === null ? 45 : 220 + wing * 90;
    ctx.save();
    ctx.globalAlpha = .54;
    paint(ctx, models.ships[1], evade ? x : x + (startX - x) * u,
      evade ? y : y + (startY - y) * u, this.w, this.h, {
        yaw: Math.PI + .23 - (pass ? Math.PI * u : 0),
        pitch: .36 + (evade ? u * Math.PI * 2 : u), z,
      });
    ctx.strokeStyle = '#aeeeff';
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(x, y, 20 + u * 8, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }
}

// Sneak Enemy S: "一開始不會出現，當主角機移動到畫面中時從後面出現的敵人，發射慢速子彈"
export class SneakEnemyS {
  constructor(r, c) {
    this.r = r;
    this.c = c;
    this.triggerCol = c;
    this.targetY = r * TILE_SIZE + 15;
    this.x = 0;
    this.y = this.targetY;
    this.w = 36;
    this.h = 28;
    this.state = 'UNSPAWNED'; // UNSPAWNED, ALERT, RUSHING, DEAD
    this.hp = 3;
    this.alive = true;
    this.alertTimer = 0.6; // Pre-spawn warning indicator at screen edge
    this.shootTimer = 1.0;
    this.scoreValue = 250;
    this.speed = 220;
  }

  update(dt, camX, player, bullets, particles) {
    if (!this.alive) return;

    if (this.state === 'UNSPAWNED') {
      // Trigger when player reaches trigger column or camera crosses it
      if (player.x >= this.triggerCol * TILE_SIZE - 250) {
        this.state = 'ALERT';
        sounds.playWarning();
      }
      return;
    }

    if (this.state === 'ALERT') {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) {
        this.state = 'RUSHING';
        this.x = camX - 40; // Spawns from the left/rear of screen
        this.y = this.targetY;
      }
      return;
    }

    if (this.state === 'RUSHING') {
      // Rushes in from behind (moving rightwards)
      this.x += this.speed * dt;

      // Slow bullet towards player
      if (this.shootTimer > 0) {
        this.shootTimer -= dt;
        if (this.shootTimer <= 0) {
          sounds.playEnemyLaser(this);
          const angle = Math.atan2(player.y - this.y, player.x - this.x);
          bullets.push(new Bullet(this.x + this.w, this.y + this.h / 2, Math.cos(angle) * 140, Math.sin(angle) * 140, true));
        }
      }

      // Trail
      if (Math.random() < 0.4) {
        particles.push(new Particle(this.x, this.y + this.h / 2, -60, (Math.random() - 0.5) * 15, '#8c7ae6', 3, 0.25));
      }

      // Exit screen right
      if (this.x > camX + 900) {
        this.alive = false;
      }
    }
  }

  takeDamage(amount, particles) {
    this.hp -= amount;
    sounds.playHit(this);
    if (this.hp <= 0) {
      this.alive = false;
      sounds.playExplosion(false, this);
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive) return;

    // Draw warning arrow on left screen border during ALERT phase
    if (this.state === 'ALERT') {
      ctx.save();
      const blink = Math.floor(Date.now() / 100) % 2 === 0;
      if (blink) {
        ctx.fillStyle = '#ff3838';
        ctx.shadowColor = '#ff3838';
        ctx.shadowBlur = 10;
        ctx.font = 'bold 12px monospace';
        ctx.fillText('◀ REAR ALERT', 15, this.targetY + 15);
        ctx.beginPath();
        ctx.moveTo(10, this.targetY + 14);
        ctx.lineTo(2, this.targetY + 20);
        ctx.lineTo(10, this.targetY + 26);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (this.state !== 'RUSHING') return;

    paint(ctx, models.ships[2], this.x - camX + this.w / 2, this.y + this.h / 2,
      this.w, this.h, { pitch: .37 });
  }
}

// Turret: 塔
export class Turret {
  constructor(r, c) {
    this.r = r;
    this.c = c;
    this.x = c * TILE_SIZE + 10;
    this.y = r * TILE_SIZE + 10;
    this.w = 40;
    this.h = 40;
    this.isCeiling = r <= 3; // Attached to ceiling if top half, floor if bottom half
    this.angle = this.isCeiling ? Math.PI / 2 : -Math.PI / 2;
    this.shootTimer = 1.0 + Math.random() * 1.5;
    this.shootCooldown = 2.4;
    this.hp = 6;
    this.alive = true;
    this.scoreValue = 350;
  }

  update(dt, camX, player, bullets, particles) {
    if (!this.alive) return;

    // Check if within visible combat range
    if (this.x < camX - 80 || this.x > camX + 850) return;

    // Track player angle
    const targetAngle = Math.atan2(player.y - (this.y + 20), player.x - (this.x + 20));
    // Smooth rotate towards player
    const diff = targetAngle - this.angle;
    const normDiff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.angle += normDiff * Math.min(1, dt * 3.5);

    // Fire cannon periodically
    this.shootTimer -= dt;
    if (this.shootTimer <= 0) {
      this.shootTimer = this.shootCooldown;
      sounds.playEnemyLaser(this);
      const muzzleX = this.x + 20 + Math.cos(this.angle) * 25;
      const muzzleY = this.y + 20 + Math.sin(this.angle) * 25;
      const speed = 140;
      bullets.push(new Bullet(muzzleX, muzzleY, Math.cos(this.angle) * speed, Math.sin(this.angle) * speed, true, 1));

      // Muzzle spark
      for (let i = 0; i < 6; i++) {
        particles.push(new Particle(muzzleX, muzzleY, Math.cos(this.angle) * 50 + (Math.random() - 0.5) * 30, Math.sin(this.angle) * 50 + (Math.random() - 0.5) * 30, '#ff9f43', 3, 0.15));
      }
    }
  }

  takeDamage(amount, particles) {
    this.hp -= amount;
    sounds.playHit(this);
    if (this.hp <= 0) {
      this.alive = false;
      sounds.playExplosion(true, this);
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || this.x < camX - this.w || this.x > camX + 820) return;
    const x = this.x - camX + 20;
    const y = this.y + 20;
    paint(ctx, models.turret, x, y, 40, 40, { roll: this.isCeiling ? Math.PI : 0 });
    paint(ctx, models.barrel, x, y, 40, 40, { yaw: 0, pitch: .16, roll: this.angle });
  }
}

// Falling Trap: | "由上往下掉落的陷阱，掉落後不會重生"
export class FallingTrap {
  constructor(r, c) {
    this.r = r;
    this.c = c;
    this.x = c * TILE_SIZE + 20;
    this.y = r * TILE_SIZE;
    this.w = 20;
    this.h = 50;
    this.state = 'HANGING'; // HANGING, SHAKING, FALLING, DESTROYED
    this.alive = true;
    this.vy = 0;
    this.shakeTimer = 0.35;
    this.shiverX = 0;
  }

  update(dt, camX, player, terrainGrid, particles) {
    if (this.state === 'DESTROYED') return;

    if (this.state === 'HANGING') {
      // Trigger when player approaches horizontally within 150px
      const dist = this.x - player.x;
      if (dist >= -20 && dist <= 160 && player.y > this.y) {
        this.state = 'SHAKING';
        sounds.playTrapRumble();
      }
      return;
    }

    if (this.state === 'SHAKING') {
      this.shakeTimer -= dt;
      this.shiverX = (Math.random() - 0.5) * 8;
      // Dust sparks
      if (Math.random() < 0.3) {
        particles.push(new Particle(this.x + 10, this.y, (Math.random() - 0.5) * 20, 20, '#dcdde1', 2, 0.2));
      }
      if (this.shakeTimer <= 0) {
        this.state = 'FALLING';
        this.shiverX = 0;
        this.vy = 80;
      }
      return;
    }

    if (this.state === 'FALLING') {
      this.vy += 650 * dt; // Gravity acceleration
      this.y += this.vy * dt;

      // Check collision with player
      const trapBox = { x: this.x, y: this.y, w: this.w, h: this.h };
      if (checkAABB(trapBox, player.getHitbox())) {
        player.takeDamage(1, particles);
        this.destroy(particles);
        return;
      }

      // Check ground collision (e blocks or bottom of world)
      const bottomRow = Math.floor((this.y + this.h) / TILE_SIZE);
      const col = Math.floor((this.x + this.w / 2) / TILE_SIZE);
      if (bottomRow >= 7 || (terrainGrid[bottomRow] && terrainGrid[bottomRow][col])) {
        this.destroy(particles);
      }
    }
  }

  destroy(particles) {
    this.state = 'DESTROYED';
    this.alive = false; // "掉落後不會重生"
    sounds.playTrapCrash();
    for (let i = 0; i < 25; i++) {
      particles.push(new Particle(
        this.x + this.w / 2,
        this.y + this.h,
        (Math.random() - 0.5) * 240,
        -Math.random() * 150 - 40,
        Math.random() < 0.5 ? '#f5cd79' : '#ea2027',
        4.5,
        0.5
      ));
    }
  }

  draw(ctx, camX) {
    if (this.state === 'DESTROYED' || this.x < camX - this.w || this.x > camX + 820) return;
    paint(ctx, models.trap, this.x - camX + this.shiverX + this.w / 2, this.y + this.h / 2,
      this.w, this.h, { yaw: -.27, pitch: .13 });
  }
}

// Floating Text for Score & Alerts
export class FloatingText {
  constructor(x, y, text, color = '#fbc531', size = 14) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.size = size;
    this.life = 0.9;
    this.maxLife = 0.9;
    this.vy = -35;
  }

  update(dt) {
    this.y += this.vy * dt;
    this.life -= dt;
    return this.life > 0;
  }

  draw(ctx, camX) {
    const alpha = Math.max(0, this.life / this.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.font = `bold ${this.size}px monospace`;
    ctx.textAlign = 'center';
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 6;
    ctx.fillText(this.text, this.x - camX, this.y);
    ctx.restore();
  }
}

// Stage 1 Boss: 巨型珍珠奶茶魔王 - 寶島波霸號 (GIANT BOBA BOSS)
export class Boss {
  constructor(r, c) {
    this.targetX = c * TILE_SIZE - 40;
    this.x = this.targetX + 350; // Starts off-screen right
    this.y = r * TILE_SIZE - 40;
    this.w = 170;
    this.h = 220;
    this.maxHp = 150;
    this.hp = 150;
    this.alive = true;
    this.active = false;
    this.entering = false;
    this.baseY = this.y;
    this.timer = 0;
    this.attackTimer = 2.0;
    this.attackPhase = 1;
    this.enraged = false;
    this.dying = false;
    this.dyingTimer = 3.2;
    this.scoreValue = 6000;
    this.bossName = '巨型珍珠奶茶魔王 - 寶島波霸號';
    this.strawFlash = 0;
    this.chargeDuration = .58;
    this.charging = false;
    this.firePhase = 0;

    this.pendingPearls = [];
  }

  activate(camX) {
    this.active = true;
    this.entering = true;
    this.x = camX + 850;
    sounds.playWarning();
  }

  update(dt, camX, player, bullets, particles, onDefeated) {
    if (!this.alive || !this.active) return;

    if (this.strawFlash > 0) {
      this.strawFlash -= dt;
    }

    if (this.dying) {
      this.dyingTimer -= dt;
      // Chain explosions, leaking milk tea and bursting boba!
      if (Math.random() < 0.7) {
        sounds.playExplosion(Math.random() < 0.35, this);
        // Fire & smoke
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 220,
          (Math.random() - 0.5) * 220,
          Math.random() < 0.5 ? '#ff4757' : '#ffa502',
          6,
          0.6
        ));
        // Leaking tea drops
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 160,
          Math.random() * 180,
          '#d29054',
          5,
          0.5
        ));
        // Exploding pearls
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 200,
          (Math.random() - 0.5) * 200,
          '#1e1010',
          7,
          0.7
        ));
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        sounds.playVictory();
        if (onDefeated) onDefeated();
      }
      return;
    }

    // Entrance glide animation
    if (this.entering) {
      this.x -= 130 * dt;
      if (this.x <= camX + 580) {
        this.x = camX + 580;
        this.entering = false;
      }
      return;
    }

    this.timer += dt;

    // Hover movement
    const hoverSpeed = this.enraged ? 2.8 : 1.8;
    const hoverAmp = 50;
    this.y = this.baseY + Math.sin(this.timer * hoverSpeed) * hoverAmp;

    // Enrage state check (< 50% HP: 全糖去冰暴怒模式！)
    if (this.hp <= this.maxHp * 0.5 && !this.enraged) {
      this.enraged = true;
      sounds.playWarning();
      // Burst shockwave of boba and steam
      for (let i = 0; i < 35; i++) {
        particles.push(new Particle(
          this.x + this.w / 2,
          this.y + this.h / 2,
          (Math.random() - 0.5) * 320,
          (Math.random() - 0.5) * 320,
          Math.random() < 0.5 ? '#ff4757' : '#d29054',
          5.5,
          0.6
        ));
      }
    }

    this.pendingPearls = this.pendingPearls.filter(shot => {
      shot.delay -= dt;
      if (shot.delay > 0) return true;
      this.firePearl(shot, bullets);
      return false;
    });

    // Execute Attacks
    this.attackTimer -= dt;
    if (this.attackTimer <= this.chargeDuration && !this.charging) {
      this.charging = true;
      sounds.playBobaCharge(this.chargeDuration, this.attackPhase % 3 + 1);
    }
    if (this.attackTimer <= 0) {
      this.charging = false;
      this.executeAttack(player, bullets, particles);
      this.attackTimer = this.enraged ? 1.4 : 2.2;
    }
  }

  firePearl({ x, y, angle, speed }, bullets) {
    sounds.playEnemyLaser(this);
    const spread = angle + (Math.random() - 0.5) * 0.25;
    bullets.push(new Bullet(x, y, Math.cos(spread) * speed, Math.sin(spread) * speed, true, 1, 'boba'));
  }

  executeAttack(player, bullets, particles) {
    this.strawFlash = 0.25;

    // Straw Tip position (where bullets emerge)
    const tipX = this.x + 10;
    const tipY = this.y - 10;

    this.attackPhase = (this.attackPhase % 3) + 1;

    this.firePhase = this.attackPhase;
    const { x, y, color } = this.attackMuzzle(this.firePhase);
    particles.push(new Shockwave(x, y, 0, 0, color, 49, .32));
    sounds.sweep('triangle', 330 + 120 * this.firePhase, 95, .30, .21);

    if (this.attackPhase === 1) {
      // 1. 珍珠連射 (Boba Rapid Fire): 4 large boba pearls aimed at player
      const angle = Math.atan2(player.y - tipY, player.x - tipX);
      for (let i = 0; i < (this.enraged ? 5 : 3); i++) {
        const shot = { x: tipX, y: tipY, angle, speed: 190 + i * 20, delay: i * .11 };
        if (i === 0) this.firePearl(shot, bullets);
        else this.pendingPearls.push(shot);
      }
    } else if (this.attackPhase === 2) {
      // 2. 茶波擴散 (Milk Tea Spray): 5-way to 7-way spread of golden tea orbs
      const count = this.enraged ? 7 : 5;
      const spread = 0.8;
      const baseAngle = Math.PI; // Shooting left
      for (let i = 0; i < count; i++) {
        const offset = ((i / (count - 1)) - 0.5) * spread;
        const a = baseAngle + offset;
        const speed = 170;
        bullets.push(new Bullet(this.x + 20, this.y + 100, Math.cos(a) * speed, Math.sin(a) * speed, true, 1, 'tea_drop'));
      }
    } else {
      // 3. 甜度冰塊大爆發 (Sweetness & Ice Storm)
      // Ice cubes launched at player
      const angle = Math.atan2(player.y - (this.y + 60), player.x - (this.x + 30));
      bullets.push(new Bullet(this.x + 20, this.y + 60, Math.cos(angle - 0.2) * 210, Math.sin(angle - 0.2) * 210, true, 1, 'ice_cube'));
      bullets.push(new Bullet(this.x + 20, this.y + 60, Math.cos(angle + 0.2) * 210, Math.sin(angle + 0.2) * 210, true, 1, 'ice_cube'));

      if (this.enraged) {
        // Radial 8-way Boba Burst
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
          bullets.push(new Bullet(this.x + this.w / 2, this.y + 120, Math.cos(a) * 150, Math.sin(a) * 150, true, 1, 'boba'));
        }
      }
    }
  }

  takeDamage(amount, particles) {
    if (!this.active || this.entering || this.dying) return false;
    this.hp -= amount;
    sounds.playHit(this);

    // Boba splash particles on hit
    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + 40,
        this.y + 80 + (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 100,
        (Math.random() - 0.5) * 100,
        Math.random() < 0.5 ? '#d29054' : '#1e1010',
        3.5,
        0.25
      ));
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.dyingTimer = 3.0;
      sounds.playExplosion(true, this);
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || !this.active) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    paint(ctx, models.boba, x, y, this.w, this.h, { yaw: -.2 + Math.sin(this.timer * 1.1) * .12 });
    if (this.dying || (!this.charging && this.strawFlash <= 0)) return;
    const phase = this.charging ? this.attackPhase % 3 + 1 : this.firePhase;
    const muzzle = this.attackMuzzle(phase);
    const progress = this.charging ? 1 - this.attackTimer / this.chargeDuration : 1;
    const radius = 4 + progress * 12;
    ctx.save();
    ctx.translate(muzzle.x - camX, muzzle.y);
    ctx.fillStyle = muzzle.color;
    ctx.globalAlpha = this.charging ? .55 + progress * .4 : Math.min(1, this.strawFlash * 6);
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3 + this.timer * 6;
      const orbit = this.charging ? 42 - 23 * progress : 22;
      ctx.fillRect(Math.cos(angle) * orbit - 2, Math.sin(angle) * orbit - 2, 4, 4);
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8d5';
    ctx.beginPath();
    ctx.arc(0, 0, radius * .48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  attackMuzzle(phase) {
    const [dx, dy, color] = [
      [10, -10, '#ffd08a'], [20, 100, '#ffa34f'], [20, 60, '#8af3ff'],
    ][phase - 1];
    return { x: this.x + dx, y: this.y + dy, color };
  }
}

export const BobaBoss = Boss;

// Stage 2 Boss: 超大淡水鐵蛋魔王 - 阿婆黑金號 (GIANT TAMSUI IRON EGG BOSS)
export class IronEggBoss {
  constructor(r, c) {
    this.targetX = c * TILE_SIZE - 40;
    this.x = this.targetX + 350;
    this.y = r * TILE_SIZE - 30;
    this.w = 160;
    this.h = 200;
    this.maxHp = 180;
    this.hp = 180;
    this.alive = true;
    this.active = false;
    this.entering = false;
    this.baseY = this.y;
    this.timer = 0;
    this.attackTimer = 1.8;
    this.attackPhase = 1;
    this.enraged = false;
    this.dying = false;
    this.dyingTimer = 3.5;
    this.scoreValue = 8000;
    this.bossName = '超大淡水鐵蛋魔王 - 阿婆黑金號';

    // 4 Orbiting Quail Iron Eggs (鵪鶉小鐵蛋浮游砲)
    this.orbitRadius = 110;
    this.quailEggs = [
      { angle: 0 },
      { angle: Math.PI / 2 },
      { angle: Math.PI },
      { angle: (Math.PI * 3) / 2 }
    ];

    // Shell marbling/crackle patterns
    this.cracks = [];
    for (let i = 0; i < 14; i++) {
      this.cracks.push({
        x1: 30 + Math.random() * 100,
        y1: 40 + Math.random() * 120,
        x2: 30 + Math.random() * 100,
        y2: 40 + Math.random() * 120
      });
    }
  }

  activate(camX) {
    this.active = true;
    this.entering = true;
    this.x = camX + 850;
    sounds.playWarning();
  }

  update(dt, camX, player, bullets, particles, onDefeated) {
    if (!this.alive || !this.active) return;

    if (this.dying) {
      this.dyingTimer -= dt;
      // Heavy explosions, dark marinade splashes and cracked shell sparks!
      if (Math.random() < 0.75) {
        sounds.playExplosion(Math.random() < 0.4, this);
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 240,
          (Math.random() - 0.5) * 240,
          Math.random() < 0.5 ? '#f39c12' : '#e74c3c',
          6,
          0.6
        ));
        // Golden marinade mist
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 180,
          (Math.random() - 0.5) * 180,
          '#b7791f',
          5,
          0.5
        ));
        // Obsidian egg shell fragments
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 200,
          (Math.random() - 0.5) * 200,
          '#1e100c',
          6,
          0.7
        ));
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        sounds.playVictory();
        if (onDefeated) onDefeated();
      }
      return;
    }

    // Entrance slide animation
    if (this.entering) {
      this.x -= 130 * dt;
      if (this.x <= camX + 590) {
        this.x = camX + 590;
        this.entering = false;
      }
      return;
    }

    this.timer += dt;

    // Movement: Bobbing + Occasional heavy slam bounce
    const hoverSpeed = this.enraged ? 3.0 : 2.0;
    const hoverAmp = 55;
    this.y = this.baseY + Math.sin(this.timer * hoverSpeed) * hoverAmp;

    // Orbiting Quail Eggs Rotation
    const orbitSpeed = this.enraged ? 3.2 : 2.0;
    for (const egg of this.quailEggs) {
      egg.angle += orbitSpeed * dt;
    }

    // Check enrage state (< 50% HP)
    if (this.hp <= this.maxHp * 0.5 && !this.enraged) {
      this.enraged = true;
      sounds.playWarning();
      // Shockwave
      for (let i = 0; i < 40; i++) {
        particles.push(new Particle(
          this.x + this.w / 2,
          this.y + this.h / 2,
          (Math.random() - 0.5) * 360,
          (Math.random() - 0.5) * 360,
          Math.random() < 0.5 ? '#f39c12' : '#2d1810',
          5.5,
          0.6
        ));
      }
    }

    // Execute Attacks
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.executeAttack(player, bullets, particles);
      this.attackTimer = this.enraged ? 1.3 : 2.1;
    }
  }

  executeAttack(player, bullets, particles) {
    sounds.playEnemyLaser(this);
    const coreX = this.x + 30;
    const coreY = this.y + this.h / 2;

    this.attackPhase = (this.attackPhase % 3) + 1;

    if (this.attackPhase === 1) {
      // 1. 黑金滷汁放射 (Marinade Salvo): 5-7 high-speed amber-gold energy balls
      const count = this.enraged ? 7 : 5;
      const spread = 0.75;
      const baseAngle = Math.PI;
      for (let i = 0; i < count; i++) {
        const offset = ((i / (count - 1)) - 0.5) * spread;
        const a = baseAngle + offset;
        const speed = 190;
        bullets.push(new Bullet(coreX, coreY, Math.cos(a) * speed, Math.sin(a) * speed, true, 1, 'marinade'));
      }
    } else if (this.attackPhase === 2) {
      // 2. 鵪鶉鐵蛋齊射 (Quail Drone Crossfire)
      for (const egg of this.quailEggs) {
        const eggX = this.x + this.w / 2 + Math.cos(egg.angle) * this.orbitRadius;
        const eggY = this.y + this.h / 2 + Math.sin(egg.angle) * this.orbitRadius;
        const a = Math.atan2(player.y - eggY, player.x - eggX);
        bullets.push(new Bullet(eggX, eggY, Math.cos(a) * 180, Math.sin(a) * 180, true, 1, 'boba'));
      }
    } else {
      // 3. 鐵蛋硬化破片大爆發 (Hardened Shell Shard Burst)
      const count = this.enraged ? 10 : 6;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        bullets.push(new Bullet(this.x + this.w / 2, this.y + this.h / 2, Math.cos(a) * 160, Math.sin(a) * 160, true, 1, 'iron_shard'));
      }
      // Direct heavy shot to player
      const aimA = Math.atan2(player.y - coreY, player.x - coreX);
      bullets.push(new Bullet(coreX, coreY, Math.cos(aimA) * 230, Math.sin(aimA) * 230, true, 1.5, 'marinade'));
    }
  }

  takeDamage(amount, particles) {
    if (!this.active || this.entering || this.dying) return false;
    this.hp -= amount;
    sounds.playHit(this);

    // Metallic / Hardened rock sparks
    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + 30 + Math.random() * 50,
        this.y + 40 + Math.random() * 120,
        (Math.random() - 0.5) * 100,
        (Math.random() - 0.5) * 100,
        Math.random() < 0.5 ? '#f6ad55' : '#2d1810',
        3.5,
        0.25
      ));
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.dyingTimer = 3.2;
      sounds.playExplosion(true, this);
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || !this.active) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    paint(ctx, models.egg, x, y, this.w, this.h);
    for (const egg of this.quailEggs) {
      paint(ctx, models.egg, x + Math.cos(egg.angle) * this.orbitRadius,
        y + Math.sin(egg.angle) * this.orbitRadius, 22, 30, { roll: egg.angle });
    }
  }
}

// Boss Factory
export function createBoss(stageIndex, r, c) {
  if (stageIndex === 6) {
    const b1 = new DanDanBurgerBoss(1, c, 'top');
    const b2 = new DanDanVermicelliBoss(5, c, 'bottom');
    b1.twin = b2;
    b2.twin = b1;
    return [b1, b2];
  }
  if (stageIndex === 5) {
    return [new ChristmasTreeBoss(r, c)];
  }
  if (stageIndex === 4) {
    return [new GiantAirlinerBoss(r, c)];
  }
  if (stageIndex === 3) {
    return [new GiantGunBoss(r, c)];
  }
  if (stageIndex === 2) {
    const b1 = new GongwanBoss(0, c, 'top');
    const b2 = new GongwanBoss(3, c, 'bottom');
    b1.twin = b2;
    b2.twin = b1;
    return [b1, b2];
  }
  if (stageIndex === 1) {
    return [new IronEggBoss(r, c)];
  }
  return [new BobaBoss(r, c)];
}

// Stage 3 Boss: 超大新竹貢丸雙子 (TWIN GIANT HSINCHU MEATBALL BOSSES)
export class GongwanBoss {
  constructor(r, c, role = 'top') {
    this.role = role; // 'top' or 'bottom'
    this.targetX = c * TILE_SIZE - 40;
    this.x = this.targetX + 350;
    this.baseY = role === 'top' ? 70 : 310;
    this.y = this.baseY;
    this.w = 130;
    this.h = 130;
    this.radius = 58;
    this.maxHp = 140;
    this.hp = 140;
    this.alive = true;
    this.active = false;
    this.entering = false;
    this.timer = role === 'top' ? 0 : Math.PI;
    this.attackTimer = role === 'top' ? 1.6 : 2.6;
    this.attackPhase = 1;
    this.enraged = false;
    this.dying = false;
    this.dyingTimer = 3.5;
    this.scoreValue = 6000;
    this.bossName = role === 'top' ? '新竹超大貢丸 (彈力壹號)' : '新竹超大貢丸 (爆汁貳號)';
    this.twin = null;

    // Celery and pepper flecks
    this.specks = [];
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * (this.radius - 12);
      this.specks.push({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        type: i % 3 === 0 ? 'celery' : 'pepper',
        size: i % 3 === 0 ? 3.5 : 2,
        rot: Math.random() * Math.PI
      });
    }
  }

  activate(camX) {
    this.active = true;
    this.entering = true;
    this.x = camX + 850 + (this.role === 'bottom' ? 50 : 0);
    sounds.playWarning();
  }

  setEnraged() {
    if (this.enraged || !this.alive || this.dying) return;
    this.enraged = true;
    this.bossName = this.role === 'top' ? '新竹超大貢丸 (彈力壹號·暴走 200%)' : '新竹超大貢丸 (爆汁貳號·暴走 200%)';
    sounds.playWarning();
  }

  update(dt, camX, player, bullets, particles, onDefeated) {
    if (!this.alive || !this.active) return;

    if (this.dying) {
      this.dyingTimer -= dt;
      // High-intensity meatball broth explosion
      if (Math.random() < 0.8) {
        sounds.playExplosion(Math.random() < 0.4, this);
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 260,
          (Math.random() - 0.5) * 260,
          Math.random() < 0.5 ? '#f9ca24' : '#fff5eb',
          6,
          0.6
        ));
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 200,
          (Math.random() - 0.5) * 200,
          '#2ecc71',
          4,
          0.5
        ));
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 220,
          (Math.random() - 0.5) * 220,
          '#2c3e50',
          3,
          0.7
        ));
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        sounds.playVictory();
        if (onDefeated) onDefeated();
      }
      return;
    }

    // Entrance slide animation
    if (this.entering) {
      this.x -= 140 * dt;
      const targetScreenX = this.role === 'top' ? 610 : 640;
      if (this.x <= camX + targetScreenX) {
        this.x = camX + targetScreenX;
        this.entering = false;
      }
      return;
    }

    this.timer += dt;

    // Movement: bouncy harmonic oscillation
    const bounceSpeed = this.enraged ? 3.6 : 2.2;
    const bounceAmp = this.role === 'top' ? 40 : 50;
    this.y = this.baseY + Math.sin(this.timer * bounceSpeed) * bounceAmp;

    // Check enrage state (< 50% HP)
    if (this.hp <= this.maxHp * 0.5 && !this.enraged) {
      this.setEnraged();
      for (let i = 0; i < 35; i++) {
        particles.push(new Particle(
          this.x + this.w / 2,
          this.y + this.h / 2,
          (Math.random() - 0.5) * 350,
          (Math.random() - 0.5) * 350,
          Math.random() < 0.5 ? '#f9ca24' : '#fff5eb',
          5,
          0.6
        ));
      }
    }

    // Attacks
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.executeAttack(player, bullets, particles);
      this.attackTimer = this.enraged ? 1.2 : 2.2;
    }
  }

  executeAttack(player, bullets, particles) {
    sounds.playEnemyLaser(this);
    const coreX = this.x + 20;
    const coreY = this.y + this.h / 2;

    this.attackPhase = (this.attackPhase % 3) + 1;

    if (this.role === 'top') {
      // Top Meatball: 彈力壹號 (High mobility, Celery spread, Pepper barrage)
      if (this.attackPhase === 1) {
        // 1. 芹菜末扇形彈幕 (Celery Arc Shot)
        const count = this.enraged ? 7 : 5;
        const spread = 0.8;
        const baseA = Math.atan2(player.y - coreY, player.x - coreX);
        for (let i = 0; i < count; i++) {
          const offset = ((i / (count - 1)) - 0.5) * spread;
          const a = baseA + offset;
          const speed = 190;
          bullets.push(new Bullet(coreX, coreY, Math.cos(a) * speed, Math.sin(a) * speed, true, 1, 'celery'));
        }
      } else if (this.attackPhase === 2) {
        // 2. 白胡椒高速雙發 (Pepper Darts)
        for (let i = 0; i < (this.enraged ? 4 : 2); i++) {
          const offsetAngle = (i - 0.5) * 0.15;
          const a = Math.atan2(player.y - coreY, player.x - coreX) + offsetAngle;
          bullets.push(new Bullet(coreX, coreY, Math.cos(a) * 240, Math.sin(a) * 240, true, 1, 'pepper'));
        }
      } else {
        // 3. 彈力高湯全方位迸發 (Broth Burst)
        const count = this.enraged ? 10 : 8;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + this.timer;
          bullets.push(new Bullet(coreX, coreY, Math.cos(a) * 160, Math.sin(a) * 160, true, 1, 'broth'));
        }
      }
    } else {
      // Bottom Meatball: 爆汁貳號 (Heavy broth waves, Pepper spiral, Scalding snipes)
      if (this.attackPhase === 1) {
        // 1. 爆汁大骨高湯波浪 (Broth Wave)
        const count = this.enraged ? 8 : 6;
        const baseA = Math.PI;
        for (let i = 0; i < count; i++) {
          const a = baseA + ((i / (count - 1)) - 0.5) * 0.9;
          const speed = 175;
          bullets.push(new Bullet(coreX, coreY, Math.cos(a) * speed, Math.sin(a) * speed, true, 1, 'broth'));
        }
      } else if (this.attackPhase === 2) {
        // 2. 黑胡椒漩渦彈 (Pepper Spiral)
        const count = this.enraged ? 12 : 8;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          bullets.push(new Bullet(coreX, coreY, Math.cos(a) * 180, Math.sin(a) * 180, true, 1, 'pepper'));
        }
      } else {
        // 3. 爆汁高壓熱湯直擊 (Hot Broth Stream)
        const a = Math.atan2(player.y - coreY, player.x - coreX);
        bullets.push(new Bullet(coreX, coreY, Math.cos(a) * 250, Math.sin(a) * 250, true, 1.5, 'broth'));
        bullets.push(new Bullet(coreX, coreY, Math.cos(a + 0.2) * 210, Math.sin(a + 0.2) * 210, true, 1, 'celery'));
        bullets.push(new Bullet(coreX, coreY, Math.cos(a - 0.2) * 210, Math.sin(a - 0.2) * 210, true, 1, 'celery'));
      }
    }
  }

  takeDamage(amount, particles) {
    if (!this.active || this.entering || this.dying) return false;
    this.hp -= amount;
    sounds.playHit(this);

    // Broth and pork flecks
    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + 20 + Math.random() * (this.w - 40),
        this.y + 20 + Math.random() * (this.h - 40),
        (Math.random() - 0.5) * 120,
        (Math.random() - 0.5) * 120,
        Math.random() < 0.5 ? '#fff5eb' : '#ebd4b7',
        3.5,
        0.25
      ));
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.dyingTimer = 3.2;
      sounds.playExplosion(true, this);
      if (this.twin && this.twin.alive && !this.twin.dying) {
        this.twin.setEnraged();
      }
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || !this.active) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    paint(ctx, models.gongwan, x, y, this.w, this.h, { yaw: this.timer * .65 });
  }
}

// Stage 4 Boss: 超級大手槍魔王 - 台中慶記號 (GIANT HANDGUN BOSS)
export class GiantGunBoss {
  constructor(r, c) {
    this.targetX = c * TILE_SIZE - 40;
    this.x = this.targetX + 350;
    this.y = r * TILE_SIZE - 20;
    this.w = 190;
    this.h = 130;
    this.maxHp = 220;
    this.hp = 220;
    this.alive = true;
    this.active = false;
    this.entering = false;
    this.baseY = this.y;
    this.timer = 0;
    this.attackTimer = 1.6;
    this.attackPhase = 1;
    this.enraged = false;
    this.dying = false;
    this.dyingTimer = 3.6;
    this.scoreValue = 10000;
    this.bossName = '超級大手槍魔王 - 台中慶記號';

    this.recoilX = 0; // slide blowback displacement (px)
    this.laserAimTimer = 0; // targeting laser countdown
    this.isAiming = false;
    this.muzzleFlash = 0; // muzzle flash visual countdown
    this.cylinderAngle = 0; // revolver cylinder rotation
    this.hammerCocked = false;
  }

  activate(camX) {
    this.active = true;
    this.entering = true;
    this.x = camX + 850;
    sounds.playWarning();
  }

  update(dt, camX, player, bullets, particles, onDefeated) {
    if (!this.alive || !this.active) return;

    if (this.dying) {
      this.dyingTimer -= dt;
      if (Math.random() < 0.8) {
        sounds.playExplosion(Math.random() < 0.4, this);
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 280,
          (Math.random() - 0.5) * 280,
          Math.random() < 0.5 ? '#f39c12' : '#e74c3c',
          6,
          0.6
        ));
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 200,
          (Math.random() - 0.5) * 200,
          '#f1c40f',
          4,
          0.5
        ));
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 240,
          (Math.random() - 0.5) * 240,
          '#2c3e50',
          5,
          0.7
        ));
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        sounds.playVictory();
        if (onDefeated) onDefeated();
      }
      return;
    }

    // Entrance slide animation
    if (this.entering) {
      this.x -= 140 * dt;
      if (this.x <= camX + 590) {
        this.x = camX + 590;
        this.entering = false;
      }
      return;
    }

    this.timer += dt;

    // Recoil recovery
    if (this.recoilX > 0) {
      this.recoilX = Math.max(0, this.recoilX - dt * 90);
    }
    if (this.muzzleFlash > 0) {
      this.muzzleFlash -= dt;
    }

    // Smooth vertical tracking of player with sine oscillation
    const targetY = Math.max(40, Math.min(320, player.y - 45));
    const trackSpeed = this.enraged ? 3.0 : 2.0;
    this.y += (targetY - this.y) * trackSpeed * dt;
    this.y += Math.sin(this.timer * (this.enraged ? 4.5 : 2.5)) * 1.5;

    // Check enrage state (< 50% HP)
    if (this.hp <= this.maxHp * 0.5 && !this.enraged) {
      this.enraged = true;
      this.bossName = '超級大手槍魔王 - 台中慶記號 [狂暴狂掃 200%]';
      sounds.playWarning();
      for (let i = 0; i < 40; i++) {
        particles.push(new Particle(
          this.x + 20,
          this.y + 40,
          (Math.random() - 0.5) * 360,
          (Math.random() - 0.5) * 360,
          Math.random() < 0.5 ? '#f39c12' : '#ff4757',
          5,
          0.6
        ));
      }
    }

    // Attacks
    this.attackTimer -= dt;
    if (this.attackTimer <= 0.4 && !this.hammerCocked) {
      this.hammerCocked = true;
    }
    if (this.attackTimer <= 0) {
      this.executeAttack(player, bullets, particles);
      this.hammerCocked = false;
      this.attackTimer = this.enraged ? 1.1 : 1.9;
    }
  }

  executeAttack(player, bullets, particles) {
    sounds.playEnemyLaser(this);
    const muzzleX = this.x - 10;
    const muzzleY = this.y + 36;

    this.recoilX = 22;
    this.muzzleFlash = 0.15;
    this.cylinderAngle += Math.PI / 3;

    // Smoke particles from barrel
    for (let i = 0; i < 8; i++) {
      particles.push(new Particle(
        muzzleX,
        muzzleY,
        -Math.random() * 80 - 40,
        (Math.random() - 0.5) * 40,
        'rgba(200, 200, 200, 0.7)',
        4,
        0.4
      ));
    }

    this.attackPhase = (this.attackPhase % 3) + 1;

    if (this.attackPhase === 1) {
      // 1. 慶記連環快槍 (Rapid Brass Stream)
      const count = this.enraged ? 7 : 5;
      const baseA = Math.atan2(player.y - muzzleY, player.x - muzzleX);
      for (let i = 0; i < count; i++) {
        const offset = ((i / (count - 1)) - 0.5) * 0.65;
        const a = baseA + offset;
        const speed = 230;
        bullets.push(new Bullet(muzzleX, muzzleY, Math.cos(a) * speed, Math.sin(a) * speed, true, 1, 'qingji'));
      }
    } else if (this.attackPhase === 2) {
      // 2. 左輪輪轉六連發 (Cylinder Radial Burst)
      const count = this.enraged ? 10 : 8;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + this.cylinderAngle;
        bullets.push(new Bullet(muzzleX, muzzleY, Math.cos(a) * 180, Math.sin(a) * 180, true, 1, 'qingji'));
      }
    } else {
      // 3. 紅外線雷射穿甲巨彈 (Laser Sniper Snipe)
      const aimA = Math.atan2(player.y - muzzleY, player.x - muzzleX);
      bullets.push(new Bullet(muzzleX, muzzleY, Math.cos(aimA) * 360, Math.sin(aimA) * 360, true, 2, 'sniper_bullet'));
      bullets.push(new Bullet(muzzleX, muzzleY, Math.cos(aimA + 0.22) * 220, Math.sin(aimA + 0.22) * 220, true, 1, 'qingji'));
      bullets.push(new Bullet(muzzleX, muzzleY, Math.cos(aimA - 0.22) * 220, Math.sin(aimA - 0.22) * 220, true, 1, 'qingji'));
    }
  }

  takeDamage(amount, particles) {
    if (!this.active || this.entering || this.dying) return false;
    this.hp -= amount;
    sounds.playHit(this);

    // Metallic sparks
    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + 20 + Math.random() * (this.w - 40),
        this.y + 20 + Math.random() * (this.h - 40),
        (Math.random() - 0.5) * 130,
        (Math.random() - 0.5) * 130,
        Math.random() < 0.5 ? '#f39c12' : '#bdc3c7',
        3.5,
        0.25
      ));
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.dyingTimer = 3.6;
      sounds.playExplosion(true, this);
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || !this.active) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    ctx.save();
    ctx.translate(this.x - camX, this.y);
    const muzzleX = 0;
    const muzzleY = 36;

    // 1. Red Laser Sight targeting beam pointing towards the left
    ctx.save();
    const flashAlpha = 0.35 + Math.sin(this.timer * 12) * 0.25;
    ctx.strokeStyle = this.enraged ? `rgba(255, 71, 87, ${flashAlpha + 0.3})` : `rgba(255, 71, 87, ${flashAlpha})`;
    ctx.lineWidth = this.enraged ? 2.5 : 1.5;
    ctx.shadowColor = '#ff4757';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(muzzleX, muzzleY + 8);
    ctx.lineTo(muzzleX - 580, muzzleY + 8);
    ctx.stroke();
    ctx.restore();

    // 2. Muzzle Flash Animation
    if (this.muzzleFlash > 0) {
      ctx.save();
      ctx.translate(muzzleX - 8, muzzleY);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#f39c12';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f1c40f';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + this.timer * 8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 32, Math.sin(a) * 32);
        ctx.lineTo(Math.cos(a + 0.3) * 10, Math.sin(a + 0.3) * 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
    paint(ctx, models.gunBase, x, y, this.w, this.h);
    paint(ctx, models.gunSlide, x + this.recoilX, y, this.w, this.h);
  }
}

// Stage 5 Boss: 超大巨無霸客機 - 桃園之翼號 (GIANT JUMBO JET AIRLINER BOSS)
export class GiantAirlinerBoss {
  constructor(r, c) {
    this.targetX = c * TILE_SIZE - 40;
    this.x = this.targetX + 350;
    this.y = r * TILE_SIZE - 25;
    this.w = 230;
    this.h = 145;
    this.maxHp = 250;
    this.hp = 250;
    this.alive = true;
    this.active = false;
    this.entering = false;
    this.baseY = this.y;
    this.timer = 0;
    this.attackTimer = 1.6;
    this.attackPhase = 1;
    this.enraged = false;
    this.dying = false;
    this.dyingTimer = 3.8;
    this.scoreValue = 12000;
    this.bossName = '超大巨無霸客機 - 桃園之翼號';

    this.engines = [
      { x: 30, y: 35 },
      { x: 60, y: 55 },
      { x: 60, y: 90 },
      { x: 30, y: 110 }
    ];
  }

  activate(camX) {
    this.active = true;
    this.entering = true;
    this.x = camX + 850;
    sounds.playWarning();
  }

  update(dt, camX, player, bullets, particles, onDefeated) {
    if (!this.alive || !this.active) return;

    if (this.dying) {
      this.dyingTimer -= dt;
      if (Math.random() < 0.85) {
        sounds.playExplosion(Math.random() < 0.4, this);
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 300,
          (Math.random() - 0.5) * 300,
          Math.random() < 0.5 ? '#00f2fe' : '#ff4757',
          6,
          0.65
        ));
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 220,
          (Math.random() - 0.5) * 220,
          '#ffffff',
          4,
          0.5
        ));
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        sounds.playVictory();
        if (onDefeated) onDefeated();
      }
      return;
    }

    // Entrance slide animation
    if (this.entering) {
      this.x -= 140 * dt;
      if (this.x <= camX + 570) {
        this.x = camX + 570;
        this.entering = false;
      }
      return;
    }

    this.timer += dt;

    // Aerodynamic flight heave oscillation
    const heaveSpeed = this.enraged ? 2.6 : 1.8;
    this.y = this.baseY + Math.sin(this.timer * heaveSpeed) * 45;

    // Turbofan jet engine trails
    if (Math.random() < 0.6) {
      for (const eng of this.engines) {
        particles.push(new Particle(
          this.x + eng.x,
          this.y + eng.y,
          -Math.random() * 80 - 60,
          (Math.random() - 0.5) * 15,
          this.enraged ? '#ff4757' : '#00d2d3',
          3.5,
          0.3
        ));
      }
    }

    // Check enrage state (< 50% HP)
    if (this.hp <= this.maxHp * 0.5 && !this.enraged) {
      this.enraged = true;
      this.bossName = '超大巨無霸客機 - 桃園之翼號 [滿載超音速 200%]';
      sounds.playWarning();
      for (let i = 0; i < 45; i++) {
        particles.push(new Particle(
          this.x + 30,
          this.y + 70,
          (Math.random() - 0.5) * 380,
          (Math.random() - 0.5) * 380,
          Math.random() < 0.5 ? '#00f2fe' : '#eb4d4b',
          5.5,
          0.7
        ));
      }
    }

    // Attacks
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.executeAttack(player, bullets, particles);
      this.attackTimer = this.enraged ? 1.1 : 1.8;
    }
  }

  executeAttack(player, bullets, particles) {
    sounds.playEnemyLaser(this);
    this.attackPhase = (this.attackPhase % 3) + 1;

    if (this.attackPhase === 1) {
      // 1. 四聯渦輪渦流噴射 (Quad Turbofan Vortex Jet)
      for (const eng of this.engines) {
        const muzzleX = this.x + eng.x;
        const muzzleY = this.y + eng.y;
        const a = Math.atan2(player.y - muzzleY, player.x - muzzleX);
        bullets.push(new Bullet(muzzleX, muzzleY, Math.cos(a) * 230, Math.sin(a) * 230, true, 1, 'turbo_ring'));
      }
    } else if (this.attackPhase === 2) {
      // 2. 跑道導航導引光球矩陣 (Runway Beacon Matrix)
      const count = this.enraged ? 8 : 6;
      for (let i = 0; i < count; i++) {
        const offset = ((i / (count - 1)) - 0.5) * 0.9;
        const a = Math.PI + offset;
        const speed = 190;
        bullets.push(new Bullet(this.x + 20, this.y + 70, Math.cos(a) * speed, Math.sin(a) * speed, true, 1, 'beacon'));
      }
    } else {
      // 3. 超音速穿透巡航 (Supersonic Flak Stream)
      const noseX = this.x - 10;
      const noseY = this.y + 70;
      const aimA = Math.atan2(player.y - noseY, player.x - noseX);
      bullets.push(new Bullet(noseX, noseY, Math.cos(aimA) * 350, Math.sin(aimA) * 350, true, 2, 'turbo_ring'));
      bullets.push(new Bullet(noseX, noseY, Math.cos(aimA + 0.25) * 220, Math.sin(aimA + 0.25) * 220, true, 1, 'beacon'));
      bullets.push(new Bullet(noseX, noseY, Math.cos(aimA - 0.25) * 220, Math.sin(aimA - 0.25) * 220, true, 1, 'beacon'));
    }
  }

  takeDamage(amount, particles) {
    if (!this.active || this.entering || this.dying) return false;
    this.hp -= amount;
    sounds.playHit(this);

    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + 20 + Math.random() * (this.w - 40),
        this.y + 20 + Math.random() * (this.h - 40),
        (Math.random() - 0.5) * 120,
        (Math.random() - 0.5) * 120,
        Math.random() < 0.5 ? '#00f2fe' : '#ffffff',
        3.5,
        0.25
      ));
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.dyingTimer = 3.8;
      sounds.playExplosion(true, this);
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || !this.active) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    paint(ctx, models.airliner, x, y, this.w, this.h, { pitch: .37, roll: Math.sin(this.timer * 1.8) * .04 });
  }
}

// Stage 6 Boss: 超大光雕耶誕樹魔王 - 新北竹筍號 (GIANT CHRISTMAS TREE BOSS)
export class ChristmasTreeBoss {
  constructor(r, c) {
    this.targetX = c * TILE_SIZE - 40;
    this.x = this.targetX + 350;
    this.y = 15;
    this.w = 210;
    this.h = 445;
    this.maxHp = 300;
    this.hp = 300;
    this.alive = true;
    this.active = false;
    this.entering = false;
    this.baseY = this.y;
    this.timer = 0;
    this.attackTimer = 1.6;
    this.attackPhase = 1;
    this.enraged = false;
    this.dying = false;
    this.dyingTimer = 4.0;
    this.scoreValue = 15000;
    this.bossName = '超大光雕耶誕樹魔王 - 新北竹筍號';

    this.projectors = [
      { yOffset: 45, angle: 0 },
      { yOffset: 140, angle: Math.PI * 0.5 },
      { yOffset: 250, angle: Math.PI },
      { yOffset: 370, angle: Math.PI * 1.5 }
    ];

    this.fairyLights = [];
    for (let i = 0; i < 36; i++) {
      const tierRatio = (i / 36);
      const halfW = 20 + tierRatio * 75;
      this.fairyLights.push({
        rx: (Math.random() - 0.5) * halfW * 1.8,
        ry: 40 + tierRatio * 360 + (Math.random() - 0.5) * 15,
        colorIdx: i % 5,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  activate(camX) {
    this.active = true;
    this.entering = true;
    this.x = camX + 850;
    sounds.playWarning();
  }

  update(dt, camX, player, bullets, particles, onDefeated) {
    if (!this.alive || !this.active) return;

    if (this.dying) {
      this.dyingTimer -= dt;
      if (Math.random() < 0.9) {
        sounds.playExplosion(Math.random() < 0.4, this);
        const colors = ['#fbc531', '#ff4757', '#2ecc71', '#00f2fe', '#e056fd'];
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 320,
          (Math.random() - 0.5) * 320,
          colors[Math.floor(Math.random() * colors.length)],
          6,
          0.7
        ));
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        sounds.playVictory();
        if (onDefeated) onDefeated();
      }
      return;
    }

    if (this.entering) {
      this.x -= 140 * dt;
      if (this.x <= camX + 580) {
        this.x = camX + 580;
        this.entering = false;
      }
      return;
    }

    this.timer += dt;

    const rotSpeed = this.enraged ? 3.5 : 2.0;
    for (const p of this.projectors) {
      p.angle += rotSpeed * dt;
    }

    if (this.hp <= this.maxHp * 0.5 && !this.enraged) {
      this.enraged = true;
      this.bossName = '超大光雕耶誕樹魔王 - 新北竹筍號 [跨年光雕秀 200%]';
      sounds.playWarning();
      for (let i = 0; i < 50; i++) {
        particles.push(new Particle(
          this.x + this.w / 2,
          this.y + 40,
          (Math.random() - 0.5) * 400,
          (Math.random() - 0.5) * 400,
          Math.random() < 0.5 ? '#fbc531' : '#00f2fe',
          6,
          0.8
        ));
      }
    }

    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.executeAttack(player, bullets, particles);
      this.attackTimer = this.enraged ? 1.0 : 1.7;
    }
  }

  executeAttack(player, bullets, particles) {
    sounds.playEnemyLaser(this);
    this.attackPhase = (this.attackPhase % 3) + 1;
    const starX = this.x + 30;
    const starY = this.y + 35;

    if (this.attackPhase === 1) {
      // 1. 星芒雷射光雕
      const count = this.enraged ? 9 : 7;
      const baseA = Math.atan2(player.y - starY, player.x - starX);
      for (let i = 0; i < count; i++) {
        const offset = ((i / (count - 1)) - 0.5) * 0.85;
        const a = baseA + offset;
        const speed = 210;
        bullets.push(new Bullet(starX, starY, Math.cos(a) * speed, Math.sin(a) * speed, true, 1, 'star_spark'));
      }
    } else if (this.attackPhase === 2) {
      // 2. 全彩節慶光珠陣
      for (const p of this.projectors) {
        const pX = this.x + 40;
        const pY = this.y + p.yOffset;
        const a = Math.atan2(player.y - pY, player.x - pX);
        bullets.push(new Bullet(pX, pY, Math.cos(a) * 190, Math.sin(a) * 190, true, 1, 'bauble'));
        bullets.push(new Bullet(pX, pY, Math.cos(a + 0.28) * 170, Math.sin(a + 0.28) * 170, true, 1, 'bauble'));
        bullets.push(new Bullet(pX, pY, Math.cos(a - 0.28) * 170, Math.sin(a - 0.28) * 170, true, 1, 'bauble'));
      }
    } else {
      // 3. 極光迴旋螺旋彈
      const count = this.enraged ? 12 : 8;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + this.timer * 2;
        bullets.push(new Bullet(starX, this.y + 200, Math.cos(a) * 180, Math.sin(a) * 180, true, 1, 'star_spark'));
      }
    }
  }

  takeDamage(amount, particles) {
    if (!this.active || this.entering || this.dying) return false;
    this.hp -= amount;
    sounds.playHit(this);

    const colors = ['#fbc531', '#2ecc71', '#00f2fe', '#ffffff'];
    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + 20 + Math.random() * (this.w - 40),
        this.y + 20 + Math.random() * (this.h - 40),
        (Math.random() - 0.5) * 140,
        (Math.random() - 0.5) * 140,
        colors[Math.floor(Math.random() * colors.length)],
        3.5,
        0.25
      ));
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.dyingTimer = 4.0;
      sounds.playExplosion(true, this);
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || !this.active) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    paint(ctx, models.tree, x, y, this.w, this.h, { yaw: this.timer * .85, pitch: .08 });
  }
}

// ==========================================
// Stage 7 Boss: 超大丹丹漢堡魔王 (香脆雞腿堡 / 丹丹漢堡號)
// ==========================================
export class DanDanBurgerBoss {
  constructor(r, c, role = 'top') {
    this.role = role;
    this.targetX = c * TILE_SIZE - 40;
    this.x = this.targetX + 350;
    this.baseY = 65;
    this.y = this.baseY;
    this.w = 145;
    this.h = 130;
    this.maxHp = 160;
    this.hp = 160;
    this.alive = true;
    this.active = false;
    this.entering = false;
    this.timer = 0;
    this.attackTimer = 1.8;
    this.attackPhase = 1;
    this.enraged = false;
    this.dying = false;
    this.dyingTimer = 3.5;
    this.scoreValue = 8000;
    this.bossName = '超大丹丹漢堡 (香脆雞腿堡)';
    this.twin = null;

    // Sesame seeds on top bun
    this.sesameSeeds = [];
    for (let i = 0; i < 22; i++) {
      this.sesameSeeds.push({
        rx: (Math.random() - 0.5) * 85,
        ry: -15 + (Math.random() - 0.5) * 16,
        rot: (Math.random() - 0.5) * 0.8
      });
    }
  }

  activate(camX) {
    this.active = true;
    this.entering = true;
    this.x = camX + 850;
    sounds.playWarning();
  }

  setEnraged() {
    if (this.enraged || !this.alive || this.dying) return;
    this.enraged = true;
    this.bossName = '超大丹丹漢堡 (香脆雞腿堡·暴走 200%)';
    sounds.playWarning();
  }

  update(dt, camX, player, bullets, particles, onDefeated) {
    if (!this.alive || !this.active) return;

    if (this.dying) {
      this.dyingTimer -= dt;
      if (Math.random() < 0.85) {
        sounds.playExplosion(Math.random() < 0.4, this);
        const colors = ['#f39c12', '#e67e22', '#2ecc71', '#fff9e6', '#e74c3c'];
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 260,
          (Math.random() - 0.5) * 260,
          colors[Math.floor(Math.random() * colors.length)],
          6,
          0.6
        ));
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        sounds.playVictory();
        if (onDefeated) onDefeated();
      }
      return;
    }

    if (this.entering) {
      this.x -= 160 * dt;
      if (this.x <= camX + 590) {
        this.x = camX + 590;
        this.entering = false;
      }
      return;
    }

    this.timer += dt * 2.2;
    this.y = this.baseY + Math.sin(this.timer) * 25;
    this.x = (camX + 590) + Math.cos(this.timer * 0.8) * 15;

    // Steam particles
    if (Math.random() < 0.3) {
      particles.push(new Particle(
        this.x + 30 + Math.random() * 85,
        this.y + 10,
        (Math.random() - 0.5) * 25,
        -Math.random() * 45 - 20,
        '#ffffff',
        2.5,
        0.5
      ));
    }

    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.executeAttack(player, bullets, particles);
      this.attackTimer = this.enraged ? 1.0 : 1.9;
    }
  }

  executeAttack(player, bullets, particles) {
    sounds.playEnemyLaser(this);
    this.attackPhase = (this.attackPhase % 3) + 1;
    const mouthX = this.x + 10;
    const mouthY = this.y + 60;

    if (this.attackPhase === 1) {
      // 1. 芝麻連環破空彈 (Fast sesame burst towards player)
      const count = this.enraged ? 9 : 7;
      const baseA = Math.atan2(player.y - mouthY, player.x - mouthX);
      for (let i = 0; i < count; i++) {
        const offset = ((i / (count - 1)) - 0.5) * 0.55;
        const a = baseA + offset;
        const spd = this.enraged ? 250 : 210;
        bullets.push(new Bullet(mouthX, mouthY, Math.cos(a) * spd, Math.sin(a) * spd, true, 1, 'sesame'));
      }
    } else if (this.attackPhase === 2) {
      // 2. 香脆炸雞排散片 (Crispy crunch shrapnel)
      const count = this.enraged ? 8 : 5;
      for (let i = 0; i < count; i++) {
        const a = Math.PI - 0.7 + (i / (count - 1)) * 1.4;
        const spd = 180 + (i % 2) * 40;
        bullets.push(new Bullet(mouthX, mouthY, Math.cos(a) * spd, Math.sin(a) * spd, true, 1, 'crispy_chunk'));
      }
    } else {
      // 3. 特調美乃滋黏液彈 (Mayo stream)
      const count = this.enraged ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const a = Math.PI - 0.35 + (i - (count - 1) / 2) * 0.35;
        bullets.push(new Bullet(mouthX, mouthY, Math.cos(a) * 190, Math.sin(a) * 190, true, 1, 'energy'));
      }
    }
  }

  takeDamage(amount, particles) {
    if (!this.active || this.entering || this.dying) return false;
    this.hp -= amount;
    sounds.playHit(this);

    const colors = ['#f39c12', '#fff9e6', '#2ecc71', '#e74c3c'];
    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + 20 + Math.random() * (this.w - 40),
        this.y + 20 + Math.random() * (this.h - 40),
        (Math.random() - 0.5) * 120,
        (Math.random() - 0.5) * 120,
        colors[Math.floor(Math.random() * colors.length)],
        3.5,
        0.25
      ));
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.dyingTimer = 3.5;
      sounds.playExplosion(true, this);
      if (this.twin && this.twin.alive && !this.twin.dying) {
        this.twin.setEnraged();
      }
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || !this.active) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    paint(ctx, models.burger, x, y, this.w, this.h, { yaw: Math.sin(this.timer * .8) * .32, roll: Math.sin(this.timer) * .08 });
  }
}

// ==========================================
// Stage 7 Boss: 超大丹丹麵線魔王 (赤肉麵線羹 / 丹丹麵線號)
// ==========================================
export class DanDanVermicelliBoss {
  constructor(r, c, role = 'bottom') {
    this.role = role;
    this.targetX = c * TILE_SIZE - 40;
    this.x = this.targetX + 350;
    this.baseY = 285;
    this.y = this.baseY;
    this.w = 145;
    this.h = 130;
    this.maxHp = 160;
    this.hp = 160;
    this.alive = true;
    this.active = false;
    this.entering = false;
    this.timer = Math.PI;
    this.attackTimer = 2.6;
    this.attackPhase = 1;
    this.enraged = false;
    this.dying = false;
    this.dyingTimer = 3.5;
    this.scoreValue = 8000;
    this.bossName = '超大丹丹麵線 (赤肉麵線羹)';
    this.twin = null;

    // Pork chunks in broth
    this.porkChunks = [
      { rx: -28, ry: -14, size: 9 },
      { rx: 12, ry: -18, size: 10 },
      { rx: 26, ry: -8, size: 8 },
      { rx: -10, ry: -6, size: 11 }
    ];
  }

  activate(camX) {
    this.active = true;
    this.entering = true;
    this.x = camX + 850 + 40;
    sounds.playWarning();
  }

  setEnraged() {
    if (this.enraged || !this.alive || this.dying) return;
    this.enraged = true;
    this.bossName = '超大丹丹麵線 (赤肉麵線羹·暴走 200%)';
    sounds.playWarning();
  }

  update(dt, camX, player, bullets, particles, onDefeated) {
    if (!this.alive || !this.active) return;

    if (this.dying) {
      this.dyingTimer -= dt;
      if (Math.random() < 0.85) {
        sounds.playExplosion(Math.random() < 0.4, this);
        const colors = ['#c0392b', '#800000', '#27ae60', '#f39c12', '#ffffff'];
        particles.push(new Particle(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          (Math.random() - 0.5) * 260,
          (Math.random() - 0.5) * 260,
          colors[Math.floor(Math.random() * colors.length)],
          6,
          0.6
        ));
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        sounds.playVictory();
        if (onDefeated) onDefeated();
      }
      return;
    }

    if (this.entering) {
      this.x -= 160 * dt;
      if (this.x <= camX + 590) {
        this.x = camX + 590;
        this.entering = false;
      }
      return;
    }

    this.timer += dt * 2.2;
    this.y = this.baseY + Math.sin(this.timer) * 25;
    this.x = (camX + 590) + Math.sin(this.timer * 0.8) * 15;

    // Hot Soup Steam bubbles
    if (Math.random() < 0.35) {
      particles.push(new Particle(
        this.x + 30 + Math.random() * 85,
        this.y + 15,
        (Math.random() - 0.5) * 25,
        -Math.random() * 50 - 20,
        Math.random() < 0.5 ? '#ffffff' : '#f5cd79',
        3,
        0.5
      ));
    }

    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.executeAttack(player, bullets, particles);
      this.attackTimer = this.enraged ? 1.0 : 2.0;
    }
  }

  executeAttack(player, bullets, particles) {
    sounds.playEnemyLaser(this);
    this.attackPhase = (this.attackPhase % 3) + 1;
    const rimX = this.x + 10;
    const rimY = this.y + 40;

    if (this.attackPhase === 1) {
      // 1. 赤肉羹重型砲 (Heavy pork chunks aimed at player)
      const count = this.enraged ? 6 : 4;
      const baseA = Math.atan2(player.y - rimY, player.x - rimX);
      for (let i = 0; i < count; i++) {
        const offset = ((i / (count - 1)) - 0.5) * 0.6;
        const a = baseA + offset;
        const spd = this.enraged ? 210 : 175;
        bullets.push(new Bullet(rimX, rimY, Math.cos(a) * spd, Math.sin(a) * spd, true, 1, 'pork_chunk'));
      }
    } else if (this.attackPhase === 2) {
      // 2. 烏醋酸辣旋渦流 (Black vinegar spiral vortex)
      const count = this.enraged ? 10 : 7;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + this.timer * 2;
        bullets.push(new Bullet(rimX, rimY, Math.cos(a) * 165, Math.sin(a) * 165, true, 1, 'energy'));
      }
    } else {
      // 3. 翠綠香菜熱羹花 (Cilantro broth spray)
      const count = this.enraged ? 9 : 6;
      for (let i = 0; i < count; i++) {
        const a = Math.PI - 0.8 + (i / (count - 1)) * 1.6;
        bullets.push(new Bullet(rimX, rimY, Math.cos(a) * 180, Math.sin(a) * 180, true, 1, 'cilantro'));
      }
    }
  }

  takeDamage(amount, particles) {
    if (!this.active || this.entering || this.dying) return false;
    this.hp -= amount;
    sounds.playHit(this);

    const colors = ['#c0392b', '#800000', '#27ae60', '#f39c12'];
    for (let i = 0; i < 4; i++) {
      particles.push(new Particle(
        this.x + 20 + Math.random() * (this.w - 40),
        this.y + 20 + Math.random() * (this.h - 40),
        (Math.random() - 0.5) * 120,
        (Math.random() - 0.5) * 120,
        colors[Math.floor(Math.random() * colors.length)],
        3.5,
        0.25
      ));
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.dyingTimer = 3.5;
      sounds.playExplosion(true, this);
      if (this.twin && this.twin.alive && !this.twin.dying) {
        this.twin.setEnraged();
      }
      return true;
    }
    return false;
  }

  draw(ctx, camX) {
    if (!this.alive || !this.active) return;
    const x = this.x - camX + this.w / 2;
    const y = this.y + this.h / 2;
    paint(ctx, models.noodles, x, y, this.w, this.h, { yaw: Math.sin(this.timer * .8) * .32, roll: -Math.sin(this.timer) * .08 });
  }
}
