export function isEntityVisible(entity, cameraX, viewW) {
  return entity.x + entity.w >= cameraX && entity.x <= cameraX + viewW;
}

export function playerViewportBounds(cameraX, viewW, viewH, mobile = false) {
  const horizontalInset = mobile ? 34 : 10;
  const topInset = mobile ? 18 : 10;
  const bottomInset = mobile ? 96 : 10;

  return {
    minX: cameraX + horizontalInset,
    maxX: cameraX + viewW - horizontalInset,
    minY: topInset,
    maxY: viewH - bottomInset
  };
}

export function findRespawnY(terrain, tileSize, left, right, height, minY, maxY, preferredY) {
  const firstColumn = Math.max(0, Math.floor(left / tileSize));
  const endColumn = Math.min(terrain[0].length, Math.ceil(right / tileSize));
  let nearestY = null;
  let openTop = minY;

  for (let row = Math.floor(minY / tileSize); row <= terrain.length; row++) {
    const bottom = Math.min(maxY, row * tileSize);
    const blocked = row === terrain.length ||
      terrain[row].slice(firstColumn, endColumn).some(Boolean);
    if (blocked || row * tileSize >= maxY) {
      if (bottom - openTop >= height) {
        const candidate = Math.max(openTop, Math.min(preferredY, bottom - height));
        if (nearestY === null || Math.abs(candidate - preferredY) < Math.abs(nearestY - preferredY)) {
          nearestY = candidate;
        }
      }
      openTop = (row + 1) * tileSize;
    }
    if (row * tileSize >= maxY) break;
  }
  return nearestY;
}
