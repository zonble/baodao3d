import { movement, project, wrap } from './world.js';
import { setView, paint, mesh, box, hull } from './mesh.js';
import { ships } from './models.js';

const interceptor = mesh();
hull(interceptor, [[-.3,-.55],[.26,-.1],[.26,.1],[-.3,.55],[-.23,0]], .025, 0xc8e6ec);
hull(interceptor, [[-.42,-.12],[.19,-.11],[.56,0],[.19,.11],[-.42,.12]], .085, 0xe5f2f5);
box(interceptor, .08, 0, .115, .32, .145, .09, 0x45bccc);
for (const side of [-1,1]) {
  box(interceptor, -.3, side * .46, 0, .15, .11, .035, 0xff612a);
  box(interceptor, -.3, side * .15, .11, .21, .036, .25, 0xf55528);
  box(interceptor, -.33, side * .12, -.025, .24, .16, .15, 0x263648);
  box(interceptor, -.46, side * .12, -.025, .05, .105, .10, 0x65faff);
}


export const gates = [
  { time: 4, x: 300, y: 285 },
  { time: 6.6, x: 495, y: 206 },
  { time: 9.2, x: 330, y: 170 },
  { time: 11.8, x: 465, y: 294 },
];
const halfW = 140, halfH = 99;
const taipei=mesh();
box(taipei,0,240,0,106,180,95,0x275b68);
for(let i=0;i<8;i++){const y=129-i*46;box(taipei,0,y,0,80,44,80,0x33818a);box(taipei,0,y-13,0,90,20,90,0x36717b);}
const skyline = Array.from({length:4}, (_,index) => {
  const h=148+index*39, m=mesh();
  box(m,0,0,0,98,h,82,[0x476576,0x435364,0x586977,0x355560][index]);
  box(m,-10,-h/2-10,5,48,20,44,0x8299a2);
  for(let i=0;i<6;i++) box(m,0,-h/2+18+i*(h/7),42,86,5,2,i===index?0xffcd83:0x87b7bb);
  return m;
});
export const gateClear = (gate, x, y) =>
  Math.abs(x - gate.x) + 13 <= halfW && Math.abs(y - gate.y) + 7 <= halfH;
export const shouldEnter = (stage, distance, visited) =>
  stage === 0 && !visited && distance >= 2400 && distance < 2600;

export class Corridor {
  time = 0;
  x = 400;
  y = 275;
  bank = 0;
  impact = 0;
  next = 0;

  get phase() {
    return this.time < 1.5 ? 'turn' : this.time < 12.3 ? 'flight' :
      this.time < 13.8 ? 'return' : 'done';
  }

  get blend() {
    const t = Math.max(0, Math.min(1, this.time / 1.5, (13.8 - this.time) / 1.5));
    return t * t * (3 - 2 * t);
  }

  update(dt, input, speed) {
    this.time += dt;
    this.impact = Math.max(0, this.impact - dt);
    if (this.phase !== 'flight') return false;
    const { dx, dy } = movement(input);
    this.x = Math.max(90, Math.min(710, this.x + dx * dt * speed));
    this.y = Math.max(70, Math.min(400, this.y + dy * dt * speed));
    this.bank += (dx - this.bank) * (1 - Math.exp(-9 * dt));
    const gate = gates[this.next];
    if (!gate || gate.time > this.time) return false;
    this.next++;
    if (gateClear(gate, this.x, this.y)) return false;
    this.impact = .32;
    return true;
  }
}

const bridge = mesh();
for (const side of [-1, 1]) {
  box(bridge, side * (halfW + 23), 0, 0, 46, 660, 48, 0x344558);
  box(bridge, side * (halfW + 4), 0, 26, 8, halfH * 2, 4, 0xffc05a);
  box(bridge, 0, side * (halfH + 21), 0, 1220, 42, 51, 0x41546c);
  box(bridge, 0, side * halfH, 27, 280, 6, 2, 0xffc05a);
}
const lane = mesh();
box(lane, 0, 0, 0, 880, 12, 310, 0x303b52);
for (const side of [-1, 1]) {
  box(lane, side * 325, -8, 0, 12, 4, 308, 0x56c6d5);
  box(lane, side * 100, -8, 0, 6, 4, 145, 0xffce80);
}

