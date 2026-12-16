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
