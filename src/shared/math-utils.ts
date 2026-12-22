const TWO_PI = Math.PI * 2;
const THREE_PI = Math.PI * 3;

export function wrapCoordinate(value: number, size: number): number {
  if (value >= 0 && value < size) {
    return value === 0 ? 0 : value;
  }
  if (value >= size && value < size * 2) {
    const shifted = value - size;
    return shifted === 0 ? 0 : shifted;
  }
  if (value >= -size && value < 0) {
    const shifted = value + size;
    return shifted === 0 || shifted >= size ? 0 : shifted;
  }
  const wrapped = ((value % size) + size) % size;
  if (wrapped === 0 || wrapped >= size) {
    return 0;
  }
  return wrapped;
}

export function toroidalDelta(from: number, to: number, size: number): number {
  let delta = to - from;
  const half = size * 0.5;
  if (delta > half) {
    delta -= size;
    if (delta > half) {
      delta = (((delta + half) % size) + size) % size - half;
    }
  } else if (delta < -half) {
    delta += size;
    if (delta < -half) {
      delta = (((delta + half) % size) + size) % size - half;
    }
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
  if (angle >= -Math.PI && angle < Math.PI) {
    return angle === 0 ? 0 : angle;
  }
  if (angle >= Math.PI && angle < THREE_PI) {
    const shifted = angle - TWO_PI;
    return shifted === 0 ? 0 : shifted;
  }
  if (angle >= -THREE_PI && angle < -Math.PI) {
    const shifted = angle + TWO_PI;
    if (shifted >= Math.PI) {
      return -Math.PI;
    }
    return shifted === 0 ? 0 : shifted;
  }
  let wrapped = (angle + Math.PI) % TWO_PI;
  if (wrapped < 0) {
    wrapped += TWO_PI;
  }
  wrapped -= Math.PI;
  return wrapped === 0 ? 0 : wrapped;
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}
