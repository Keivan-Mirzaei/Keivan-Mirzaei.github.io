import { observeWidth } from './resize.mjs';
import { dragPoint } from './drag.mjs';
import { createLegend } from './legend.mjs';
import { labelText } from './math.mjs';
import { pointStyle, setAttribute } from './parts.mjs';
import { drawingLayers, syncViewport } from './order.mjs';
import { present } from './presentation.mjs';
import { lerp, sampleCount } from './calculus.mjs';
import { plane } from './models.mjs';
import { onDispose } from './lifetime.mjs';
import { axis, axisInsets, clipTangent, curveRenderer, drawAxes, pixel } from './axes.mjs';
import { clamp, finitePoint } from './values.mjs';

export function createPlot(api, options = {}) {
  const doc = api.root.ownerDocument;
  const make = (tag, part, attrs = {}) => {
    const el = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    el.setAttribute('class', part);
    el.setAttribute('part', part);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  };

  function parseAxis(config, name) {
    if (Array.isArray(config)) config = { range: config };
    // Keep the compact plot's four-interval scale and tolerant tick filtering.
    const [min, max] = config?.range ?? [-5, 5];
    let ticks = config?.ticks ?? false;
    if (typeof ticks !== 'boolean') ticks = Array.from(ticks).filter(Number.isFinite);
    return axis([min, max], { label: config?.label, ticks, format: config?.format ?? undefined }, name, options.grid, 4);
  }

  const x = parseAxis(options.x, 'x');
  const y = parseAxis(options.y, 'y');
  const graph = make('svg', 'plot', { role: 'group', 'aria-label': options.label ?? 'Coordinate plot' });
  const addLabel = createLegend(graph, options);
  graph.style.cssText = 'display:block;width:100%;max-width:100%;height:auto';
  const axes = make('g', 'axes', { 'aria-hidden': 'true' });
  // Clip data, but leave interactive targets and focus rings above the frame.
  const marks = make('svg', 'marks', { overflow: 'hidden' });
  graph.append(axes, marks);
  drawingLayers(graph, marks);
  api.root.append(graph);
  let left, top, width, height, frameWidth;
  const sx = n => (n - x.min) / x.span * width;
  const sy = n => (y.max - n) / y.span * height;
  const drawMarks = new Set();
  function watch(draw) {
    api.watch(draw);
    drawMarks.add(draw);
    onDispose(() => drawMarks.delete(draw));
  }
  function drawing(tag, part, attributes) {
    const element = make(tag, part, attributes);
    onDispose(() => element.remove());
    return element;
  }
  function attach(element, target = element) {
    return api.register(present({}, element, target), [element]);
  }
  function axisMark(tag, part, attrs) {
    const el = make(tag, part, attrs);
    axes.append(el);
    return el;
  }
  function resize(containerWidth) {
    if (!(containerWidth > 0)) return;
    const nextWidth = Math.max(160, Math.round(containerWidth));
    if (nextWidth === frameWidth) return;
    frameWidth = nextWidth;
    let right, bottom;
    [left, right, top, bottom] = axisInsets(x, y, frameWidth);
    width = frameWidth - left - right;
    height = Math.round(clamp(width * .5, 138, 260));
    graph.setAttribute('viewBox', [0, 0, frameWidth, top + height + bottom].join(' '));
    marks.setAttribute('x', left);
    marks.setAttribute('y', top);
    marks.setAttribute('width', width);
    marks.setAttribute('height', height);
    syncViewport(marks);
    axes.replaceChildren();
    drawAxes(x, y, ([a, b]) => [left + sx(a), top + sy(b)], axisMark);
    for (const draw of drawMarks) draw();
  }
  resize(graph.clientWidth || 500);
  api.onConnect(() => observeWidth(graph, resize));

  function nameMark(node, text) {
    if (!text) return;
    text = labelText(doc, text);
    node.setAttribute('aria-label', text);
    const title = make('title', 'mark-title');
    title.textContent = text;
    node.append(title);
  }
  function pathMark(part, opts) {
    const path = drawing('path', part, {
      fill: opts.fill ?? 'none', stroke: opts.color ?? 'var(--widget-curve, var(--widget-accent, #285b46))',
      'stroke-width': opts.width ?? (part === 'curve' ? 'var(--widget-curve-width, 2.5)' : 2.5),
      'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      'pointer-events': 'none', role: 'img'
    });
    if (opts.dash) path.setAttribute('stroke-dasharray', opts.dash === true ? '8 5' : String(opts.dash));
    nameMark(path, opts.label);
    marks.append(path);
    return path;
  }
  const vertex = (a, b) => pixel(sx(a)) + ' ' + pixel(sy(b));
  function curve(model, opts, info) {
    const { line: tangent, computation } = info;
    const { evaluate, position, range, parametric } = tangent ? model : computation;
    const count = opts.samples !== undefined ? sampleCount(opts.samples) : undefined;
    const path = pathMark(tangent ? 'tangent' : 'curve', opts);
    const updateLabel = addLabel?.(path, opts, parametric ? t => evaluate(t)?.[1] : evaluate);
    let ends;
    const sample = tangent ? i => ends?.[i] : (i, n) => position(lerp(range[0], range[1], i / n));
    const render = curveRenderer(path, sample, ([a, b]) => [sx(a), sy(b)], y.span,
      !parametric && !tangent && evaluate);
    watch(() => {
      if (tangent) ends = clipTangent(tangent(), x, y);
      const end = render(tangent ? 1 : count ?? Math.ceil(clamp(width, 120, 720)));
      updateLabel?.(end && top + end.y);
    });
    return attach(path);
  }
  function line(model, opts) {
    const path = pathMark('line', opts);
    watch(() => {
      const commands = [];
      let connected = false;
      for (const p of model.points) {
        if (p && finitePoint(p)) {
          commands.push((connected ? 'L' : 'M') + vertex(p[0], p[1]));
          connected = true;
        } else {
          if (connected && opts.closed) commands.push('Z');
          connected = false;
        }
      }
      if (connected && opts.closed) commands.push('Z');
      setAttribute(path, 'd', commands.join(' '));
    });
    return attach(path);
  }
  function rectangles(model, opts) {
    const color = opts.color ?? 'var(--widget-area, #487a5d)';
    const group = drawing('g', 'rectangles', {
      fill: color, stroke: color, 'fill-opacity': opts.opacity ?? 'var(--widget-area-opacity, .14)',
      'stroke-width': opts.width ?? 1.2, 'pointer-events': 'none', role: 'img'
    });
    nameMark(group, opts.label);
    const bars = make('g', 'bars');
    group.append(bars);
    // The areas belong behind the function and its point markers.
    marks.prepend(group);
    const rects = [];
    watch(() => {
      let used = 0;
      for (const [x0, y0, x1, y1] of model.boxes) {
        const lo = Math.max(x.min, Math.min(x0, x1)), hi = Math.min(x.max, Math.max(x0, x1));
        const low = Math.max(y.min, Math.min(y0, y1)), high = Math.min(y.max, Math.max(y0, y1));
        if (lo >= hi || low >= high) continue;
        const left = sx(lo), top = sy(high);
        if (used === rects.length) {
          const node = make('rect', 'rectangle');
          bars.append(node);
          rects.push({ node });
        }
        const rect = rects[used++];
        const bounds = { x: left, y: top, width: sx(hi) - left, height: sy(low) - top };
        for (const key in bounds) {
          if (bounds[key] === rect[key]) continue;
          rect[key] = bounds[key];
          rect.node.setAttribute(key, rect[key]);
        }
      }
      while (rects.length > used) rects.pop().node.remove();
    });
    return attach(group);
  }

  function point(model, opts, source) {
    const get = () => plane.xy(model);
    const slider = opts.drag?.input?.type === 'range' ? opts.drag : null;
    const draggable = !!slider || typeof opts.drag === 'function';
    const name = labelText(doc, opts.label || 'Point');
    const group = draggable ? drawing('g', 'drag-handle') : drawing('g', 'point-mark', { role: 'img' });
    const style = pointStyle(opts, source, draggable);
    const dot = make('circle', 'point', style);
    let inspect;
    if (draggable) {
      const step = opts.step ?? (slider?.step > 0 ? Number(slider.step) : .1);
      if (!(Number.isFinite(step) && step > 0)) throw new RangeError('Drag step must be positive.');
      const target = make('circle', 'drag-target', { r: 22, fill: 'transparent' });
      const halo = make('circle', 'drag-halo', { r: 9, fill: style.stroke, stroke: style.fill });
      group.append(target, halo);
      group.setAttribute('aria-roledescription', 'movable point');
      const low = Math.max(x.min, slider?.min ?? x.min), high = Math.min(x.max, slider?.max ?? x.max);
      if (low > high) throw new RangeError('The slider range must overlap the horizontal axis.');
      group.setAttribute('aria-valuemin', low);
      group.setAttribute('aria-valuemax', high);
      function move(a, b) {
        if (slider) slider.value = clamp(a, low, high);
        else opts.drag(clamp(a, low, high), clamp(b, y.min, y.max));
      }
      inspect = dragPoint(api, graph, group, {
        coordinates: opts.coordinates,
        name, get, move, step,
        bindings: [slider], stop: () => slider?.stop?.(),
        nudge(dx, dy) {
          const p = get();
          move(p[0] + dx + (slider ? dy : 0), p[1] + dy);
        },
        unproject: (a, b) => [x.min + (a - left) / width * x.span, y.max - (b - top) / height * y.span]
      });
    }
    group.append(dot);
    (draggable ? graph : marks).append(group);
    watch(() => {
      const p = get();
      const visible = finitePoint(p) && p[0] >= x.min && p[0] <= x.max && p[1] >= y.min && p[1] <= y.max;
      setAttribute(group, 'visibility', visible ? 'visible' : 'hidden');
      if (!visible) return inspect?.();
      const px = sx(p[0]) + (draggable ? left : 0), py = sy(p[1]) + (draggable ? top : 0);
      setAttribute(group, 'transform', 'translate(' + px + ' ' + py + ')');
      inspect?.(p, px, py);
      const value = (x.label || 'x') + ' ' + x.print(p[0]) + ', ' + (y.label || 'y') + ' ' + y.print(p[1]);
      if (draggable) {
        setAttribute(group, 'aria-valuenow', p[0]);
        setAttribute(group, 'aria-valuetext', value);
      } else setAttribute(group, 'aria-label', name + ': ' + value);
    });
    return attach(group, dot);
  }
  return api.register(present({}, graph), [graph], {
    kind: 'plot',
    draw(model, info, style) {
      switch (info.kind) {
        case 'graph': case 'parametric': case 'tangent': return curve(model, style, info);
        case 'path': return line(model, style);
        case 'triangle': case 'polygon': return line(model, { ...style, closed: true });
        case 'rectangles': return rectangles(model, style);
        case 'point': case 'curvePoint': case 'circlePoint': case 'segmentPoint':
          return point(model, style, info.source);
        default: throw new TypeError('This object cannot be drawn on a compact plot.');
      }
    }
  });
}
