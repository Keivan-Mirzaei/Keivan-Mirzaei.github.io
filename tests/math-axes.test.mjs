import assert from 'node:assert/strict';
import test from 'node:test';
import * as mw from '../widgets/src/index.mjs';
import { diagram, frameClock } from './math-host.mjs';

const near = (value, target, tolerance = 1e-7) => assert.ok(Math.abs(value - target) < tolerance,
  'Expected ' + value + ' near ' + target);
const path = shape => shape.getAttribute('d');
function key(node, name) {
  node.dispatchEvent(Object.assign(new Event('keydown'), { key: name }));
}

function bothAxes(t, options = {}) {
  const range = [-2, 2];
  const s = diagram(t);
  const geometry = s.axes(range, range, options);
  const chart = s.plot({ ...options, x: { range, ...options.x }, y: { range, ...options.y } });
  return [geometry, chart.element.children[0]];
}
const parts = (group, name) => group.children.filter(el => el.getAttribute('part') === name);

test('scene and compact plots default to two bare axes while keeping accessible names', t => {
  const s = diagram(t);
  const geometry = s.axes([-2, 2], [-1, 1], { label: 'A wave' });
  const chart = s.plot({ x: [-2, 2], y: [-1, 1], label: 'A wave' });
  for (const graph of [geometry.element, chart.element]) assert.equal(graph.getAttribute('aria-label'), 'A wave');
  for (const grid of [geometry, chart.element.children[0]]) {
    assert.deepEqual(grid.children.map(el => el.getAttribute('part')), ['axis', 'axis']);
    for (const line of grid.children) {
      assert.equal(line.localName, 'line');
      assert.equal(line.getAttribute('marker-end'), null);
      assert.match(line.getAttribute('stroke'), /--widget-axis/);
    }
  }
  const point = s.attach(mw.point([1, 0]), { plot: chart, label: 'A' }).element;
  assert.equal(point.getAttribute('aria-label'), 'A: x 1, y 0');
  const handle = s.attach(mw.point([0, 1]), { plot: chart, drag() {} }).element;
  assert.equal(handle.getAttribute('aria-valuetext'), 'x 0, y 1');
  assert.deepEqual(handle.children.map(el => el.getAttribute('r')), ['22', '9', '6.5']);
  assert.equal(handle.children[1].getAttribute('stroke'), handle.children[2].getAttribute('fill'));
});

test('named points reveal coordinates during interaction and restore the original caption', t => {
  const s = diagram(t);
  s.axes([-2, 2], [-1, 1]);
  const f = mw.graph(x => x / 2, [-2, 2]);
  s.attach(f);
  const x = s.state(-.5);
  const [point, caption] = s.attach(f.point(x), { label: 'P', size: 18 }).draggable().elements;
  const note = () => parts(s.views.children[0], 'point-coordinates')[0];
  assert.equal(note(), undefined);
  point.dispatchEvent(new Event('pointerenter'));
  const label = note(), text = label.children[1];
  assert.equal(label.getAttribute('aria-hidden'), 'true');
  assert.equal(label.getAttribute('pointer-events'), 'none');
  assert.equal(caption.getAttribute('data-inspecting'), '');
  assert.equal(text.getAttribute('font-size'), '18');
  assert.deepEqual(text.children.map(node => node.textContent), ['P', '(−0.50, −0.25)']);
  x.value = -.001;
  assert.equal(note(), label);
  assert.equal(text.children[1].textContent, '(0.00, 0.00)');
  point.dispatchEvent(new Event('pointerleave'));
  assert.equal(note(), undefined);
  assert.equal(caption.getAttribute('data-inspecting'), null);
  assert.equal(caption.textContent, 'P');
  key(point, 'ArrowRight');
  assert.equal(note().children[1].children[1].textContent, '(0.04, 0.02)');
  point.dispatchEvent(new Event('focusout'));
  assert.equal(note(), undefined);
  s.views.children[0].getScreenCTM = () => null;
  const touch = type => point.dispatchEvent(Object.assign(new Event(type), { pointerType: 'touch', pointerId: 2, button: 0 }));
  touch('pointerenter');
  assert.equal(note(), undefined);
  touch('pointerdown');
  touch('pointerup');
  assert.ok(note(), 'coordinates stay visible briefly after touch release');
  touch('pointerdown');
  touch('pointercancel');
  assert.equal(note(), undefined);
  for (const options of [{}, { label: 'Q', coordinates: false }]) {
    s.attach(f.point(0), options).draggable().element.dispatchEvent(new Event('pointerenter'));
    assert.equal(note(), undefined);
  }
  s.attach(f.point(0), { coordinates: true }).draggable().element.dispatchEvent(new Event('pointerenter'));
  assert.equal(note().children[1].children[0].textContent, '(0.00, 0.00)');
});

