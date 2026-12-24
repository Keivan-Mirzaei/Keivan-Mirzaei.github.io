// A single mathematical plane lets constructions share their inputs even when
// they are created at different times or never acquire a visual representation.
import { define } from './identity.mjs';
import { createPlane } from './plane.mjs';
import { segmentParameter } from './segments.mjs';
import { state, batch } from './signals.mjs';
import { clamp, isBinding, isWritable, read } from './values.mjs';

export const plane = createPlane(segmentModel);
export const { midpoint, lerp, rotate, distance, project, reflect, intersection } = plane.constructions;

export function scalar(value) {
  if (typeof value === 'number') return state(value);
  if (typeof value === 'function' || isBinding(value)) return value;
  throw new TypeError('Use a number, a binding or a function for a coordinate.');
}

function coordinates(get) {
  return plane.point(plane.computed(get));
}

function position(args) {
  const source = args.length === 1 ? args[0] : args;
  if (Array.isArray(source) ? source.length !== 2 :
      !source || (typeof source !== 'function' && typeof source !== 'object')) {
    throw new TypeError('Use two coordinates [x, y] in the plane.');
  }
  return source;
}

export function point(...args) {
  const source = position(args);
  // A position supplied as a whole remains tied to its source.
  if (!Array.isArray(source)) return define(coordinates(() => plane.components(source)), 'point');
  const a = scalar(source[0]), b = scalar(source[1]);
  const model = coordinates(() => [read(a), read(b)]);
  // A repeated coordinate, as in point(t, t), has only one degree of freedom.
  if (a !== b && isWritable(a) && isWritable(b)) {
    model.set = (u, v) => {
      if (!Number.isFinite(u) || !Number.isFinite(v)) throw new TypeError('Use two finite coordinates.');
      batch(() => { a.value = u; b.value = v; });
      return model;
    };
  }
  return define(model, 'point', { x: a, y: b, source: source.every(Number.isFinite) ? [...source] : undefined });
}

function segmentModel(edge) {
  const a = edge.start, b = edge.end;
  edge.point = (t = .5) => {
    const constraint = segmentParameter(t, state);
    const { value: fraction, current } = constraint;
    const p = coordinates(() => plane.interpolate(a, b, current()));
    Object.defineProperty(p, 'fraction', { get: current });
    return define(p, 'segmentPoint', { segment: edge, fraction, constraint });
  };
  return define(edge, 'segment');
}

export function segment(a, b) {
  return segmentModel(plane.edge(a, b));
}

export function arrow(a, b) {
  return define(plane.edge(a, b), 'arrow');
}

export function triangle(a, b, c) {
  return define(plane.polygon([a, b, c], true), 'triangle');
}

export function polygon(points) {
  return define(plane.polygon(points), 'polygon');
}

export function path(points) {
  return define(plane.path(points), 'path');
}

export function angle(a, vertex, b) {
  return define(plane.angle(a, vertex, b), 'angle', { a, vertex, b });
}

function circularPoints(model, half) {
  model.point = (angle = 0) => {
    // An external angle can drive several objects. Only constrain this point.
    const limit = value => half ? clamp(value, 0, 180) : value;
    const degrees = scalar(typeof angle === 'number' ? limit(angle) : angle);
    const current = () => limit(read(degrees));
    const p = coordinates(() => model.evaluate(current()));
    Object.defineProperty(p, 'degrees', { get: current });
    return define(p, 'circlePoint', { circle: model, degrees, current });
  };
  return model;
}

export function circle(center = [0, 0], radius = 1) {
  const model = circularPoints(plane.circle(center, radius), false);
  return define(model, 'circle');
}

export function semicircle(left = [-1, 0], right = [1, 0]) {
  left = plane.asPoint(left);
  right = plane.asPoint(right);
  const base = () => {
    const [x, y] = plane.xy(left), [u, v] = plane.xy(right);
    return Math.atan2(v - y, u - x);
  };
  const model = plane.circle(midpoint(left, right), () => distance(left, right) / 2, base);
  Object.assign(model, { left, right });
  return define(circularPoints(model, true), 'semicircle', { base });
}

export function vector(...args) {
  return define(plane.vector(position(args)), 'vector');
}

export function vectorField(source, { angle = 0 } = {}) {
  const field = plane.field(source, angle);
  return define({ evaluate: field.evaluate }, 'vectorField', { field });
}

export function matrix(rows) {
  const model = plane.matrix(rows);
  // Fail early on invalid dimensions or entries, just as the matrix view does.
  void model.rows;
  return define(model, 'matrix');
}
