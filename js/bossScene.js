import { paint } from './mesh.js';
import { boba, egg, ships } from './models.js';

export function cup(ctx, b, x, y, reduced) {
  const entry = b.entering && !reduced ? Math.min(1, (x - 665) / 270) : 0;
  const tip = b.dying && !reduced ? 1 - b.dyingTimer / 3 : 0;
  const time = reduced ? 0 : b.timer;
  const wobble = reduced ? 0 : Math.sin(time * 16) * Math.max(0, (b.sloshUntil ?? 0) - time);
  x -= entry * 340;
  y += entry * 260;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tip * 1.45);
  ctx.scale(1 + tip * .6, 1 + tip * .6);
  ctx.globalAlpha = .82;
  paint(ctx, boba, 0, 0, b.w, b.h, {
    yaw: -.18 + Math.sin(time) * .18 + 3 * entry, pitch: .16 + tip, depthScale: 1,
  });
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(-61, -9 - 18 * wobble);
  ctx.lineTo(61, -9 + 18 * wobble);
  ctx.lineTo(46, 87);
  ctx.lineTo(-46, 87);
  ctx.fillStyle = '#c0794388';
  ctx.fill();
  ctx.strokeStyle = '#ffefd890';
  ctx.stroke();
  for (let i = 0; i < 9; i++) {
    const angle = time * 1.7 + i * 2.4;
    const px = 39 * Math.sin(angle);
    const py = 25 + 19 * (i % 3) + 7 * Math.cos(angle * 2) + wobble * px;
    ctx.beginPath();
    ctx.fillStyle = '#38212b';
    ctx.arc(px, py, 8, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#efa583';
    ctx.fillRect(px - 4, py - 5, 3, 2);
  }
  ctx.restore();
}

export function shell(ctx, b, x, y, reduced) {
  const entry = b.entering && !reduced ? Math.min(1, (x - 670) / 260) : 0;
  const split = !reduced && b.dying ? 1 - b.dyingTimer / 3.2 : 0;
  if (split > 0) {
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const size = 80 * (1 - split);
      paint(ctx, egg, x + Math.cos(a) * split * 210, y + Math.sin(a) * split * 195,
        size, size * .72, { roll: a + split * 7, z: (i % 2 ? 320 : -480) * split });
    }
    return;
  }
  paint(ctx, egg, x, y, b.w, b.h, { roll: entry * 8, z: -entry * 890 });
  if (entry) return;
  ctx.save();
  ctx.strokeStyle = '#ffdb92';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < Math.floor((1 - b.hp / b.maxHp) * b.cracks.length); i++) {
    const c = b.cracks[i];
    ctx.moveTo(x + c.x1 - 80, y + c.y1 - 100);
    ctx.lineTo(x + c.x2 - 80, y + c.y2 - 100);
  }
  ctx.stroke();
  ctx.fillStyle = '#ffe9bb88';
  ctx.beginPath();
  ctx.ellipse(x - 27 + (reduced ? 0 : 9 * Math.sin(b.timer)), y - 44, 8, 19, .4, 0, 7);
  ctx.fill();
  ctx.restore();
}

export function flyThrough(ctx, player, camX, t) {
  const x = player.x - camX + player.w / 2;
  const y = player.y + player.h / 2;
  paint(ctx, ships[0], x + (520 - x) * t, y + (230 - y) * t, 50, 26,
    { yaw: t * Math.PI / 2, pitch: .42 + t * 6, z: 260 * Math.sin(t * Math.PI) - 700 * t * t });
}
