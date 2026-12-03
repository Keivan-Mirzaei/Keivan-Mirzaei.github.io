const ridge = -0.1;
const landscapeScale = 0.9;
export const doubleWellMinimizer = 1;
export const doubleWellHeight = x => landscapeScale * (x ** 4 / 4 - ridge * x ** 3 / 3 - x ** 2 / 2 + ridge * x);
const doubleWellVelocity = x => -landscapeScale * (x + 1) * (x - ridge) * (x - doubleWellMinimizer);
export const doubleWellStep = (x, step) => x + step * doubleWellVelocity(x);

export function doubleWellBackwardStep(x, step) {
  // For the examples in the lecture, the proximal minimizer is bracketed by
  // the current point and the bottom of its valley.
  if (doubleWellVelocity(x) === 0) return x;
  const valley = x < ridge ? -1 : doubleWellMinimizer;
  let lower = Math.min(x, valley);
  let upper = Math.max(x, valley);
  for (let i = 0; i < 48; i++) {
    const y = (lower + upper) / 2;
    if (y - step * doubleWellVelocity(y) < x) lower = y;
    else upper = y;
  }
  return (lower + upper) / 2;
}

export function doubleWellFlow(start, duration) {
  const steps = Math.ceil(duration * 240);
  const dt = duration / steps;
  const positions = [start];
  for (let i = 0; i < steps; i++) {
    const x = positions[i];
    const k1 = doubleWellVelocity(x);
    const k2 = doubleWellVelocity(x + dt * k1 / 2);
    const k3 = doubleWellVelocity(x + dt * k2 / 2);
    const k4 = doubleWellVelocity(x + dt * k3);
    positions.push(x + dt * (k1 + 2 * k2 + 2 * k3 + k4) / 6);
  }
  return time => {
    const index = Math.min(Math.max(time / dt, 0), steps);
    const lower = Math.min(Math.floor(index), steps - 1);
    return positions[lower] + (index - lower) * (positions[lower + 1] - positions[lower]);
  };
}

export function pathControls(start, end) {
  const distance = end - start;
  const straightEnergy = distance ** 2;
  const excursion = 0.65;
  return {
    straight: { position: t => start + distance * t, energy: straightEnergy },
    detour: {
      position: t => start + distance * t - excursion * Math.sin(Math.PI * t),
      energy: straightEnergy + (Math.PI * excursion) ** 2 / 2
    }
  };
}

export function normalDensity(x, mean, variance) {
  return Math.exp(-((x - mean) ** 2) / (2 * variance)) / Math.sqrt(2 * Math.PI * variance);
}

export function doubleWellAverageHeight(center, spread) {
  // In the expansion about the center, the odd centered moments vanish.
  const variance = spread ** 2;
  const quadratic = (1.5 * center ** 2 - ridge * center - 0.5) * variance;
  return doubleWellHeight(center) + landscapeScale * (quadratic + 0.75 * variance ** 2);
}

export function doubleWellGibbs(start, eta) {
  const reference = y => normalDensity(y, start, 1);
  const weight = y => Math.exp(-eta * doubleWellHeight(y));
  const weighted = y => reference(y) * weight(y);
  const left = -4.5;
  const interval = 0.01;
  const cumulative = [0];
  let previous = weighted(left);
  for (let i = 1; i <= 900; i++) {
    const next = weighted(left + i * interval);
    cumulative.push(cumulative.at(-1) + interval * (previous + next) / 2);
    previous = next;
  }
  const normalizer = cumulative.at(-1);
  return {
    reference,
    weight,
    density: y => weighted(y) / normalizer,
    quantile: probability => {
      const target = probability * normalizer;
      const index = cumulative.findIndex(value => value > target);
      const fraction = (target - cumulative[index - 1]) / (cumulative[index] - cumulative[index - 1]);
      return left + interval * (index - 1 + fraction);
    }
  };
}

export function terminalWeightAverage(weight, timeRemaining) {
  if (timeRemaining === 0) return weight;
  const spread = Math.sqrt(timeRemaining);
  const offsets = Array.from({ length: 121 }, (_, i) => {
    const z = (i - 60) / 12;
    return [z * spread, normalDensity(z, 0, 1)];
  });
  const mass = offsets.reduce((total, [, probability]) => total + probability, 0);
  return y => offsets.reduce((total, [offset, probability]) => total + probability * weight(y + offset), 0) / mass;
}

export function brownianExamples(start, count, steps, seed = 4279) {
  function uniform() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + 0.5) / 2 ** 32;
  }
  return Array.from({ length: count }, () => {
    const brownian = [0];
    for (let i = 0; i < steps; i++) {
      const increment = Math.sqrt(-2 * Math.log(uniform()) / steps) * Math.cos(2 * Math.PI * uniform());
      brownian.push(brownian.at(-1) + increment);
    }
    const endpoint = brownian.at(-1);
    return {
      free: brownian.map(value => start + value),
      percentile: uniform(),
      bridge: brownian.map((value, i) => value - i / steps * endpoint)
    };
  });
}

export function simulateSteeredParticles(start, eta, count, steps, seed = 4279) {
  const dt = 1 / steps;
  const endpoints = Array.from({ length: 151 }, (_, i) => {
    const point = (i - 75) * 0.06;
    return {
      point,
      logWeight: -eta * doubleWellHeight(point),
      velocity: doubleWellVelocity(point)
    };
  });
  const logWeights = new Float64Array(endpoints.length);

  function steeringDrift(position, timeRemaining) {
    // Differentiate the heat average with respect to its starting point.
    // The result is minus eta times the slope averaged against the tilted heat kernel.
    const inverseVariance = 0.5 / timeRemaining;
    let largestLogWeight = -Infinity;
    for (let i = 0; i < endpoints.length; i++) {
      const { point, logWeight } = endpoints[i];
      const offset = point - position;
      logWeights[i] = logWeight - offset ** 2 * inverseVariance;
      largestLogWeight = Math.max(largestLogWeight, logWeights[i]);
    }
    let mass = 0;
    let velocity = 0;
    for (let i = 0; i < endpoints.length; i++) {
      const weight = Math.exp(logWeights[i] - largestLogWeight);
      mass += weight;
      velocity += weight * endpoints[i].velocity;
    }
    return eta * velocity / mass;
  }

  return brownianExamples(start, count, steps, seed).map(({ free }) => {
    const positions = [start];
    for (let i = 0; i < steps; i++) {
      const position = positions[i];
      const drift = steeringDrift(position, (steps - i) * dt);
      positions.push(position + drift * dt + (free[i + 1] - free[i]));
    }
    return positions;
  });
}