test('two points on one slider can show separate coordinate labels even when they coincide', t => {
  const s = diagram(t), slider = s.slider('Position');
  const control = slider.element;
  s.attach(mw.point(slider, 0), { label: 'A' }).draggable();
  s.attach(mw.point(slider, 0), { label: 'B' }).draggable();
  control.dispatchEvent(new Event('pointerenter'));
  const labels = parts(s.views.children[0], 'point-coordinates');
  assert.equal(labels.length, 2);
  assert.notEqual(labels[0].getAttribute('transform'), labels[1].getAttribute('transform'));
  control.dispatchEvent(new Event('pointerleave'));
  assert.equal(parts(s.views.children[0], 'point-coordinates').length, 0);
});

test('compact point coordinates stay inside the outer frame and follow a linked control', t => {
  const clock = frameClock();
  const s = diagram(t, 528, clock), chart = s.plot(), graph = chart.element;
  const x = s.play('Position', { min: -5, max: 5, value: 5, duration: 1000 }), y = s.state(5);
  const control = x.input.closest('.control');
  const point = s.attach(mw.point(() => [x.value, y.value]), { plot: chart, drag: x, label: 'Upper bound' }).element;
  const note = () => parts(graph, 'point-coordinates')[0];
  control.dispatchEvent(new Event('pointerenter'));
  assert.equal(point.getAttribute('aria-label'), 'Upper bound');
  assert.equal(note().children[1].children[0].textContent, '(5.00, 5.00)');
  const [, , width, height] = graph.getAttribute('viewBox').split(' ').map(Number);
  for (x.value of [-5, 5]) for (y.value of [-5, 5]) {
    const [, left, top] = note().getAttribute('transform').match(/translate\(([\d.]+) ([\d.]+)\)/).map(Number);
    assert.ok(left >= 0 && left + Number(note().children[0].getAttribute('width')) <= width);
    assert.ok(top >= 0 && top + Number(note().children[0].getAttribute('height')) <= height);
  }
  y.value = NaN;
  assert.equal(note(), undefined);
  assert.equal(point.getAttribute('tabindex'), null);
  key(point, 'ArrowLeft');
  assert.equal(x.value, 5);
  y.value = 1;
  assert.equal(point.getAttribute('tabindex'), '0');
  assert.equal(note().children[1].children[0].textContent, '(5.00, 1.00)');
  control.dispatchEvent(new Event('pointerleave'));
  assert.equal(note(), undefined);
  x.element.children[1].dispatchEvent(new Event('click'));
  clock.advance(700);
  assert.equal(note().children[1].children[0].textContent, '(2.00, 1.00)');
  x.value = 3;
  assert.equal(note(), undefined);
  s.attach(mw.point([1, 0]), { plot: chart, drag() {}, coordinates: false }).element.dispatchEvent(new Event('pointerenter'));
  assert.equal(note(), undefined);
});

test('narrow graphs leave room for edge handles, their focus rings and keyboard labels', t => {
  const s = diagram(t, 160);
  const plot = s.plot(), axes = s.axes([-5, 5], [-5, 5]);
  const p = s.attach(mw.point([5, 5]), { plot, drag() {} }).element;
  const line = mw.graph(x => x);
  s.attach(line, { axes });
  const [q, caption] = s.attach(line.point(-5), { label: 'Q' }).draggable().elements;
  assert.equal(p.parentNode, plot.element, 'the clipped data layer must not crop the touch target');
  assert.equal(caption.getAttribute('aria-hidden'), 'true');
  for (const [frame, mark] of [[plot.element, p], [axes.element, q]]) {
    const [, , width, height] = frame.getAttribute('viewBox').split(' ').map(Number);
    const [x, y] = mark.getAttribute('transform').slice(10, -1).split(' ').map(Number);
    assert.ok(Math.min(x, y, width - x, height - y) >= 23);
    mark.matches = selector => selector.includes(':focus-visible');
    mark.dispatchEvent(new Event('focusin'));
    const [note] = parts(frame, 'point-coordinates');
    const [, left, top, zoom] = note.getAttribute('transform').match(/translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)/).map(Number);
    assert.ok(left >= 0 && left + zoom * note.children[0].getAttribute('width') <= width);
    assert.ok(top >= 0 && top + zoom * note.children[0].getAttribute('height') <= height);
    mark.dispatchEvent(new Event('focusout'));
    assert.equal(parts(frame, 'point-coordinates').length, 0);
  }
});

