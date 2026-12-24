// Position and function values are in world coordinates. Camera projection,
// sampling density and drawing options belong to the individual representation.
import { createComputed, isWritable, read } from './values.mjs';
import { batch } from './signals.mjs';
import { scalar } from './models.mjs';
import { define } from './identity.mjs';

// Read a composed point or vector once per use, even through several layers.
const positions = new WeakMap();
const computed = createComputed('spatial points and vectors');
export function triple(ref) {
  const v = read(ref);
  const get = positions.get(v);
  if (get) return get();
  const array = Array.isArray(v);
  const x = read(array ? v[0] : v?.x), y = read(array ? v[1] : v?.y), z = read(array ? v[2] : v?.z);
  if ((array && v.length !== 3) || typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') {
    throw new TypeError('Use three coordinates [x, y, z] in space.');
  }
  return [x, y, z];
}

function positionModel(source) {
  const get = computed(() => triple(source));
  const model = {
    get x() { return get()[0]; },
    get y() { return get()[1]; },
    get z() { return get()[2]; }
  };
  positions.set(model, get);
  return model;
}

export function pointModel(source) {
  const model = positionModel(source);
  model.distanceTo = other => {
    const [x, y, z] = triple(model), [u, v, w] = triple(other);
    return Math.hypot(x - u, y - v, z - w);
  };
  return model;
}

export function vectorModel(source) {
  const model = positionModel(source);
  return Object.defineProperties(model, {
    length: { get: () => Math.hypot(...triple(model)) },
    dot: { value(other) {
      const [x, y, z] = triple(model), [u, v, w] = triple(other);
      return x * u + y * v + z * w;
    } }
  });
}

function domain(range) {
  if (!Array.isArray(range) || range.length !== 2 || !Number.isFinite(range[1] - range[0]) ||
      !range.every(Number.isFinite) || range[0] >= range[1]) {
    throw new RangeError('Use a finite increasing parameter range [min, max].');
  }
  return Object.freeze([...range]);
}

export function curve3dModel(fn, range) {
  if (typeof fn?.evaluate === 'function') fn = fn.evaluate.bind(fn);
  if (typeof fn !== 'function') throw new TypeError('A spatial curve needs a function of one number.');
  return { evaluate: t => triple(fn(t)), range: domain(range) };
}

export function surfaceModel(fn, uRange, vRange) {
  if (typeof fn?.evaluate === 'function') fn = fn.evaluate.bind(fn);
  if (typeof fn !== 'function') throw new TypeError('A surface needs a function of two numbers.');
  return { evaluate: (u, v) => triple(fn(u, v)), uRange: domain(uRange), vRange: domain(vRange) };
}

function rectangleBoxes(source) {
  const data = read(source), boxes = [];
  for (const entry of data.boxes ?? data) {
    const box = read(entry);
    if (!Array.isArray(box) || box.length !== 4) continue;
    const bounds = [read(box[0]), read(box[1]), read(box[2]), read(box[3])];
    if (bounds.every(Number.isFinite)) boxes.push(bounds);
  }
  return boxes;
}

export function rectangleModel(source) {
  return { get boxes() { return rectangleBoxes(source); } };
}

function coordinates(args) {
  const source = args.length === 1 ? args[0] : args;
  if (Array.isArray(source) ? source.length !== 3 :
      !source || (typeof source !== 'object' && typeof source !== 'function')) {
    throw new TypeError('Use three coordinates [x, y, z] in space.');
  }
  return source;
}

export function point3d(...args) {
  const source = coordinates(args);
  if (!Array.isArray(source)) return define(pointModel(source), 'point3d');
  const inputs = Array.from(source, scalar);
  const model = pointModel(inputs);
  if (new Set(inputs).size === 3 && inputs.every(isWritable)) {
    model.set = (x, y, z) => {
      const values = [x, y, z];
      if (!values.every(Number.isFinite)) throw new TypeError('Use three finite coordinates.');
      batch(() => inputs.forEach((input, i) => { input.value = values[i]; }));
      return model;
    };
  }
  return define(model, 'point3d', { source: source.every(Number.isFinite) ? [...source] : undefined });
}

export function vector3d(...args) {
  return define(vectorModel(coordinates(args)), 'vector3d');
}

export function parametric3d(fn, range) {
  return define(curve3dModel(fn, range), 'parametric3d');
}

export function surface(fn, uRange, vRange) {
  return define(surfaceModel(fn, uRange, vRange), 'surface');
}

export function rectangles(source) {
  return define(rectangleModel(source), 'rectangles');
}

export const spatial = Object.freeze({
  point: point3d, vector: vector3d, parametric: parametric3d, surface
});
