// Off-axis perspective keeps the entire z=0 collision plane pixel-aligned.
export function view(climb, speed, reduced, orbit = 0) {
  if (reduced) return { focal: 850, cx: 400, cy: 220, pitch: 0 };
  return {
    focal: 840 + speed * 160,
    cx: 400 + orbit * 260,
    cy: 198 + climb * 125,
    pitch: climb * .13,
  };
}

export function project(camera, x, y, z) {
  // Pitch the camera around the screen-horizontal X axis. A positive pitch
  // couples vertical distance to depth, then perspective projects the result.
  const pitch = camera.pitch ?? 0;
  const cos = Math.cos(pitch), sin = Math.sin(pitch);
  const relativeY = y - camera.cy;
  const cameraY = relativeY * cos - z * sin;
  const cameraZ = relativeY * sin + z * cos;
  const k = camera.focal / Math.max(90, camera.focal - cameraZ);
  return { x: camera.cx + (x - camera.cx) * k, y: camera.cy + cameraY * k, k };
}

export function unproject(camera, x, y, z) {
  const pitch = camera.pitch ?? 0;
  const cos = Math.cos(pitch), sin = Math.sin(pitch);
  const screenY = y - camera.cy;
  const relativeY = (screenY * (camera.focal - z * cos) + z * sin * camera.focal)
    / (camera.focal * cos + screenY * sin);
  const cameraZ = relativeY * sin + z * cos;
  const k = (camera.focal - cameraZ) / camera.focal;
  return { x: camera.cx + (x - camera.cx) * k, y: camera.cy + relativeY };
}

export class FlightPose {
  bank = 0;
  yaw = 0;
  spin = 0;
  kick = 0;

  advance(dt, vx, vy) {
    const alpha = 1 - Math.exp(-9 * dt);
    this.bank += (vy - this.bank) * alpha;
    this.yaw += (vx - this.yaw) * alpha;
    this.spin = Math.max(0, this.spin - dt);
    this.kick = Math.max(0, this.kick - dt);
  }

  angles(reduced) {
    if (reduced) return { pitch: .42, yaw: -.22, roll: 0 };
    // The local fuselage axis is X. A barrel roll rotates Y and Z.
    return {
      pitch: .42 + this.bank * .92 + (this.spin ? (1 - this.spin / .64) * Math.PI * 2 : 0),
      yaw: -.22 + this.yaw * .42,
      roll: this.bank * .33 + Math.sin(this.kick * 30) * this.kick,
    };
  }
}

export const wrap = (value, span) => ((value % span) + span) % span;

export function occlusion(x, playerX) {
  return .055 + .24 * Math.min(1, Math.max(0, (Math.abs(playerX - x) - 55) / 125));
}

export const sun = (x, y, z) => .7 + .35 * (-x * .3 - y * .52 + z * .79);
export const fog = z => Math.max(0, Math.min(.68, -z / 2600));

export function lightAt(lights, x, y) {
  let intensity = 0;
  for (const light of lights) {
    const dx = x - light.x, dy = y - light.y;
    intensity += Math.max(0, 1 - (dx * dx + dy * dy) / (light.r * light.r));
  }
  return Math.min(1, intensity);
}

export function lighting(camera, game, reduced) {
  camera.lights = [];
  camera.sunset = game.currentLevelIndex === 1;
  if (reduced) return;
  for (const b of game.combat.blasts) {
    if (b.age < b.duration * .45 && camera.lights.length < 3) {
      camera.lights.push({x:b.x - game.cameraX, y:b.y, r:b.radius * 4});
    }
  }
  const shot = game.bullets.find(b => b.muzzle);
  if (shot) camera.lights.push({x:shot.muzzle.x - game.cameraX, y:shot.muzzle.y, r:72});
}

export function bossPhase(b) {
  if (!b.alive || !b.active) return 'off';
  if (b.entering) return 'enter';
  return b.dying ? 'break' : 'fight';
}

export function cinematic(bosses) {
  const active = bosses.filter(b => bossPhase(b) !== "off");
  if (active.length && active.every(b => b.dying)) return 'break';
  return active.some(b => b.entering) ? 'enter' : null;
}

export function movement(input) {
  let dx = input.touchMove?.x ?? 0;
  let dy = input.touchMove?.y ?? 0;
  if (input.left) dx--;
  if (input.right) dx++;
  if (input.up) dy--;
  if (input.down) dy++;
  const length = Math.max(1, Math.hypot(dx, dy));
  return { dx: dx / length, dy: dy / length };
}

export function backgroundOffset(playerY, playerHeight, viewHeight, imageHeight, reduced) {
  if (reduced) return 0;
  const center = (viewHeight - playerHeight) / 2;
  const requested = Math.max(-88, Math.min(88, (center - playerY) * .42));
  const available = Math.max(0, (imageHeight - viewHeight) / 2 - 2);
  return Math.max(-available, Math.min(available, requested));
}

export function flightScenePitch(climb, reduced) {
  if (reduced) return 0;
  return Math.max(-1, Math.min(1, climb)) * 2.2 * Math.PI / 180;
}
