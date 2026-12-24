// Axes share the geometry scene's projection. A point on a graph can therefore
// be used wherever a regular point is accepted, including in a construction.
import { setAttribute, styleable } from './parts.mjs';
import { createLegend } from './legend.mjs';
import { labelText } from './math.mjs';
import { onDispose } from './lifetime.mjs';
import { clamp, finitePoint as finite } from './values.mjs';
import { checkRange, integralModel, lerp, sampleCount } from './calculus.mjs';
import { drawingLayers, syncViewport } from './order.mjs';
import { present } from './presentation.mjs';

const exact = n => String(n).replace(/-/g, '−');
const print = n => {
  const rounded = Number(n.toPrecision(5));
  return exact(Number.isFinite(rounded) ? rounded : n);
};

export { checkRange };

export function axis(range, { label = '', ticks = false, format = print } = {}, name, grid, intervals = 6) {
  checkRange(range, 'the ' + name + ' axis');
  const [min, max] = range, span = max - min;
  // A grid can use automatic positions without printing any numbers.
  const showTicks = ticks !== false;
  if (!showTicks) ticks = grid ? true : [];
  if (ticks === true) {
    const target = span / intervals;
    const unit = Math.max(Number.MIN_VALUE, 10 ** Math.floor(Math.log10(target)));
    const step = unit * [1, 2, 5, 10].find(n => n * unit >= target);
    const start = Math.ceil(min / step - 1e-10);
    const count = Math.min(8, Math.floor(max / step + 1e-10) - start + 1);
    ticks = Array.from({ length: count }, (_, i) => {
      const n = (start + i) * step;
      const rounded = Number(n.toPrecision(14));
      return Math.abs(rounded - n) < step / 2 ? rounded : n;
    });
  }
  if (!Array.isArray(ticks) || !ticks.every(Number.isFinite) || typeof format !== 'function') {
    throw new TypeError('Use true, false or a list of finite ticks and a format function on the ' + name + ' axis.');
  }
  const values = [...new Set(ticks)].filter(n => min <= n && n <= max).sort((a, b) => a - b);
  const marks = showTicks ? values.map(n => ({ n, text: String(format(n)) })) : [];
  // A narrow interval far from zero can round every tick to the same label.
  if (format === print && marks.some((mark, i) => i && mark.text === marks[i - 1].text)) {
    format = exact;
    for (const mark of marks) mark.text = format(mark.n);
  }
  const lines = grid ? values.filter(n => n !== 0) : [];
  if (min <= 0 && max >= 0) lines.unshift(0);
  return { min, max, span, label, marks, lines, print: format };
}

// Leave room for a 44px target and its focus ring at both ends of either axis.
export function axisInsets(x, y, width) {
  const longest = y.marks.reduce((max, t) => Math.max(max, t.text.length), 0);
  return [
    Math.min(width * .36, Math.max(24, (x.marks[0]?.text.length ?? 0) * 5 + 4,
      10 + longest * 10)),
    Math.min(width * .24, Math.max(24, (x.marks.at(-1)?.text.length ?? 0) * 5 + 4)),
    y.label ? 26 : 24,
    x.label && x.marks.length ? 46 : x.label || x.marks.length ? 26 : 24
  ];
}

export function drawAxes(x, y, project, make) {
  const [left, top] = project([x.min, y.max]), [right, bottom] = project([x.max, y.min]);
  const axisColor = 'var(--widget-axis, currentColor)';
  const gridColor = 'var(--widget-grid, currentColor)';
  function text(part, value, px, py, anchor = 'middle') {
    const title = part === 'axis-label';
    const el = make('text', part, { x: px, y: py, 'text-anchor': anchor,
      'font-weight': title ? 550 : 400 });
    el.textContent = value;
  }
  for (const horizontal of [true, false]) {
    const config = horizontal ? x : y;
    const position = n => project(horizontal ? [n, 0] : [0, n]);
    for (const n of config.lines) {
      const [px, py] = position(n);
      make('line', n === 0 ? 'axis' : 'grid', {
        x1: horizontal ? px : left, x2: horizontal ? px : right,
        y1: horizontal ? top : py, y2: horizontal ? bottom : py,
        stroke: n === 0 ? axisColor : gridColor
      });
    }
    let edge = -Infinity;
    for (const { n, text: tick } of config.marks) {
      const [px, py] = position(n);
      const pos = horizontal ? px : -py;
      const half = horizontal ? tick.length * 5 : 8;
      if (pos - half < edge + 6) continue;
      edge = pos + half;
      if (horizontal) text('tick', tick, px, bottom + 19);
      else text('tick', tick, left - 8, py + 5, 'end');
    }
  }
  if (x.label) text('axis-label', x.label, (left + right) / 2, bottom + (x.marks.length ? 39 : 19));
  if (y.label) text('axis-label', y.label, left, top - 10, 'start');
  return { left, top, width: right - left, height: bottom - top };
}

