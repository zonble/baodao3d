import { wrap, occlusion, project } from './world.js';
import { box, mesh, paint } from "./mesh.js";

const materials = [0x839696, 0xa07a71, 0x748aa0, 0x859176, 0x929aa3, 0x827395, 0xa28a77];
const panels = materials.map(color => {
  const model = mesh();
  box(model, 0, 0, -.23, .99, .99, .46, color);
  box(model, 0, 0, .025, .79, .71, .055, color);
  return model;
});

export function terrainTile(ctx, x, y, size, stage, column, row, openAbove, openBelow) {
  const accent = ["#ffa17b", "#ffc174", "#92f4ff", "#c8e286", "#f6cb72", "#ec99ed", "#ffaf83"][stage];
  paint(ctx, panels[stage], x + size / 2, y + size / 2, size, size, { yaw: 0, pitch: 0, depthScale: 1 });
  ctx.fillStyle = "#1b252d";
  ctx.fillRect(x + 8, y + 25, 43, 10);
  ctx.fillStyle = materials[stage] === materials[5] ? "#c4a8d1" : "#8f9fa5";
  for (let i = 0; i < 5; i++) ctx.fillRect(x + 11 + i * 8, y + 27, 4, 6);
  if (openAbove || openBelow) {
    ctx.fillStyle = "#273238";
    const edgeY = y + (openAbove ? 3 : size - 7);
    ctx.fillRect(x, edgeY, size, 5);
    ctx.fillStyle = accent;
    for (let i = 2; i < size; i += 12) ctx.fillRect(x + i, edgeY, 7, 5);
  }
  if ((column + row * 3) % 4 === 0) {
    ctx.fillStyle = accent;
    ctx.fillRect(x + 45, y + 13, 5, 3);
  }
}


function block(w, h, d, color) {
  const m = mesh();
  box(m, 0, 0, 0, w, h, d, color);
  return m;
}

const train = block(92, 18, 17, 0xd2e5ea);
box(train, 0, -1, 9, 86, 7, 1, 0x163952);
box(train, 0, 5, 9, 92, 3, 1, 0x22a8ec);
const cars = [0xffb245, 0x68d5cf, 0xe7dcea].map(color => block(24, 9, 12, color));
const pier = block(16, 114, 22, 0x354155);
const deck = block(140, 10, 42, 0x55667f);

export function drawStructures(ctx, cameraX, stage, camera, time) {
  ctx.save();
  ctx.globalAlpha = .9;
  ctx.fillStyle = '#273448';
  ctx.fillRect(0, 383, 800, 97);
  for (let i = -1; i < 9; i++) {
    const x = i * 140 - wrap(cameraX, 140);
    const opts = { z: -180, yaw: 0, pitch: .15 };
    paint(ctx, pier, x, 492, 1, 1, opts);
    paint(ctx, deck, x, 435, 1, 1, opts);
  }
  ctx.fillStyle = '#142336';
  ctx.fillRect(0, 450, 800, 30);
  ctx.fillStyle = '#809ba9';
  for (let x = -wrap(cameraX, 48); x < 800; x += 48) ctx.fillRect(x, 470, 22, 2);
  const lead = wrap(835 + time * 96 - cameraX, 1600) - 220;
  for (let i = 0; i < 4; i++) {
    paint(ctx, train, lead - i * 96, 420, 1, 1, { z: -180, yaw: 0, pitch: .12 });
  }
  for (let i = 0; i < 9; i++) {
    const x = wrap(i * 153 - time * 82 - cameraX, 1270) - 210;
    paint(ctx, cars[i % 3], x, 461, 1, 1, { yaw: 0, pitch: .26 });
  }
  ctx.restore();
}

export function drawForeground(ctx, camera, travel, playerX) {
  const x = project(camera, wrap(920 - travel, 1280) - 240, 0, 156).x;
  ctx.save();
  ctx.globalAlpha = occlusion(x, playerX);
  ctx.fillStyle = '#0a1421';
  ctx.fillRect(x, 0, 18, 480);
  ctx.fillRect(x - 42, 44, 100, 9);
  ctx.strokeStyle = '#0a1421';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 1100, -60);
  ctx.quadraticCurveTo(x - 400, 150, x, 48);
  ctx.quadraticCurveTo(x + 470, 174, x + 1200, -60);
  ctx.stroke();
  ctx.fillRect(x - 34, 70, 32, 94);
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = '#ffcc8c';
  [...'寶島茶'].forEach((c, i) => ctx.fillText(c, x - 28, 94 + 26 * i));
  ctx.restore();
}
