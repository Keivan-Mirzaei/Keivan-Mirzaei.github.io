import { observeWidth } from './resize.mjs';
import { onDrag } from './drag.mjs';
import { onColor, pointStyle, setAttribute } from './parts.mjs';
import { drawingLayers } from './order.mjs';
import { present } from './presentation.mjs';
import { triple } from './spatial.mjs';
import { onDispose } from './lifetime.mjs';

const accent = 'var(--geometry-accent, var(--accent))';
const paper = 'var(--geometry-paper, var(--widget-surface, Canvas))';
const valid = p => p.every(Number.isFinite);
const xy = ([x, y]) => x.toFixed(2) + ' ' + y.toFixed(2);
const degrees = Math.PI / 180;
const screenRadius = height => Math.max(1, height / 2 - 24);

function samples(range, count, limit) {
  if (!Number.isInteger(count) || count < 1 || count > limit) {
    throw new RangeError('Use a whole number of subdivisions from 1 to ' + limit + '.');
  }
  const [a, b] = range;
  return Array.from({ length: count + 1 }, (_, i) => i === count ? b : a + (b - a) * (i / count));
}

// Orthographic camera. The third projected coordinate is depth towards the
// viewer. Equal distances in the image plane always have the same scale.
function camera(azimuth, elevation, width, height, radius) {
  const a = azimuth * degrees, e = elevation * degrees;
  const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
  const scale = screenRadius(height);
  return ([x, y, z]) => {
    x /= radius;
    y /= radius;
    z /= radius;
    const radial = x * ca + y * sa;
    return [width / 2 + scale * (-x * sa + y * ca), height / 2 - scale * (z * ce - radial * se),
      radial * ce + z * se];
  };
}

// Cross the face diagonals in screen space. Light comes from above left,
// and either side of an open surface can face the viewer.
function faceLight(a, b, c, d, scale) {
  const ux = c.x - a.x, uy = c.y - a.y, uz = (c.z - a.z) * scale;
  const vx = d.x - b.x, vy = d.y - b.y, vz = (d.z - b.z) * scale;
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  const length = Math.hypot(x, y, z);
  return length ? Math.sign(z) * (-.41 * x - .73 * y + .54 * z) / length : 0;
}

function attrs(node, values) {
  for (const [key, value] of Object.entries(values)) node.setAttribute(key, value);
}

function arrow(node, p, q, width) {
  const dx = q[0] - p[0], dy = q[1] - p[1], length = Math.hypot(dx, dy);
  if (!valid(p) || !valid(q) || length < .1) {
    setAttribute(node, 'd', '');
    return;
  }
  const head = Math.min(5 + 2 * width, length / 2);
  const x = dx * head / length, y = dy * head / length;
  setAttribute(node, 'd', 'M' + xy(p) + 'L' + xy(q) + 'm' + xy([-x - .45 * y, -y + .45 * x])
    + 'L' + xy(q) + 'l' + xy([-x + .45 * y, -y - .45 * x]));
}

function orbitControls(s, svg, az, el, reset) {
  svg.style.cssText = 'display:block;width:100%;height:auto;touch-action:pinch-zoom;cursor:grab;overflow:hidden';
  onDrag(s, svg, event => {
    s.act(() => { az.stop(); el.stop(); });
    return { x: event.clientX, y: event.clientY, az: az.value, el: el.value };
  }, (event, drag) => {
    const unit = 180 / Math.max(100, svg.getBoundingClientRect().height);
    s.act(() => {
      az.value = drag.az - (event.clientX - drag.x) * unit;
      el.value = drag.el + (event.clientY - drag.y) * unit;
    });
  });
  const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] };
  svg.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key !== 'Home' && !Object.hasOwn(keys, event.key)) return;
    event.stopPropagation();
    event.preventDefault();
    if (event.key === 'Home') return reset();
    const [dx, dy] = keys[event.key], step = event.shiftKey ? 30 : 5;
    s.act(() => { az.value += step * dx; el.value += step * dy; });
  });
}

