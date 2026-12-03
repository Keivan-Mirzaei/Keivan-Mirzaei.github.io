import {
  doubleWellHeight, doubleWellMinimizer, doubleWellFlow, doubleWellStep, doubleWellBackwardStep,
  pathControls, normalDensity, doubleWellAverageHeight, doubleWellGibbs, terminalWeightAverage,
  brownianExamples, simulateSteeredParticles
} from './lib/optimization-lecture.mjs';

const width = 600;
const defaultHeight = 345;
const colors = {
  primary: 'var(--lecture-curve)',
  secondary: 'var(--lecture-comparison)',
  tertiary: 'var(--lecture-third)',
  ink: 'var(--ink)',
  muted: 'var(--lecture-axis)',
  paper: 'var(--paper)'
};
const sample = (lo, hi, n, fn) => Array.from({ length: n + 1 }, (_, i) => {
  const x = lo + (hi - lo) * i / n;
  return [x, fn(x)];
});
const digits = (value, places = 1) => value.toFixed(places).replace('-', '−');
const pointList = points => points.map(point => point.map(coordinate => coordinate.toFixed(2)).join(',')).join(' ');

function svg(content, height = defaultHeight) {
  return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true">${content}</svg>`;
}

function dot([x, y], fill, radius = 6, faded = false) {
  return `<circle class="optimization-point${faded ? ' optimization-point-faded' : ''}" cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="${colors.paper}" stroke-width="1.5"/>`;
}

function moveDot(marker, [x, y]) {
  marker.setAttribute('cx', x);
  marker.setAttribute('cy', y);
}

function label(x, y, text, options = {}) {
  const { color = colors.muted, size = 17, align = 'start' } = options;
  return `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="400" text-anchor="${align}">${text}</text>`;
}

function plot(xDomain, yDomain, bounds) {
  const [left, top, w, h] = bounds;
  const [xmin, xmax] = xDomain;
  const [ymin, ymax] = yDomain;
  const x = value => left + w * (value - xmin) / (xmax - xmin);
  const y = value => top + h * (ymax - value) / (ymax - ymin);
  const point = ([a, b]) => [x(a), y(b)];
  const trace = (points, color, { dashed = false, size = 2.5, opacity = 1 } = {}) => (
    `<polyline points="${pointList(points.map(point))}" fill="none" stroke="${color}" stroke-width="${size}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"${dashed ? ' stroke-dasharray="6 5"' : ''}/>`
  );
  return { x, y, point, trace };
}

function minimumGuides() {
  const slide = document.querySelector('#minimum');
  const figure = slide.querySelector('.optimization-minimum');
  const guides = slide.querySelectorAll('[data-minimum-guide]');
  for (const guide of guides) {
    guide.addEventListener('click', () => {
      const focus = guide.dataset.minimumGuide;
      if (figure.dataset.focus === focus) delete figure.dataset.focus;
      else figure.dataset.focus = focus;
      for (const button of guides) {
        button.setAttribute('aria-pressed', String(figure.dataset.focus === button.dataset.minimumGuide));
      }
    });
  }
}

const landscapeDomain = [-1.52, 1.56];
const landscapeChart = plot(landscapeDomain, [-0.31, 0.235], [27, 17, 546, 255]);
const landscapeCurve = landscapeChart.trace(sample(...landscapeDomain, 220, doubleWellHeight), colors.primary, { size: 3.5 });
const axisFreeHeight = 295;
const rightWellStart = 0.17;

function updateRangeProgress(range) {
  const min = Number(range.min);
  const progress = (range.valueAsNumber - min) / (Number(range.max) - min);
  range.style.setProperty('--scrubber-progress', `${100 * progress}%`);
}

