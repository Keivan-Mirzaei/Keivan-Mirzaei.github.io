// Live mathematical constructions. No layout, DOM, observers or frame clock.
import { define } from './identity.mjs';
import { createSegments } from './segments.mjs';
import { matrixRows, multiply, rotated } from './linear.mjs';
import { read, pair, createComputed } from './values.mjs';

const vectors = new WeakSet();
const radians = Math.PI / 180;

export function createPlane(segmentModel) {
  const positions = new WeakMap();

  const computed = createComputed();

  function xy(ref) {
    const p = read(ref);
    if (!p || (typeof p !== 'object' && typeof p !== 'function')) throw new TypeError('Use a point or a coordinate pair.');
    const get = positions.get(p);
    if (get) return get();
    return Array.isArray(p) ? [read(p[0]), read(p[1])] : [read(p.x), read(p.y)];
  }
  function components(ref) {
    return positions.get(ref)?.() ?? pair(ref);
  }
  const segments = createSegments(xy);
  function distance(a, b) {
    const [x, y] = xy(a), [u, v] = xy(b);
    return Math.hypot(u - x, v - y);
  }

  function coordinates(get, model) {
    positions.set(model, get);
    return Object.defineProperties(model, {
      x: { enumerable: true, get: () => get()[0] },
      y: { enumerable: true, get: () => get()[1] }
    });
  }
  function point(get, model = {}) {
    coordinates(get, model);
    model.distanceTo = other => distance(model, other);
    return model;
  }
  // Preserve the original callable coordinate API as well as .x and .y.
  function construct(fn) {
    const get = computed(fn);
    return define(point(get, get), 'point');
  }
  function asPoint(ref) {
    if (positions.has(ref) && !vectors.has(ref)) return ref;
    return construct(() => xy(ref));
  }
  function interpolate(a, b, k) {
    const [x, y] = xy(a), [u, v] = xy(b);
    return [(1 - k) * x + k * u, (1 - k) * y + k * v];
  }
  function lerp(a, b, t) {
    return construct(() => interpolate(a, b, read(t)));
  }
  function rotate(ref, center, degrees) {
    return construct(() => {
      const [x, y] = xy(ref), [cx, cy] = xy(center);
      return rotated(x, y, cx, cy, read(degrees) * radians);
    });
  }
  function edge(a, b) {
    let start, end;
    return {
      get start() { return start ??= asPoint(a); },
      get end() { return end ??= asPoint(b); },
      get length() { return distance(a, b); },
      midpoint() { return lerp(a, b, .5); }
    };
  }
  function path(source) {
    return {
      get points() {
        const list = read(source);
        return (list.points ?? list).map(p => p == null ? null : xy(p));
      }
    };
  }
  function polygon(source, triangle = false) {
    const refs = computed(() => {
      const list = read(source);
      return list.vertices ?? list;
    });
    const points = computed(() => refs().map(xy));
    let vertices, sides;
    const model = {
      get points() { return points(); },
      get vertices() {
        const list = refs();
        if (!vertices || vertices.length !== list.length) {
          // Keep existing vertex handles live when a callback replaces its list.
          vertices = Object.freeze(list.map((p, i) => triangle ? asPoint(p) : construct(() => {
            const current = refs()[i];
            return current == null ? [NaN, NaN] : xy(current);
          })));
          sides = undefined;
        }
        return vertices;
      },
      get sides() {
        const v = model.vertices, n = v.length;
        // Triangle side i is opposite vertex i. Polygon edges follow the input.
        return sides ??= Object.freeze(v.map((_, i) => {
          const j = triangle ? (i + 1) % n : i;
          return segmentModel(edge(v[j], v[(j + 1) % n]));
        }));
      },
      get perimeter() {
        const ps = points();
        let length = 0;
        for (let i = 0; i < ps.length; i++) length += distance(ps[i], ps[(i + 1) % ps.length]);
        return length;
      },
      get area() {
        // Triangulate relative to the first vertex to retain small differences
        // on diagrams far from the origin. The final area is unsigned.
        const ps = points();
        if (ps.length < 3) return 0;
        const [x, y] = ps[0];
        let sum = 0;
        for (let i = 2; i < ps.length; i++) {
          const [a, b] = ps[i - 1], [c, d] = ps[i];
          sum += (a - x) * (d - y) - (b - y) * (c - x);
        }
        return Math.abs(sum) / 2;
      }
    };
    if (triangle) model.centroid = () => construct(() => {
      const [a, b, c] = points();
      return [0, 1].map(i => a[i] / 3 + b[i] / 3 + c[i] / 3);
    });
    return model;
  }
  function angle(a, vertex, b) {
    return {
      get degrees() {
        const [x, y] = xy(vertex), [p, q] = xy(a), [r, s] = xy(b);
        const l = Math.hypot(p - x, q - y), m = Math.hypot(r - x, s - y);
        const u = (p - x) / l, v = (q - y) / l, w = (r - x) / m, z = (s - y) / m;
        return Math.abs(Math.atan2(u * z - v * w, u * w + v * z)) / radians;
      }
    };
  }
  function circle(center, radius, base = 0) {
    const origin = asPoint(center);
    return {
      get center() { return origin; },
      get radius() { return read(radius); },
      evaluate(degrees) {
        const [cx, cy] = xy(origin), r = read(radius), a = read(base) + degrees * radians;
        return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
      }
    };
  }
  function vector(source) {
    return vectorValue(computed(() => components(source)), {});
  }
  function vectorValue(get, model) {
    vectors.add(model);
    coordinates(get, model);
    return Object.defineProperties(model, {
      length: { get: () => Math.hypot(...get()) },
      dot: { value(other) {
        const [x, y] = get(), [u, v] = components(other);
        return x * u + y * v;
      } }
    });
  }
  function field(source, angle) {
    const fn = typeof source === 'function' ? source : source?.evaluate?.bind(source);
    if (!fn) throw new TypeError('Use a field function (x, y) => [dx, dy].');
    const at = (x, y) => xy(fn(x, y));
    let turn, cos, sin;
    function orient(dx, dy) {
      const a = read(angle) * radians;
      if (turn !== a) {
        turn = a;
        [cos, sin] = rotated(1, 0, 0, 0, a);
      }
      return [dx * cos - dy * sin + 0, dx * sin + dy * cos + 0];
    }
    return { at, orient, evaluate: (x, y) => orient(...at(x, y)) };
  }
  function matrix(source) {
    return {
      get rows() { return matrixRows(source); },
      get det() {
        const [[a, b], [c, d]] = matrixRows(source);
        return a * d - b * c;
      },
      apply(input) {
        const image = () => multiply(matrixRows(source), components(input));
        if (!vectors.has(input)) return construct(image);
        const get = computed(image);
        return define(vectorValue(get, get), 'vector');
      }
    };
  }

  const constructions = {
    midpoint: (a, b) => lerp(a, b, .5), lerp, rotate, distance,
    project: (p, edge) => construct(segments.project(p, edge)),
    reflect: (p, edge) => construct(segments.reflect(p, edge)),
    intersection: (a, b) => construct(segments.intersection(a, b))
  };
  return { constructions, xy, computed, point, asPoint, edge, polygon, path,
    angle, circle, vector, field, matrix, components, interpolate, fraction: segments.parameter };
}
