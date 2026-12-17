export function isEntityVisible(entity, cameraX, viewW) {
  return entity.x + entity.w >= cameraX && entity.x <= cameraX + viewW;
}

export function playerViewportBounds(cameraX, viewW, viewH, mobile = false) {
  const horizontalInset = mobile ? 34 : 10;
  const topInset = mobile ? 18 : 10;
  const bottomInset = 10;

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

// Keep vertical steering inside the opening that contains the aircraft.
export function steerEnemyLeft(enemy, terrain, size, distance, desiredY, dt) {
  const { x, y, w, h } = enemy;
  const first = Math.max(0, Math.floor(x / size));
  const end = Math.ceil((x + w) / size);
  let top = 0;
  let bottom = terrain.length * size;
  for (let r = 0; r < terrain.length; r++) {
    if (!terrain[r].slice(first, end).some(Boolean)) continue;
    if ((r + 1) * size <= y) top = (r + 1) * size;
    else if (r * size >= y + h) {
      bottom = r * size;
      break;
    }
  }

  const lane = left => findRespawnY(terrain, size, left, x + w, h, top, bottom, desiredY);
  // Shorten the preview at staggered walls so we can round the first corner.
  const nextX = x - distance;
  const target = lane(Math.min(nextX, x - size * 1.5)) ?? lane(nextX) ?? lane(x);
  if (target === null) return;
  const step = 180 * dt;
  enemy.y = y + Math.max(-step, Math.min(step, target - y));

  // Sweep the full width before advancing, stopping flush against a wall.
  for (let c = Math.floor(x / size) - 1; c >= Math.max(0, Math.floor(nextX / size)); c--) {
    for (let r = Math.floor(enemy.y / size); r < Math.ceil((enemy.y + h) / size); r++) {
      if (terrain[r][c]) {
        enemy.x = (c + 1) * size;
        return;
      }
    }
  }
  enemy.x = nextX;
}

export function advanceDrop(item, dt, terrain, tileSize) {
  item.timer += dt * 3;
  const nextX = item.x + item.vx * dt;
  const nextY = item.baseY + Math.sin(item.timer) * 12;
  const clearAt = (x, y) => {
    const left = Math.floor(x / tileSize);
    const right = Math.floor((x + item.w - 1) / tileSize);
    const top = Math.floor(y / tileSize);
    const bottom = Math.floor((y + item.h - 1) / tileSize);
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        if (terrain[row]?.[col]) return false;
      }
    }
    return true;
  };
  if (clearAt(nextX, nextY)) {
    item.x = nextX;
    item.y = nextY;
    return;
  }
  if (clearAt(nextX, item.y)) item.x = nextX;
  else if (item.vx < 0) item.x = Math.floor(item.x / tileSize) * tileSize;
  else if (item.vx > 0) item.x = (Math.floor((item.x + item.w) / tileSize)) * tileSize - item.w;
  let best = null;
  for (let offset = tileSize; offset < terrain.length * tileSize; offset += tileSize / 2) {
    for (const candidate of [item.baseY - offset, item.baseY + offset]) {
      if (candidate >= 0 && candidate + item.h <= terrain.length * tileSize && clearAt(item.x, candidate)) {
        best = candidate;
        break;
      }
    }
    if (best !== null) break;
  }
  if (best !== null) {
    item.baseY += (best - item.baseY) * Math.min(1, dt * 5);
    item.y = item.baseY + Math.sin(item.timer) * 12;
  } else {
    item.vx = 0;
    item.y = item.baseY;
  }
}
