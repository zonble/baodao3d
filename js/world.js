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
  const k = camera.focal / Math.max(90, camera.focal - z);
  return { x: camera.cx + (x - camera.cx) * k, y: camera.cy + (y - camera.cy) * k, k };
}

export function unproject(camera, x, y, z) {
  const k = (camera.focal - z) / camera.focal;
  return { x: camera.cx + (x - camera.cx) * k, y: camera.cy + (y - camera.cy) * k };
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
