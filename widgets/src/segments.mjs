// Segment coordinates are fractions of the distance from the first endpoint
// to the second. Dragging and animated moves use the same nearest point.
import { infoOf } from './identity.mjs';
import { clamp, read } from './values.mjs';

const cross = ([x, y], [u, v], scale = 1) => x * v / scale - y * u / scale;
const offset = ([x, y], [u, v]) => [x - u, y - v];
const along = ([x, y], [dx, dy], t) => [x + t * dx, y + t * dy];
const missing = () => [NaN, NaN];

// A constrained point has the same bounds in calculations, drags and animations.
export function segmentParameter(t, makeState) {
  const low = Math.max(0, t?.min ?? 0), high = Math.min(1, t?.max ?? 1);
  if (low > high || !Number.isFinite(read(t))) {
    throw new RangeError('A segment point needs a finite fraction with bounds that meet [0, 1].');
  }
  const limit = n => clamp(n, low, high);
  const value = typeof t === 'number' ? makeState(limit(t)) : t;
  return { low, high, limit, value, current: () => limit(read(value)) };
}

// Divide before forming squared lengths or determinants. A change of units
// should not make a nonzero direction collapse to zero or overflow.
const size = ([x, y]) => Math.max(Math.abs(x), Math.abs(y));
const scaled = ([x, y], k) => [x / k, y / k];

function fraction(p, a, direction) {
  const [x, y] = offset(p, a);
  const k = size(direction), [dx, dy] = scaled(direction, k);
  return (x * dx / k + y * dy / k) / (dx * dx + dy * dy);
}

export function createSegments(xy) {
  function endpoints(edge) {
    if (infoOf(edge)?.kind !== 'segment') throw new TypeError('Use a mathematical segment.');
    return [edge.start, edge.end];
  }

  function parameter(edge) {
    const [a, b] = endpoints(edge);
    return position => {
      const start = xy(a);
      return fraction(position, start, offset(xy(b), start));
    };
  }

  function project(point, edge) {
    const [a, b] = endpoints(edge);
    return () => {
      const start = xy(a), direction = offset(xy(b), start);
      if (direction[0] === 0 && direction[1] === 0) return start;
      return along(start, direction, clamp(fraction(xy(point), start, direction), 0, 1));
    };
  }

  function reflect(point, edge) {
    const [a, b] = endpoints(edge);
    return () => {
      const p = xy(point), start = xy(a), direction = offset(xy(b), start);
      // A mirror extends beyond its endpoints. A collapsed mirror has no axis.
      const t = fraction(p, start, direction);
      if (!Number.isFinite(t)) return missing();
      const foot = along(start, direction, t);
      return along(foot, offset(foot, p), 1);
    };
  }

  function intersection(first, second) {
    const [a, b] = endpoints(first), [c, d] = endpoints(second);
    return () => {
      const p = xy(a), q = xy(c), delta = offset(q, p);
      const ab = offset(xy(b), p), cd = offset(xy(d), q);
      const m = size(ab), n = size(cd);
      if (!m || !n) return missing();
      const u = scaled(ab, m), v = scaled(cd, n);
      const det = cross(u, v);
      // Parallel, overlapping or collapsed segments have no transverse crossing.
      if (Math.abs(det) <= Number.EPSILON * Math.hypot(...u) * Math.hypot(...v)) return missing();
      const t = cross(delta, v, m) / det, s = cross(delta, u, n) / det;
      const tolerance = 1e-12;
      if (!(Math.min(t, s) >= -tolerance && Math.max(t, s) <= 1 + tolerance)) return missing();
      return along(p, ab, clamp(t, 0, 1));
    };
  }
  return { parameter, project, reflect, intersection };
}
