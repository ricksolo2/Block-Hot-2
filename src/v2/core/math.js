export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function approach(value, target, amount) {
  if (value < target) return Math.min(value + amount, target);
  if (value > target) return Math.max(value - amount, target);
  return target;
}

export function damp(value, target, sharpness, dt) {
  return target + (value - target) * Math.exp(-sharpness * dt);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function centerX(rect) {
  return rect.x + rect.w * 0.5;
}

export function centerY(rect) {
  return rect.y + rect.h * 0.5;
}
