const TWO_PI = Math.PI * 2;

export function wrapCoordinate(value: number, size: number): number {
  const wrapped = ((value % size) + size) % size;
  if (wrapped === 0 || wrapped >= size) {
    return 0;
  }
  return wrapped;
}

export function toroidalDelta(from: number, to: number, size: number): number {
  let delta = (to - from) % size;
  const halfSize = size * 0.5;
  if (delta > halfSize) {
    delta -= size;
  } else if (delta < -halfSize) {
    delta += size;
  }
  return delta === 0 ? 0 : delta;
}

export function toroidalDistanceSquared(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  height: number,
): number {
  const dx = toroidalDelta(x1, x2, width);
  const dy = toroidalDelta(y1, y2, height);
  return dx * dx + dy * dy;
}

export function wrapAngle(angle: number): number {
  let wrapped = (angle + Math.PI) % TWO_PI;
  if (wrapped < 0) {
    wrapped += TWO_PI;
  }
  wrapped -= Math.PI;
  return wrapped === 0 ? 0 : wrapped;
}