test('geometry keys use each slider’s bounds and step, including a single writable coordinate', t => {
  const s = diagram(t);
  s.bounds(-10, 10, -10, 10);
  const x = s.state(0, { min: -3, max: 3, step: 1 });
  const y = s.state(0, { min: -2, max: 2, step: .25 });
  const mark = s.attach(mw.point(x, y), { label: 'P' }).draggable().element;
  key(mark, 'ArrowRight');
  key(mark, 'ArrowUp');
  assert.deepEqual([x.value, y.value], [1, .25]);
  assert.equal(mark.getAttribute('aria-valuemin'), '-3');
  assert.equal(mark.getAttribute('aria-valuemax'), '3');
  key(mark, 'End');
  assert.deepEqual([x.value, y.value], [3, .25]);
  const vertical = s.attach(mw.point(() => 0, y), { label: 'Q' }).draggable().element;
  key(vertical, 'Home');
  assert.equal(y.value, -2);
  key(vertical, 'ArrowRight');
  assert.equal(y.value, -1.75);
  const custom = s.attach(mw.point(x, y), { label: 'R' }).draggable(.5).element;
  key(custom, 'ArrowUp');
  assert.equal(y.value, -1.25);
});

test('Home and End respect the visible curve and modified browser keys pass through', t => {
  const s = diagram(t);
  s.axes([-3, 3], [-1, 1]);
  const f = mw.graph(x => x * x, [-3, 3]);
  s.attach(f);
  const P = f.point(0);
  const point = s.attach(P, { label: 'P' }).draggable().element;
  key(point, 'End');
  near(P.x, 1, 1e-5);
  key(point, 'Home');
  near(P.x, -1, 1e-5);
  const view = s.space();
  for (const node of [point, view.element]) {
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
      const event = Object.assign(new Event('keydown', { cancelable: true }), { key: 'ArrowRight', [modifier]: true });
      assert.ok(node.dispatchEvent(event));
    }
  }
  near(P.x, -1, 1e-5);
});

test('grid, tick numbers and axis titles can be enabled independently on both plot types', t => {
  for (const grid of bothAxes(t, { grid: true })) {
    assert.equal(parts(grid, 'axis').length, 2);
    assert.ok(parts(grid, 'grid').length > 0);
    assert.equal(grid.children.some(el => el.localName === 'text'), false);
  }
  for (const grid of bothAxes(t, { x: { ticks: true, format: n => n + 's' }, y: { label: 'Height' } })) {
    assert.equal(parts(grid, 'grid').length, 0);
    assert.deepEqual(parts(grid, 'axis-label').map(el => el.textContent), ['Height']);
    const labels = parts(grid, 'tick');
    assert.ok(labels.length > 0);
    assert.ok(labels.every(el => el.textContent.endsWith('s') && !el.getAttribute('font-size')));
  }
  for (const grid of bothAxes(t, { grid: true, x: { ticks: [1, 0, -1, 1, 3] }, y: { ticks: [] } })) {
    assert.equal(parts(grid, 'axis').length, 2);
    assert.equal(parts(grid, 'grid').length, 2);
    assert.deepEqual(parts(grid, 'tick').map(el => el.textContent), ['−1', '0', '1']);
  }
});