function initializePlayback(figure, draw, playbackSeconds) {
  const slide = figure.closest('section');
  const button = figure.querySelector('[data-playback]');
  const icons = button.querySelectorAll('[data-playback-icon]');
  const range = figure.querySelector('[data-range]');
  const readout = figure.querySelector('[data-readout]');
  const duration = Number(range.max);
  const rate = duration / (playbackSeconds ?? duration);
  let time = 0;
  let frame = null;
  let startedAt;

  function render(nextTime) {
    time = nextTime;
    range.valueAsNumber = time;
    updateRangeProgress(range);
    readout.value = `${digits(time, 2)} s`;
    draw(time);
  }

  function updateButton() {
    const action = frame !== null ? 'Pause' : time === duration ? 'Replay' : 'Play';
    for (const icon of icons) icon.hidden = icon.dataset.playbackIcon !== action;
    button.title = `${action} ${button.dataset.playback}`;
    button.setAttribute('aria-label', button.title);
  }

  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    updateButton();
  }

  function animate(now) {
    if (slide.closest('.reveal') && !slide.classList.contains('present')) {
      pause();
      return;
    }
    render(Math.min(duration, Math.max(0, (now - startedAt) * rate / 1000)));
    if (time === duration) pause();
    else frame = requestAnimationFrame(animate);
  }

  button.addEventListener('click', () => {
    if (frame !== null) {
      pause();
      return;
    }
    if (time === duration) render(0);
    startedAt = performance.now() - time * 1000 / rate;
    frame = requestAnimationFrame(animate);
    updateButton();
  });
  range.addEventListener('input', () => {
    render(range.valueAsNumber);
    pause();
  });
  render(range.valueAsNumber);
  updateButton();
  return {
    redraw: () => draw(time),
    reset() {
      render(0);
      pause();
    }
  };
}

