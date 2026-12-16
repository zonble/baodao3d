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

const structure = materials.map((color, stage) => {
  const model = mesh();
  box(model, 0, .13, 0, .78, .74, .56, color);
  box(model, -.07, -.22, -.034, .43, .24, .39, color);
  if ([0, 5, 6].includes(stage)) {
    box(model, -.07, -.39, -.034, .28, .22, .29, color);
    box(model, -.07, -.5, -.034, .08, .24, .083, color);
  }
  for (let row = 0; row < 2; row++) {
    box(model, 0, .06 + row * .13, .29, .64, .028, .025, 0x657f83);
  }
  return model;
});

// Distant scenery drifts separately from collision terrain.
export function drawStructures(ctx, cameraX, stage, viewW, viewH) {
  ctx.save();
  ctx.globalAlpha = .42;
  const travel = cameraX * .46;
  const spacing = 158;
  for (let i = Math.floor(travel / spacing) - 1; i * spacing < travel + viewW + spacing; i++) {
    const variation = (Math.sin(i * 83.13) + 1) / 2;
    const x = i * spacing - travel + Math.sin(i * 29.71) * 33;
    const width = 85 + variation * 40;
    const height = 38 + (1 - variation) * 36;
    // Sink the bases below the frame so the scenery reads as a distant skyline.
    paint(ctx, structure[stage], x, viewH - height * .27, width, height);
  }
  ctx.restore();
}
