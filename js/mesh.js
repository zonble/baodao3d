import { project, lightAt, sun, fog } from './world.js';

export const mesh = () => ({ vertices: [], faces: [] });

const cameras = new WeakMap();

export function setView(ctx, camera) {
  cameras.set(ctx, camera);
}

function geometry(target, vertices, faces, color) {
  const start = target.vertices.length;
  target.vertices.push(...vertices);
  for (const indices of faces) {
    const [a, b, c] = indices.map(i => vertices[i]);
    const u = b.map((v, i) => v - a[i]);
    const v = c.map((n, i) => n - a[i]);
    const normal = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const length = Math.hypot(...normal) || 1;
    const diffuse = Math.round((0.66 + 0.34 *
      (-normal[0] * .3 - normal[1] * .52 + normal[2] * .79) / length) * 12) / 12;
    const rgb = [16, 8, 0].map(shift => Math.round(((color >> shift) & 255) * diffuse));
    target.faces.push({
      indices: indices.map(i => i + start), color: `rgb(${rgb})`,
      normal: normal.map(value => value / length),
      base: [color >> 16, (color >> 8) & 255, color & 255],
    });
  }
}

export function box(target, x, y, z, w, h, d, color, angle = 0) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corners = [[-1,-1], [1,-1], [1,1], [-1,1]];
  const vertices = [-1, 1].flatMap(side => corners.map(([i, j]) => [
    x + i * w / 2 * cos - j * h / 2 * sin,
    y + i * w / 2 * sin + j * h / 2 * cos, z + side * d / 2,
  ]));
  geometry(target, vertices, [
    [3,2,1,0], [4,5,6,7], [0,1,5,4], [1,2,6,5], [2,3,7,6], [3,0,4,7],
  ], color);
}

export function lathe(target, rings, color, sides = 10, x = 0, z = 0, depth = 1) {
  const vertices = rings.flatMap(([y, radius]) => Array.from({ length: sides }, (_, i) => {
    const a = i * Math.PI * 2 / sides;
    return [x + Math.cos(a) * radius, y, z + Math.sin(a) * radius * depth];
  }));
  const end = (rings.length - 1) * sides;
  const faces = [];
  if (rings[0][1]) faces.push(Array.from({ length: sides }, (_, i) => i));
  if (rings.at(-1)[1]) faces.push(Array.from({ length: sides }, (_, i) => end + sides - 1 - i));
  for (let row = 0; row < end; row += sides) {
    for (let i = 0; i < sides; i++) {
      const a = row + i;
      const b = row + (i + 1) % sides;
      faces.push(rings[row / sides][1] ? [a, a+sides, b+sides, b] : [a, a+sides, b+sides]);
    }
  }
  geometry(target, vertices, faces, color);
}

export function hull(target, outline, depth, color) {
  const vertices = [-depth, depth].flatMap(z => outline.map(([x, y]) => [x, y, z]));
  const n = outline.length;
  const start = outline.map((_, i) => i);
  geometry(target, vertices, [
    [...start].reverse(), start.map(i => i + n),
    ...start.map(i => {
      const j = (i + 1) % n;
      return [i,j,j+n,i+n];
    }),
  ], color);
}

export function paint(ctx, model, x, y, sx, sy, { yaw = -.22, pitch = .2, roll = 0, z = 0, shade = 1, depthScale = Math.min(sx, sy) } = {}) {
  const cy = Math.cos(yaw), sn = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const camera = cameras.get(ctx);
  const cameraPitch = camera?.pitch ?? 0;
  const cameraCos = Math.cos(cameraPitch), cameraSin = Math.sin(cameraPitch);
  const points = model.vertices.map(([vx, vy, vz]) => {
    const px = vx * cy + vz * sn;
    const pz = vz * cy - vx * sn;
    const py = vy * cp - pz * sp;
    const rolledY = px * sr + py * cr;
    const depth = vy * sp + pz * cp;
    const worldX = x + sx * (px * cr - py * sr);
    const worldY = y + sy * (rolledY * cameraCos - depth * cameraSin);
    const worldZ = z + depthScale * (rolledY * cameraSin + depth * cameraCos);
    const point = camera && depthScale ? project(camera, worldX, worldY, worldZ) : { x: worldX, y: worldY };
    return [point.x, point.y, worldZ];
  });
  const faces = model.faces.map(face => ({
    ...face,
    depth: face.indices.reduce((sum, i) => sum + points[i][2], 0) / face.indices.length,
  })).sort((a, b) => a.depth - b.depth);
  const haze = fog(z);
  const glow = camera?.lights ? lightAt(camera.lights, x, y) : 0;
  const flash = flashing.has(ctx);
  for (const { indices, color, normal, base } of faces) {
    ctx.beginPath();
    const [first, ...rest] = indices;
    ctx.moveTo(points[first][0], points[first][1]);
    for (const i of rest) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    let fill = color;
    if (camera && normal && !flash) {
      const [nx, ny, nz] = normal;
      const ax = nx * cy + nz * sn, az = nz * cy - nx * sn;
      const ay = ny * cp - az * sp;
      const dz = ny * sp + az * cp;
      const brightness = sun(ax * cr - ay * sr, ax * sr + ay * cr, dz) * shade * (1 - haze);
      const rim = camera.sunset ? 42 * (1 - Math.abs(dz)) : 0;
      const r = base[0] * brightness + haze * 141 + glow * 97 + rim;
      const g = base[1] * brightness + haze * 174 + glow * 51 + rim * .5;
      const b = base[2] * brightness + haze * 196 + glow * 12;
      fill = `rgb(${r | 0},${g | 0},${b | 0})`;
    }
    ctx.fillStyle = flash ? "#fffbea" : fill;
    ctx.fill();
  }
}

const flashing = new WeakSet();

export function setHitFlash(ctx, enabled) {
  if (enabled) flashing.add(ctx);
  else flashing.delete(ctx);
}