test('rectangles and integrals share area styling unless the author supplies a color or opacity', t => {
  const s = diagram(t);
  s.axes([-2, 2], [-1, 1]);
  const f = mw.graph(Math.sin, [-2, 2]);
  s.attach(f);
  const chart = s.plot();
  const area = s.attach(f.integral(0, 1)).element;
  const bars = s.attach(mw.rectangles([[0, 0, 1, 1]]), { plot: chart }).element;
  assert.match(area.getAttribute('fill'), /--widget-area/);
  assert.equal(area.getAttribute('fill'), bars.getAttribute('fill'));
  assert.equal(area.getAttribute('opacity'), bars.getAttribute('fill-opacity'));
  const style = { color: 'red', opacity: 0, width: 3 };
  const custom = s.attach(mw.rectangles([]), { plot: chart, ...style }).element;
  assert.equal(custom.getAttribute('stroke-width'), '3');
  assert.equal(custom.getAttribute('fill-opacity'), '0');
  assert.equal(custom.getAttribute('fill'), 'red');
  assert.equal(s.attach(f.integral(0, 1), style).element.getAttribute('fill'), 'red');
});

test('a redraw reuses unchanged paths while live samples, gaps and end points still update', t => {
  const s = diagram(t);
  const factor = s.state(1), unrelated = s.state(0);
  const axes = s.axes([-1, 1], [-1, 1]);
  const chart = s.plot({ x: [-1, 1], y: [-1, 1] });
  const fn = x => factor.value * x;
  const f = mw.graph(fn, [-1, 1]);
  const marks = [
    s.attach(f, { axes }), s.attach(mw.graph(fn, [-1, 1]), { plot: chart }),
    s.attach(mw.parametric(t => [fn(t), t], [-1, 1])), s.attach(f.tangent(0)), s.attach(f.integral(0, 1))
  ].map(view => view.element);
  const initial = marks.map(path), writes = marks.map(mark => mark.writes);
  unrelated.value++;
  assert.deepEqual(marks.map(mark => mark.writes), writes);
  factor.value = 0;
  marks.forEach((mark, i) => assert.notEqual(path(mark), initial[i]));
  factor.value = NaN;
  for (const mark of marks) assert.equal(path(mark), '');
  factor.value = 1;
  assert.deepEqual(marks.map(path), initial);
});

test('a computed geometry point evaluates both coordinates together in nested constructions', t => {
  const s = diagram(t);
  let calls = 0;
  const p = mw.point(() => { calls++; return [2, 0]; });
  const q = mw.lerp(p, [0, 0], .5);
  s.attach(p, q);
  calls = 0;
  assert.equal(mw.distance(q, [0, 0]), 1);
  assert.equal(calls, 1);
  assert.equal(q.x, 1);
});

test('snapped field frames still sample every vector but skip unchanged shafts and heads', t => {
  const s = diagram(t), frame = s.state(0);
  s.bounds(-1, 1, -1, 1);
  let dx = 1, turn = 0, samples = 0, angles = 0;
  const model = mw.vectorField((x, y) => { samples++; return [x + dx, y]; }, {
    angle: () => { angles++; return turn; }
  });
  const field = s.attach(model, { x: [0, 3], y: [0, 1] }).elements;
  const [origin] = field, [shaft, head] = origin.children;
  let reads = 0;
  for (const node of field.flatMap(arrow => arrow.children)) {
    const get = node.getAttribute.bind(node);
    node.getAttribute = key => { reads++; return get(key); };
  }
  samples = angles = 0;
  frame.value++;
  assert.deepEqual([samples, angles, reads], [field.length, field.length, 0]);
  const first = path(head);
  turn = 90;
  frame.value++;
  assert.notEqual(path(head), first);
  // Compare the tip to the base of each rendered arrow, in scene units.
  function length(arrow) {
    const [line, head] = arrow.children;
    const [x, y] = path(head).slice(1).split('L')[0].split(' ').map(Number);
    const pixelsPerUnit = field[1].children[0].getAttribute('x1') - shaft.getAttribute('x1');
    return Math.hypot(x - line.getAttribute('x1'), y - line.getAttribute('y1')) / pixelsPerUnit;
  }
  assert.deepEqual(model.evaluate(0, 0), [0, 1]);
  near(length(origin), .45);
  dx = -1;
  frame.value++;
  assert.deepEqual(model.evaluate(0, 0), [0, -1]);
  dx = 2;
  frame.value++;
  near(length(origin), .6);
  near(length(field[3]), .75); // Offscreen vectors remain live too.
  const before = shaft.getAttribute('y2');
  s.bounds(-3, 3, -3, 3);
  assert.notEqual(shaft.getAttribute('y2'), before);
  dx = NaN;
  frame.value++;
  assert.equal(origin.getAttribute('visibility'), 'hidden');
  dx = 2;
  frame.value++;
  assert.equal(origin.getAttribute('visibility'), 'visible');
  assert.deepEqual(model.evaluate(0, 0), [0, 2]);
  near(length(origin), .6);
});

