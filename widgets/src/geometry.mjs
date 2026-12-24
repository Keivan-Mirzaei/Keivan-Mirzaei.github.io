import { onDispose } from './lifetime.mjs';
// Scene coordinates are mathematical (y increases upward). Only this projection
// knows the screen dimensions, so circles, angles and hit targets keep their shape.
import { observeWidth } from './resize.mjs';
import { dragPoint } from './drag.mjs';
import { pointTransforms } from './geometry-group.mjs';
import { infoOf } from './identity.mjs';
import { plane } from './models.mjs';
import { drawingLayers, pairCaption } from './order.mjs';
import { present } from './presentation.mjs';
import { checkRange, createAxes } from './axes.mjs';
import { pointStyle, setAttribute, setText, styleable, styleTargets } from './parts.mjs';
import { clamp, finitePoint as valid, isWritable, read } from './values.mjs';

const svgNS = 'http://www.w3.org/2000/svg';
const radians = Math.PI / 180;
const accent = 'var(--geometry-accent, var(--widget-accent, #116b59))';
const highlight = 'var(--geometry-highlight, #be5126)';
const ink = 'var(--geometry-ink, var(--widget-ink, #202721))';
const paper = 'var(--geometry-paper, var(--widget-surface, white))';
const short = n => String(Number(n.toFixed(2))).replace('-', '−');
// An unoriented segment has the same slope in either endpoint order.
const inclination = (ux, uy) => ux === 0 ? -90 : Math.atan(uy / ux) / radians;
let nextHatch = 0;

function attrs(el, values) {
  for (const [key, value] of Object.entries(values)) setAttribute(el, key, value);
}