function initializeFlow(figure) {
  const plotArea = figure.querySelector('[data-plot]');
  const duration = Number(figure.querySelector('[data-range]').max);
  const color = colors.tertiary;
  plotArea.innerHTML = svg(landscapeCurve
    + `<polyline data-trail fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
    + dot([0, 0], color, 8), axisFreeHeight);

  const trail = plotArea.querySelector('[data-trail]');
  const marker = plotArea.querySelector('circle');
  const positionAt = doubleWellFlow(rightWellStart, duration);
  initializePlayback(figure, time => {
    const position = positionAt(time);
    moveDot(marker, landscapeChart.point([position, doubleWellHeight(position)]));
    const points = sample(rightWellStart, position, 28, doubleWellHeight).map(landscapeChart.point);
    trail.setAttribute('points', pointList(points));
  });
}

function gradientSteps(steps, stepRule, stepSize) {
  const positions = [rightWellStart];
  for (let k = 1; k <= steps; k++) {
    positions.push(stepRule(positions[k - 1], stepSize));
  }
  const marks = positions.map((position, k) => {
    const point = landscapeChart.point([position, doubleWellHeight(position)]);
    return dot(point, colors.secondary, 8, k < steps);
  });
  return svg(landscapeCurve + marks.join(''), axisFreeHeight);
}

const descentUpdates = [];

function initializeDescent(figure, stepRule) {
  const controls = figure.querySelector('[data-step-controls]');
  const lastStep = Number(controls.dataset.stepControls);
  const back = controls.querySelector('[data-step-back]');
  const next = controls.querySelector('[data-step-next]');
  const stepSize = controls.querySelector('[data-step-size]');
  const stepSizeReadout = controls.querySelector('[data-step-size-readout]');
  const readout = controls.querySelector('[data-step-position]');
  const plotArea = figure.querySelector('[data-plot]');
  let step;

  function goToStep(target) {
    if (target < 0 || target > lastStep) return;
    step = target;
    const eta = stepSize.valueAsNumber;
    plotArea.innerHTML = gradientSteps(step, stepRule, eta);
    readout.value = `${step} / ${lastStep}`;
    stepSizeReadout.value = digits(eta, 2);
    updateRangeProgress(stepSize);
    back.setAttribute('aria-disabled', String(step === 0));
    next.setAttribute('aria-disabled', String(step === lastStep));
  }

  back.addEventListener('click', () => goToStep(step - 1));
  next.addEventListener('click', () => goToStep(step + 1));
  descentUpdates.push(value => {
    stepSize.value = value;
    goToStep(step);
  });
  stepSize.addEventListener('input', () => {
    descentUpdates.forEach(update => update(stepSize.value));
  });
  goToStep(0);
}

function initializePathComparison(figure) {
  const positionPanel = figure.querySelector('[data-path-position]');
  const landscapePanel = figure.querySelector('[data-path-landscape]');
  const choices = figure.querySelector('fieldset');
  const energy = figure.querySelector('[data-path-energy]');
  const profiles = pathControls(rightWellStart, doubleWellMinimizer);
  let control = profiles[choices.querySelector(':checked').value];

  const positionChart = plot([0, 1], [-0.24, 1.1], [64, 12, 472, 137]);
  const onLandscape = x => landscapeChart.point([x, doubleWellHeight(x)]);
  const start = positionChart.point([0, rightWellStart]);
  const end = positionChart.point([1, doubleWellMinimizer]);
  const landscapeStart = onLandscape(rightWellStart);
  const landscapeEnd = onLandscape(doubleWellMinimizer);
  const traces = `<polyline data-path-preview fill="none" stroke="${colors.secondary}" stroke-width="4" opacity=".42" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<polyline data-path-trail fill="none" stroke="${colors.secondary}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const mover = dot([0, 0], colors.secondary, 9);

  positionPanel.innerHTML = svg(traces + dot(start, colors.ink, 6) + dot(end, colors.ink, 6)
    + label(start[0], start[1] + 27, 'Start', { align: 'middle' })
    + label(end[0], end[1] + 27, 'End', { align: 'middle' }) + mover, 170);
  landscapePanel.innerHTML = svg(landscapeCurve + traces + dot(landscapeStart, colors.ink, 6)
    + dot(landscapeEnd, colors.ink, 6) + mover, axisFreeHeight);

  for (const [anchor, point] of [
    [figure.querySelector('[data-path-start]'), landscapeStart],
    [figure.querySelector('[data-path-end]'), landscapeEnd]
  ]) {
    anchor.style.left = `${100 * point[0] / width}%`;
    anchor.style.top = `${100 * (point[1] + 14) / axisFreeHeight}%`;
  }

  const panels = [
    { element: positionPanel, project: positionChart.point },
    { element: landscapePanel, project: ([, x]) => onLandscape(x) }
  ].map(({ element, project }) => ({
    project,
    preview: element.querySelector('[data-path-preview]'),
    trail: element.querySelector('[data-path-trail]'),
    marker: element.querySelector('circle:last-of-type')
  }));

  function drawPreview() {
    energy.value = digits(control.energy, 2);
    const points = sample(0, 1, 100, control.position);
    for (const panel of panels) panel.preview.setAttribute('points', pointList(points.map(panel.project)));
  }

  function draw(time) {
    const travelled = sample(0, time, 60, control.position);
    for (const panel of panels) {
      const points = travelled.map(panel.project);
      panel.trail.setAttribute('points', pointList(points));
      moveDot(panel.marker, points.at(-1));
    }
  }

  drawPreview();
  const { redraw } = initializePlayback(figure, draw, 4);
  choices.addEventListener('change', event => {
    control = profiles[event.target.value];
    drawPreview();
    redraw();
  });
}

function curve(chart, domain, fn, options = {}) {
  return chart.trace(sample(...domain, 160, fn), colors.primary, { size: 3.5, ...options });
}

function densityArea(chart, domain, density) {
  const [left, right] = domain;
  const points = [[left, 0], ...sample(...domain, 160, density), [right, 0]];
  return `<polygon points="${pointList(points.map(chart.point))}" fill="${colors.primary}" opacity=".14"/>`
    + curve(chart, domain, density);
}

const compactHeight = 205;
const compactBounds = [27, 14, 546, 175];
const compactLandscape = plot(landscapeDomain, [-0.31, 0.235], compactBounds);
const compactCurve = curve(compactLandscape, landscapeDomain, doubleWellHeight);
const proximalCost = (y, eta) => doubleWellHeight(y) + (y - rightWellStart) ** 2 / (2 * eta);
const guessCenter = Number(document.querySelector('#a-distribution').dataset.guessCenter);

function nonsmoothLandscape() {
  const domain = [-2.3, 2.6];
  const chart = plot(domain, [-0.12, 1.9], compactBounds);
  const height = x => Math.min(Math.abs(x + 1) + 0.5, Math.abs(x - 1));
  // Include both minima and the branch intersection to draw each corner exactly.
  const vertices = [domain[0], -1, -0.25, 1, domain[1]].map(x => [x, height(x)]);
  const local = chart.point([-1, height(-1)]);
  const global = chart.point([1, height(1)]);
  return svg(chart.trace(vertices, colors.primary, { size: 3.5 })
    + dot(local, colors.secondary, 9) + dot(global, colors.primary, 9), compactHeight);
}

function guessComparison(spread) {
  // Keep the same example draws as the spread changes so their positions
  // can be followed across both panels.
  const positions = spread === 0 ? [guessCenter] : [-1.45, -0.70, -0.18, 0.49, 1.29].map(z => guessCenter + z * spread);
  const density = x => normalDensity(x, guessCenter, spread ** 2);
  const peak = spread === 0 ? 0 : density(guessCenter);
  const chart = plot(landscapeDomain, [0, Math.max(1.45, peak * 1.08)], compactBounds);
  // Sample more closely around the peak for narrow bells so the curve
  // remains visible while the slider approaches zero.
  const densityDomain = [
    Math.max(landscapeDomain[0], guessCenter - 5 * spread),
    Math.min(landscapeDomain[1], guessCenter + 5 * spread)
  ];
  const bell = spread === 0 ? '' : densityArea(chart, densityDomain, density);
  const draws = positions.map(x => dot(chart.point([x, 0]), colors.secondary, 7)).join('');
  const heights = positions.map(x => dot(compactLandscape.point([x, doubleWellHeight(x)]), colors.secondary, 7)).join('');
  return [
    svg(bell + draws + label(chart.x(guessCenter), chart.y(0) + 24, String(guessCenter), { align: 'middle' }), compactHeight + 15),
    svg(compactCurve + heights, compactHeight)
  ];
}

function normalComparison(mean, spread) {
  const domain = [-6.5, 6.5];
  const chart = plot(domain, [0, 0.86], [27, 18, 546, 190]);
  const reference = x => normalDensity(x, 0, 1);
  return svg(densityArea(chart, domain, x => normalDensity(x, mean, spread ** 2))
    + chart.trace(sample(...domain, 160, reference), colors.secondary, { dashed: true, size: 3 })
    + label(chart.x(0), chart.y(0) + 26, '0', { align: 'middle' }), 245);
}

const etaRanges = [...document.querySelectorAll('[data-shared-eta]')];
let gibbsEta = etaRanges[0].valueAsNumber;
let gibbs = doubleWellGibbs(rightWellStart, gibbsEta);
const etaUpdates = [];

function gibbsComparison(showMode) {
  const mode = doubleWellBackwardStep(rightWellStart, gibbsEta);
  const densityRange = [0, 1.08 * Math.max(gibbs.density(mode), 0.42)];
  const densityChart = plot(landscapeDomain, densityRange, compactBounds);
  const density = densityArea(densityChart, landscapeDomain, gibbs.density);
  if (showMode) {
    const cost = y => proximalCost(y, gibbsEta);
    const objective = plot(landscapeDomain, [-0.31, cost(landscapeDomain[0]) + 0.05], compactBounds);
    return [
      svg(curve(objective, landscapeDomain, cost) + dot(objective.point([mode, cost(mode)]), colors.secondary, 8), compactHeight),
      svg(density + dot(densityChart.point([mode, gibbs.density(mode)]), colors.secondary, 8), compactHeight)
    ];
  }
  return [
    svg(compactCurve, compactHeight),
    svg(density + densityChart.trace(sample(...landscapeDomain, 100, gibbs.reference), colors.secondary, { dashed: true, size: 3 }), compactHeight)
  ];
}

function initializeRandomPaths(figure) {
  const area = figure.querySelector('[data-plot]');
  const choices = figure.querySelector('fieldset');
  const steps = 100;
  const drifts = { free: 0, left: -0.75, right: 0.75 };
  const [minX, maxX] = landscapeDomain;
  const margin = 0.08;
  // Use illustrative paths that stay under the objective plot for all three drifts.
  const freePaths = brownianExamples(rightWellStart, 24, steps)
    .map(({ free }) => free)
    .filter(path => path.every((x, step) => {
      const time = step / steps;
      return x + drifts.left * time >= minX + margin && x + drifts.right * time <= maxX - margin;
    }))
    .slice(0, 8);
  const pathsByChoice = Object.fromEntries(Object.entries(drifts).map(([choice, drift]) => [
    choice,
    freePaths.map(path => path.map((x, index) => x + drift * index / steps))
  ]));
  const left = 60;
  const plotWidth = 486;
  const finish = 127;
  const bottom = 310;
  const objective = plot(landscapeDomain, [-0.31, 0.235], [left, 14, plotWidth, 85]);
  const chart = plot(landscapeDomain, [0, 1], [left, finish, plotWidth, bottom - finish]);
  const start = chart.point([rightWellStart, 0]);

  const tracks = freePaths.map(() =>
    '<polyline fill="none" stroke="currentColor" stroke-width="2.5" opacity=".58" stroke-linecap="round" stroke-linejoin="round"/>'
  ).join('');
  const particles = freePaths.map(() => dot(start, 'currentColor', 4)).join('');
  const terminalDots = freePaths.map(() => dot(start, colors.secondary, 4)).join('');
  area.style.color = colors.primary;
  area.innerHTML = svg(
    `${curve(objective, landscapeDomain, doubleWellHeight)}
    <g data-path-objective-points visibility="hidden">${terminalDots}</g>
    <path d="M${left} ${finish}h${plotWidth}" stroke="${colors.ink}" stroke-opacity=".2" stroke-dasharray="4 5"/>
    <path d="M39 293V146m-4 5 4-5 4 5" stroke="${colors.ink}" stroke-opacity=".5" fill="none"/>
    <g data-path-trails>${tracks}</g>
    <g data-path-particles>${particles}</g>`
    + dot(start, colors.ink, 6)
    + label(41, 55, 'G', { align: 'end' })
    + label(49, finish + 4, 't = 1', { align: 'end', size: 14 })
    + label(49, bottom + 4, 't = 0', { align: 'end', size: 14 })
    + label(start[0], bottom + 24, 'x₀', { align: 'middle', size: 20 }), 344
  );

  const trails = [...area.querySelectorAll('[data-path-trails] polyline')];
  const markers = [...area.querySelectorAll('[data-path-particles] circle')];
  const objectivePoints = area.querySelector('[data-path-objective-points]');
  const costDots = [...objectivePoints.querySelectorAll('circle')];

  function draw(time) {
    const paths = pathsByChoice[choices.querySelector(':checked').value];
    const current = time * steps;
    const index = Math.min(steps - 1, Math.floor(current));
    const fraction = current - index;
    objectivePoints.setAttribute('visibility', time === 1 ? 'visible' : 'hidden');
    paths.forEach((path, i) => {
      const x = path[index] + fraction * (path[index + 1] - path[index]);
      const position = chart.point([x, time]);
      const trace = path.slice(0, index + 1).map((sampleX, step) => chart.point([sampleX, step / steps]));
      trails[i].setAttribute('points', pointList([...trace, position]));
      moveDot(markers[i], position);

      const terminalX = path[steps];
      moveDot(costDots[i], objective.point([terminalX, doubleWellHeight(terminalX)]));
    });
  }

  const { reset } = initializePlayback(figure, draw, 4);
  choices.addEventListener('change', reset);
}

function initializeSteeringLab(figure) {
  const slide = figure.closest('section');
  const area = figure.querySelector('[data-plot]');
  const eta = figure.querySelector('[data-shared-eta]');
  const bestOutput = slide.querySelector('[data-lab-best]');
  const gapOutput = slide.querySelector('[data-lab-gap]');
  const minimum = doubleWellHeight(doubleWellMinimizer);
  const steps = 120;
  const left = 58;
  const plotWidth = 504;
  const top = 12;
  const densityTop = 128;
  const finish = 208;
  const bottom = 383;
  let seed = 4279;
  let run;
  let finished;

  function samplePaths() {
    const paths = simulateSteeredParticles(rightWellStart, gibbsEta, 12, steps, seed);
    const positions = paths.flat();
    const endpoints = paths.map(path => path[steps]);
    const best = endpoints.reduce((a, b) => doubleWellHeight(a) <= doubleWellHeight(b) ? a : b);
    const bestHeight = doubleWellHeight(best);
    const domain = [Math.min(-2, ...positions) - 0.08, Math.max(2, ...positions) + 0.08];
    const chart = plot(domain, [0, 1], [left, finish, plotWidth, bottom - finish]);
    const objective = plot(domain, [minimum - 0.04, Math.max(0.23, bestHeight + 0.08)], [left, top, plotWidth, 98]);
    const densityPeak = Math.max(...sample(...domain, 160, gibbs.density).map(([, height]) => height));
    const density = plot(domain, [0, Math.max(0.75, densityPeak * 1.08)], [left, densityTop, plotWidth, finish - densityTop]);
    const start = chart.point([rightWellStart, 0]);
    const target = objective.point([doubleWellMinimizer, minimum]);
    const trails = paths.map(() => `<polyline fill="none" stroke="${colors.primary}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity=".38"/>`).join('');
    const particles = paths.map(() => dot(start, colors.primary, 4)).join('');

    area.innerHTML = svg(`
      <defs><clipPath id="steering-lab-landscape"><rect x="${left}" y="${top}" width="${plotWidth}" height="104"/></clipPath></defs>
      <g clip-path="url(#steering-lab-landscape)">${curve(objective, domain, doubleWellHeight)}</g>
      <circle class="optimization-point" cx="${target[0]}" cy="${target[1]}" r="8" fill="${colors.paper}" stroke="${colors.primary}" stroke-width="2.5"/>
      <g data-lab-density>${densityArea(density, domain, gibbs.density)}</g>
      <path d="M${left} ${finish}h${plotWidth}" stroke="${colors.muted}" stroke-opacity=".4" stroke-dasharray="4 5"/>
      <path d="M34 ${bottom - 20}V${finish + 20}m-4 5 4-5 4 5" fill="none" stroke="${colors.muted}"/>
      <g data-lab-trails>${trails}</g>
      <g data-lab-particles>${particles}</g>
      <g data-lab-finish visibility="hidden">
        ${dot(objective.point([best, bestHeight]), colors.secondary, 5.5)}
        ${dot(chart.point([best, 1]), colors.secondary, 5.5)}
      </g>`
      + dot(start, colors.ink, 5.5)
      + label(43, 53, 'G', { align: 'end' })
      + label(left + 2, densityTop + 14, 'Gibbs density')
      + label(47, finish + 5, 't = 1', { align: 'end' })
      + label(47, bottom + 5, 't = 0', { align: 'end' })
      + label(start[0], bottom + 23, 'x₀', { align: 'middle', size: 20 }), 413);

    run = {
      best, bestHeight, chart, paths,
      trails: area.querySelectorAll('[data-lab-trails] polyline'),
      markers: area.querySelectorAll('[data-lab-particles] circle'),
      result: area.querySelector('[data-lab-finish]')
    };
    finished = undefined;
    updateRangeProgress(eta);
  }

  function draw(time) {
    const { paths, chart, trails, markers } = run;
    const step = time * steps;
    const index = Math.min(steps - 1, Math.floor(step));
    paths.forEach((path, i) => {
      const x = path[index] + (step - index) * (path[index + 1] - path[index]);
      const point = chart.point([x, time]);
      const trace = path.slice(0, index + 1).map((position, j) => chart.point([position, j / steps]));
      trails[i].setAttribute('points', pointList([...trace, point]));
      moveDot(markers[i], point);
    });

    if (finished === (time === 1)) return;
    finished = time === 1;
    run.result.setAttribute('visibility', finished ? 'visible' : 'hidden');
    const gap = run.bestHeight - minimum;
    bestOutput.textContent = finished ? digits(run.best, 3) : '—';
    gapOutput.textContent = finished ? (gap < 0.00005 ? '< 0.0001' : digits(gap, 4)) : '—';
  }

  samplePaths();
  const { reset } = initializePlayback(figure, draw, 4);
  function refresh() {
    samplePaths();
    reset();
  }
  etaUpdates.push(refresh);
  figure.querySelector('[data-lab-resample]').addEventListener('click', () => {
    seed += 1;
    refresh();
  });
}

function heatChart(timeRemaining) {
  const domain = [-2.1, 2.1];
  const chart = plot(domain, [0, gibbs.weight(doubleWellMinimizer) * 1.08], [27, 16, 546, 245]);
  const heat = terminalWeightAverage(gibbs.weight, timeRemaining);
  return svg(chart.trace(sample(...domain, 160, gibbs.weight), colors.secondary, { dashed: true, size: 3 })
    + curve(chart, domain, heat)
    + dot(chart.point([rightWellStart, heat(rightWellStart)]), colors.primary, 7), 278);
}

const demos = {
  limitations: { draw: nonsmoothLandscape },
  kl: {
    draw: normalComparison,
    detail: (mean, spread) => {
      const varianceOffset = spread ** 2 - 1;
      const divergence = (mean ** 2 + (varianceOffset - Math.log1p(varianceOffset))) / 2;
      const readout = divergence > 0 && divergence < 0.0005 ? '< 0.001' : digits(divergence, 3);
      return `KL divergence ${readout} nats`;
    }
  },
  guess: {
    draw: guessComparison,
    readout: value => value > 0 && value < 0.01 ? '< 0.01' : digits(value, 2),
    detail: value => `Average cost ${digits(doubleWellAverageHeight(guessCenter, value), 2)}`
  },
  gibbs: { draw: () => gibbsComparison(false) },
  mode: {
    draw: () => gibbsComparison(true),
    detail: () => `Shared location ${digits(doubleWellBackwardStep(rightWellStart, gibbsEta), 2)}`
  },
  heat: {
    draw: heatChart,
    detail: value => {
      const heat = terminalWeightAverage(gibbs.weight, value);
      const slope = (heat(rightWellStart + 0.001) - heat(rightWellStart - 0.001)) / 0.002;
      return Math.abs(slope) < 1e-8 ? 'At the dot: no drift' : `At the dot: steer ${slope > 0 ? 'right' : 'left'}`;
    }
  }
};

minimumGuides();
for (const figure of document.querySelectorAll('[data-demo]')) {
  if (figure.dataset.demo === 'flow') {
    initializeFlow(figure);
    continue;
  }
  if (figure.dataset.demo === 'path') {
    initializePathComparison(figure);
    continue;
  }
  if (figure.dataset.demo === 'random-paths') {
    initializeRandomPaths(figure);
    continue;
  }
  if (figure.dataset.demo === 'steering-lab') {
    initializeSteeringLab(figure);
    continue;
  }
  if (figure.dataset.demo === 'forward' || figure.dataset.demo === 'backward') {
    initializeDescent(figure, figure.dataset.demo === 'forward' ? doubleWellStep : doubleWellBackwardStep);
    continue;
  }
  const { draw, detail, readout: format = value => digits(value, 2) } = demos[figure.dataset.demo];
  const ranges = [...figure.querySelectorAll('[data-range]')];
  const readouts = [...figure.querySelectorAll('[data-readout]')];
  const detailOutput = figure.querySelector('[data-detail]');
  const plotArea = figure.querySelector('[data-plot]');
  const secondPlot = figure.querySelector('[data-second-plot]');
  function render() {
    const values = ranges.map(range => range.valueAsNumber);
    const content = draw(...values);
    if (secondPlot) [plotArea.innerHTML, secondPlot.innerHTML] = content;
    else plotArea.innerHTML = content;
    ranges.forEach((range, i) => {
      readouts[i].value = format(values[i]);
      updateRangeProgress(range);
    });
    if (detailOutput && detail) detailOutput.value = detail(...values);
  }
  const sharesEta = ranges.some(range => etaRanges.includes(range));
  for (const range of ranges) {
    if (!etaRanges.includes(range)) range.addEventListener('input', render);
  }
  if (sharesEta || figure.dataset.demo === 'heat') etaUpdates.push(render);
  render();
}

for (const range of etaRanges) {
  range.addEventListener('input', () => {
    gibbsEta = range.valueAsNumber;
    gibbs = doubleWellGibbs(rightWellStart, gibbsEta);
    for (const slider of etaRanges) slider.value = range.value;
    for (const readout of document.querySelectorAll('[data-eta-value]')) readout.value = digits(gibbsEta, 2);
    for (const update of etaUpdates) update();
  });
}

const themePicker = document.querySelector('[data-lecture-theme-picker]');
const preview = new URLSearchParams(location.search).get('theme');
if (themePicker && preview !== null) {
  const themes = [...themePicker.options].map(option => option.value);
  const initialTheme = themes.includes(preview) ? preview : (document.body.dataset.lectureTheme ?? themes[0]);
  document.body.dataset.lectureTheme = initialTheme;
  themePicker.value = initialTheme;
  themePicker.hidden = false;
  themePicker.addEventListener('change', () => {
    document.body.dataset.lectureTheme = themePicker.value;
    const url = new URL(location.href);
    url.searchParams.set('theme', themePicker.value);
    history.replaceState(history.state, '', url);
  });
}