test('plot bars clip to the viewport and reuse visible rectangles as the count changes', t => {
  const s = diagram(t);
  const chart = s.plot({ x: [0, 2], y: [0, 2] });
  const data = s.state([[-1, -1, 3, 3], [1, 0, 2, 1]]);
  const [bars] = s.attach(mw.rectangles(data), { plot: chart }).element.children;
  const [first, second] = bars.children;
  const [, viewport] = chart.element.children;
  assert.equal(first.getAttribute('width'), viewport.getAttribute('width'));
  assert.equal(first.getAttribute('height'), viewport.getAttribute('height'));
  const writes = first.writes;
  data.value = [[0, 0, 2, 2], [1, 0, 2, 2]];
  assert.equal(bars.children[0], first);
  assert.equal(first.writes, writes);
  assert.equal(bars.children[1], second);
  assert.equal(second.getAttribute('height'), viewport.getAttribute('height'));
  data.value = [[0, 0, 1, 1], [4, 4, 5, 5], [0, 0, NaN, 1]];
  assert.equal(bars.children.length, 1);
  assert.equal(bars.children[0], first);
  data.value = [];
  assert.equal(bars.children.length, 0);
});

test('surface faces stay untouched until the camera or live geometry changes', t => {
  const s = diagram(t);
  const view = s.space({ axes: false });
  const z = s.state(0), unrelated = s.state(0);
  const surface = mw.surface((x, y) => [x, y, z], [-1, 1], [-1, 1]);
  const mesh = s.attach(surface, { space: view, steps: 2 }).element;
  const paths = () => mesh.children.map(path);
  const before = paths(), writes = mesh.children.map(face => face.writes);
  unrelated.value++;
  assert.deepEqual(mesh.children.map(face => face.writes), writes);
  key(view.element, 'ArrowRight');
  assert.notDeepEqual(paths(), before);
  view.reset();
  assert.deepEqual(paths(), before);
  z.value = NaN;
  assert.deepEqual(paths(), ['', '', '', '']);
  z.value = 1;
  assert.notDeepEqual(paths(), before);
  for (const d of paths()) assert.match(d, /^M.+Z$/);
});

test('named curve and point parts survive dragging without styling labels or hit targets', t => {
  const s = diagram(t);
  const axes = s.axes([-2, 2], [-1, 5]).class('plane');
  const graph = mw.graph(x => x ** 2, [-2, 2]);
  const point = graph.point(1), tangent = graph.tangent(point), area = graph.integral(0, point);
  s.attach(graph).class('parabola');
  s.attach(point, { label: 'P' }).class('cursor').draggable(.25);
  s.attach(tangent).class('slope');
  s.attach(area).class('shade');
  const [handle, caption] = s.viewOf(point).elements;
  key(handle, 'ArrowRight');
  assert.equal(point.x, 1.25);
  near(tangent.slope, 2.5);
  near(area.value, 1.25 ** 3 / 3);
  const paths = [graph, tangent, area].map(model => s.viewOf(model).element);
  assert.deepEqual([axes, ...paths].map(el => el.getAttribute('part')),
    ['axes plane', 'curve parabola', 'tangent slope', 'integral shade']);
  assert.deepEqual(handle.children.map(el => el.getAttribute('part')),
    ['drag-target', 'drag-halo', 'dot cursor']);
  assert.equal(caption.getAttribute('part'), 'point-label');
});