// Keep extreme finite coordinates within SVG's numeric range.
export const pixel = n => clamp(n, -1e7, 1e7).toFixed(2);

// Intersect p + u (dx,dy) with both axis intervals. Using the direction
// rather than a slope keeps a vertical tangent drawable in either view.
export function clipTangent(line, x, y) {
  if (!line) return;
  const { p, dx, dy } = line;
  let lo = -Infinity, hi = Infinity;
  for (const [config, origin, delta] of [[x, p[0], dx], [y, p[1], dy]]) {
    if (delta === 0) {
      if (origin < config.min || origin > config.max) return;
      continue;
    }
    const u = (config.min - origin) / delta, v = (config.max - origin) / delta;
    lo = Math.max(lo, Math.min(u, v));
    hi = Math.min(hi, Math.max(u, v));
  }
  const sample = u => [p[0] + u * dx, p[1] + u * dy];
  if (lo <= hi) return [sample(lo), sample(hi)];
}

// Both kinds of plot resample live functions on every redraw. Cache only the
// projected SVG commands, so moving a point along a fixed curve costs no DOM work.
export function curveRenderer(path, sample, project, ySpan, fn) {
  const vertices = [], commands = [];
  let changed = true;
  return count => {
    let previous, length = 0;
    for (let i = 0; i <= count; i++) {
      const p = sample(i, count);
      if (!finite(p)) { previous = null; continue; }
      let op = previous ? 'L' : 'M';
      // Don't join opposite branches of a vertical pole such as 1/x.
      if (previous && fn && Math.abs(previous[1] - p[1]) > ySpan / 2) {
        const mid = fn(previous[0] + (p[0] - previous[0]) / 2);
        if (!Number.isFinite(mid) || mid < Math.min(previous[1], p[1]) || mid > Math.max(previous[1], p[1])) op = 'M';
      }
      const [x, y] = project(p);
      const last = vertices[length] ??= {};
      if (last.x !== x || last.y !== y || last.op !== op) {
        if (last.x !== x) last.px = pixel(x);
        if (last.y !== y) last.py = pixel(y);
        last.x = x;
        last.y = y;
        last.op = op;
        commands[length] = op + last.px + ' ' + last.py;
        changed = true;
      }
      length++;
      previous = p;
    }
    if (changed || length !== commands.length) {
      vertices.length = commands.length = length;
      path.setAttribute('d', commands.join(' '));
      changed = false;
    }
    return vertices[length - 1];
  };
}

// Use a coarse search followed by refinement in parameter space. At a crossing,
// favor the current branch when two samples coincide.
function nearestParameter(position, x, y, low, high, current) {
  function distance(t) {
    const p = position(t);
    return finite(p) ? Math.hypot(p[0] - x, p[1] - y) : Infinity;
  }
  let best = current, error = distance(best), step = (high - low) / 128;
  function tryAt(t) {
    const d = distance(t);
    if (d < error || (d === error && Math.abs(t - current) < Math.abs(best - current))) {
      best = t;
      error = d;
    }
  }
  for (let i = 0; i <= 128; i++) tryAt(lerp(low, high, i / 128));
  for (let i = 0; i < 18; i++) {
    step /= 2;
    const center = best;
    tryAt(Math.max(low, center - step));
    tryAt(Math.min(high, center + step));
  }
  return best;
}

// Each axes instance owns the projection and limits of its drawing. Drawing
// a constrained point, tangent or integral never creates its parent graph.
const renderers = new WeakMap();
export function renderGraph(axes, info, options = {}) {
  const render = renderers.get(axes);
  if (!render) throw new TypeError('Use axes created by s.axes() for a graph.');
  return render(info, options);
}

