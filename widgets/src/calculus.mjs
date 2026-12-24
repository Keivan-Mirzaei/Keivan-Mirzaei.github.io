import { clamp, finitePoint, isWritable, pair, read } from './values.mjs';

export function checkRange(range, name) {
  if (!Array.isArray(range) || range.length !== 2 || !range.every(Number.isFinite) ||
      !Number.isFinite(range[1] - range[0]) || range[1] <= range[0]) {
    throw new RangeError('Use a finite increasing [min, max] for ' + name + '.');
  }
}

export function sampleCount(n = 320) {
  if (!Number.isInteger(n) || n < 2 || n > 10000) throw new RangeError('Use 2 to 10000 samples.');
  return n;
}

// Preserve the final endpoint even if b - a loses b.
export const lerp = (a, b, t) => t === 1 ? b : a + (b - a) * t;

// Curves and their derived quantities depend only on the current inputs.
// A renderer may sample them, but reading them never depends on a redraw.
export function curveModel(source, range, parametric) {
  checkRange(range, 'the curve parameter');
  const fn = typeof source === 'function' ? source
    : typeof source?.evaluate === 'function' ? source.evaluate.bind(source) : null;
  if (!fn) throw new TypeError('A curve needs a function of one number.');
  const evaluate = parametric ? t => {
    const p = fn(t);
    return p == null ? [NaN, NaN] : pair(p);
  } : fn;
  const position = parametric ? evaluate : t => [t, evaluate(t)];
  function parameter(ref) {
    const value = read(ref);
    if (value == null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return read(value[0]);
    // A curve point's t can differ from its x. A function always takes x.
    return parametric ? value.parameter ?? value.x : value.x ?? value.parameter;
  }
  return { evaluate, position, parameter, parametric, range: Object.freeze([...range]) };
}

// A constraint owns its parameter independently of the curve's sampling or
// projection. A drawing can animate the same underlying writable input.
export function curveParameter({ position, parameter, range: [start, end] }, initial, state) {
  if (initial === undefined) initial = lerp(start, end, .5);
  const low = Math.max(start, initial?.min ?? start), high = Math.min(end, initial?.max ?? end);
  const input = read(initial);
  if (low > high || !Number.isFinite(parameter(input))) throw new RangeError('Use a finite parameter in the curve interval.');
  const limit = t => clamp(t, low, high);
  const value = typeof initial === 'number' ? state(limit(initial)) : initial;
  const current = () => limit(parameter(value));
  const get = () => position(current());
  const writable = typeof input === 'number' && isWritable(value);
  return { low, high, value, limit, current, get, writable };
}

export function tangentModel({ position, parameter, range: [start, end] }, at) {
  function line() {
    const t = parameter(at);
    if (!Number.isFinite(t) || t < start || t > end) return;
    const h = Math.max((end - start) * 1e-5, Number.EPSILON * Math.abs(t), Number.MIN_VALUE);
    const p = position(t);
    const a = position(Math.max(start, t - h)), b = position(Math.min(end, t + h));
    if (!finitePoint(p) || !finitePoint(a) || !finitePoint(b)) return;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (dx === 0 && dy === 0) return;
    return { p, dx, dy, slope: dx === 0 ? Infinity : dy / dx };
  }
  const handle = {
    get slope() { return line()?.slope ?? NaN; },
    evaluate(x) {
      const current = line();
      if (!current || !Number.isFinite(current.slope)) return NaN;
      return current.p[1] + current.slope * (x - current.p[0]);
    }
  };
  return { line, handle };
}

export function integralModel({ evaluate, parameter }, from, to, samples = 200) {
  sampleCount(samples);
  const steps = samples + samples % 2; // Composite Simpson's rule needs an even number of intervals.
  function sample(visit) {
    const a = parameter(from), b = parameter(to);
    if (![a, b, b - a].every(Number.isFinite)) return;
    if (a === b) return { a, b };
    for (let i = 0; i <= steps; i++) {
      const t = lerp(a, b, i / steps), height = evaluate(t);
      if (!Number.isFinite(height)) return;
      visit(t, height, i);
    }
    return { a, b };
  }
  const handle = {
    get value() {
      let sum = 0;
      const limits = sample((t, height, i) => {
        sum += height * (i === 0 || i === steps ? 1 : i % 2 ? 4 : 2);
      });
      if (!limits) return NaN;
      if (limits.a === limits.b) return 0;
      const total = sum / (3 * steps) * (limits.b - limits.a);
      return Number.isFinite(total) ? total : NaN;
    }
  };
  return { sample, handle };
}