test('named construction parts style the visible marks and preserve their original methods', t => {
  const s = diagram(t);
  const arc = mw.semicircle(), P = arc.point(90);
  const edge = mw.segment(P, arc.left), M = edge.point();
  const angle = mw.angle(arc.left, P, arc.right);
  s.attach(arc).class('boundary');
  s.attach(P, { label: 'P' }).draggable().class('vertex');
  s.attach(edge).class('edge');
  s.attach(M, { label: 'M' }).class('mid');
  s.attach(angle).class('corner');
  const marks = s.attach(mw.triangle(arc.left, P, arc.right), mw.path([M, P]), mw.circle(P));
  for (const mark of marks) assert.equal(mark.class('shape'), mark);
  const label = s.label('M', M).class('shape');
  s.bounds(-3, 3, -2, 2);
  near(M.x, -.5);
  near(angle.degrees, 90);
  assert.equal(s.viewOf(edge).element.children[0].getAttribute('part'), 'shaft edge');
  assert.deepEqual(s.viewOf(angle).elements.map(el => el.getAttribute('part')), ['angle corner', 'angle-label']);
  assert.deepEqual([s.viewOf(arc), ...marks].map(mark => mark.element.getAttribute('part')),
    ['semicircle boundary', 'polygon shape', 'geometry-path shape', 'circle shape']);
  assert.equal(label.getAttribute('part'), 'geometry-label shape');
});

test('axes use the geometry projection, show custom ticks and accept curves as drawing targets', t => {
  const s = diagram(t);
  const ax = s.axes([-3, 3], [-2, 2], {
    x: { ticks: [-2, 0, 2], label: 'Time', format: n => n + 's' },
    y: { label: 'Height', ticks: [] }, grid: false
  });
  const labels = ax.children.filter(n => n.localName === 'text').map(n => n.textContent);
  assert.deepEqual(labels, ['-2s', '0s', '2s', 'Time', 'Height']);
  assert.equal(ax.children.filter(n => n.getAttribute('part') === 'grid').length, 0);
  const f = mw.graph(Math.sin, [-3, 3]);
  assert.equal(s.attach(f, { axes: ax }).element.localName, 'path');
  const P = f.point(1);
  s.attach(P, { label: 'P' });
  const line = s.attach(mw.segment([0, 0], P)).element;
  near(mw.distance([1, 0], P), Math.sin(1));
  assert.equal(line.getAttribute('visibility'), 'visible');
  assert.throws(() => s.axes([-1, 1], [-1, 1]), /one s.axes/);
});

test('a constrained point shares the slider value, keyboard step, and current slope', t => {
  const s = diagram(t);
  s.axes([-2, 2], [-1, 5]);
  const f = mw.graph(x => x ** 2, [-2, 2]);
  s.attach(f);
  const x = s.state(1, { min: -.5, max: 1.5, step: .25 });
  const P = f.point(x);
  const tangent = f.tangent(P);
  const mark = s.attach(P, { label: 'P' }).draggable().element;
  const line = s.attach(tangent).element;
  assert.equal(mark.getAttribute('role'), 'slider');
  near(tangent.slope, 2);
  const original = path(line);
  key(mark, 'ArrowRight');
  assert.equal(x.value, 1.25);
  assert.equal(P.parameter, x.value);
  assert.equal(P.y, 1.25 ** 2);
  near(tangent.slope, 2.5);
  assert.notEqual(path(line), original);
  assert.equal(s.viewOf(P).moveTo(6)().end, 1.5);
  x.value = -.5;
  key(mark, 'ArrowDown');
  assert.equal(x.value, -.5);
  assert.throws(() => s.attach(f.point(() => 1)).draggable(), /writable/);
});

test('horizontal and vertical tangents are clipped to the visible data rectangle', t => {
  const s = diagram(t);
  s.axes([-2, 2], [-1, 1]);
  const flat = mw.graph(x => x ** 2, [-2, 2]).tangent(0);
  const upright = mw.parametric(t => [0, t], [-1, 1]).tangent(0);
  const [horizontal, vertical] = s.attach(flat, upright).map(view => view.element);
  assert.equal(flat.slope, 0);
  assert.equal(upright.slope, Infinity);
  for (const line of [horizontal, vertical]) assert.match(path(line), /^M[\d.]+ [\d.]+L[\d.]+ [\d.]+$/);
  const [left, y, right, y2] = path(horizontal).slice(1).split(/[L ]/).map(Number);
  const [x, bottom, x2, top] = path(vertical).slice(1).split(/[L ]/).map(Number);
  assert.equal(x, x2);
  assert.equal(y, y2);
  near((right - left) / (bottom - top), 2);
});

