import { define } from './identity.mjs';
import { plane } from './models.mjs';
import { state } from './signals.mjs';
import { curveModel, curveParameter, integralModel, tangentModel } from './calculus.mjs';

function createCurve(source, range, parametric) {
  const computation = curveModel(source, range, parametric);
  const data = { computation, range: computation.range };
  const curve = {
    get range() { return computation.range; },
    evaluate: computation.evaluate,
    point(initial) {
      const constraint = curveParameter(computation, initial, state);
      const point = plane.point(plane.computed(constraint.get));
      Object.defineProperty(point, 'parameter', { get: constraint.current });
      return define(point, 'curvePoint', { ...data, curve, parameter: constraint.value, constraint });
    },
    tangent(at) {
      const { handle, line } = tangentModel(computation, at);
      return define(handle, 'tangent', { ...data, curve, at, line });
    }
  };
  if (!parametric) curve.integral = (from, to, { samples = 200 } = {}) => {
    const { handle } = integralModel(computation, from, to, samples);
    return define(handle, 'integral', { ...data, curve, from, to, samples });
  };
  return define(curve, parametric ? 'parametric' : 'graph', data);
}

export function graph(fn, range = [-5, 5]) {
  return createCurve(fn, range, false);
}

export function parametric(fn, range) {
  return createCurve(fn, range, true);
}
