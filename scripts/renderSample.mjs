import { mesh, box } from '../js/mesh.js';
import { ships } from '../js/models.js';

const tower = mesh(), bolt = mesh();
box(tower, 0, 0, 0, 1, 1, 1, 0x4899ac);
box(bolt, 0, 0, 0, 1, 1, 1, 0xff9045);

export function sample(frame) {
  const items = [];
  for (let i = 0; i < 20; i++) {
    const h = 70 + i * 37 % 180;
    items.push({ model: tower, x: (i * 55 + 1100 - frame % 1100) % 1100 - 150,
      y: 480 - h / 2, z: -100, w: 42, h, d: 40 });
  }
  items.push({ model: ships[0], x: 160, y: 200 + 60 * Math.sin(frame / 30), z: 0, w: 46, h: 24, d: 30 });
  for (let i = 0; i < 64; i++) {
    items.push({ model: bolt, x: (i * 67 + frame * 5) % 800, y: i * 83 % 480, z: 0, w: 12, h: 4, d: 4 });
  }
  return items;
}

export function triangles(model) {
  const positions = [], colors = [];
  for (const { indices, color } of model.faces) {
    const rgb = color.match(/\d+/g).map(c => Number(c) / 255);
    for (let i = 2; i < indices.length; i++) {
      for (const index of [indices[0], indices[i - 1], indices[i]]) {
        positions.push(...model.vertices[index]);
        colors.push(...rgb);
      }
    }
  }
  return { positions, colors };
}