export function createAxes(context, xRange, yRange, options = {}) {
  const { make, makePoint, regions, project, stroke, watch, attrs, accent, highlight } = context;
  const addLabel = createLegend(regions.parentNode, options);
  const x = axis(xRange, options.x, 'x', options.grid), y = axis(yRange, options.y, 'y', options.grid);
  const visible = p => finite(p) && p[0] >= x.min && p[0] <= x.max && p[1] >= y.min && p[1] <= y.max;
  const grid = make('g', 'axes', null, { 'aria-hidden': 'true' });
  // Nested SVG clips curves and fills to the axes without global clip IDs.
  const viewport = make('svg', 'plot-marks', null, { overflow: 'hidden', 'pointer-events': 'none' });
  const areas = make('g', 'integrals', viewport);
  const curves = make('g', 'curves', viewport);
  drawingLayers(regions.parentNode, viewport, areas, curves);
  const insets = width => axisInsets(x, y, width);
  function draw() {
    grid.replaceChildren();
    const { left, top, width, height } = drawAxes(x, y, project,
      (tag, part, attributes) => make(tag, part, grid, attributes));
    attrs(viewport, { x: left, y: top, width, height, viewBox: [left, top, width, height].join(' ') });
    syncViewport(viewport);
  }
  context.layout(xRange, yRange, { label: options.label ?? 'Coordinate axes', maxHeight: options.maxHeight }, insets, draw);
  regions.prepend(grid, viewport);

  function path(layer, part, color, style) {
    const el = make('path', part, layer, stroke(color, style));
    // The nested plot layers are separate from the geometry mark layers.
    // A failing first sample must also release the unfinished path.
    onDispose(() => el.remove());
    if (style.label) attrs(el, { role: 'img', 'aria-label': labelText(el.ownerDocument, style.label) });
    return el;
  }
  function attach(mark) {
    return context.register(present({}, mark), [mark]);
  }
  function watchPath(mark, render) {
    watch(() => setAttribute(mark, 'd', render() ?? ''));
  }
  const vertex = p => project(p).map(pixel).join(' ');

  function drawPoint(model, constraint, name, opts, value = constraint.value) {
    const { position, parameter, range: [start, end], parametric } = model;
    const { low, high, current, get, limit, writable } = constraint;
    function move(t) {
      t = limit(t);
      // A drag toward an offscreen value stops at the visible boundary.
      if (!visible(position(t))) {
        let inner = current();
        for (let i = 0; i < 20; i++) {
          const mid = lerp(inner, t, .5);
          if (visible(position(mid))) inner = mid;
          else t = mid;
        }
        t = inner;
      }
      value.value = t;
    }
    const motion = writable ? {
      bindings: [value],
      step: opts.step ?? (value.step > 0 ? value.step : (end - start) / 100),
      stop: () => value.stop?.(),
      move: (px, py) => move(parametric ? nearestParameter(position, px, py, low, high, current()) : px),
      nudge: (dx, dy) => move(current() + dx + dy),
      aria: p => ({ 'aria-valuemin': low, 'aria-valuemax': high,
        'aria-valuenow': current(), 'aria-valuetext': p.map(print).join(', ') })
    } : null;
    const mark = makePoint(name, get, opts, motion, { visible });
    if (motion && value.to) mark.moveTo = (t, timing) => () => value.to(limit(parameter(t)), timing);
    return mark;
  }

  function drawTangent(line, opts) {
    const mark = path(curves, 'tangent', highlight, opts);
    watchPath(mark, () => {
      const ends = clipTangent(line(), x, y);
      if (ends) return 'M' + vertex(ends[0]) + 'L' + vertex(ends[1]);
    });
    return attach(mark);
  }

  function drawIntegral(sample, opts) {
    const color = opts.color ?? 'var(--widget-area, #487a5d)';
    const area = path(areas, 'integral', color, {
      width: 0, fill: color, opacity: 'var(--widget-area-opacity, .14)', ...opts
    });
    watchPath(area, () => {
      const commands = [];
      const limits = sample((t, height) => commands.push('L' + vertex([t, height])));
      if (!limits || !commands.length) return;
      return 'M' + vertex([limits.a, 0]) + ' ' + commands.join(' ') + 'L' + vertex([limits.b, 0]) + 'Z';
    });
    return attach(area);
  }

  function curve(model, style) {
    const { evaluate, position, range: [start, end], parametric } = model;
    const count = sampleCount(style.samples);
    const graph = path(curves, 'curve', accent, { width: 'var(--widget-curve-width, 2.75)', ...style });
    const updateLabel = addLabel?.(graph, style, parametric ? t => evaluate(t)?.[1] : evaluate);
    const render = curveRenderer(graph, i => position(lerp(start, end, i / count)), project, y.span, !parametric && evaluate);
    watch(() => {
      const end = render(count);
      updateLabel?.(end?.y);
    });

    return attach(graph);
  }

  renderers.set(grid, (info, style) => {
    const { kind, computation } = info;
    if (kind === 'graph' || kind === 'parametric') return curve(computation, style);
    if (kind === 'curvePoint') {
      return drawPoint(computation, info.constraint, style.label ?? '', style, info.parameter);
    }
    if (kind === 'tangent') return drawTangent(info.line, style);
    if (kind === 'integral') {
      const { sample } = integralModel(computation, info.from, info.to, style.samples ?? info.samples);
      return drawIntegral(sample, style);
    }
    throw new TypeError('Expected a graph, curve, tangent, integral or curve point.');
  });
  return styleable(grid);
}
