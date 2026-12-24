import { read } from './values.mjs';

const pairArray = row => Array.isArray(row) && row.length === 2;

// A single snapshot is shared by every vertex during a group transform.
export function matrixRows(source) {
  const rows = read(source?.rows ?? source);
  if (!pairArray(rows) || !pairArray(rows[0]) || !pairArray(rows[1])) {
    throw new TypeError('Use a 2 × 2 matrix, e.g. [[1, 0], [0, 1]].');
  }
  const values = rows.map(([x, y]) => [read(x), read(y)]);
  if (!values[0].every(Number.isFinite) || !values[1].every(Number.isFinite)) {
    throw new RangeError('Matrix entries must be finite numbers.');
  }
  return values;
}

export function multiply([[a, b], [c, d]], [x, y]) {
  return [a * x + b * y, c * x + d * y];
}

export function rotated(x, y, cx, cy, angle) {
  // Cardinal turns should return exactly to the starting axes, even after repeats.
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const s = Math.abs(sin) < 1e-14 ? 0 : sin;
  const c = Math.abs(cos) < 1e-14 ? 0 : cos;
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
}