export function createSpace(s, register) {
  function space({ radius = 2, azimuth = -40, elevation = 25, axes = true, axisLabels = false,
                   label = '3D diagram', maxHeight = 360 } = {}) {
    if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(maxHeight) || maxHeight < 80) {
      throw new RangeError('Use a positive radius and a height of at least 80 pixels.');
    }
    if (![azimuth, elevation].every(Number.isFinite) || Math.abs(elevation) > 90) {
      throw new RangeError('Use a finite azimuth and elevation between −90° and 90°.');
    }
    const az = s.state(azimuth), el = s.state(elevation, { min: -90, max: 90 });
    const reset = () => s.act(() => { az.value = azimuth; el.value = elevation; });
    const orbit = (a, e, timing) => [az.to(a, timing), el.to(e, timing)];
    function make(tag, part, parent, attributes = {}) {
      const node = s.host.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
      attrs(node, { part, ...attributes });
      parent?.append(node);
      return node;
    }
    function drawing(tag, part, layer, attributes) {
      const element = make(tag, part, layer, attributes);
      // A user evaluator can fail before the first render returns a handle.
      onDispose(() => element.remove());
      return element;
    }
    function attach(element, target = element) {
      return register(present({}, element, target), [element]);
    }
    const svg = make('svg', 'space', null, { role: 'group', tabindex: 0,
      'aria-label': label + '. Drag or use arrow keys to orbit. Home resets the view.',
      'aria-keyshortcuts': 'ArrowLeft ArrowRight ArrowUp ArrowDown Home' });
    orbitControls(s, svg, az, el, reset);
    s.view(svg);
    const surfaces = make('g', 'space-surfaces', svg);
    const guides = make('g', 'space-axes', svg, { 'aria-hidden': 'true' });
    const lines = make('g', 'space-lines', svg);
    const points = make('g', 'space-points', svg);
    drawingLayers(svg, surfaces, lines, points);
    if (!axes) drawingLayers(svg, guides);
    let width, height, project;
    const drawings = new Set();
    function resize(w) {
      if (!(w > 0) || w === width) return;
      width = w;
      height = Math.min(maxHeight, width);
      attrs(svg, { viewBox: '0 0 ' + width + ' ' + height });
      updateCamera();
      for (const update of drawings) update();
    }
    function updateCamera() {
      project = camera(az.value, el.value, width, height, radius);
    }
    // Watch the camera first. Each mark then owns its own subscriptions
    // and can be detached while the other projections keep updating.
    function draw(update) {
      s.watch(update);
      drawings.add(update);
      onDispose(() => drawings.delete(update));
    }
    resize(svg.clientWidth || 480);
    s.watch(updateCamera);
    s.onConnect(() => observeWidth(svg, resize));

    const stroke = (color, width) => ({ fill: 'none', stroke: color, 'stroke-width': width,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    function caption(parent, name, color) {
      const node = make('text', 'space-label', parent, { fill: color, 'text-anchor': 'middle',
        'dominant-baseline': 'central', 'font-weight': 550, stroke: paper,
        'stroke-width': 3, 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
      node.textContent = name;
      return node;
    }
    if (axes) ['x', 'y', 'z'].forEach((name, i) => {
      const axis = make('g', 'space-axis', guides);
      const ink = 'var(--widget-axis, currentColor)';
      const positive = make('path', 'axis', axis, stroke(ink, 1));
      const negative = make('path', 'axis', axis, { ...stroke(ink, 1), 'stroke-dasharray': '3 4' });
      const text = axisLabels && caption(axis, name, 'currentColor');
      draw(() => {
        const p = [0, 0, 0];
        p[i] = radius;
        const q = project(p), center = project([0, 0, 0]);
        const dx = q[0] - center[0], dy = q[1] - center[1], r = Math.hypot(dx, dy);
        setAttribute(axis, 'visibility', r > 20 ? 'visible' : 'hidden');
        if (r <= 20) return;
        setAttribute(positive, 'd', 'M' + xy(center) + 'L' + xy(q));
        setAttribute(negative, 'd', 'M' + xy(center) + 'L' + xy(project(p.map(n => -n))));
        if (!text) return;
        setAttribute(text, 'x', q[0] + 13 * dx / r);
        setAttribute(text, 'y', q[1] + 13 * dy / r);
      });
    });
    function vector(model, { from = [0, 0, 0], color = accent, width = 2.5 } = {}) {
      const line = drawing('path', 'space-vector', lines, stroke(color, width));
      draw(() => {
        const p = triple(from), v = triple(model);
        arrow(line, project(p), project(p.map((n, i) => n + v[i])), width);
      });
      return attach(line);
    }
    function point(model, options, source) {
      const name = options.label;
      const mark = drawing('g', 'space-point', points, { role: 'img', 'aria-label': name || 'Point' });
      const dot = make('circle', 'dot', mark, pointStyle(options, source));
      if (name) attrs(caption(mark, name, options.color ?? 'var(--geometry-ink)'), { x: 10, y: -14 });
      draw(() => {
        const p = project(triple(model)), visible = valid(p);
        setAttribute(mark, 'visibility', visible ? 'visible' : 'hidden');
        if (visible) setAttribute(mark, 'transform', 'translate(' + xy(p) + ')');
      });
      return attach(mark, dot);
    }
    function parametric(model, { samples: count = 160, color = accent, width = 3 } = {}) {
      const values = samples(model.range, count, 4096);
      const curve = drawing('g', 'space-curve', lines, stroke(color, width));
      // Separate depth bands keep the far side of a winding curve lighter.
      const bands = Array.from({ length: 8 }, (_, i) => make('path', 'space-arc', curve, {
        'stroke-opacity': .42 + i * .58 / 7
      }));
      draw(() => {
        const paths = bands.map(() => []);
        let previous, lastBand;
        for (const t of values) {
          const p = project(model.evaluate(t));
          if (!valid(p)) { previous = lastBand = null; continue; }
          if (previous) {
            const band = Math.min(7, Math.max(0, Math.floor(4 + 2 * (p[2] + previous[2]))));
            if (band !== lastBand) paths[band].push('M' + xy(previous));
            paths[band].push('L' + xy(p));
            lastBand = band;
          }
          previous = p;
        }
        bands.forEach((node, i) => setAttribute(node, 'd', paths[i].join('')));
      });
      return attach(curve);
    }
    function surface(model, { color = accent, steps = 16 } = {}) {
      const us = samples(model.uRange, steps, 48), vs = samples(model.vRange, steps, 48);
      const mesh = drawing('g', 'space-surface', surfaces, { stroke: color });
      const faces = Array.from({ length: steps ** 2 }, () => make('path', 'space-face', mesh));
      // Save each face's light level so a scene can recolor the whole
      // surface without resampling the mathematical function.
      const tones = [];
      function shade(tone, i) {
        setAttribute(faces[i], 'color', 'color-mix(in srgb, ' + color + ' ' + tone + '%, ' + paper + ')');
      }
      const mark = attach(mesh);
      onColor(mark, value => { color = value; tones.forEach(shade); });
      // A vertex can belong to four faces. Project and format it once, then
      // skip sorting and repainting if the entire projected mesh is unchanged.
      const grid = us.map(() => Array(vs.length));
      let changed = true;
      draw(() => {
        for (let i = 0; i < us.length; i++) {
          for (let j = 0; j < vs.length; j++) {
            const p = project(model.evaluate(us[i], vs[j]));
            const last = grid[i][j];
            if (!valid(p)) {
              if (last) changed = true;
              grid[i][j] = null;
            } else if (!last || last.x !== p[0] || last.y !== p[1] || last.z !== p[2]) {
              grid[i][j] = { x: p[0], y: p[1], z: p[2], xy: xy(p) };
              changed = true;
            }
          }
        }
        if (!changed) return;
        const cells = [], scale = screenRadius(height);
        for (let i = 0; i < steps; i++) {
          for (let j = 0; j < steps; j++) {
            const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
            if (!a || !b || !c || !d) continue;
            cells.push({ path: 'M' + a.xy + 'L' + b.xy + 'L' + c.xy + 'L' + d.xy + 'Z',
              light: faceLight(a, b, c, d, scale),
              depth: a.z / 4 + b.z / 4 + c.z / 4 + d.z / 4 });
          }
        }
        cells.sort((a, b) => a.depth - b.depth);
        tones.length = cells.length;
        faces.forEach((face, i) => {
          if (i >= cells.length) return face.setAttribute('d', '');
          const { path, light } = cells[i];
          face.setAttribute('d', path);
          // Leave fill and stroke on the parent so .class() can override either.
          tones[i] = Math.round(18 - 13 * light);
          shade(tones[i], i);
        });
        changed = false;
      });
      return mark;
    }
    const view = { orbit, reset,
      get azimuth() { return az.value; }, get elevation() { return el.value; } };
    const draws = { point3d: point, vector3d: vector, parametric3d: parametric, surface };
    return register(present(view, svg), [svg], {
      kind: 'space',
      draw: (model, info, options) => draws[info.kind](model, options, info.source)
    });
  }
  return { space };
}
