export function fullscreenButtonLabel(isFullscreen) {
  return isFullscreen ? '⛶ 離開全螢幕' : '⛶ 全螢幕';
}

export function resetInputState(input) {
  for (const key of Object.keys(input)) {
    input[key] = false;
  }
}

// Pointer distances are measured in CSS pixels, independent of canvas scaling.
export function touchMovement(dx, dy) {
  const distance = Math.hypot(dx, dy);
  const deadZone = 3;
  const radius = 24;
  if (distance <= deadZone) return { x: 0, y: 0 };
  const speed = Math.min(1, (distance - deadZone) / (radius - deadZone));
  return { x: (dx / distance) * speed, y: (dy / distance) * speed };
}