test('a parametric point follows t while preserving x and y for other geometry', t => {
  const s = diagram(t);
  const ax = s.axes([-1.5, 1.5], [-1.5, 1.5]);
  const ring = mw.parametric(t => [Math.cos(t), Math.sin(t)], [0, 2 * Math.PI]);
  s.attach(ring, { axes: ax });
  const P = ring.point(Math.PI / 4);
  s.attach(P).draggable(Math.PI / 4);
  const tangent = ring.tangent(P);
  near(tangent.slope, -1);
  key(s.viewOf(P).element, 'ArrowRight');
  near(P.parameter, Math.PI / 2);
  near(P.x, 0);
  near(P.y, 1);
  near(tangent.slope, 0);
  assert.equal(ring.integral, undefined);
});

test('pointer motion projects to a parametric curve and clamps a graph point at the visible edge', t => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'DOMPoint');
  globalThis.DOMPoint = class {
    constructor(x, y) { this.x = x; this.y = y; }
    matrixTransform() { return this; }
  };
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'DOMPoint', old);
    else delete globalThis.DOMPoint;
  });
  const s = diagram(t);
  const ax = s.axes([-2, 2], [-1, 1]);
  ax.element.getScreenCTM = () => ({ inverse: () => ({}) });
  const ring = mw.parametric(t => [Math.cos(t), Math.sin(t)], [0, 2 * Math.PI]);
  s.attach(ring, { axes: ax });
  const P = ring.point(0), Q = mw.graph(x => x ** 2, [-2, 2]).point(0);
  s.attach(P).draggable();
  s.attach(Q).draggable();
  function dragBetween(p, to) {
    const center = mark => s.viewOf(mark).element.getAttribute('transform').slice(10, -1).split(' ').map(Number);
    const node = s.viewOf(p).element;
    node.focus = node.setPointerCapture = () => {};
    node.hasPointerCapture = () => false;
    const pointer = (type, [clientX, clientY]) => node.dispatchEvent(Object.assign(new Event(type),
      { pointerId: 12, button: 0, clientX, clientY }));
    s.attach(to);
    pointer('pointerdown', center(p));
    pointer('pointermove', center(to));
    pointer('pointerup', center(to));
  }
  dragBetween(P, mw.point(0, .9));
  near(P.parameter, Math.PI / 2);
  dragBetween(Q, mw.point(1.5, -.5));
  near(Q.x, 1, 1e-5);
  near(Q.y, 1, 1e-5);
});

test('integrals follow live endpoints and preserve sign, orientation, and zero', t => {
  const s = diagram(t);
  s.axes([-3, 3], [-2, 2]);
  const f = mw.graph(x => x ** 2 / 4 - 1, [-3, 3]);
  s.attach(f);
  const b = s.state(1);
  const area = f.integral(-3, b, { samples: 9 });
  const reversed = f.integral(f.point(b), -3);
  s.attach(area, reversed);
  near(area.value, -5 / 3);
  near(reversed.value, -area.value);
  assert.match(path(s.viewOf(area).element), /Z$/);
  b.value = -2;
  near(area.value, 7 / 12);
  near(reversed.value, -area.value);
  b.value = -3;
  assert.equal(area.value, 0);
  assert.equal(path(s.viewOf(area).element), '');
});

test('invalid ranges, poles and nonfinite data never produce malformed SVG paths', t => {
  const s = diagram(t);
  assert.throws(() => s.axes([1, 1], [0, 1]), /increasing/);
  assert.throws(() => s.axes([0, 1], [0, 1], { x: { ticks: [NaN] } }), /ticks/);
  const ax = s.axes([-1, 1], [-3, 3]);
  assert.throws(() => mw.parametric(Math.sin, [2, 1]), /increasing/);
  assert.throws(() => s.attach(mw.graph(Math.sin), { axes: ax, samples: 1 }), /samples/);
  assert.throws(() => mw.graph('x'), /function/);
  const f = mw.graph(x => 1 / x, [-1, 1]);
  const tangent = f.tangent(0);
  const area = f.integral(-1, 1);
  s.attach(f, tangent, area);
  assert.equal(path(s.viewOf(f).element).split('M').length, 3);
  assert.doesNotMatch(path(s.viewOf(f).element), /NaN|Infinity/);
  assert.equal(path(s.viewOf(tangent).element), '');
  assert.equal(path(s.viewOf(area).element), '');
  assert.ok(Number.isNaN(area.value));
  assert.ok(Number.isNaN(tangent.slope));
});