export function createGeometry(w) {
  const { xy, computed, constructions: { reflect } } = plane;
  const names = new Set();
  const nodes = new WeakMap();
  const markLayers = new WeakSet();
  const coordinates = new WeakMap();
  function register(handle, elements) {
    nodes.set(handle, Object.freeze(elements));
    return handle;
  }
  function make(tag, part, parent, attributes = {}) {
    const el = (w.host?.ownerDocument ?? document).createElementNS(svgNS, tag);
    attrs(el, { part, ...attributes });
    parent?.append(el);
    if (markLayers.has(parent)) onDispose(() => el.remove());
    return register(el, [el]);
  }
  const svg = make('svg', 'geometry', null, { role: 'group', 'aria-label': 'Geometry diagram' });
  svg.style.cssText = 'width:100%;height:auto;display:block;overflow:hidden';
  w.view(svg);
  const regions = make('g', 'regions', svg);
  const lines = make('g', 'lines', svg);
  const annotations = make('g', 'annotations', svg);
  const marks = make('g', 'points', svg);
  const captions = make('g', 'labels', svg, { 'pointer-events': 'none' });
  drawingLayers(svg, regions, lines, annotations, marks, captions);
  for (const layer of [regions, lines, annotations, marks, captions]) markLayers.add(layer);
  const drawings = new Set();
  let domain = [-5, 5, -5, 5];
  let axisInsets;
  let frameWidth = 0, frameHeight, maxHeight = 378;
  // Work relative to the top left of the data rectangle. Normalizing by its
  // larger span keeps the pixel scale finite even for tiny or offset domains.
  let span, scale, plotLeft, plotTop;
  const pixels = n => n / span * scale;
  const units = n => n / scale * span;
  const project = ([x, y]) => [plotLeft + pixels(x - domain[0]), plotTop + pixels(domain[3] - y)];
  const unproject = (x, y) => [domain[0] + units(x - plotLeft), domain[3] - units(y - plotTop)];

  function resize(width, force = false) {
    width = Math.max(1, Math.round(width || frameWidth || 480));
    if (!force && frameWidth === width) return;
    frameWidth = width;
    const [xmin, xmax, ymin, ymax] = domain;
    const padding = Math.min(width / 6, 24);
    const [left, right, top, bottom] = axisInsets?.(width) ?? [padding, padding, padding, padding];
    const wPlot = Math.max(1, width - left - right);
    span = Math.max(xmax - xmin, ymax - ymin);
    scale = Math.min(wPlot / ((xmax - xmin) / span), (maxHeight - top - bottom) / ((ymax - ymin) / span));
    frameHeight = pixels(ymax - ymin) + top + bottom;
    plotLeft = left + (wPlot - pixels(xmax - xmin)) / 2;
    plotTop = top;
    svg.setAttribute('viewBox', [0, 0, width, frameHeight].join(' '));
    for (const draw of drawings) draw();
  }
  resize(svg.clientWidth);
  w.onConnect(() => observeWidth(svg, resize));
  function setBounds(xmin, xmax, ymin, ymax, config = {}) {
    if (axisInsets) throw new Error('Use one s.axes() per geometry diagram. Set its ranges in s.axes().');
    if (![xmin, xmax, ymin, ymax, xmax - xmin, ymax - ymin].every(Number.isFinite) || xmin >= xmax || ymin >= ymax)
      throw new RangeError('Geometry bounds must be finite and increasing on each axis.');
    if (typeof config === 'string') config = { label: config };
    if (config.maxHeight !== undefined) {
      if (!(Number.isFinite(config.maxHeight) && config.maxHeight >= 80)) throw new RangeError('Geometry height must be at least 80 pixels.');
      maxHeight = config.maxHeight;
    }
    domain = [xmin, xmax, ymin, ymax];
    if (config.label) svg.setAttribute('aria-label', config.label);
  }
  function bounds(...args) {
    setBounds(...args);
    resize(frameWidth, true);
  }
  function axes(x, y, options) {
    const grid = createAxes({
      make, makePoint, register, regions, project, stroke, watch, attrs, accent, highlight,
      layout(xRange, yRange, config, insets, draw) {
        setBounds(...xRange, ...yRange, config);
        axisInsets = insets;
        drawings.add(draw);
        resize(frameWidth, true);
      }
    }, x, y, options);
    // The axes and all marks in their coordinate system move as one view.
    grid.element = svg;
    return grid;
  }
  function watch(draw) {
    w.watch(draw);
    drawings.add(draw);
    onDispose(() => drawings.delete(draw));
  }

  function vectorField(field, {
    x = domain.slice(0, 2), y = domain.slice(2), step = 1, ...style
  }) {
    checkRange(x, 'field x range');
    checkRange(y, 'field y range');
    if (!Number.isFinite(step) || step <= 0) throw new RangeError('Field spacing must be positive.');
    const count = ([min, max]) => 1 + Math.floor((max - min) / step + 1e-10);
    const cols = count(x), rows = count(y);
    if (cols * rows > 10000) throw new RangeError('Increase the field step to draw at most 10000 arrows.');

    const elements = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const px = x[0] + i * step, py = y[0] + j * step;
        let lastX, lastY, k;
        const direction = () => {
          // Normalize the drawn arrow only. Field evaluations keep the full vector.
          const [dx, dy] = field.at(px, py);
          if (dx !== lastX || dy !== lastY) {
            lastX = dx;
            lastY = dy;
            k = .9 * step / (1 + Math.hypot(dx, dy));
          }
          return field.orient(k * dx, k * dy);
        };
        elements.push(vector(direction, { head: 8, ...style, from: [px, py] }).element);
      }
    }
    return register(styleable({}, elements.flatMap(el => [...el.children])), elements);
  }

  function group(items, handles) {
    const pairs = handles.map(handle => {
      const pair = coordinates.get(handle);
      if (!pair) throw new TypeError('Group free points from this scene with two writable coordinates each.');
      return pair;
    });
    const transforms = pointTransforms(pairs, xy, reflect);
    const group = styleable(Object.assign(items, transforms), handles.flatMap(styleTargets));
    return register(Object.freeze(group), handles.flatMap(handle => nodes.get(handle)));
  }
  function stroke(color, options = {}) {
    const style = { stroke: options.color ?? color, 'stroke-width': options.width ?? 1.5, opacity: options.opacity ?? 1,
      fill: options.fill ?? 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    if (options.dash) style['stroke-dasharray'] = options.dash === true ? '5 5' : options.dash;
    return style;
  }
  function show(el, drawable) {
    setAttribute(el, 'visibility', drawable ? 'visible' : 'hidden');
    return drawable;
  }
  function textNode(part, options, parent = captions) {
    return make('text', part, parent, {
      fill: options.color ?? ink, stroke: paper, 'stroke-width': 3, 'paint-order': 'stroke',
      'stroke-linejoin': 'round', 'font-size': options.size, 'font-weight': 550,
      'text-anchor': options.anchor ?? 'middle', 'dominant-baseline': 'central'
    });
  }
  function label(text, at, options = {}) {
    const el = textNode('geometry-label', options);
    watch(() => {
      const p = xy(at);
      if (!show(el, valid(p))) return;
      const [x, y] = project(p);
      attrs(el, { x: x + read(options.dx ?? 0), y: y + read(options.dy ?? 0) });
      setText(el, read(text));
    });
    return styleable(el);
  }

  function makePoint(name, get, options, motion, { visible = valid, source } = {}) {
    if (name && names.has(name)) throw new Error('Duplicate geometry point: ' + name);
    get = computed(get);
    // A computed mark may coincide with a draggable point, e.g. on its mirror.
    const group = make('g', 'geometry-point', marks, { role: 'img', 'pointer-events': 'none' });
    const dot = make('circle', 'dot', group, pointStyle(options, source));
    const caption = name ? textNode('point-label', options) : null;
    if (caption) {
      pairCaption(group, caption);
      caption.setAttribute('aria-hidden', 'true'); // The mark already announces its own name.
      caption.textContent = name;
    }
    let active = false, inspect;
    function draw() {
      const p = get();
      const ok = visible(p);
      show(group, ok);
      if (caption) show(caption, ok);
      if (!ok) return inspect?.();
      const [x, y] = project(p);
      inspect?.(x >= 0 && x <= frameWidth && y >= 0 && y <= frameHeight ? p : null, x, y);
      setAttribute(group, 'transform', 'translate(' + x + ' ' + y + ')');
      if (caption) {
        attrs(caption, { x: x + read(options.dx ?? (x > frameWidth - 22 ? -11 : 11)),
          y: y + read(options.dy ?? (y < 25 ? 14 : -14)) });
      }
      if (active) attrs(group, motion.aria(p));
      else setAttribute(group, 'aria-label', (name || 'Point') + ' (' + short(p[0]) + ', ' + short(p[1]) + ')');
    }
    const result = {
      draggable(customStep) {
        if (active) return result;
        if (!motion) throw new TypeError('Dragging needs writable coordinates, an angle, a segment fraction or a curve parameter.');
        const step = customStep === undefined ? motion.step : customStep;
        if (!(Number.isFinite(step) && step > 0)) throw new RangeError('Drag step must be positive.');
        active = true;
        group.removeAttribute('pointer-events');
        const hit = make('circle', 'drag-target', null, { r: 22, fill: 'transparent' });
        const style = pointStyle(options, source, true);
        const halo = make('circle', 'drag-halo', null, { r: 9, fill: style.stroke, stroke: style.fill });
        group.prepend(hit, halo);
        attrs(dot, style);
        inspect = dragPoint(w, svg, group, { ...motion, get, unproject, step, stepY: customStep ?? motion.stepY, name: name || 'Point',
          caption, coordinates: options.coordinates ?? !!name });
        draw();
        return result;
      }
    };
    if (name) {
      names.add(name);
      onDispose(() => names.delete(name));
    }
    // Style the visible dot, leaving its label, hit area and halo independent.
    present(result, group, dot);
    watch(draw);
    return register(result, caption ? [group, caption] : [group]);
  }

  function point(model, info, options, bindInput) {
    const { label = '' } = options;
    const get = () => xy(model);
    if (info.x === undefined) return makePoint(label, get, options, null);
    const a = bindInput(info.x), b = bindInput(info.y);
    // A point (t, t) has one degree of freedom. Only write t once.
    const writableX = isWritable(a), writableY = a !== b && isWritable(b);
    const low = (v, i) => Math.max(domain[i], v.min ?? -Infinity);
    const high = (v, i) => Math.min(domain[i + 1], v.max ?? Infinity);
    function move(px, py) {
      if (writableX) a.value = clamp(px, low(a, 0), high(a, 0));
      if (writableY) b.value = clamp(py, low(b, 2), high(b, 2));
    }
    const primary = writableX ? 0 : 1, binding = writableX ? a : b;
    const step = v => options.step ?? (v?.step > 0 ? Number(v.step) : .05);
    const result = makePoint(label, get, options, writableX || writableY ? {
      move, bindings: [a, b], step: step(binding), stepY: step(writableY ? b : a),
      stop() { a?.stop?.(); b?.stop?.(); },
      // When one coordinate is computed, both arrow pairs adjust the writable one.
      nudge(dx, dy) { move(read(a) + dx + (writableY ? 0 : dy), read(b) + dy + (writableX ? 0 : dx)); },
      aria: p => ({ 'aria-valuemin': low(binding, primary * 2), 'aria-valuemax': high(binding, primary * 2),
        'aria-valuenow': p[primary], 'aria-valuetext': p.map(short).join(', ') })
    } : null, { source: info.source });
    if (writableX && writableY && typeof a?.to === 'function' && typeof b?.to === 'function') {
      const pair = [a, b];
      coordinates.set(result, pair);
      Object.assign(result, pointTransforms([pair], xy, reflect, true));
    }
    return result;
  }

  function locus(model, half, options) {
    const el = make(half ? 'path' : 'circle', half ? 'semicircle' : 'circle', regions,
      stroke('var(--geometry-guide, #788f85)', options));
    watch(() => {
      const c = xy(model.center), r = pixels(model.radius);
      if (!show(el, valid(c) && Number.isFinite(r) && r > 0)) return;
      if (half) {
        const b = project(model.evaluate(0)), a = project(model.evaluate(180));
        setAttribute(el, 'd', 'M' + b.join(' ') + 'A' + r + ' ' + r + ' 0 0 0 ' + a.join(' '));
      } else {
        const [cx, cy] = project(c);
        attrs(el, { cx, cy, r });
      }
    });
    return register(present({}, el), [el]);
  }

  // A constrained point draws independently of its parent circle.
  function circlePoint(model, info, style, bindInput) {
    const { circle, current } = info;
    const { base = 0, kind } = infoOf(circle);
    const half = kind === 'semicircle';
    const angle = bindInput(info.degrees);
    const phase = () => read(base) + current() * radians;
    const min = angle?.min ?? 0, max = angle?.max ?? (half ? 180 : 360);
    const low = half ? Math.max(min, 0) : min, high = half ? Math.min(max, 180) : max;
    const update = v => { angle.value = clamp(v, low, high); };
    const offsets = { dx: () => 15 * Math.cos(phase()), dy: () => -16 * Math.sin(phase()), ...style };
    const result = makePoint(style.label ?? '', () => xy(model), offsets, isWritable(angle) ? {
      bindings: [angle],
      step: style.step ?? (Number(angle.step) > 0 ? Number(angle.step) : 1),
      stop: () => angle.stop?.(),
      nudge: (dx, dy) => update(current() + dx + dy),
      move(x, y) {
        const [cx, cy] = xy(circle.center);
        if (Math.hypot(x - cx, y - cy) < 1e-9) return;
        const raw = (Math.atan2(y - cy, x - cx) - read(base)) / radians;
        // Pick the nearest equivalent turn inside the binding's interval.
        const turn = Math.round((current() - raw) / 360);
        const first = Math.ceil((low - raw) / 360), last = Math.floor((high - raw) / 360);
        update(raw + 360 * (first <= last ? clamp(turn, first, last) : turn));
      },
      aria: () => ({ 'aria-valuemin': low, 'aria-valuemax': high, 'aria-valuenow': current(), 'aria-valuetext': short(current()) + '°' })
    } : null);
    if (isWritable(angle) && angle.to) {
      result.rotate = (degrees, timing) => () => angle.to(clamp(current() + degrees, low, high), timing);
    }
    return result;
  }

  // Keep the spacing fixed as vertices move, sharing one pattern per ink in this diagram.
  const hatches = new Map();
  let defs;
  function hatch(color) {
    if (hatches.has(color)) return hatches.get(color);
    const id = 'mw-hatch-' + ++nextHatch;
    defs ??= make('defs', 'patterns', svg);
    const pattern = make('pattern', 'hatch', defs, {
      id, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(40)'
    });
    make('line', 'hatch-line', pattern, { x1: 3, x2: 3, y1: -1, y2: 7, stroke: color, 'stroke-width': 1.1 });
    const fill = 'url(#' + id + ')';
    hatches.set(color, fill);
    return fill;
  }
  function polygon(model, options) {
    const color = options.fill === 'hatch' ? 'var(--geometry-hatch, ' + accent + ')' : accent;
    const style = stroke(color, {
      width: 'var(--geometry-polygon-width, 2)', dash: 'var(--geometry-polygon-dash, none)',
      fill: 'var(--geometry-polygon-fill, color-mix(in srgb, ' + accent + ' 8%, transparent))', ...options
    });
    if (style.fill === 'hatch') {
      style.fill = hatch(style.stroke);
      style['fill-opacity'] = .52;
    }
    const el = make('polygon', 'polygon', regions, style);
    watch(() => {
      const ps = model.points;
      if (show(el, ps.every(valid))) setAttribute(el, 'points', ps.map(p => project(p).join(',')).join(' '));
    });
    return register(present({}, el), [el]);
  }
  function path(model, options) {
    const el = make('path', 'geometry-path', lines, stroke(ink, { width: 'var(--widget-curve-width, 2.6)', ...options }));
    watch(() => {
      const commands = [];
      let connected = false;
      for (const p of model.points) {
        if (!p || !valid(p)) { connected = false; continue; }
        commands.push((connected ? 'L' : 'M') + project(p).join(' '));
        connected = true;
      }
      setAttribute(el, 'd', commands.join(' '));
    });
    return register(present({}, el), [el]);
  }

  function segmentPoint(model, info, style, bindInput) {
    const fraction = plane.fraction(info.segment);
    const { low, high, limit, current } = info.constraint;
    const value = bindInput(info.fraction);
    const motion = isWritable(value) ? {
      bindings: [value],
      step: style.step ?? (Number(value.step) > 0 ? Number(value.step) : .01),
      stop: () => value.stop?.(),
      nudge(dx, dy) { value.value = limit(current() + dx + dy); },
      move(x, y) {
        const next = fraction([x, y]);
        // While the endpoints coincide, preserve the last usable fraction.
        if (Number.isFinite(next)) value.value = limit(next);
      },
      aria: () => ({ 'aria-valuemin': low, 'aria-valuemax': high,
        'aria-valuenow': current(), 'aria-valuetext': short(100 * current()) + '%' })
    } : null;
    const result = makePoint(style.label ?? '', () => xy(model), style, motion);
    if (motion && value?.to) {
      result.moveTo = (target, timing) => () => {
        const next = fraction(xy(target));
        if (!Number.isFinite(next)) throw new RangeError('Move to a finite point on a nonzero segment.');
        return value.to(limit(next), timing);
      };
    }
    return result;
  }
  // Keep the measurement in the segment group so visibility and effects apply
  // to the whole construction. Leave the shaft's own dash pattern intact.
  function lengthMark(group, options) {
    const guide = make('path', 'dimension', group, stroke('var(--geometry-guide, #93a195)', { width: 1.15 }));
    const gap = make('rect', 'length-gap', group, { fill: paper, 'font-size': options.size, 'pointer-events': 'none' });
    const label = textNode('length-label', {
      color: 'var(--geometry-length, #a24a22)', size: options.size
    }, group);
    const size = Number(options.size) || 16;
    return (x, y, ux, uy, pixels, distance, marked) => {
      const mode = read(options.length);
      if (mode && mode !== true && !['beside', 'inline', 'dimension'].includes(mode)) {
        throw new TypeError("Use length: true, 'beside', 'inline' or 'dimension' on a segment.");
      }
      const visible = !!mode && pixels > 0 && Number.isFinite(distance);
      const text = visible ? setText(label, options.format ? options.format(distance) : distance.toFixed(2)) : '';
      const half = text.length * .3;
      const room = (half * 2 + 2) * size + (marked && mode === 'inline' ? 36 : 0);
      const aligned = (mode === 'inline' || mode === 'dimension') && pixels > room;
      const dimension = aligned && mode === 'dimension';
      // Inherit the group's visibility if either endpoint becomes invalid.
      setAttribute(guide, 'visibility', dimension ? null : 'hidden');
      setAttribute(gap, 'visibility', aligned ? null : 'hidden');
      setAttribute(label, 'visibility', visible ? null : 'hidden');
      if (!visible) return;

      // The right normal puts labels outside counterclockwise polygons.
      // Flip it near a boundary and keep the digits upright in either order.
      const mx = x + ux * pixels / 2, my = y + uy * pixels / 2;
      const offset = dimension ? 31 : aligned ? 0 : (marked ? 13 : 8) + size * (half * Math.abs(uy) + .55 * Math.abs(ux));
      const padX = dimension ? Math.abs(ux) * pixels / 2 + 6 : half * size;
      const padY = dimension ? Math.abs(uy) * pixels / 2 + 6 : size * .55;
      const fits = d => Math.abs(mx - uy * d - frameWidth / 2) + padX <= frameWidth / 2 &&
        Math.abs(my + ux * d - frameHeight / 2) + padY <= frameHeight / 2;
      const d = !fits(offset) && fits(-offset) ? -offset : offset;
      const cx = mx - uy * d, cy = my + ux * d;
      const angle = inclination(ux, uy);
      attrs(label, { x: cx, y: cy, transform: aligned ? 'rotate(' + angle + ' ' + cx + ' ' + cy + ')' : null });
      if (!aligned) return;
      const transform = 'translate(' + cx + ' ' + cy + ') rotate(' + angle + ')';
      const width = half + .3;
      attrs(gap, { x: -width + 'em', y: '-.28em', width: 2 * width + 'em', height: '.56em', transform });
      if (dimension) {
        const r = pixels / 2;
        attrs(guide, { d: 'M' + -r + ' -5v10m0 -5H' + r + 'm0 -5v10', transform });
      }
      return dimension ? 0 : width * size;
    };
  }
  function constructionMark(group, options) {
    const mark = make('path', 'segment-mark', group, {
      ...stroke('var(--geometry-mark, #a24a22)', { width: 1.8, opacity: options.opacity }),
      'pointer-events': 'none'
    });
    return (kind, x, y, ux, uy, pixels, gap = 0) => {
      if (kind && kind !== 'equal' && kind !== 'parallel') {
        throw new TypeError("Use mark: 'equal' or 'parallel' on a segment.");
      }
      // Inherit hidden endpoints from the group. A collapsed edge has no direction.
      setAttribute(mark, 'visibility', kind && pixels > 0 ? null : 'hidden');
      if (!kind || !pixels) return;
      // With an inline measurement, centre the mark on the first clear stretch.
      const span = gap ? pixels / 2 - gap : pixels;
      const cx = x + ux * span / 2, cy = y + uy * span / 2;
      attrs(mark, {
        d: kind === 'equal' ? 'M0 -8.5V8.5' : 'M-4.6 -6.5L4.6 0L-4.6 6.5',
        transform: 'translate(' + cx + ' ' + cy + ') rotate(' + inclination(ux, uy) + ') scale(' + Math.min(1, span / 56) + ')'
      });
    };
  }
  function vector(model, { from = [0, 0], ...style }) {
    return connection(from, model, { color: 'var(--geometry-accent, var(--accent))', ...style }, 'vector');
  }
  function connection(a, b, options, kind) {
    const head = kind !== 'segment';
    const displacement = kind === 'vector';
    const position = displacement ? plane.components : xy;
    const group = make('g', head ? 'arrow' : 'segment', lines);
    const line = make('line', 'shaft', group, stroke(ink, options));
    const tip = head ? make('path', 'arrowhead', group, { fill: options.color ?? ink, opacity: options.opacity }) : null;
    const mark = !head && options.mark ? constructionMark(group, options) : null;
    const measure = !head && options.length ? lengthMark(group, options) : null;
    let lastX1, lastY1, lastX2, lastY2, lastHead;
    watch(() => {
      const p = position(a), end = position(b);
      const q = displacement ? [p[0] + end[0], p[1] + end[1]] : end;
      if (!show(group, valid(p) && valid(q))) return;
      const [x1, y1] = project(p), [x2, y2] = project(q);
      // Several animation frames can snap to one slider value. Compare screen
      // coordinates so that a resize still redraws every affected arrow.
      const limit = head ? options.head ?? 10 : 0;
      if (!measure && !mark) {
        if (x1 === lastX1 && y1 === lastY1 && x2 === lastX2 && y2 === lastY2 && limit === lastHead) return;
        lastX1 = x1; lastY1 = y1; lastX2 = x2; lastY2 = y2; lastHead = limit;
      }
      const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
      const size = head ? Math.min(limit, length / 2) : 0;
      const ux = length ? dx / length : 0, uy = length ? dy / length : 0;
      attrs(line, { x1, y1, x2: x2 - ux * size * .75, y2: y2 - uy * size * .75 });
      const kind = mark && read(options.mark);
      const gap = measure?.(x1, y1, ux, uy, length, Math.hypot(q[0] - p[0], q[1] - p[1]), kind);
      mark?.(kind, x1, y1, ux, uy, length, gap);
      if (tip) {
        const bx = x2 - ux * size, by = y2 - uy * size, wing = size * .42;
        setAttribute(tip, 'd', 'M' + x2 + ' ' + y2 + 'L' + (bx + uy * wing) + ' ' + (by - ux * wing)
          + 'L' + (bx - uy * wing) + ' ' + (by + ux * wing) + 'Z');
      }
    });
    return register(present({}, group, tip ? [line, tip] : line), [group]);
  }
  function angle({ a, vertex, b }, options) {
    const color = options.color ?? 'var(--geometry-angle, #a24a22)';
    const el = make('path', 'angle', annotations, stroke(color, { width: 1.7, ...options }));
    const text = textNode('angle-label', { color, size: options.size });
    watch(() => {
      const v = project(xy(vertex)), p = project(xy(a)), q = project(xy(b));
      const u = [p[0] - v[0], p[1] - v[1]], t = [q[0] - v[0], q[1] - v[1]];
      const l = Math.hypot(...u), m = Math.hypot(...t);
      const ok = Number.isFinite(l + m) && l > 1e-8 && m > 1e-8;
      show(el, ok); show(text, ok && options.label !== false);
      if (!ok) return;
      const alpha = Math.atan2(u[1] / l * t[0] / m - u[0] / l * t[1] / m, u[0] / l * t[0] / m + u[1] / l * t[1] / m);
      const degrees = Math.abs(alpha) / radians;
      const square = Math.abs(degrees - 90) < 1e-5;
      const reach = Math.min(l, m);
      // Stagger supplementary arcs so they don't read as one semicircle.
      const radius = square ? 23 : degrees > 90 ? 42 : 32;
      const r = Math.min(options.radius ?? radius, reach * .3);
      const first = [u[0] / l * r, u[1] / l * r], last = [t[0] / m * r, t[1] / m * r];
      setAttribute(el, 'transform', 'translate(' + v.join(' ') + ')');
      const corner = square
        ? 'L' + (first[0] + last[0]) + ' ' + (first[1] + last[1]) + 'L'
        : 'A' + r + ' ' + r + ' 0 0 ' + (alpha < 0 ? 1 : 0) + ' ';
      setAttribute(el, 'd', 'M' + first.join(' ') + corner + last.join(' '));
      if (options.label === false) return;
      const label = setText(text, typeof options.label === 'function' ? options.label(degrees) : options.label ?? short(degrees) + '°');
      // A label on the bisector needs more room as the rays close. Keep it
      // near the vertex on short segments, even when the rays coincide.
      const bisector = Math.atan2(u[1], u[0]) - alpha / 2;
      const edge = square ? r * Math.SQRT2 : r;
      const clearance = Math.max(21, 6 + label.length * .3 * (Number(options.size) || 16));
      const ideal = Math.max(edge + 28, clearance / Math.max(.01, Math.sin(Math.abs(alpha) / 2)));
      const d = Math.max(edge + 14, Math.min(ideal, reach * .75));
      attrs(text, { x: v[0] + Math.cos(bisector) * d, y: v[1] + Math.sin(bisector) * d });
    });
    pairCaption(el, text);
    return register(present({}, el), [el, text]);
  }

  // Model inputs are live and shared across scenes. Only the private marker,
  // projection, drag state and drawing options belong to this diagram.
  function render(model, info, options, bindInput) {
    switch (info.kind) {
      case 'point': return point(model, info, options, bindInput);
      case 'circlePoint': return circlePoint(model, info, options, bindInput);
      case 'segmentPoint': return segmentPoint(model, info, options, bindInput);
      case 'segment':
      case 'arrow': return connection(model.start, model.end, options, info.kind);
      case 'angle': return angle(info, options);
      case 'circle':
      case 'semicircle': return locus(model, info.kind === 'semicircle', options);
      case 'path': return path(model, options);
      case 'polygon':
      case 'triangle': return polygon(model, options);
      case 'vector': return vector(model, options);
      case 'vectorField': return vectorField(info.field, options);
      default: throw new TypeError('Unsupported planar object.');
    }
  }

  return { bounds, axes, label, render, group,
    owns: handle => nodes.has(handle) && handle.element !== svg,
    elements: handle => nodes.get(handle) };
}