function guide(ctx, route, gate, reduced) {
  if (!gate) return;
  const safe = gateClear(gate, route.x, route.y);
  const color = safe ? '#82ffcc' : '#ffca65';
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([13, 9]);
  ctx.strokeRect(gate.x - halfW, gate.y - halfH, halfW * 2, halfH * 2);
  ctx.setLineDash([]);
  ctx.fillStyle = '#122136e0';
  ctx.fillRect(269, 13, 262, 32);
  ctx.fillStyle = color;
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`信義區  ${route.next + 1}/4   ${safe ? '保持航線' : '飛進虛線框'}  ${(gate.time - route.time).toFixed(1)}s`, 400, 35);
  if (reduced) {
    ctx.fillRect(gate.x - halfW, gate.y + halfH + 6, 2 * halfW * Math.min(1, (gate.time - route.time) / 2.6), 5);
  }
  ctx.restore();
}

export function drawCorridor(ctx, route, player, camX, reduced) {
  const t = route.time, mix = route.blend;
  const turn = reduced ? 0 : mix * Math.PI / 2;
  const camera = { focal: 560, cx: 400 + (400 - route.x) * .19, cy: 163, pitch: 0 };
  setView(ctx, camera);
  ctx.save();
  ctx.globalAlpha = mix;
  const sky = ctx.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, '#295788');
  sky.addColorStop(.34, '#f1bd91');
  sky.addColorStop(.52, '#587090');
  sky.addColorStop(1, '#213345');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 480);
  const travel = reduced ? 0 : t * 490;
  // Rotate the street about the aircraft as the camera moves behind it.
  function place(model, x, y, z, scale, yaw = 0) {
    const a = reduced ? 0 : Math.PI / 2 - turn;
    const bend = reduced ? 0 : 130 * Math.sin(t * .64) * Math.min(1, Math.max(0, -z / 1750));
    x += bend;
    const depth = z * Math.cos(a) + x * Math.sin(a);
    const u = 400 + x * Math.cos(a) - z * Math.sin(a);
    if (depth > 290 || Math.abs(project(camera, u, y, depth).x - 400) > 760) return;
    paint(ctx, model, u, y, scale, scale, { yaw: yaw - a, pitch: 0, z: depth, depthScale: scale });
  }
  const landmark = reduced ? -900 : (t - 9) * 490;
  for (let i = 12; i >= -1; i--) {
    const z = wrap(travel, 300) - 300 * i;
    const index = Math.floor(travel / 300) + i;
    if (landmark >= z - 150 && landmark < z + 150) {
      place(taipei, 464, 62, landmark, 1.2, -.28);
    }
    place(lane, 0, 463, z, 1);
    for (const side of [-1, 1]) {
      if (side > 0 && Math.abs(z - landmark) < 410) continue;
      const model = skyline[wrap(index + side, skyline.length)];
      place(model, side * 540, 292, z, 2.1);
    }
  }
  const gate = gates[route.next];
  if (gate && !reduced && route.phase === 'flight') {
    const depth = (t - gate.time) * 490;
    place(bridge, gate.x - 400, gate.y, depth, 1);
  }
  if (route.phase === 'flight') guide(ctx, route, gate, reduced);
  ctx.globalAlpha = 1;
  const startX = player.x - camX + player.w / 2;
  const startY = player.y + player.h / 2;
  const x = startX + (route.x - startX) * mix;
  const y = startY + (route.y - startY) * mix;
  if (route.impact) {
    ctx.strokeStyle = '#ff6540';
    ctx.lineWidth = 5;
    ctx.strokeRect(x - 32, y - 21, 64, 42);
  }
  ctx.fillStyle = '#08192e55';
  ctx.beginPath();
  ctx.ellipse(x, 447, 28, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (mix > .8 && !reduced) {
    const glow = ctx.createRadialGradient(x, y + 9, 0, x, y + 9, 26);
    glow.addColorStop(0, '#8cffff');
    glow.addColorStop(1, '#17ccff00');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 26, y - 17, 52, 52);
  }
  paint(ctx, reduced ? ships[0] : interceptor, x, y, 46 + 36 * mix, 24 + 44 * mix, {
    pitch: .42 - mix * .41, yaw: turn,
    roll: reduced ? 0 : -turn + route.bank * .37 * mix, depthScale: 55,
  });
  ctx.restore();
  setView(ctx, null);
}
