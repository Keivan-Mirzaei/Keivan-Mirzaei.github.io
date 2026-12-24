// Each vertex has two independent scalar bindings. A transform produces plans
// for those same bindings, so dragging, tracking and undo keep one source of truth.
import { matrixRows, multiply, rotated } from './linear.mjs';

const radians = Math.PI / 180;

function centroid(points) {
  return points.reduce(([cx, cy], [x, y]) =>
    [cx + x / points.length, cy + y / points.length], [0, 0]);
}

export function pointTransforms(pairs, xy, mirrorImage, defaultOrigin = false) {
  const axes = pairs.flat();
  if (!pairs.length) throw new TypeError('A geometry group needs at least one free point.');
  if (new Set(axes).size !== axes.length) {
    throw new TypeError('Each point and coordinate binding in a transform must be distinct.');
  }
  function position(ref) {
    const p = xy(ref);
    if (!p.every(Number.isFinite)) throw new TypeError('A transform needs finite x and y coordinates.');
    return p;
  }
  const snapshot = () => pairs.map(position);
  const pivot = (points, about) => about === undefined
    ? (defaultOrigin ? [0, 0] : centroid(points))
    : position(about);

  function translate(points, dx, dy, timing) {
    return points.flatMap(([x, y], i) => [pairs[i][0].to(x + dx, timing), pairs[i][1].to(y + dy, timing)]);
  }
  function moveBy(offset, timing) {
    const [dx, dy] = position(offset);
    return translate(snapshot(), dx, dy, timing);
  }
  function moveTo(target, timing) {
    const [x, y] = position(target);
    // A single point can move to the exact target without subtracting and
    // adding a large starting coordinate.
    if (pairs.length === 1) return [pairs[0][0].to(x, timing), pairs[0][1].to(y, timing)];
    const points = snapshot();
    const [cx, cy] = centroid(points);
    return translate(points, x - cx, y - cy, timing);
  }
  function rotate(degrees, { about, ...timing } = {}) {
    if (!Number.isFinite(degrees)) throw new TypeError('A rotation needs a finite angle in degrees.');
    const points = snapshot(), [cx, cy] = pivot(points, about), angle = degrees * radians;
    return points.flatMap(([x, y], i) => {
      const sample = progress => rotated(x, y, cx, cy, angle * progress);
      const end = sample(1);
      return pairs[i].map((binding, axis) => ({
        ...binding.to(end[axis], timing),
        sample: progress => sample(progress)[axis]
      }));
    });
  }
  function scale(factor, { about, ...timing } = {}) {
    if (!Number.isFinite(factor)) throw new TypeError('A scale needs a finite factor.');
    const points = snapshot(), [cx, cy] = pivot(points, about);
    return points.flatMap(([x, y], i) => [
      pairs[i][0].to(cx + (x - cx) * factor, timing),
      pairs[i][1].to(cy + (y - cy) * factor, timing)
    ]);
  }
  function reflect(mirror, timing) {
    return snapshot().flatMap((p, i) => {
      const [x, y] = position(mirrorImage(p, mirror));
      return [pairs[i][0].to(x, timing), pairs[i][1].to(y, timing)];
    });
  }
  function transform(matrix, { about = [0, 0], ...timing } = {}) {
    const rows = matrixRows(matrix), [cx, cy] = position(about);
    return snapshot().flatMap(([x, y], i) => {
      const [u, v] = multiply(rows, [x - cx, y - cy]);
      return [pairs[i][0].to(cx + u, timing), pairs[i][1].to(cy + v, timing)];
    });
  }
  // In a sequence, each pivot and starting position belongs to its own step.
  const atStart = transform => (...args) => () => transform(...args);
  return {
    moveBy: atStart(moveBy), moveTo: atStart(moveTo),
    rotate: atStart(rotate), scale: atStart(scale), reflect: atStart(reflect), transform: atStart(transform)
  };
}
