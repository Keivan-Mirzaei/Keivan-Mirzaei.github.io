import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as mw from '../widgets/src/index.mjs';
import { frameClock, installExampleHost, installHost } from './math-host.mjs';

const { defineWidget, scene } = mw;

test('widgets batch state writes and apply incoming params without an event loop', t => {
  const types = installHost(t);
  let swap;
  let readout;
  let draws = 0;
  defineWidget('test-pair', w => {
    const left = w.state(w.params.initial);
    const right = w.state(2);
    readout = w.readout('Product', () => {
      draws++;
      return left.value * right.value * w.params.factor;
    });
    w.expose(() => [left.value, right.value]);
    swap = () => w.act(() => {
      const first = left.value;
      left.value = right.value;
      right.value = first;
    });
  });
  const Pair = types.get('test-pair');
  const pair = new Pair();
  pair.params = { initial: 3, factor: 2 };
  pair.connectedCallback();
  const events = [];
  pair.addEventListener('input', event => {
    assert.ok(event.bubbles && event.composed);
    events.push(pair.value);
  });
  assert.equal(readout.value, '12');
  swap();
  assert.deepEqual(events, [[2, 3]]);
  assert.equal(draws, 2);
  pair.params = { factor: 4 };
  assert.equal(readout.value, '24');
  assert.equal(draws, 3);
  assert.equal(events.length, 1);
});

test('widgets and scenes accept the same live values and computed results', t => {
  installHost(t);
  for (const define of [defineWidget, scene]) {
    let count, shown, double, ready, button;
    const Widget = define(define === scene ? 'live-scene' : 'live-widget', w => {
      count = w.state(null);
      ready = w.toggle('Ready');
      button = w.button('Start', () => { count.value = 2; }).enabledWhen(ready);
      shown = w.readout('Count', count);
      double = w.readout('Double', () => count.value * 2);
      w.expose(count);
      assert.throws(() => w.button('Missing action'), /button/);
      assert.throws(() => button.enabledWhen(ready.value), /enabledWhen/);
    });
    const widget = new Widget();
    widget.connectedCallback();
    assert.equal(widget.value, null);
    assert.equal(shown.value, '');
    assert.equal(button.disabled, true);
    ready.value = true;
    assert.equal(button.disabled, false);
    button.dispatchEvent(new Event('click'));
    assert.equal(widget.value, 2);
    assert.equal(shown.value, '2');
    assert.equal(double.value, '4');
    count.value = 0;
    assert.equal(shown.value, '0');
    count.value = undefined;
    assert.equal(widget.value, undefined);
    assert.equal(shown.value, '');
    widget.disconnectedCallback();
  }
});

test('each widget keeps its state and restarts its own observers on reconnect', t => {
  const types = installHost(t);
  const instances = [];
  defineWidget('test-count', w => {
    const count = w.state(0);
    const log = [];
    instances.push({ count, log });
    w.expose(() => count.value);
    w.onConnect(() => {
      log.push('start');
      return () => log.push('stop');
    });
  });
  const Count = types.get('test-count');
  const a = new Count();
  const b = new Count();
  a.connectedCallback();
  b.connectedCallback();
  instances[0].count.value = 5;
  a.disconnectedCallback();
  a.connectedCallback();
  assert.equal(instances.length, 2);
  assert.deepEqual([a.value, b.value], [5, 0]);
  assert.deepEqual(instances.map(item => item.log), [['start', 'stop', 'start'], ['start']]);
});

function testScene(t, setup) {
  const clock = frameClock();
  const types = installHost(t, clock);
  let s, history;
  scene('test-motion', api => {
    s = api;
    setup(s);
    history = s.history({ controls: false });
  });
  const host = new (types.get('test-motion'))();
  host.isConnected = true;
  host.connectedCallback();
  return { s, history, clock, host };
}

test('point groups turn along arcs, preserve distances and carry dependent marks with them', async t => {
  let A, B, M, G, group;
  const { s, history, clock } = testScene(t, s => {
    A = mw.point(-1, 0);
    s.attach(A, { label: 'A' });
    B = mw.point(1, 0);
    s.attach(B, { label: 'B' });
    M = mw.midpoint(A, B);
    s.attach(M, { label: 'M' });
    G = mw.lerp(A, B, 0.75);
    s.attach(G, { label: 'G' });
    group = s.group(A, B);
  });
  const turn = s.play(group.rotate(180), { duration: 100, ease: 'linear' });
  clock.advance(50);
  assert.deepEqual([A.x, A.y, B.x, B.y], [0, -1, 0, 1]);
  assert.equal(mw.distance(A, B), 2);
  assert.equal(G.y, 0.5);
  clock.advance(50);
  assert.equal(await turn, true);
  assert.deepEqual([A.x, B.x], [1, -1]);
  history.undo();
  assert.deepEqual([A.x, B.x], [-1, 1]);
  assert.equal(history.canUndo, false);
  history.redo();
  const full = s.play(s.viewOf(A).rotate(360), { duration: 100, ease: 'linear' });
  clock.advance(25);
  assert.deepEqual([A.x, A.y], [0, 1]);
  clock.advance(75);
  assert.equal(await full, true);
  await s.play(group.scale(2, { about: B }), { duration: 0 });
  assert.deepEqual([A.x, M.x, G.x, B.x], [3, 1, 0, -1]);
  await s.play(group.moveTo([0, 2]), { duration: 0 });
  assert.deepEqual([M.x, M.y], [0, 2]);
  const now = { duration: 0 };
  await s.sequence(group.scale(0.5, now), group.scale(2, now),
    group.rotate(90, now), group.rotate(90, now));
  assert.deepEqual([A.x, A.y, B.x, B.y], [-2, 2, 2, 2]);
  await s.sequence(s.viewOf(A).moveBy([1, 0], now), s.viewOf(A).moveBy([1, 0], now));
  assert.deepEqual([A.x, A.y], [0, 2]);
  assert.throws(() => s.group(A, A));
  assert.throws(() => s.group(A, M));
});

test('polygon hatching shares fixed spacing per ink and follows moving vertices', async t => {
  let group, wash, custom, hatch, triangle, copper;
  const { s } = testScene(t, s => {
    const points = [mw.point(-1, 0), mw.point(1, 0), mw.point(0, 1)];
    s.attach(...points);
    group = s.group(...points);
    wash = s.attach(mw.polygon(points)).element;
    custom = s.attach(mw.polygon(points), { fill: 'url(#custom)', width: 4 }).element;
    hatch = s.attach(mw.polygon(points), { fill: 'hatch' }).element;
    triangle = s.attach(mw.triangle(...points), { fill: 'hatch' }).element;
    copper = s.attach(mw.polygon(points), { fill: 'hatch', color: '#98421d', opacity: .7 }).class('area').element;
  });
  assert.match(wash.getAttribute('fill'), /--geometry-polygon-fill/);
  assert.equal(custom.getAttribute('fill'), 'url(#custom)');
  assert.equal(custom.getAttribute('fill-opacity'), null);
  assert.equal(custom.getAttribute('stroke-width'), '4');
  const patterns = s.views.children[0].children.find(el => el.localName === 'defs').children;
  assert.equal(patterns.length, 2);
  assert.equal(hatch.getAttribute('fill'), triangle.getAttribute('fill'));
  assert.notEqual(hatch.getAttribute('fill'), copper.getAttribute('fill'));
  for (const region of [hatch, copper]) {
    const pattern = patterns.find(p => region.getAttribute('fill') === 'url(#' + p.getAttribute('id') + ')');
    assert.equal(pattern.getAttribute('patternUnits'), 'userSpaceOnUse');
    assert.equal(pattern.children[0].getAttribute('stroke'), region.getAttribute('stroke'));
    assert.equal(region.getAttribute('fill-opacity'), '0.52');
  }
  assert.equal(copper.getAttribute('stroke'), '#98421d');
  assert.equal(copper.getAttribute('opacity'), '0.7');
  assert.equal(copper.getAttribute('part'), 'polygon area');
  const before = hatch.getAttribute('points'), fill = hatch.getAttribute('fill');
  await s.play(group.rotate(90), { duration: 0 });
  assert.notEqual(hatch.getAttribute('points'), before);
  assert.equal(hatch.getAttribute('fill'), fill);
  assert.equal(patterns.length, 2);
});

test('Calgary distinguishes fixed, computed and draggable dots across all views', t => {
  function check(mark, radius, color) {
    const dot = segmentPart(mark, 'dot') ?? segmentPart(mark, 'point');
    assert.equal(dot.getAttribute('r'), String(radius));
    assert.match(dot.getAttribute('fill'), color);
  }
  testScene(t, s => {
    const x = s.state(.5);
    const a = mw.point([-1, 0]);
    s.attach(a, { label: 'A' });
    const p = mw.point(x, 1);
    s.attach(p, { label: 'P' }).draggable();
    s.attach(mw.midpoint(a, p), { label: 'M' });
    s.attach(mw.point(0, x), { label: 'Q' });
    const [anchor, handle, midpoint, linked] = segmentPart(s.views.children[0], 'points').children;
    const plot = s.plot(), space = s.space();
    for (const mark of [
      anchor, s.attach(mw.point(0, 0), { plot }).element,
      s.attach(mw.point3d(0, 0, 0), { space, label: 'A' }).element
    ]) {
      check(mark, 4.25, /--geometry-ink/);
    }
    for (const mark of [
      midpoint, linked, s.attach(mw.point(() => [x.value, 0]), { plot }).element,
      s.attach(mw.point3d(0, x, 0), { space, label: 'Q' }).element
    ]) {
      check(mark, 5.5, /--geometry-accent/);
    }
    const cursor = s.attach(mw.point(() => [x.value, 0]), { plot, drag: n => { x.value = n; } });
    for (const mark of [handle, cursor.element]) {
      check(mark, 6.5, /--widget-point/);
      assert.match(segmentPart(mark, 'drag-halo').getAttribute('stroke'), /--widget-point/);
    }
    const style = { color: 'teal', radius: 7 };
    check(s.attach(mw.point([0, 1]), { plot, ...style }).element, 7, /^teal$/);
    check(s.attach(mw.point3d(() => [0, 1, 0]), { space, label: 'B', ...style }).element, 7, /^teal$/);
  });
});

test('geometry labels inherit the widget size and point styling preserves author overrides', t => {
  const { s } = testScene(t, s => {
    const a = mw.point(0, 0);
    s.attach(a, { label: 'A' }).draggable();
    const b = mw.point(1, 0);
    s.attach(b, { label: 'B', radius: 8, color: 'teal', size: 19 }).draggable();
    s.attach(mw.angle(b, a, [0, 1]));
    s.label('Height', [0, .5], { size: 20 });
  });
  const layer = name => s.views.children[0].children.find(el => el.getAttribute('part') === name).children;
  const [a, b] = layer('points');
  assert.deepEqual(a.children.map(el => el.getAttribute('r')), ['22', '9', '6.5']);
  assert.equal(b.children[2].getAttribute('r'), '8');
  assert.equal(b.children[2].getAttribute('fill'), 'teal');
  assert.equal(b.children[1].getAttribute('stroke'), 'teal');
  assert.deepEqual(layer('labels').map(el => el.getAttribute('font-size')), [null, '19', null, '20']);
});

test('fine angle arcs follow both ray orders and switch to a square at 90°', t => {
  let turn, angle;
  const { s } = testScene(t, s => {
    s.bounds(-1, 1, -1, 1);
    turn = s.state(45);
    const O = [0, 0], A = [1, 0], P = mw.rotate(A, O, turn);
    angle = mw.angle(A, O, P);
    s.attach(angle);
    s.attach(mw.angle(P, O, A), { radius: 18, color: 'teal', width: 3, label: n => Math.round(n) + ' deg' });
    s.attach(mw.angle(A, O, P), { label: false });
  });
  const layer = name => s.views.children[0].children.find(el => el.getAttribute('part') === name).children;
  const [arc, reverse] = layer('annotations');
  const [label, custom, hidden] = layer('labels');
  assert.equal(arc.getAttribute('fill'), 'none');
  assert.equal(arc.getAttribute('stroke-width'), '1.7');
  assert.match(arc.getAttribute('d'), /A[\d.]+ [\d.]+ 0 0 0 /);
  assert.match(reverse.getAttribute('d'), /A18 18 0 0 1 /);
  assert.equal(reverse.getAttribute('stroke-width'), '3');
  assert.equal(reverse.getAttribute('stroke'), 'teal');
  assert.equal(custom.getAttribute('fill'), 'teal');
  for (const n of [45, 12, 0, 90, 130]) {
    turn.value = n;
    assert.ok(Math.abs(angle.degrees - n) < 1e-8);
    assert.equal(label.textContent, n + '°');
    assert.equal(custom.textContent, n + ' deg');
    assert.equal(hidden.getAttribute('visibility'), 'hidden');
    assert.deepEqual(arc.getAttribute('d').match(/[AL]/g), n === 90 ? ['L', 'L'] : ['A']);
    for (const key of ['x', 'y']) assert.ok(Number.isFinite(parseFloat(label.getAttribute(key))));
  }
});

test('adjacent angle marks are distinct and right-angle squares match', t => {
  let turn;
  const { s } = testScene(t, s => {
    s.bounds(-1, 1, -1, 1);
    turn = s.state(56);
    const O = [0, 0], P = mw.rotate([1, 0], O, turn);
    s.attach(mw.angle([-1, 0], O, P));
    s.attach(mw.angle(P, O, [1, 0]));
  });
  const marks = s.views.children[0].children.find(el => el.getAttribute('part') === 'annotations').children;
  const radii = () => marks.map(el => Number(el.getAttribute('d').match(/A([\d.]+)/)[1]));
  const [left, right] = radii();
  assert.ok(left > right);
  turn.value = 124;
  assert.deepEqual(radii(), [right, left]);
  turn.value = 90;
  const [a, b] = marks.map(el => el.getAttribute('d').split('L')[1].split(' ').map(Number));
  assert.ok(Math.abs(a[0] + b[0]) < 1e-8 && Math.abs(a[1] - b[1]) < 1e-8);
});

function findParts(root, name) {
  return root.children.flatMap(child => child.getAttribute('part')?.split(' ').includes(name)
    ? [child] : findParts(child, name));
}

function segmentPart(edge, name) {
  return edge.children.find(el => el.getAttribute('part')?.split(' ').includes(name));
}

test('equal-length ticks follow a moving midpoint and recover after a collapsed segment', t => {
  let end, edge;
  const { s } = testScene(t, s => {
    s.bounds(-2, 2, -2, 2);
    end = s.state([1, 0]);
    edge = s.attach(mw.segment([0, 0], end), { mark: 'equal' }).element;
  });
  const tick = segmentPart(edge, 'segment-mark'), line = segmentPart(edge, 'shaft');
  const midpoint = () => {
    assert.notEqual(tick.getAttribute('visibility'), 'hidden');
    const coords = tick.getAttribute('transform').match(/translate\(([^)]+)\)/)[1].split(/[ ,]+/).map(Number);
    for (const [i, axis] of ['x', 'y'].entries()) {
      const mid = (+line.getAttribute(axis + '1') + +line.getAttribute(axis + '2')) / 2;
      assert.ok(Math.abs(coords[i] - mid) < 1e-8);
    }
  };
  midpoint();
  end.value = [0, 0];
  assert.equal(tick.getAttribute('visibility'), 'hidden');
  end.value = [-1, 1];
  midpoint();
  s.bounds(-3, 3, -3, 3);
  midpoint();
});

test('parallel chevrons point the same way regardless of endpoint order', t => {
  let end, forward, reverse;
  testScene(t, s => {
    s.bounds(-2, 2, -2, 2);
    end = s.state([1, 0]);
    forward = s.attach(mw.segment([0, 0], end), { mark: 'parallel' }).element;
    reverse = s.attach(mw.segment(end, [0, 0]), { mark: 'parallel' }).element;
  });
  const marks = [forward, reverse].map(edge => segmentPart(edge, 'segment-mark'));
  for (const [x, y, angle] of [[1, 0, 0], [1, 1, -45], [-1, 1, 45], [0, -1, -90]]) {
    end.value = [x, y];
    assert.equal(marks[0].getAttribute('d'), marks[1].getAttribute('d'));
    for (const mark of marks) {
      const rotation = parseFloat(mark.getAttribute('transform').split('rotate(')[1]);
      assert.ok(Math.abs(rotation - angle) < 1e-8);
    }
  }
});

test('construction marks are opt-in and switch independently of shaft styles', t => {
  let kind, edges;
  const { s } = testScene(t, s => {
    const A = [0, 0], B = [1, 0];
    for (const options of [{}, { mark: false }]) {
      assert.equal(segmentPart(s.attach(mw.segment(A, B), options).element, 'segment-mark'), undefined);
    }
    kind = s.state('equal');
    edges = [kind, () => kind.value].map(mark => s.attach(mw.segment(A, B), { mark, dash: true }).class('guide').element);
  });
  const marks = edges.map(edge => segmentPart(edge, 'segment-mark'));
  const tick = marks[0].getAttribute('d');
  kind.value = false;
  for (const mark of marks) assert.equal(mark.getAttribute('visibility'), 'hidden');
  kind.value = 'parallel';
  for (const mark of marks) {
    assert.notEqual(mark.getAttribute('visibility'), 'hidden');
    assert.notEqual(mark.getAttribute('d'), tick);
    assert.equal(mark.getAttribute('fill'), 'none');
  }
  for (const edge of edges) {
    const line = segmentPart(edge, 'shaft');
    assert.equal(line.getAttribute('stroke-dasharray'), '5 5');
    assert.equal(line.getAttribute('part'), 'shaft guide');
  }
  assert.throws(() => s.attach(mw.segment([0, 0], [1, 0]), { mark: 'unknown' }), /mark/i);
});

test('a construction mark leaves room for inline lengths and re-centres on short edges', t => {
  let end, edge, length;
  testScene(t, s => {
    s.bounds(-1, 5, -1, 3);
    end = s.state(4);
    length = s.state('inline');
    edge = s.attach(mw.segment([0, 0], [end, 0]), { mark: 'parallel', length }).element;
  });
  const label = segmentPart(edge, 'length-label');
  const mark = segmentPart(edge, 'segment-mark');
  const x = () => parseFloat(mark.getAttribute('transform').split('translate(')[1]);
  assert.ok(x() < +label.getAttribute('x') - 30);
  length.value = 'dimension';
  assert.equal(x(), +label.getAttribute('x'));
  length.value = 'inline';
  end.value = 1;
  assert.equal(segmentPart(edge, 'length-gap').getAttribute('visibility'), 'hidden');
  assert.equal(x(), +label.getAttribute('x'));
  assert.equal(label.textContent, '1.00');
});

test('segment lengths are opt-in, upright beside each edge and measured in scene units', t => {
  let height, base, side, diagonal, plain;
  const { s } = testScene(t, s => {
    s.bounds(-1, 5, -1, 5);
    height = s.state(3);
    const A = [0, 0], B = [4, 0], P = [4, height];
    base = s.attach(mw.segment(A, B), { length: true }).element;
    side = s.attach(mw.segment(B, P), { length: 'beside' }).element;
    diagonal = s.attach(mw.segment(P, A), { length: true }).element;
    plain = s.attach(mw.segment(A, P)).element;
  });
  assert.equal(segmentPart(plain, 'length-label'), undefined);
  const labels = [base, side, diagonal].map(edge => segmentPart(edge, 'length-label'));
  const values = () => labels.map(el => el.textContent);
  assert.deepEqual(values(), ['4.00', '3.00', '5.00']);
  for (const el of labels) {
    assert.equal(el.getAttribute('font-size'), null);
    assert.equal(el.getAttribute('transform'), null);
  }
  const shaft = segmentPart(base, 'shaft');
  assert.notEqual(+labels[0].getAttribute('y'), +shaft.getAttribute('y1'));
  height.value = 4;
  assert.deepEqual(values(), ['4.00', '4.00', '5.66']);
  s.bounds(-10, 10, -10, 10);
  assert.deepEqual(values(), ['4.00', '4.00', '5.66']);
});

test('live length styles follow reversed segments and clear their old marks', t => {
  let mode, edge, reverse;
  testScene(t, s => {
    s.bounds(-1, 5, -1, 4);
    mode = s.state('inline');
    edge = s.attach(mw.segment([0, 0], [4, 3]), { length: mode }).element;
    reverse = s.attach(mw.segment([4, 3], [0, 0]), { length: () => mode.value }).element;
  });
  const labels = [edge, reverse].map(edge => segmentPart(edge, 'length-label'));
  const guides = [edge, reverse].map(edge => segmentPart(edge, 'dimension'));
  const visible = el => el.getAttribute('visibility') !== 'hidden';
  for (const label of labels) {
    const degrees = parseFloat(label.getAttribute('transform').split('rotate(')[1]);
    assert.ok(Math.abs(degrees + Math.atan2(3, 4) * 180 / Math.PI) < .01);
  }
  assert.ok(!guides.some(visible));
  mode.value = 'dimension';
  assert.ok(guides.every(visible));
  for (const guide of guides) assert.match(guide.getAttribute('d'), /M.*[HL]/);
  mode.value = true;
  assert.ok(!guides.some(visible));
  assert.ok(labels.every(label => label.getAttribute('transform') === null));
  mode.value = false;
  assert.ok(!labels.some(visible));
  mode.value = 'inline';
  assert.ok(labels.every(visible));
});

test('short segments move lengths beside the line and invalid endpoints leave no stale measurements', t => {
  let end, edge;
  testScene(t, s => {
    s.bounds(-1, 2, -1, 2);
    end = s.state([1, 1]);
    edge = s.attach(mw.segment([0, 0], end), { length: 'dimension' }).element;
  });
  const label = segmentPart(edge, 'length-label');
  const guide = segmentPart(edge, 'dimension');
  end.value = [NaN, 1];
  assert.equal(edge.getAttribute('visibility'), 'hidden');
  // In SVG an explicitly visible child can override a hidden group.
  for (const el of [label, guide]) assert.notEqual(el.getAttribute('visibility'), 'visible');
  end.value = [.03, .04];
  assert.equal(label.textContent, '0.05');
  assert.equal(label.getAttribute('transform'), null);
  assert.equal(guide.getAttribute('visibility'), 'hidden');
  end.value = [0, 0];
  assert.equal(label.getAttribute('visibility'), 'hidden');
  end.value = [1, 0];
  assert.ok([edge, label, guide].every(el => el.getAttribute('visibility') !== 'hidden'));
  assert.equal(label.textContent, '1.00');
});

test('length formatting and size are independent of the segment dash pattern', t => {
  let mode, edge;
  const { s } = testScene(t, s => {
    mode = s.state('inline');
    edge = s.attach(mw.segment([0, 0], [1, 1]), {
      length: mode, format: n => n.toFixed(1) + ' cm', size: 18, dash: true
    }).element;
  });
  const label = segmentPart(edge, 'length-label');
  assert.equal(label.textContent, '1.4 cm');
  assert.equal(label.getAttribute('font-size'), '18');
  for (const length of ['inline', 'dimension', 'beside', false]) {
    mode.value = length;
    assert.equal(segmentPart(edge, 'shaft').getAttribute('stroke-dasharray'), '5 5');
  }
  assert.throws(() => s.attach(mw.segment([0, 0], [1, 1]), { length: 'unknown' }), /length/i);
});

test('segment points follow moving endpoints, share a fraction and clamp input', async t => {
  let A, B, P, edge, fraction;
  const { s, history, clock } = testScene(t, s => {
    A = mw.point(1, 2);
    s.attach(A, { label: 'A' });
    B = mw.point(4, 6);
    s.attach(B, { label: 'B' });
    fraction = s.state(.25);
    edge = mw.segment(A, B);
    s.attach(edge);
    P = edge.point(fraction);
    s.attach(P, { label: 'P' }).draggable();
  });
  assert.deepEqual([P.x, P.y], [1.75, 3]);
  const move = s.play(s.viewOf(P).moveTo([10, 9]), { duration: 100, ease: 'linear' });
  clock.advance(50);
  assert.equal(fraction.value, .625);
  assert.equal(mw.distance(A, P), 3.125);
  clock.advance(50);
  assert.equal(await move, true);
  assert.deepEqual([P.x, P.y], [B.x, B.y]);
  history.undo();
  assert.equal(fraction.value, .25);
  await s.play(s.viewOf(B).moveTo([5, 2]), { duration: 0 });
  assert.deepEqual([P.x, P.y], [2, 2]);
  await s.play(s.viewOf(P).moveTo([3, 100]), { duration: 0 });
  assert.equal(fraction.value, .5);
  assert.equal(edge.point(2).x, B.x);
  assert.throws(() => edge.point(NaN), RangeError);
  assert.throws(() => s.attach(edge.point(() => .5)).draggable(), TypeError);
});

function geometryPointer(t, svg, mark) {
  const oldPoint = Object.getOwnPropertyDescriptor(globalThis, 'DOMPoint');
  globalThis.DOMPoint = class {
    constructor(x, y) { this.x = x; this.y = y; }
    matrixTransform() { return this; }
  };
  t.after(() => {
    if (oldPoint) Object.defineProperty(globalThis, 'DOMPoint', oldPoint);
    else delete globalThis.DOMPoint;
  });
  svg.getScreenCTM = () => ({ inverse: () => ({}) });
  mark.focus = mark.setPointerCapture = () => {};
  mark.hasPointerCapture = () => false;
  return (type, x, y) => mark.dispatchEvent(Object.assign(new Event(type), {
    pointerId: 12, button: 0, clientX: x, clientY: y
  }));
}

test('plot points keep the grab offset, clamp both axes and stop on cancellation', t => {
  let plot, mark, point = [0, 0];
  testScene(t, s => {
    plot = s.plot({ x: [-8, 8], y: [-2, 2] });
    mark = s.attach(mw.point(() => point), { plot, step: .25, drag: (x, y) => { point = [x, y]; } }).element;
  });
  const pointer = geometryPointer(t, plot.element, mark);
  const bounds = segmentPart(plot.element, 'marks');
  const [left, top, width, height] = ['x', 'y', 'width', 'height'].map(key => +bounds.getAttribute(key));
  // Grab off-center, then move a quarter of the plot in each direction.
  const x = left + width * 17 / 32, y = top + height * 17 / 32;
  pointer('pointerdown', x, y);
  pointer('pointermove', x + width / 4, y - height / 4);
  assert.deepEqual(point, [4, 1]);
  pointer('pointermove', -1000, 1000);
  assert.deepEqual(point, [-8, -2]);
  pointer('pointercancel', -1000, 1000);
  pointer('pointermove', x, y);
  assert.deepEqual(point, [-8, -2]);
  mark.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowRight', shiftKey: true }));
  mark.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowUp' }));
  assert.deepEqual(point, [-5.5, -1.75]);
  assert.equal(mark.getAttribute('aria-valuenow'), '-5.5');
});

test('a plot handle shares feedback and horizontal movement only with its own slider', t => {
  let plot, mark, mean, spread;
  const { host } = testScene(t, s => {
    mean = s.slider('Mean', { min: -2, max: 2, step: .25, value: 0 });
    spread = s.slider('Spread');
    plot = s.plot();
    mark = s.attach(mw.point(() => [mean.value, spread.value]), { plot, drag: mean }).element;
    const far = s.slider('Outside', { min: 6, max: 7 });
    assert.throws(() => s.attach(mw.point([0, 0]), { plot, drag: far }), /overlap/);
  });
  const pointer = geometryPointer(t, plot.element, mark);
  const linked = node => node.getAttribute('data-linked');
  assert.equal(mark.getAttribute('aria-valuemin'), '-2');
  assert.equal(mark.getAttribute('aria-valuemax'), '2');
  assert.equal(linked(mean.element), null);
  pointer('pointerenter');
  assert.equal(linked(mean.element), '');
  assert.equal(linked(spread.element), null);
  pointer('pointerdown', 250, 125);
  pointer('pointerleave');
  assert.equal(linked(mean.element), 'drag');
  assert.equal(mark.getAttribute('data-pointer'), '');
  pointer('pointermove', 950, 650);
  assert.equal(mean.value, 2);
  assert.equal(spread.value, 0);
  pointer('pointercancel');
  assert.equal(linked(mean.element), null);
  mark.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowDown' }));
  assert.equal(mark.getAttribute('data-pointer'), null);
  assert.equal(mean.value, 1.75);
  assert.equal(linked(mean.element), '');
  mark.dispatchEvent(new Event('focusout'));
  assert.equal(linked(mean.element), null);
  mean.element.dispatchEvent(new Event('pointerenter'));
  assert.equal(linked(mark), '');
  host.disconnectedCallback();
  assert.equal(linked(mark), null);
  host.connectedCallback();
  mean.value = 1;
  assert.equal(linked(mark), null);
  assert.equal(mark.getAttribute('aria-valuenow'), '1');
});

test('a diagonal point backed by one slider moves as one coordinate', t => {
  let position, point;
  const { s } = testScene(t, s => {
    s.bounds(-2, 2, -2, 2);
    position = s.slider('Position', { min: -1, max: 1, value: 0, step: .25 });
    point = mw.point(position, position);
    s.attach(point, { label: 'P' }).draggable();
    s.attach(mw.segment([0, 0], point));
  });
  assert.equal(point.rotate, undefined);
  const [mark] = findParts(s.views, 'geometry-point');
  mark.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowUp' }));
  assert.deepEqual([position.value, point.x, point.y], [.25, .25, .25]);
  position.value = -1;
  assert.deepEqual([point.x, point.y], [-1, -1]);
});

test('shared direct bindings link points and controls without propagating through other points', t => {
  let x, y;
  const { s } = testScene(t, s => {
    x = s.slider('Position');
    y = s.play('Height');
    s.attach(mw.point(x, y), { label: 'P' }).draggable();
    const edge = mw.segment([0, 0], [1, 0]);
    s.attach(edge);
    s.attach(edge.point(x), { label: 'Q' }).draggable();
    s.attach(mw.point(0, 1), { label: 'R' }).draggable();
  });
  const [p, q, r] = findParts(s.views, 'geometry-point');
  const control = y.input.closest('.control');
  const linked = node => node.getAttribute('data-linked');
  x.element.dispatchEvent(new Event('pointerenter'));
  assert.deepEqual([p, q, r, control].map(linked), ['', '', null, null]);
  control.dispatchEvent(new Event('pointerenter'));
  x.element.dispatchEvent(new Event('pointerleave'));
  assert.deepEqual([p, q, r].map(linked), ['', null, null]);
  control.dispatchEvent(new Event('pointerleave'));
  p.dispatchEvent(new Event('pointerenter'));
  assert.deepEqual([x.element, control, q].map(linked), ['', '', null]);
  p.dispatchEvent(new Event('pointerleave'));
  assert.deepEqual([x.element, control].map(linked), [null, null]);
  x.element.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'touch' }));
  assert.equal(linked(p), null);
});

test('a segment drag projects the pointer, stops an animation and supports arrow keys', async t => {
  let P, edge;
  const { s, history, clock } = testScene(t, s => {
    s.bounds(-2, 2, -2, 2);
    edge = mw.segment([-1, -1], [1, 1]);
    s.attach(edge);
    P = edge.point();
    s.attach(P, { label: 'P' }).draggable(.02);
  });
  const svg = s.viewOf(edge).element.parentNode.parentNode;
  const mark = svg.children.find(child => child.getAttribute('part') === 'points').children[0];
  const key = (key, shiftKey = false) => mark.dispatchEvent(Object.assign(new Event('keydown'), { key, shiftKey }));
  key('ArrowRight', true);
  assert.equal(mark.getAttribute('aria-valuetext'), '70%');
  key('ArrowDown');
  assert.equal(mark.getAttribute('aria-valuetext'), '68%');
  history.reset();
  const move = s.play(s.viewOf(P).moveTo([1, 1]), { duration: 100, ease: 'linear' });
  clock.advance(20);
  assert.equal(mark.getAttribute('aria-valuenow'), '0.6');
  const pointer = geometryPointer(t, svg, mark);
  // Moving horizontally along the screen shifts both coordinates equally.
  pointer('pointerdown', 250, 189);
  assert.equal(await move, false);
  pointer('pointermove', 250 + 82.5, 189);
  assert.ok(Math.abs(P.x - .7) < 1e-10);
  assert.equal(P.y, P.x);
  pointer('pointermove', -2000, 189);
  pointer('pointerup', -2000, 189);
  assert.equal(P.x, -1);
});

test('projection stops at endpoints while the mirror extends along the whole axis', async t => {
  let edge, A, B, P, H, Q;
  const { s, history } = testScene(t, s => {
    A = mw.point(0, 0);
    s.attach(A, { label: 'A' });
    B = mw.point(1, 1);
    s.attach(B, { label: 'B' });
    edge = mw.segment(A, B);
    s.attach(edge);
    P = mw.point(2, 3);
    s.attach(P, { label: 'P' });
    H = mw.project(P, edge);
    s.attach(H, { label: 'H' });
    Q = mw.reflect(P, edge);
    s.attach(Q, { label: 'Q' });
  });
  assert.deepEqual([H.x, H.y], [1, 1]);
  assert.deepEqual([Q.x, Q.y], [3, 2]);
  await s.play(s.viewOf(B).moveTo([0, 4]), { duration: 0 });
  assert.deepEqual([H.x, H.y], [0, 3]);
  assert.deepEqual([Q.x, Q.y], [-2, 3]);
  await s.play(s.viewOf(P).reflect(edge), { duration: 0 });
  assert.deepEqual([P.x, Q.x], [-2, 2]);
  history.undo();
  assert.deepEqual([P.x, Q.x], [2, -2]);
  await s.play(s.viewOf(B).moveTo(A), { duration: 0 });
  assert.deepEqual([H.x, H.y], [0, 0]);
  assert.ok(Number.isNaN(Q.x));
  assert.throws(() => s.play(s.viewOf(P).reflect(edge)), /finite/);
  assert.throws(() => mw.project(P, A), /segment/);
});

test('project computes live coordinates without adding marks to the diagram', t => {
  let end, point, foot, edge;
  const { s } = testScene(t, s => {
    end = s.state([4, 0]);
    point = s.state([1, 3]);
    edge = mw.segment([0, 0], end);
    s.attach(edge);
    foot = mw.project(point, edge);
  });
  assert.deepEqual(foot(), [1, 0]);
  point.value = [5, 3];
  assert.deepEqual(foot(), [4, 0]);
  point.value = [-1, 3];
  assert.deepEqual(foot(), [0, 0]);
  end.value = [0, 0];
  assert.deepEqual(foot(), [0, 0]);
  end.value = [0, 4];
  assert.deepEqual(foot(), [0, 3]);
  point.value = [NaN, NaN];
  assert.ok(foot().every(Number.isNaN));
  point.value = [0, 2];
  assert.deepEqual(foot(), [0, 2]);
  const drawing = s.viewOf(edge).element;
  assert.deepEqual(drawing.parentNode.children, [drawing]);
  for (const layer of ['points', 'annotations', 'labels']) {
    assert.equal(segmentPart(s.views.children[0], layer).children.length, 0);
  }
});

test('individually styled segments follow a projected point during dragging and undo', t => {
  let band, line, drop;
  const { s, history } = testScene(t, s => {
    s.bounds(-2, 2, -2, 2);
    const base = mw.segment([-1, 0], [1, 0]);
    s.attach(base);
    const P = mw.point(0, 1);
    s.attach(P, { label: 'P' }).draggable();
    const H = mw.project(P, base);
    band = s.attach(mw.segment([-1, 0], H)).class('band').element;
    line = s.attach(mw.segment([-1, 0], H)).class('ah').element;
    drop = s.attach(mw.segment(H, P)).class('ph').element;
  });
  const svg = s.views.children[0];
  const pointer = geometryPointer(t, svg, segmentPart(svg, 'points').children[0]);
  const check = x => {
    assert.equal(+segmentPart(band, 'band').getAttribute('x2'), x);
    assert.equal(+segmentPart(line, 'ah').getAttribute('x2'), x);
    assert.equal(+segmentPart(drop, 'ph').getAttribute('x1'), x);
  };
  check(250);
  pointer('pointerdown', 250, 106);
  pointer('pointermove', 290, 106);
  pointer('pointerup', 290, 106);
  check(290);
  history.undo();
  check(250);
});

test('one reflection moves the whole group and can be undone in one step', async t => {
  let A, B, mirror;
  const { s, history } = testScene(t, s => {
    A = mw.point(3, 1);
    s.attach(A, { label: 'A' });
    B = mw.point(2, -1);
    s.attach(B, { label: 'B' });
    mirror = mw.segment([-2, 0], [2, 0]);
    s.attach(mirror);
  });
  await s.play(s.group(A, B).reflect(mirror), { duration: 0 });
  assert.deepEqual([A.x, A.y, B.x, B.y], [3, -1, 2, 1]);
  history.undo();
  assert.deepEqual([A.y, B.y], [1, -1]);
  assert.equal(history.canUndo, false);
  await s.play(s.viewOf(A).scale(.5, { about: B }), { duration: 0 });
  assert.deepEqual([A.x, A.y], [2.5, 0]);
});

test('the crossing can disappear and recover without leaving a stale location', async t => {
  let tip, crossing, base, moving;
  const { s } = testScene(t, s => {
    base = mw.segment([-1, 0], [1, 0]);
    s.attach(base);
    tip = mw.point(1, 1);
    s.attach(tip, { label: 'tip' });
    moving = mw.segment([0, -1], tip);
    s.attach(moving);
    crossing = mw.intersection(base, moving);
    s.attach(crossing, { label: 'X' });
  });
  assert.deepEqual([crossing.x, crossing.y], [.5, 0]);
  const go = p => s.play(s.viewOf(tip).moveTo(p), { duration: 0 });
  await go([1, -1]);  // Parallel
  assert.ok(Number.isNaN(crossing.x));
  await go([4, 1]);   // Supporting lines meet outside the segment
  assert.ok(Number.isNaN(crossing.x));
  await go([1, 0]);   // Shared endpoint
  assert.deepEqual([crossing.x, crossing.y], [1, 0]);
  assert.ok(mw.intersection(base, base)().every(Number.isNaN));
});

test('each lesson stage runs independently and the final scene solves the path', t => {
  const page = readFileSync(new URL('../widgets/scenes.html', import.meta.url), 'utf8');
  const { sources } = JSON.parse(page.split('<script id="sources" type="application/json">')[1].split('</script>')[0]);
  const clock = frameClock();
  const types = installHost(t, clock);
  for (const key of ['path-draw', 'path-measure', 'path-reflect', 'shortest-path', 'mirror-lab']) {
    runInNewContext(sources[key], { MathWidgets: mw });
    const Widget = types.get(key === 'mirror-lab' ? key : 'shortest-path');
    types.clear();
    const host = new Widget();
    host.isConnected = true;
    host.connectedCallback();
    const [views, , controls] = host.shadowRoot.children[1].children;
    const [figure, formula] = views.children;
    assert.equal(figure.localName, 'svg');
    assert.equal(Boolean(formula), key !== 'path-draw');
    if (key === 'shortest-path') {
      const text = () => formula.children[0].children[0].children.at(-1).textContent;
      assert.equal(text(), '5.702');
      const [solve, history] = controls.children;
      solve.dispatchEvent(new Event('click'));
      clock.advance(1000);
      assert.equal(text(), '5.000');
      history.children[0].dispatchEvent(new Event('click'));
      assert.equal(text(), '5.702');
    }
    host.disconnectedCallback();
  }
});

test('formulas support visibility, animation, and undo without creating an SVG', async t => {
  let equation;
  const { s, history } = testScene(t, s => {
    equation = s.math('x^2');
  });
  assert.equal(equation.parentNode.children.length, 1);
  await s.play(s.fadeOut(equation), { duration: 0 });
  assert.equal(equation.style.display, 'none');
  history.undo();
  assert.notEqual(equation.style.display, 'none');
  s.hide(equation);
  s.show(equation);
  assert.notEqual(equation.style.display, 'none');
});

test('inline labels retain semantic math and accessible names as values change', t => {
  let mean, reset, rms, divergence;
  const { s, host } = testScene(t, s => {
    mean = s.slider('Mean $\\mu$', { max: 5, value: 3, stepper: true });
    reset = s.button('Reset $\\mu$ and $\\sigma$', () => { mean.value = 0; });
    rms = s.readout('RMS $\\sqrt{\\frac{x^2+y^2}{2}} =$', () => Math.hypot(mean.value, 4) / Math.SQRT2);
    divergence = s.readout('$D_{\\mathrm{KL}}(P\\parallel Q)$ in nats', () => mean.value ** 2 / 2);
  });
  const inline = root => findParts(root, 'inline-math');
  const [symbol] = inline(mean.element);
  assert.equal(symbol.localName, 'math-widgets-formula');
  const [math] = symbol.children;
  assert.equal(math.localName, 'math');
  assert.equal(math.getAttribute('display'), 'inline');
  assert.equal(mean.input.getAttribute('aria-label'), 'Mean μ');
  const controls = mean.element.children.at(-1).children;
  assert.deepEqual(controls.map(el => el.getAttribute('aria-label')),
    ['Decrease Mean μ', 'Mean μ value', 'Increase Mean μ']);
  const play = s.play('Angle $\\theta$');
  assert.equal(play.element.children[1].getAttribute('aria-label'), 'Play Angle θ');
  assert.equal(reset.textContent, 'Reset μ and σ');
  assert.deepEqual(inline(reset).map(box => box.textContent), ['μ', 'σ']);
  assert.equal(inline(divergence.parentNode)[0].textContent, 'DKL(P∥Q)');
  assert.equal(divergence.getAttribute('aria-label'), 'D_KL(P∥Q) in nats');
  const [root] = inline(rms.parentNode);
  assert.match(rms.getAttribute('aria-label'), /^RMS √.*x\^2\+y\^2.*\/.*2.*=$/);
  assert.equal(divergence.value, '4.5');
  reset.dispatchEvent(new Event('click'));
  assert.equal(divergence.value, '0');
  assert.equal(inline(rms.parentNode)[0], root);
  assert.equal(inline(mean.element)[0], symbol);
  host.disconnectedCallback();
});

test('label delimiters preserve ordinary prices, invalid math, and literal markup', t => {
  const { s } = testScene(t, () => {});
  for (const text of ['Total $5', '$5 to $10', '$$x$$', 'Cost $', 'Missing $\\sqrt{x$', '$\\unknown{x}$']) {
    const toggle = s.toggle(text);
    assert.equal(toggle.input.getAttribute('aria-label'), text);
    assert.equal(toggle.element.children[0].textContent, text);
    assert.equal(findParts(toggle.element, 'inline-math').length, 0);
  }
  const button = s.button('Cost \\$5', () => {});
  assert.equal(button.textContent, 'Cost $5');
  const mixed = s.readout('<b>Scale</b> $x$', 1);
  assert.equal(mixed.parentNode.children[0].textContent, '<b>Scale</b> x');
  assert.equal(mixed.parentNode.children[0].children.some(el => el.localName === 'b'), false);
});

test('delay and stagger apply to whole moves and validation precedes animation', async t => {
  let A, B;
  const { s, clock } = testScene(t, s => {
    A = mw.point(0, 0);
    s.attach(A, { label: 'A' });
    B = mw.point(0, 0);
    s.attach(B, { label: 'B' });
  });
  const move = s.play(s.viewOf(A).moveTo([1, 2]), s.viewOf(B).moveTo([1, 2]),
    { duration: 100, delay: 50, stagger: 50, ease: 'easeIn' });
  clock.advance(50);
  assert.deepEqual([A.x, B.x], [0, 0]);
  clock.advance(50);
  assert.deepEqual([A.x, A.y, B.x, B.y], [0.25, 0.5, 0, 0]);
  clock.advance(100);
  assert.equal(await move, true);
  assert.deepEqual([A.x, A.y, B.x, B.y], [1, 2, 1, 2]);
  assert.throws(() => s.play(s.viewOf(A).moveBy([2, 0]), { stagger: -1 }), RangeError);
  assert.throws(() => s.play(s.viewOf(A).moveBy([2, 0]), { ease: 'unknown' }), TypeError);
  assert.equal(s.playing, false);
});

const settle = () => new Promise(resolve => setImmediate(resolve));

test('sequences evaluate relative moves at each step and stop on manual edits or undo during pauses', async t => {
  let x, y;
  const { s, clock, history, host } = testScene(t, s => {
    x = s.state(0);
    y = s.state(1);
  });
  const add = x.by(3, { duration: 100 });
  const done = s.sequence(add, add, () => [x.to(0), y.to(x.value), { duration: 0 }]);
  clock.advance(100);
  await settle();
  clock.advance(100);
  assert.equal(await done, true);
  assert.deepEqual([x.value, y.value], [0, 6]);
  history.undo();
  assert.deepEqual([x.value, y.value], [6, 1]);
  const interrupted = s.sequence(add, s.wait(200), add);
  clock.advance(100);
  await settle();
  assert.equal(s.playing, true);
  x.value = 5;
  assert.equal(await interrupted, false);
  clock.advance(1000);
  assert.equal(x.value, 5);
  const undone = s.sequence(add, s.wait(100), add);
  clock.advance(100);
  await settle();
  history.undo();
  assert.equal(await undone, false);
  assert.equal(x.value, 5);
  const paused = s.sequence(s.wait(100), add);
  host.disconnectedCallback();
  assert.equal(await paused, false);
  assert.equal(s.playing, false);
  assert.equal(x.value, 5);
});

test('guided steps prepare the first reveal once and play an array of moves together', async t => {
  let line, question, answer, descriptions = 0;
  const { s, clock, host } = testScene(t, s => {
    line = s.attach(mw.path([[0, 0], [1, 1]])).element;
    question = s.math('m = ?');
    answer = s.math('m = 1');
    s.step('Draw the line', () => {
      descriptions++;
      return s.draw(line);
    }, { duration: 100 });
    s.step('Reveal the slope', () => [s.fadeOut(question), s.fadeIn(answer)], { duration: 100 });
    s.step('Ask again', () => s.fadeIn(question), { duration: 0 });
  });
  const { steps } = s;
  const nav = s.controls.children[0];
  const [back, count, next, caption] = nav.children;
  assert.equal(nav.getAttribute('data-layout'), 'counter');
  assert.equal(caption.getAttribute('aria-live'), 'polite');
  assert.equal(count.textContent, '0 / 3');
  assert.deepEqual([steps.index, steps.length, back.disabled, next.textContent], [0, 3, true, 'Start']);
  const visible = () => [line, question, answer].map(mark => mark.style.display !== 'none');
  assert.deepEqual(visible(), [false, true, false]);
  assert.equal(steps.back(), false);
  next.dispatchEvent(new Event('click'));
  assert.equal(next.getAttribute('aria-disabled'), 'true');
  next.dispatchEvent(new Event('click'));
  assert.equal(steps.index, 1);
  assert.equal(await steps.next(), false);
  clock.advance(50);
  assert.equal(line.getAttribute('stroke-dashoffset'), '0.5');
  clock.advance(50);
  assert.equal(next.getAttribute('aria-disabled'), null);
  assert.deepEqual([steps.index, back.disabled, next.textContent], [1, false, 'Next']);
  assert.ok(!next.disabled, 'The forward control stays focusable');
  assert.deepEqual(visible(), [true, true, false]);
  const reveal = steps.next();
  clock.advance(50);
  assert.deepEqual([question.style.opacity, answer.style.opacity], ['0.5', '0.5']);
  clock.advance(50);
  assert.equal(await reveal, true);
  assert.match(caption.textContent, /Reveal the slope/);
  assert.equal(count.textContent, '2 / 3');
  assert.deepEqual(visible(), [true, false, true]);
  assert.equal(await steps.next(), true);
  assert.deepEqual(visible(), [true, true, true]);
  assert.equal(await steps.next(), false);
  assert.equal(next.textContent, 'Restart');
  next.dispatchEvent(new Event('click'));
  assert.deepEqual(visible(), [false, true, false]);
  assert.equal(steps.index, 0);
  clock.matchMedia = () => ({ matches: true });
  assert.equal(await steps.next(), true);
  assert.equal(descriptions, 1);
});

test('guided steps prepare a whole vector field in at most one redraw', async t => {
  let field, samples = 0;
  const { s } = testScene(t, s => {
    const model = mw.vectorField((x, y) => {
      samples++;
      return [-y, x];
    });
    field = s.attach(model, { x: [-2, 2], y: [-2, 2] }).elements;
    samples = 0;
    s.step('Show field', () => s.fadeIn(model), { duration: 0 });
    assert.ok(samples <= field.length, 'Sampled ' + samples + ' times for ' + field.length + ' arrows');
  });
  assert.ok(field.every(arrow => arrow.style.display === 'none'));
  await s.steps.next();
  assert.ok(field.every(arrow => arrow.style.display !== 'none'));
});

for (const layout of ['dots', 'names']) {
  test('guided steps use ' + layout + ' to jump, rewind and restart', t => {
    let x;
    const { s } = testScene(t, s => {
      assert.equal(s.steps.layout(layout), s.steps);
      x = s.state(0);
      s.step('Diameter', () => x.to(1), { duration: 0 });
      s.step('Triangle', () => x.by(2), { duration: 0 });
    });
    const nav = s.controls.children[0];
    assert.equal(nav.getAttribute('data-layout'), layout);
    const keys = nav.children.filter(el => el.getAttribute('part') === 'step-choice');
    assert.deepEqual(keys.map(key => key.textContent), ['Diameter', 'Triangle']);
    const values = () => [s.steps.index, x.value, ...keys.map(key => key.getAttribute('aria-current'))];
    assert.deepEqual(values(), [0, 0, null, null]);
    keys[1].dispatchEvent(new Event('click'));
    assert.deepEqual(values(), [2, 3, null, 'step']);
    keys[0].dispatchEvent(new Event('click'));
    assert.deepEqual(values(), [1, 1, 'step', null]);
    keys[0].dispatchEvent(new Event('click'));
    assert.deepEqual(values(), [0, 0, null, null]);
  });
}

test('guided keyboard shortcuts stay within the scene and reach the opening state', t => {
  const { s } = testScene(t, s => {
    const x = s.state(0);
    s.step('One', () => x.to(1), { duration: 0 });
    s.step('Two', () => x.to(2), { duration: 0 });
  });
  function press(key) {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
    s.controls.children[0].dispatchEvent(event);
    assert.equal(event.defaultPrevented, true);
    return s.steps.index;
  }
  assert.deepEqual(['ArrowRight', 'End', 'ArrowLeft', 'Home', 'ArrowLeft'].map(press), [1, 2, 1, 0, 0]);
});

test('guided jumps apply skipped moves in one edit and animate only the destination', async t => {
  let x;
  const { s, clock, history } = testScene(t, s => {
    x = s.state(1);
    s.step('First', () => x.by(2), { delay: 500 });
    s.step('Second', () => x.by(3));
    s.step('Third', () => x.by(4), { duration: 100, ease: 'linear' });
  });
  const { steps } = s;
  const values = () => [steps.index, x.value, s.playing];
  const jump = steps.goTo(3);
  assert.deepEqual(values(), [3, 6, true]);
  clock.advance(50);
  assert.deepEqual(values(), [3, 8, true]);
  clock.advance(50);
  assert.equal(await jump, true);
  history.undo();
  assert.deepEqual(values(), [0, 1, false]);
  history.redo();
  assert.deepEqual(values(), [3, 10, false]);
  assert.equal(await steps.goTo(1), true);
  assert.deepEqual(values(), [1, 3, false]);
  const interrupted = steps.goTo(3);
  clock.advance(50);
  assert.equal(await steps.goTo(0), true);
  assert.equal(await interrupted, false);
  clock.advance(500);
  assert.deepEqual(values(), [0, 1, false]);
});

test('guided steps capture values when advancing and rewind only the moves they played', async t => {
  let x, y, free;
  const { s } = testScene(t, s => {
    x = s.state(1);
    y = s.state(2);
    free = s.state(3);
    s.step('Move x', () => x.by(2), { duration: 0 });
    s.step('Move both', () => [x.by(1), y.to(8)], { duration: 0 });
  });
  const { steps } = s;
  const values = () => [steps.index, x.value, y.value, free.value];
  await steps.next();
  assert.deepEqual(values(), [1, 3, 2, 3]);
  x.value = 10;
  y.value = 11;
  await steps.next();
  free.value = 12;
  assert.deepEqual(values(), [2, 11, 8, 12]);
  assert.equal(steps.back(), true);
  assert.deepEqual(values(), [1, 10, 11, 12]);
  x.value = 20;
  await steps.next();
  assert.deepEqual(values(), [2, 21, 8, 12]);
  assert.equal(steps.reset(), true);
  assert.deepEqual(values(), [0, 1, 11, 12]);
  assert.equal(steps.reset(), false);
});

test('Back and Undo interrupt guided motion and restore the step index with its values', async t => {
  let P;
  const { s, clock, history } = testScene(t, s => {
    P = mw.point(0, 1);
    s.attach(P, { label: 'P' });
    s.step('Translate', () => s.viewOf(P).moveBy([4, 2]), { duration: 100, ease: 'linear' });
  });
  const { steps } = s;
  const values = () => [steps.index, P.x, P.y, s.playing];
  const first = steps.next();
  clock.advance(50);
  assert.deepEqual(values(), [1, 2, 2, true]);
  steps.back();
  assert.equal(await first, false);
  clock.advance(100);
  assert.deepEqual(values(), [0, 0, 1, false]);
  history.undo();
  assert.deepEqual(values(), [1, 4, 3, false]);
  history.redo();
  assert.deepEqual(values(), [0, 0, 1, false]);
  const second = steps.next();
  clock.advance(50);
  history.undo();
  assert.equal(await second, false);
  assert.deepEqual(values(), [0, 0, 1, false]);
  history.redo();
  assert.deepEqual(values(), [1, 4, 3, false]);
  steps.back();
  assert.deepEqual(values(), [0, 0, 1, false]);
});

test('a scene without guided steps stays empty and cannot register steps after setup', t => {
  const { s } = testScene(t, () => {});
  assert.equal(s.controls.children.length, 0);
  assert.throws(() => s.step('Late', () => []), /setup/);
  assert.throws(() => s.steps.layout('names'), /setup/);
  assert.equal(s.steps.length, 0);
  assert.equal(s.controls.children.length, 0);
});

test('guided steps reject invalid descriptions, immediate playback and late registration', async t => {
  const { s } = testScene(t, s => {
    const x = s.state(0);
    const move = () => x.to(1);
    assert.throws(() => s.steps.layout('unknown'), /counter|layout/i);
    assert.throws(() => s.step(' ', move), TypeError);
    assert.throws(() => s.step('Move', move()), TypeError);
    assert.throws(() => s.step('Empty', () => []), /move/);
    assert.throws(() => s.step('Missing', () => [move(), undefined]), /move/);
    assert.throws(() => s.step('Nested', () => s.step('Inner', move)), /setup/);
    assert.throws(() => s.step('Play', () => s.play(move())), /Return a move/);
    assert.throws(() => s.step('Sequence', () => s.sequence(move())), /Return a move/);
    s.step('Valid', move, { duration: 0 });
  });
  assert.throws(() => s.step('Late', () => []), /setup/);
  for (const index of [-1, .5, 2, NaN]) assert.throws(() => s.steps.goTo(index), RangeError);
  assert.equal(s.steps.length, 1);
  assert.equal(await s.steps.next(), true);
});

test('draw and fade share the animation clock and restore style, visibility and history', async t => {
  let line;
  const { s, clock, history } = testScene(t, s => {
    line = s.attach(mw.path([[0, 0], [0, 1]]), { dash: '4 2', opacity: 0.8 }).element;
    s.hide(line);
  });
  assert.equal(line.style.display, 'none');
  const draw = s.play(s.draw(line), { duration: 100 });
  clock.advance(50);
  assert.equal(line.getAttribute('stroke-dashoffset'), '0.5');
  clock.advance(50);
  assert.equal(await draw, true);
  assert.equal(line.getAttribute('stroke-dasharray'), '4 2');
  assert.equal(line.getAttribute('pathLength'), null);
  history.undo();
  assert.equal(line.style.display, 'none');
  history.redo();
  assert.notEqual(line.style.display, 'none');
  const fade = s.play(s.fadeOut(line), { duration: 100 });
  clock.advance(50);
  assert.equal(line.style.opacity, '0.4');
  clock.advance(50);
  assert.equal(await fade, true);
  assert.equal(line.style.display, 'none');
  clock.matchMedia = () => ({ matches: true });
  assert.equal(await s.sequence(s.wait(5000), s.fadeIn(line)), true);
  assert.notEqual(line.style.display, 'none');
  assert.equal(s.playing, false);
});

test('scene timing uses milliseconds and histories are isolated by instance', async t => {
  const clock = frameClock();
  const types = installHost(t, clock);
  const scenes = [];
  scene('demo-timing', s => {
    const x = s.state(2);
    scenes.push({ x, play: s.play, moves: s.history({ controls: false }) });
  });
  const Widget = types.get('demo-timing');
  for (const host of [new Widget(), new Widget()]) {
    host.isConnected = true;
    host.connectedCallback();
  }
  const [first, second] = scenes;
  const done = first.play(first.x.to(8), { duration: 1000, ease: 'linear' });
  clock.advance(500);
  assert.equal(first.x.value, 5);
  assert.equal(second.x.value, 2);
  clock.advance(500);
  assert.equal(await done, true);
  assert.equal(first.x.value, 8);
  first.moves.undo();
  assert.equal(first.x.value, 2);
  assert.equal(first.moves.canUndo, false);

  second.x.value = 7;
  assert.equal(second.x.value, 7);
  const increment = second.play(second.x.by(2));
  clock.advance(10000);
  assert.equal(await increment, true);
  assert.equal(second.x.value, 9);
  second.moves.undo();
  assert.equal(second.x.value, 7);
  assert.equal(first.x.value, 2);
});

test('one move records its state write and simultaneous animation targets as one undo step', async t => {
  const clock = frameClock();
  const types = installHost(t, clock);
  let first, second, moves, selected, flip, history, done;
  scene('test-flips', s => {
    first = s.state(0);
    second = s.state(0);
    moves = s.state(0);
    selected = s.state(false, { history: false });
    flip = s.button('Flip', () => {
      moves.value++;
      done = s.play(first.to(180, { duration: 100, ease: 'linear' }),
        second.to(180, { duration: 100, ease: 'linear' }));
    }).enabledWhen(() => selected.value && !s.playing);
    history = s.history({ controls: false });
    s.onRestore(() => { selected.value = false; });
  });
  const host = new (types.get('test-flips'))();
  host.isConnected = true;
  host.connectedCallback();
  selected.value = true;
  assert.equal(history.canUndo, false);
  assert.equal(flip.disabled, false);
  flip.dispatchEvent(new Event('click'));
  assert.equal(flip.disabled, true);
  clock.advance(50);
  assert.deepEqual([first.value, second.value, first.target, second.target], [90, 90, 180, 180]);
  history.undo();
  assert.equal(await done, false);
  clock.advance(100);
  assert.deepEqual([first.value, second.value, moves.value, selected.value], [0, 0, 0, false]);
  assert.equal(history.canUndo, false);
  history.redo();
  assert.deepEqual([first.value, second.value, moves.value], [180, 180, 1]);
  assert.equal(history.canRedo, false);
  history.reset();
  assert.deepEqual([first.value, second.value, moves.value], [0, 0, 0]);
  history.undo();
  assert.deepEqual([first.value, second.value, moves.value], [180, 180, 1]);
});

test('a new animation starts at the displayed position and direct edits take ownership', async t => {
  const clock = frameClock();
  const types = installHost(t, clock);
  let s, x;
  scene('test-retarget', api => {
    s = api;
    x = s.state(0, { min: -10, max: 10 });
  });
  const host = new (types.get('test-retarget'))();
  host.isConnected = true;
  host.connectedCallback();
  const playTo = n => s.play(x.to(n, { duration: 100, ease: 'linear' }));
  const first = playTo(20);
  clock.advance(40);
  assert.deepEqual([x.value, x.target], [4, 10]);
  const second = playTo(-8);
  assert.equal(await first, false);
  clock.advance(50);
  assert.equal(x.value, -2);
  x.value = 3;
  assert.equal(await second, false);
  clock.advance(100);
  assert.deepEqual([x.value, x.target, s.playing], [3, 3, false]);
  const third = playTo(8);
  clock.advance(100);
  assert.equal(await third, true);
  assert.deepEqual([x.value, x.target, s.playing], [8, 8, false]);
});

test('stop cancels delayed moves, a waiting sequence and a running playback together', async t => {
  const { s, host, clock } = testScene(t, () => {});
  const x = s.state(0), y = s.state(0);
  const timer = s.play('Time', { duration: 100 });
  const move = s.play(x.to(1, { delay: 80 }));
  const sequence = s.sequence(s.wait(100), y.to(1));
  let events = 0;
  host.addEventListener('input', () => events++);
  clock.advance(30);
  assert.equal(events, 0);
  timer.element.children[1].dispatchEvent(new Event('click'));
  clock.advance(20);
  assert.equal(timer.value, 0.2);
  s.stop();
  clock.advance(1000);
  assert.deepEqual(await Promise.all([move, sequence]), [false, false]);
  assert.deepEqual([x.value, y.value, timer.value, timer.playing, s.playing], [0, 0, 0.2, false, false]);
});

test('history icons keep their labels and move focus to the available action', t => {
  let value;
  const { s, host } = testScene(t, s => {
    value = s.state(1);
    s.history();
  });
  const [group] = s.controls.children;
  const [undo, redo, reset] = group.children;
  assert.equal(group.getAttribute('role'), 'group');
  assert.equal(group.getAttribute('aria-label'), 'History');
  assert.deepEqual(group.children.map(button => [
    button.getAttribute('part'), button.textContent, button.getAttribute('title')
  ]), [
    ['button undo', 'Undo', 'Undo'],
    ['button redo', 'Redo', 'Redo'],
    ['button reset', 'Reset', 'Reset']
  ]);
  for (const button of group.children) {
    button.focus = () => { if (!button.disabled) host.shadowRoot.activeElement = button; };
  }
  const state = () => [value.value, undo.disabled, redo.disabled];
  assert.deepEqual(state(), [1, true, true]);
  value.value = 2;
  assert.deepEqual(state(), [2, false, true]);
  undo.focus();
  undo.dispatchEvent(new Event('click'));
  assert.deepEqual(state(), [1, true, false]);
  assert.equal(host.shadowRoot.activeElement, redo);
  redo.dispatchEvent(new Event('click'));
  assert.deepEqual(state(), [2, false, true]);
  assert.equal(host.shadowRoot.activeElement, undo);
  reset.focus();
  reset.dispatchEvent(new Event('click'));
  assert.deepEqual(state(), [1, false, true]);
  undo.dispatchEvent(new Event('click'));
  assert.deepEqual(state(), [2, false, false]);
});

test('history enabled after setup starts from the current state', t => {
  const types = installHost(t, frameClock());
  let value, enable;
  scene('late-history', s => {
    value = s.state(1);
    enable = () => s.history({ controls: false });
  });
  const host = new (types.get('late-history'))();
  host.connectedCallback();
  value.value = 2;
  const history = enable();
  value.value = 3;
  history.undo();
  assert.equal(value.value, 2);
  history.redo();
  assert.equal(value.value, 3);
  history.reset();
  assert.equal(value.value, 2);
});

test('tracked playback groups frames into one edit and separates replay and manual scrubbing', t => {
  const clock = frameClock();
  const types = installHost(t, clock);
  let timer, history;
  scene('test-clock', s => {
    timer = s.play('Time', { value: 0.25, duration: 100, history: true });
    history = s.history({ controls: false });
  });
  const host = new (types.get('test-clock'))();
  host.isConnected = true;
  host.connectedCallback();
  const press = () => timer.input.parentNode.parentNode.children[1].dispatchEvent(new Event('click'));
  press();
  clock.advance(25);
  assert.equal(timer.value, 0.5);
  clock.advance(50);
  assert.equal(timer.playing, false);
  assert.equal(timer.value, 1);
  press();
  assert.equal(timer.value, 0);
  clock.advance(30);
  clock.advance(20);
  timer.value = 0.8;
  clock.advance(100);
  assert.equal(timer.value, 0.8);
  history.undo();
  assert.equal(timer.value, 0.5);
  history.undo();
  assert.equal(timer.value, 1);
  history.undo();
  assert.equal(timer.value, 0.25);
  assert.equal(history.canUndo, false);
});

test('nested scene layouts preserve object identity and grid drawing order', t => {
  const types = installHost(t);
  let row, grid, group;
  scene('test-layouts', s => {
    row = s.row(3, i => ({ element: document.createElement('span'), number: i + 1 }));
    grid = s.grid(2, 2, (r, c) => ({ element: document.createElement('span'), position: [r, c] }));
    group = s.group(row, grid);
  });
  const host = new (types.get('test-layouts'))();
  host.connectedCallback();
  assert.equal(group[0], row);
  assert.equal(group[1], grid);
  assert.deepEqual(group.element.children, [row.element, grid.element]);
  assert.deepEqual(row.map(item => item.number), [1, 2, 3]);
  assert.deepEqual(grid.map(item => item.position), [[0, 0], [0, 1], [1, 0], [1, 1]]);
  assert.deepEqual(grid.element.children, grid.map(item => item.element));
});

test('all gallery and Studio scripts load and reconnect with the downloadable bundle', t => {
  const root = new URL('../widgets/', import.meta.url);
  const read = path => readFileSync(new URL(path, root), 'utf8');
  const types = installExampleHost(t);
  const env = { HTMLElement, customElements, document, Event, URL, setTimeout, clearTimeout };
  const MathWidgets = runInNewContext(read('math-widgets.js') + '\nMathWidgets', env);
  const studio = read('scenes.html');
  const { sources } = JSON.parse(studio.split('<script id="sources" type="application/json">')[1].split('</script>')[0]);

  // The developer export combines both sample directories in examples/.
  for (const folder of ['examples/', '_studio/examples/']) {
    const dir = new URL(folder, root);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter(name => name.endsWith('.js'))) {
      const source = read(folder + file);
      const tag = source.match(/MathWidgets\.(?:scene|defineWidget)\(['"]([\w-]+)['"]/)?.[1];
      assert.ok(tag, file);
      if (tag in sources) assert.equal(sources[tag], source, 'stale Studio sample ' + tag);
      assert.ok(!types.has(tag), 'duplicate example tag ' + tag);
      runInNewContext(source, { ...env, MathWidgets }, { filename: file });
      const Widget = types.get(tag);
      assert.ok(Widget, file);
      const host = new Widget();
      for (let i = 0; i < 2; i++) {
        host.isConnected = true;
        assert.doesNotThrow(() => host.connectedCallback(), file);
        assert.ok(host.shadowRoot.children.length, file);
        host.isConnected = false;
        host.disconnectedCallback();
      }
    }
  }
  const cards = [...read('index.html').matchAll(/id="([\w-]+)" href="#\1" data-topic=/g)];
  assert.ok(cards.length > 0);
  for (const [, tag] of cards) assert.ok(types.has(tag), 'missing gallery script for ' + tag);
  const nav = studio.split('<nav id="examples"')[1].split('</nav>')[0];
  for (const [, tag] of nav.matchAll(/<a id="([\w-]+)"/g)) {
    assert.ok(types.has(tag) && sources[tag], 'missing Studio script for ' + tag);
  }
});

test('the guide’s copyable scenes run with the downloadable browser file', t => {
  const read = file => readFileSync(new URL('../widgets/' + file, import.meta.url), 'utf8');
  const guide = read('reference.html');
  const types = installHost(t, frameClock());
  const MathWidgets = runInNewContext(read('math-widgets.js') + '\nMathWidgets',
    { HTMLElement, customElements, document, Event, URL });
  let count = 0;
  for (const [, snippet] of guide.matchAll(/<pre[^>]*><code>([\s\S]*?)<\/code><\/pre>/g)) {
    const text = snippet.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    const source = text.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? text;
    const tag = source.match(/^\s*(?:MathWidgets\.)?(?:scene|defineWidget)\('([^']+)'/m)?.[1];
    if (!tag) continue;
    count++;
    if (text.startsWith('<!doctype html>')) {
      assert.ok(text.includes('<script src="math-widgets.js"></script>'), tag);
      assert.ok(text.includes('<' + tag + '></' + tag + '>'), tag);
    }
    runInNewContext(source, { MathWidgets });
    const host = new (types.get(tag))();
    host.connectedCallback();
    assert.equal(host.getAttribute('data-mw-theme'), 'calgary', tag);
    host.disconnectedCallback();
  }
  assert.ok(count >= 16, 'Missing runnable example in reference.html');
  // The styling section uses the real gradient descent controls.
  const descent = read('examples/descent-lab.js');
  for (const part of ['single-step', 'run-steps']) {
    assert.ok(descent.includes(`.class('${part}')`));
    assert.ok(guide.includes(`descent-lab::part(${part})`));
  }
  const projection = guide.split('id="projection-guides"')[1].split('</section>')[0];
  const [js, css] = [...projection.split('<details>')[1].matchAll(/<code>([\s\S]*?)<\/code>/g)].map(match => match[1]);
  assert.ok(read('reference.js').includes(js.replaceAll('&gt;', '>')));
  assert.ok(read('gallery.css').includes(css));
  const theme = read('themes/calgary.css');
  assert.doesNotMatch(theme, /data-vector-field|--geometry-projection|part~=projection/);
  for (const tag of types.keys()) assert.ok(!theme.includes(tag), 'Example style in Calgary: ' + tag);
  for (const rule of read('examples/field-lab.css').trim().split('\n')) assert.ok(guide.includes(rule));
  for (const tag of ['parabola-lab', 'thales-demo', 'field-lab', 'square-explorer', 'sine-slope', 'marked-trapezoid', 'projection-demo']) {
    assert.ok(types.has(tag), tag + ' missing from the guide');
  }
});

test('offline lessons typeset the explanations and run every scene and example', t => {
  const root = new URL('../widgets/', import.meta.url);
  const page = readFileSync(new URL('scenes.html', root), 'utf8');
  const bundle = page.split('<script id="widget-library">')[1].split('</script>')[0];
  const { sources, styles, lessons: notes } = JSON.parse(page.split('<script id="sources" type="application/json">')[1].split('</script>')[0]);
  const lessons = readFileSync(new URL('_studio/course.js', root), 'utf8');
  const { starters, course } = runInNewContext(lessons + '\n({ starters, course })', { sources, styles });
  const types = installHost(t, frameClock());
  const offline = runInNewContext(bundle + '\nMathWidgets', { HTMLElement, customElements, document, Event, URL });
  assert.equal(course.length, 15);
  assert.deepEqual(notes, JSON.parse(readFileSync(new URL('_studio/lessons.json', root), 'utf8')));
  assert.deepEqual(Object.keys(notes).sort(), Array.from(course, row => row[1]).sort());
  for (const [, id] of course) {
    const { snippet, definition, example, prompt } = notes[id];
    assert.equal('exercises' in notes[id], false);
    const prose = [definition, example, prompt].join(' ').replace(/`[^`]*`/g, '');
    assert.doesNotMatch(prose, /\?/);
    const expressions = [...prose.matchAll(/\\\((.+?)\\\)/g)];
    assert.ok(expressions.length > 0, id);
    assert.equal(expressions.length, prose.split('\\(').length - 1, id);
    assert.equal(expressions.length, prose.split('\\)').length - 1, id);
    for (const [, tex] of expressions) {
      const element = offline.inlineMath(tex);
      assert.equal(element.localName, 'math', id);
      assert.ok(element.children.length, tex);
    }
    // Run the example just as a reader would by pasting it inside the scene.
    assert.ok(snippet.trim(), id);
    assert.match(sources[id], /\n\}\);\s*$/, id);
    sources['practice-' + id] = sources[id]
      .replace("scene('" + id + "'", "scene('practice-" + id + "'")
      .replace(/\n\}\);\s*$/, () => '\n' + snippet + '\n});');
  }
  const scenes = new Set(Object.keys(starters).map(x => 'start-' + x));
  for (const [, id] of course) {
    scenes.add(id);
    scenes.add('practice-' + id);
  }
  for (const key of scenes) {
    runInNewContext(sources[key], { MathWidgets: offline });
    const Widget = types.get(key);
    assert.ok(Widget, key + ' registered the expected tag');
    const host = new Widget();
    host.isConnected = true;
    assert.doesNotThrow(() => host.connectedCallback(), key);
    host.disconnectedCallback();
  }
});

test('the automatic sections stay unchanged until layout moves them', t => {
  const { s, host } = testScene(t, s => {
    const value = s.slider('A', { min: 0, max: 3, value: 2 });
    s.math('x');
    s.readout('A', () => value.value);
  });
  const frame = host.shadowRoot.children[1];
  const { views, controls, results } = s;
  assert.deepEqual(frame.children, [views, results, controls]);
  s.layout({ controls: 'top', formula: 'bottom' });
  assert.deepEqual(frame.children, [controls, views, results]);
  assert.equal(views.dataset.formula, 'bottom');
  s.layout({ controls: 'right', formula: 'top', results: 'left' });
  const [body] = frame.children;
  assert.equal(body.getAttribute('part'), 'layout-body');
  assert.equal(body.children[0].children[0], results);
  assert.equal(body.children[1], views);
  assert.equal(body.children[2].children[0], controls);
  assert.equal(views.dataset.formula, 'top');
  s.layout({ results: 'right' });
  assert.deepEqual(frame.children[0].children[1].children, [controls, results]);
  s.layout({ controls: 'bottom', results: 'top' });
  assert.deepEqual(frame.children, [results, views, controls]);
  assert.throws(() => s.layout({ controls: 'north' }), /left/);
  assert.throws(() => s.layout({ formula: 'left' }), /bottom/);
  assert.throws(() => s.layout({ control: 'right' }), /controls/);
  assert.throws(() => s.layout(null), /layout/);
});

test('layout can precede construction, including the controls added by steps', async t => {
  let played, slider, output;
  const { s, host } = testScene(t, s => {
    s.layout({ controls: 'left', results: 'bottom' });
    slider = s.slider('Value', { min: 0, max: 5, value: 1 });
    output = s.readout('Value', () => slider.value);
    played = s.state(0);
    s.step('Start', () => played.to(1, { duration: 0 }));
  });
  const frame = host.shadowRoot.children[1];
  assert.equal(frame.children[0].children[0].children[0], s.controls);
  assert.equal(s.controls.children.at(-1).getAttribute('part'), 'step-controls');
  assert.equal(frame.children[1], s.results);
  await s.steps.next();
  assert.equal(played.value, 1);
  slider.value = 4;
  assert.equal(output.value, '4');
  host.disconnectedCallback();
  host.connectedCallback();
  assert.equal(s.controls.children.length, 2);
  assert.equal(slider.value, 4);
});

function checkLegend(host, mode) {
  const legends = findParts(host.shadowRoot, 'legend');
  assert.deepEqual(legends.map(el => el.getAttribute('data-legend')), mode ? [mode] : []);
  return legends[0];
}

for (const kind of ['plot', 'axes']) {
  function draw(s, options = {}) {
    const range = [0, 2];
    const graph = kind === 'plot'
      ? s.plot({ x: range, y: range, ...options })
      : s.axes(range, range, options);
    return (fn, label) => s.attach(mw.graph(fn, range), { [kind]: graph, label });
  }

  test(kind + ' shows a top legend for multiple labeled curves and selects one at a time', t => {
    const { host } = testScene(t, s => {
      const curve = draw(s);
      curve(x => x, 'Rising');
      curve(() => 1);
      assert.equal(findParts(s.views, 'legend').length, 0);
      curve(x => 2 - x, 'Falling');
    });
    const legend = checkLegend(host, 'top');
    const keys = findParts(legend, 'legend-key');
    assert.deepEqual(keys.map(key => key.getAttribute('aria-label')), ['Rising', 'Falling']);
    assert.deepEqual(findParts(legend, 'legend-label').map(el => el.textContent), ['Rising', 'Falling']);
    assert.equal(findParts(legend, 'legend-sample').length, 2);
    const pressed = () => keys.map(key => key.getAttribute('aria-pressed'));
    assert.deepEqual(pressed(), ['false', 'false']);
    keys[0].dispatchEvent(new Event('click'));
    assert.deepEqual(pressed(), ['true', 'false']);
    keys[1].dispatchEvent(new Event('click'));
    assert.deepEqual(pressed(), ['false', 'true']);
    keys[1].dispatchEvent(new Event('click'));
    assert.deepEqual(pressed(), ['false', 'false']);
  });

  test(kind + ' keeps inline math in live legend keys and TeX out of their accessible names', t => {
    let at;
    const { host } = testScene(t, s => {
      at = s.state(.25);
      draw(s, { legend: 'live', at })(x => x, 'Mean $\\mu$');
    });
    const [key] = findParts(checkLegend(host, 'live'), 'legend-key');
    const [symbol] = findParts(key, 'inline-math');
    const path = findParts(host.shadowRoot, 'curve').find(el => el.localName === 'path');
    assert.equal(path.getAttribute('aria-label'), 'Mean μ');
    assert.equal(symbol.textContent, 'μ');
    assert.equal(key.getAttribute('aria-label'), 'Mean μ 0.25');
    at.value = 1.5;
    assert.equal(key.getAttribute('aria-label'), 'Mean μ 1.50');
    assert.equal(findParts(key, 'inline-math')[0], symbol);
  });

  test(kind + ' keeps custom curve styles on the samples before and after mounting a legend', t => {
    const { host } = testScene(t, s => {
      const curve = draw(s);
      curve(x => x, 'Rising').class('first');
      curve(x => 2 - x, 'Falling').class('second');
    });
    const samples = findParts(checkLegend(host, 'top'), 'legend-sample');
    assert.deepEqual(samples.map(el => el.children[0].getAttribute('part')), ['curve first', 'curve second']);
  });

  test(kind + ' supports direct and live legends, explicit suppression and layout validation', t => {
    installHost(t, frameClock());
    function figure(legend) {
      let at;
      const Figure = scene('legend-' + kind + '-' + legend, s => {
        at = s.slider('Position', { min: 0, max: 2, value: .25 });
        const curve = draw(s, { legend, at });
        curve(x => x, 'Rising');
        if (legend === 'top') return;
        curve(legend === 'direct' ? x => x : x => 2 - x, 'Falling');
      });
      const host = new Figure();
      host.connectedCallback();
      return { at, element: checkLegend(host, legend) };
    }
    assert.equal(findParts(figure('top').element, 'legend-key').length, 1);
    const keys = findParts(figure('direct').element, 'legend-key');
    const positions = keys.map(key => parseFloat(key.style['--legend-top']));
    assert.ok(positions[1] - positions[0] >= 44);
    const { at, element: live } = figure('live');
    const readings = () => findParts(live, 'legend-value').map(el => el.textContent);
    assert.deepEqual(readings(), ['0.25', '1.75']);
    at.value = 1.5;
    assert.deepEqual(readings(), ['1.50', '0.50']);
    figure(false);
    assert.throws(() => figure('unknown'), /legend/i);
  });
}

test('composing axes, controls, formula and results keeps the drawing and bindings live', t => {
  let axes, slider, formula, center, height, layout;
  const { s } = testScene(t, s => {
    axes = s.axes([-2, 2], [-.5, 4.5]);
    const f = mw.graph(x => x ** 2, [-2, 2]);
    s.attach(f, { axes });
    slider = s.slider('Position', { min: -2, max: 2, step: .1, value: 1 });
    const P = f.point(slider);
    s.attach(P, { label: 'P' }).draggable();
    center = s.button('Center', () => { slider.value = 0; });
    formula = s.math('y = x^2');
    height = s.readout('Height', () => P.y.toFixed(2));
    layout = s.column(s.row(axes, s.controls), formula, s.results);
  });
  assert.equal(layout.element.getAttribute('part'), 'scene-layout scene-column');
  assert.deepEqual(s.views.children, [layout.element]);
  assert.deepEqual(layout.element.children, [layout[0].element, formula, s.results]);
  const [drawing, panel] = layout[0].element.children;
  assert.equal(drawing.getAttribute('part'), 'geometry');
  assert.ok(drawing.contains(axes));
  assert.equal(panel, s.controls);
  assert.ok(panel.contains(slider.input));
  slider.value = 1.5;
  assert.equal(height.value, '2.25');
  center.dispatchEvent(new Event('click'));
  assert.equal(height.value, '0.00');
  s.layout({ controls: 'top' });
  assert.equal(panel.parentNode, layout[0].element);
});

test('whole sections and individual controls compose without leaving their labels behind', t => {
  let stacked, side, playback, toggle, out, group;
  const { s, host } = testScene(t, s => {
    s.math('x');
    playback = s.play('Time', { min: 0, max: 5, value: 1 });
    toggle = s.toggle('Trace');
    out = s.readout('Time', () => playback.value);
    side = s.column(playback, toggle, out);
    group = s.row('views', side);
    stacked = s.column(group, s.controls, 'results');
  });
  assert.deepEqual(host.shadowRoot.children[1].children, [stacked.element]);
  assert.deepEqual(stacked.element.children, [group.element, s.controls, s.results]);
  assert.deepEqual(group.element.children, [s.views, side.element]);
  const [clock, checkbox, result] = side.element.children;
  assert.equal(clock.getAttribute('part'), 'playback');
  assert.ok(clock.contains(playback.input));
  assert.ok(checkbox.contains(toggle.input));
  assert.equal(result.children[0].textContent, 'Time');
  playback.value = 3;
  assert.equal(out.value, '3');
  assert.equal(s.controls.children.length, 0);
  assert.equal(s.results.children.length, 0);
  assert.throws(() => s.row('unknown'), /whole view/);
  assert.throws(() => s.column(), /one item/);
  assert.throws(() => s.row(toggle, toggle), /only once/);
  assert.throws(() => s.column(2), /count, make/);
  assert.equal(toggle.element.parentNode, side.element);
});

test('repeated columns remain indexable, and axes are distinct from individual geometric marks', t => {
  let stack;
  const { s } = testScene(t, s => {
    stack = s.column(2, i => s.button(String(i), () => {}));
    const point = mw.point(0, 1);
    s.attach(point, { label: 'P' });
    assert.throws(() => s.row(point), /axes or s.views/);
  });
  assert.ok(s.views.contains(stack.element));
  assert.equal(stack.element.dataset.columns, 1);
  assert.equal(stack.element.children[1], stack[1]);
});

test('unrelated state changes leave grid cells and control labels untouched', t => {
  const { s } = testScene(t, () => {});
  const active = s.state(-1);
  const board = s.grid({
    rows: 6, columns: 6,
    cell: (row, col) => {
      const selected = active.value === row * 6 + col;
      return { text: selected ? '×' : '', active: selected };
    },
    onSelect(row, col) { active.value = row * 6 + col; }
  });
  const slider = s.slider('Scale');
  const output = s.readout('Scale', () => slider.value);
  const writes = [];
  function observe(node, field) {
    let value = node[field];
    Object.defineProperty(node, field, {
      get() { return value; },
      set(next) { writes.push(node); value = next; }
    });
    for (const name of ['setAttribute', 'removeAttribute']) {
      const original = node[name];
      node[name] = function (...args) { writes.push(node); original.apply(this, args); };
    }
  }
  for (const cell of board.children) observe(cell, 'textContent');
  observe(slider.input, 'value');
  observe(slider.element.children.at(-1), 'textContent');
  observe(slider.element.children.at(-1).children[0], 'value');
  observe(output, 'value');
  s.state(0).value++;
  assert.equal(writes.length, 0);
  const cell = board.children[7];
  cell.dispatchEvent(new Event('click'));
  assert.equal(cell.textContent, '×');
  assert.equal(cell.getAttribute('aria-pressed'), 'true');
  assert.equal(writes.length, 2);
  assert.ok(writes.every(node => node === cell));
  slider.value = 0.5;
  assert.equal(output.value, '0.5');
  assert.equal(slider.input.getAttribute('aria-valuetext'), '0.5');
});

test('replacing an enable condition stops observing the old condition', t => {
  const { s } = testScene(t, () => {});
  let calls = 0;
  const button = s.button('Try', () => {}).enabledWhen(() => ++calls);
  const ready = s.state(false);
  button.enabledWhen(() => ready.value);
  assert.equal(button.disabled, true);
  ready.value = true;
  assert.equal(button.disabled, false);
  assert.equal(calls, 1);
});

test('a custom part name cannot turn a control into a readout in layouts', t => {
  const { s } = testScene(t, () => {});
  const button = s.button('Copy', () => {}).class('result-value');
  const output = s.readout('Count', () => 1).class('count');
  const row = s.row(button, output);
  assert.equal(row.element.children[0] === button, true);
  assert.equal(row.element.children[1], output.parentNode);
});

test('classes add CSS parts to a button without replacing its built-in part or behavior', t => {
  const { s } = testScene(t, () => {});
  const count = s.state(0);
  const add = s.button('Add', () => { count.value++; });
  const clear = s.button('Reset', () => { count.value = 0; })
    .enabledWhen(() => count.value > 0).class('action', 'danger');
  assert.equal(add.class('action').class('primary', 'action'), add);
  assert.equal(add.class('primary').enabledWhen(() => count.value < 1), add);
  assert.equal(add.getAttribute('part'), 'button action primary');
  assert.equal(clear.getAttribute('part'), 'button action danger');
  assert.equal(add.className, 'button');
  assert.equal(Object.keys(add).includes('class'), false);
  assert.equal(clear.disabled, true);
  add.dispatchEvent(new Event('click'));
  assert.equal(count.value, 1);
  assert.equal(add.disabled, true);
  assert.equal(clear.disabled, false);
  for (const invalid of [[], [''], ['.danger'], ['wrong name'], ['3d'], [null], ['okay', 4]]) {
    assert.throws(() => clear.class(...invalid), /class\('primary'/);
  }
  assert.equal(clear.getAttribute('part'), 'button action danger');
  assert.equal(count.class, undefined);
});

test('segmented choices share the select value contract and keep radio groups independent', t => {
  let rule, other, menu;
  const options = ['Lower', 'Upper'];
  const { host, s } = testScene(t, s => {
    rule = s.choice('Heights', options, 'Upper').class('heights');
    other = s.choice('Second', options);
    menu = s.select('Native', options);
  });
  options.reverse();
  const group = segmentPart(rule.element, 'choices');
  const radios = findParts(group, 'input');
  assert.equal(rule.element.getAttribute('part'), 'control heights');
  assert.equal(group.getAttribute('role'), 'radiogroup');
  assert.equal(group.getAttribute('aria-label'), 'Heights');
  assert.deepEqual(radios.map(r => r.value), ['Lower', 'Upper']);
  assert.deepEqual(radios.map(r => r.checked), [false, true]);
  assert.notEqual(radios[0].name, findParts(other.element, 'input')[0].name);
  assert.equal(menu.input.hidden, undefined); // Native fallback without popover support.
  assert.equal(menu.element.children[0].htmlFor, menu.input.id);
  let changes = 0;
  host.addEventListener('input', () => changes++);
  radios[0].checked = true;
  radios[0].dispatchEvent(new Event('input'));
  assert.equal(rule.value, 'Lower');
  assert.equal(group.style['--mw-index'], '0');
  assert.equal(changes, 1);
  rule.value = 'Upper';
  assert.deepEqual(radios.map(r => r.checked), [false, true]);
  assert.equal(other.value, 'Lower');
  assert.equal(changes, 2);
  assert.throws(() => { rule.value = 'Other'; }, /Unknown choice/);
  assert.throws(() => s.choice('Empty', []), /nonempty/);
  assert.throws(() => s.choice('Repeat', ['x', 'x']), /distinct/);
});

test('dropdown focus is provisional until commit, and resets on dismissal or disconnect', t => {
  const win = Object.assign(new EventTarget(), frameClock(), { innerWidth: 352, innerHeight: 580 });
  const viewport = win.visualViewport = Object.assign(new EventTarget(), {
    offsetLeft: 0, offsetTop: 0, width: win.innerWidth, height: win.innerHeight
  });
  const types = installHost(t, win);
  let picker;
  scene('test-picker', s => {
    const make = document.createElement;
    document.createElement = tag => Object.assign(make(tag), {
      showPopover() { this.open = true; },
      hidePopover() {
        this.open = false;
        this.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'closed' }));
      },
      focus() {},
      getBoundingClientRect: () => ({ top: 500, bottom: 544, left: 270, width: 160 }),
      offsetHeight: 138, scrollHeight: 136, clientHeight: 136
    });
    picker = s.select('Graph', ['Increasing', 'Decreasing', 'Damped', 'Rise and fall']);
  });
  const host = new (types.get('test-picker'))();
  host.isConnected = true;
  host.connectedCallback();
  const button = segmentPart(picker.element, 'menu-button');
  const menu = segmentPart(picker.element, 'menu');
  const options = findParts(menu, 'menu-option');
  const key = key => button.dispatchEvent(Object.assign(new Event('keydown'), { key }));
  let changes = 0;
  host.addEventListener('input', () => changes++);
  button.dispatchEvent(new Event('click'));
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(menu.style.top, '356px');
  assert.equal(menu.style.left, '184px');
  Object.assign(viewport, { offsetLeft: 200, offsetTop: 340, width: 152, height: 240 });
  viewport.dispatchEvent(new Event('resize'));
  assert.equal(menu.style.left, '208px');
  assert.equal(menu.style.width, '136px');
  assert.equal(menu.style.maxHeight, '146px');
  key('ArrowDown');
  assert.equal(button.getAttribute('aria-activedescendant'), options[1].id);
  key('d');
  assert.equal(button.getAttribute('aria-activedescendant'), options[2].id);
  key('D');
  assert.equal(button.getAttribute('aria-activedescendant'), options[1].id);
  assert.equal(options[0].getAttribute('aria-selected'), 'true');
  key('Escape');
  assert.equal(changes, 0);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  key('End');
  key('Enter');
  assert.equal(picker.value, 'Rise and fall');
  assert.equal(changes, 1);
  key(' ');
  options[1].dispatchEvent(new Event('click'));
  assert.equal(button.textContent, 'Decreasing');
  assert.equal(changes, 2);
  key('Home');
  menu.hidePopover();
  assert.equal(button.getAttribute('aria-activedescendant'), null);
  assert.equal(picker.value, 'Decreasing');
  key('Enter');
  host.disconnectedCallback();
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  viewport.offsetLeft = 0;
  viewport.dispatchEvent(new Event('scroll'));
  assert.equal(menu.style.left, '208px');
  host.connectedCallback();
  key('Enter');
  assert.equal(button.getAttribute('aria-activedescendant'), options[1].id);
  key('Tab');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
});

test('named controls keep their labels, layout, and live values after reconnection', t => {
  let row, stack, formula, x, total, section, controls;
  const { s, host } = testScene(t, s => {
    section = s.views.class('illustration');
    controls = [
      s.slider('Position', { min: -2, max: 2 }).class('position'),
      s.toggle('Visible').class('switch'),
      s.select('Mode', ['x', 'y']).class('choice'),
      s.play('Time').class('clock')
    ];
    x = controls[0];
    total = s.readout('Total', () => x.value * 2).class('total');
    formula = s.math(() => 'x = ' + x.value).class('equation');
    row = s.row(x, total).class('toolbar');
    stack = s.column(row, formula).class('card');
    s.controls.class('inputs');
    s.results.class('numbers');
  });
  assert.equal(section, s.views);
  assert.equal(s.controls.getAttribute('part'), 'controls inputs');
  assert.equal(s.results.getAttribute('part'), 'results numbers');
  assert.equal(row.element.getAttribute('part'), 'scene-layout scene-row toolbar');
  assert.equal(stack.element.getAttribute('part'), 'scene-layout scene-column card');
  assert.ok(Object.isFrozen(stack));
  assert.equal(stack[0], row);
  assert.equal(row[0], x);
  assert.deepEqual(controls.map(c => c.element.getAttribute('part')),
    ['control position', 'control switch', 'control choice', 'playback clock']);
  assert.equal(row.element.children[1], total.parentNode);
  assert.equal(total.parentNode.children[0].textContent, 'Total');
  host.disconnectedCallback();
  host.connectedCallback();
  x.value = 1.5;
  assert.equal(total.value, '3');
  assert.equal(total.getAttribute('part'), 'result-value total');
  assert.equal(formula.getAttribute('part'), 'formula equation');
  assert.equal(typeof x.to, 'function');
});

test('classes apply to controls, charts and just the visible dot of a draggable point', t => {
  const types = installHost(t, frameClock());
  let plot, graph, path, bars, point, board, slider, playback, custom;
  scene('styled-plot', s => {
    slider = s.slider('Scale').class('scale');
    playback = s.play('Time').class('clock');
    plot = s.plot().class('graph');
    graph = s.attach(mw.graph(x => x * slider.value), { plot }).class('function-line').element;
    path = s.attach(mw.path([[0, 0], [1, 2]]), { plot }).class('guide').element;
    bars = s.attach(mw.rectangles(() => [[0, 0, 1, 1]]), { plot }).class('area').element;
    point = s.attach(mw.point(() => [slider.value, 0]), { plot, drag: x => { slider.value = x; } }).class('origin').element;
    board = s.grid({ rows: 1, columns: 2, cell: () => ({}), onSelect() {} }).class('board');
    custom = s.view(document.createElement('div')).class('custom');
  });
  const host = new (types.get('styled-plot'))();
  host.connectedCallback();
  slider.value = .5;
  assert.deepEqual([slider.element, playback.element, plot.element, graph, path, bars, board, custom]
    .map(e => e.getAttribute('part')), ['control scale', 'playback clock', 'plot graph', 'curve function-line',
    'line guide', 'rectangles area', 'grid board', 'custom']);
  assert.deepEqual(point.children.map(e => e.getAttribute('part')), ['drag-target', 'drag-halo', 'point origin']);
  assert.equal(point.getAttribute('part'), 'drag-handle');
});

test('styles reach group containers, matrices, history and the shared step controls', t => {
  let matrix, group, steps;
  const { s } = testScene(t, s => {
    matrix = mw.matrix([[1, 2], [3, 4]]);
    s.attach(matrix).class('transform');
    const grid = s.grid(1, 1, () => s.button('Test', () => {})).class('cells');
    group = s.group(matrix, grid).class('pair');
    s.history().class('edits');
    s.steps.class('instructions');
    steps = s.step('Reveal', () => s.fadeIn(matrix)).class('navigation');
  });
  assert.equal(matrix.det, -2);
  assert.equal(group.element.getAttribute('part'), 'scene-layout scene-group pair');
  assert.equal(group.element.children[0].getAttribute('part'), 'formula transform');
  assert.equal(group[1].element.getAttribute('part'), 'scene-layout scene-grid cells');
  assert.equal(steps, s.steps);
  assert.deepEqual(s.controls.children.map(el => el.getAttribute('part')),
    ['history edits', 'step-controls instructions navigation']);
});

test('a theme is scoped to its own widget and switches without rebuilding controls or losing edits', t => {
  const types = installHost(t, frameClock());
  const instances = [];
  defineWidget('theme-check', w => {
    const x = w.slider('x', { min: 0, max: 5 });
    const button = w.button('Add', () => { x.value++; }).class('primary');
    instances.push({ w, x, button });
  });
  const Widget = types.get('theme-check');
  const a = new Widget(), b = new Widget();
  a.connectedCallback();
  b.connectedCallback();
  const [{ w, x, button }, second] = instances;
  const sheet = a.shadowRoot.children[0];
  const base = sheet.textContent;
  assert.equal(w.theme(), 'calgary');
  button.dispatchEvent(new Event('click'));
  const path = './themes/my-theme.css';
  assert.equal(w.theme(path), path);
  const [link] = themeLinks(a);
  assert.equal(link.media, 'not all');
  assert.equal(a.getAttribute('data-mw-theme'), 'calgary');
  link.dispatchEvent(new Event('load'));
  assert.equal(link.media, 'all');
  assert.equal(a.getAttribute('data-mw-theme'), path);
  assert.equal(x.value, 1);
  assert.equal(w.controls.children[1], button);
  assert.equal(button.getAttribute('part'), 'button primary');
  assert.equal(second.w.theme(), 'calgary');
  assert.equal(themeLinks(b).length, 0);
  assert.equal(b.shadowRoot.children[0].textContent, base);
  a.disconnectedCallback();
  a.connectedCallback();
  assert.equal(instances.length, 2);
  assert.equal(w.theme(), path);
  assert.deepEqual(themeLinks(a), [link]);
  assert.equal(w.theme('default'), 'calgary');
  assert.equal(themeLinks(a).length, 0);
  assert.equal(sheet.textContent, base);
  assert.equal(a.getAttribute('data-mw-theme'), 'calgary');
  button.dispatchEvent(new Event('click'));
  assert.equal(x.value, 2);
});

test('Calgary is the sole built-in theme and obsolete names never request a stylesheet', t => {
  const { host, s } = testScene(t, () => {});
  const [sheet] = host.shadowRoot.children;
  const base = sheet.textContent;
  for (const name of ['site', 'midnight', 'journal', 'playground', 'missing', null, {}, 'constructor', '__proto__']) {
    assert.throws(() => s.theme(name), /Unknown widget theme.*calgary/);
    if (typeof name === 'string') {
      host.setAttribute('theme', name);
      host.attributeChangedCallback();
    }
    assert.equal(s.theme(), 'calgary');
    assert.equal(sheet.textContent, base);
    assert.equal(themeLinks(host).length, 0);
  }
});

test('an embed can override the scene theme and then return to its latest preference', t => {
  const types = installHost(t, frameClock());
  let sceneTheme, s;
  scene('theme-embed', api => {
    s = api;
    s.theme('./first.css');
    sceneTheme = s.theme();
  });
  const Widget = types.get('theme-embed');
  assert.ok(Widget.observedAttributes.includes('theme'));
  const host = new Widget();
  assert.equal(host.getAttribute('data-mw-theme'), null);
  host.setAttribute('theme', 'default');
  host.connectedCallback();
  const sheet = host.shadowRoot.children[0];
  const base = sheet.textContent;
  assert.equal(sceneTheme, 'calgary');
  assert.equal(themeLinks(host).length, 0);
  host.removeAttribute('theme');
  host.attributeChangedCallback();
  assert.equal(s.theme(), './first.css');
  themeLinks(host)[0].dispatchEvent(new Event('load'));
  assert.equal(host.getAttribute('data-mw-theme'), './first.css');
  host.setAttribute('theme', 'Calgary');
  host.attributeChangedCallback();
  assert.equal(s.theme('./second.css'), 'calgary');
  assert.equal(themeLinks(host).length, 0);
  host.setAttribute('theme', 'calgary');
  host.attributeChangedCallback();
  assert.equal(s.theme(), 'calgary');
  host.removeAttribute('theme');
  host.attributeChangedCallback();
  assert.equal(s.theme(), './second.css');
  assert.equal(themeLinks(host)[0].href, './second.css');
  assert.equal(s.theme('default'), 'calgary');
  assert.equal(themeLinks(host).length, 0);
  assert.equal(sheet.textContent, base);
});

function themeLinks(host) {
  return host.shadowRoot.children.filter(node => node.localName === 'link');
}

test('the offline bundle and module expose the same API and embed the Calgary stylesheet', t => {
  installHost(t, frameClock());
  const read = name => readFileSync(new URL('../widgets/' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const bundle = read('math-widgets.js');
  const offline = runInNewContext(bundle + '\nMathWidgets', { HTMLElement, customElements, document, URL });
  for (const name of ['defineWidget', 'inlineMath', 'scene', 'point', 'segment', 'graph', 'matrix', 'point3d']) {
    assert.equal(typeof mw[name], 'function', name);
  }
  assert.deepEqual(Object.keys(offline).sort(), Object.keys(mw).sort());
  assert.ok(bundle.includes(read('LICENSE').trim()));
  const calgary = read('themes/calgary.css');
  assert.doesNotMatch(calgary, /@import\b/i);
  assert.match(calgary, /--widget-accent\s*:/);
  assert.match(calgary, /\.dial/);
  function render(define, tag) {
    let api;
    const Widget = define(tag, w => { api = w; });
    const host = new Widget();
    host.connectedCallback();
    assert.equal(api.theme(), 'calgary');
    for (const name of ['calgary', 'Calgary', 'default']) {
      assert.equal(api.theme(name), 'calgary');
      assert.equal(themeLinks(host).length, 0);
      assert.equal(host.shadowRoot.children[0].textContent, calgary, tag);
    }
    host.disconnectedCallback();
  }
  render(defineWidget, 'module-theme');
  render(offline.defineWidget, 'offline-theme');
});

test('a scene loads a CSS file relative to its page and keeps its live controls', t => {
  let slider;
  const { host, s } = testScene(t, s => {
    slider = s.slider('x', { min: 0, max: 10 });
    s.theme('./my-theme.css');
  });
  const [link] = themeLinks(host);
  assert.equal(link.rel, 'stylesheet');
  assert.equal(new URL(link.href, host.ownerDocument.baseURI).href, 'https://example.org/talk/my-theme.css');
  assert.equal(s.theme(), './my-theme.css');
  assert.equal(s.theme('./my-theme.css'), './my-theme.css');
  assert.equal(themeLinks(host).length, 1);
  slider.value = 6;
  link.dispatchEvent(new Event('load'));
  assert.equal(s.theme(), './my-theme.css');
  assert.equal(themeLinks(host)[0], link);
  const base = host.shadowRoot.children[0].textContent;
  s.theme('default');
  assert.equal(themeLinks(host).length, 0);
  assert.equal(host.shadowRoot.children[0].textContent, base);
  assert.equal(slider.value, 6);
  assert.equal(s.controls.children[0], slider.element);
});

test('late stylesheet events cannot replace a newer selection or report a stale failure', t => {
  const { host, s } = testScene(t, () => {});
  const errors = [];
  host.addEventListener('themeerror', e => errors.push(e.detail));
  s.theme('./first.css');
  const [old] = themeLinks(host);
  const path = './themes/blue sky.css?v=2';
  assert.equal(s.theme(path), path);
  const [next] = themeLinks(host);
  assert.equal(themeLinks(host).length, 1);
  assert.equal(new URL(next.href, host.ownerDocument.baseURI).href, 'https://example.org/talk/themes/blue%20sky.css?v=2');
  next.dispatchEvent(new Event('load'));
  old.dispatchEvent(new Event('load'));
  assert.equal(s.theme(), path);
  assert.equal(themeLinks(host)[0], next);
  s.theme('./late.css');
  const late = themeLinks(host).find(link => link !== next);
  s.theme('calgary');
  late.dispatchEvent(new Event('error'));
  assert.equal(s.theme(), 'calgary');
  assert.equal(themeLinks(host).length, 0);
  assert.equal(errors.length, 0);
});

test('a widget keeps the last working stylesheet after a failure and allows a retry', t => {
  installHost(t, frameClock());
  let w;
  const Widget = defineWidget('custom-theme', api => { w = api; });
  const host = new Widget();
  host.connectedCallback();
  const errors = [];
  host.addEventListener('themeerror', event => {
    event.preventDefault();
    errors.push(event.detail);
  });
  const before = host.shadowRoot.children[0].textContent;
  w.theme('./custom.css');
  const [attempt] = themeLinks(host);
  attempt.dispatchEvent(new Event('error'));
  assert.equal(errors.length, 1);
  assert.equal(errors[0].theme, './custom.css');
  assert.match(errors[0].message, /custom\.css/);
  assert.equal(w.theme(), 'calgary');
  assert.equal(host.shadowRoot.children[0].textContent, before);
  assert.equal(themeLinks(host).length, 0);
  w.theme('./custom.css');
  const [retry] = themeLinks(host);
  retry.dispatchEvent(new Event('load'));
  assert.equal(w.theme(), './custom.css');
  for (const invalid of ['javascript:bad.css', 'data:text/css,bad.css', './wrong.js']) {
    assert.throws(() => w.theme(invalid), RangeError);
  }
  assert.equal(themeLinks(host).length, 1);
  assert.equal(themeLinks(host)[0], retry);
  w.theme('./missing.css');
  const replacement = themeLinks(host).find(link => link !== retry);
  replacement.dispatchEvent(new Event('error'));
  assert.equal(w.theme(), './custom.css');
  assert.equal(themeLinks(host).length, 1);
  assert.equal(themeLinks(host)[0], retry);
});

test('a theme attached in Studio loads as local CSS without requesting a file', t => {
  const { host, s } = testScene(t, () => {});
  const sheet = host.shadowRoot.children[0];
  const base = sheet.textContent;
  const css = readFileSync(new URL('../widgets/themes/my-theme.css', import.meta.url), 'utf8');
  host.ownerDocument.getElementById = id => id === 'mw-theme:./my-theme.css'
    ? { localName: 'template', content: { textContent: css } } : null;
  assert.equal(s.theme('./my-theme.css'), './my-theme.css');
  assert.equal(themeLinks(host).length, 0);
  assert.equal(sheet.textContent, base + css);
  s.theme('default');
  assert.equal(sheet.textContent, base);
});

test('an embedded CSS file takes precedence and removing it restores the scene preference', t => {
  const { host, s } = testScene(t, () => {});
  host.setAttribute('theme', './override.css');
  host.attributeChangedCallback();
  const [link] = themeLinks(host);
  link.dispatchEvent(new Event('load'));
  assert.equal(s.theme('calgary'), './override.css');
  host.removeAttribute('theme');
  host.attributeChangedCallback();
  assert.equal(s.theme(), 'calgary');
  assert.equal(themeLinks(host).length, 0);
});

test('a plain slider shares one live value between the range and the editable number', t => {
  let width;
  const { host, history } = testScene(t, s => {
    width = s.slider('Half-width', { min: 0, max: 2, value: .75, history: true }).class('width');
    s.expose(width);
  });
  const [label, range, value] = width.element.children;
  assert.equal(label.textContent, 'Half-width');
  assert.equal(range, width.input);
  assert.equal(range.type, 'range');
  assert.equal(range.getAttribute('part'), 'input');
  assert.equal(value.getAttribute('part'), 'control-value');
  assert.notEqual(value.getAttribute('aria-hidden'), 'true');
  assert.equal(value.children.length, 1);
  const [field] = value.children;
  assert.equal(field.type, 'number');
  assert.equal(field.inputMode, 'decimal');
  assert.equal(field.getAttribute('part'), 'number');
  assert.equal(field.valueAsNumber, .75);

  const edits = [];
  host.addEventListener('input', () => edits.push(host.value));
  field.value = '1.25';
  field.dispatchEvent(new Event('input'));
  field.dispatchEvent(new Event('change'));
  assert.equal(range.valueAsNumber, 1.25);
  assert.equal(width.value, 1.25);
  field.value = '';
  field.dispatchEvent(new Event('input'));
  field.dispatchEvent(new Event('blur'));
  assert.equal(field.valueAsNumber, 1.25);
  range.value = '0.5';
  range.dispatchEvent(new Event('input'));
  range.dispatchEvent(new Event('change'));
  assert.equal(field.valueAsNumber, .5);
  width.value = 1;
  assert.equal(field.valueAsNumber, 1);
  assert.deepEqual(edits, [1.25, .5, 1]);
  history.undo();
  assert.equal(field.valueAsNumber, .5);
  history.undo();
  assert.equal(field.valueAsNumber, 1.25);
  history.undo();
  assert.equal(field.valueAsNumber, .75);
});

test('typing a number takes over from an animated slider', async t => {
  const { s, clock } = testScene(t, () => {});
  const x = s.slider('Position', { min: -2, max: 2, value: 0 });
  const [field] = x.element.children[2].children;
  assert.equal(field.inputMode, 'text');
  const move = s.play(x.to(2, { duration: 100, ease: 'linear' }));
  clock.advance(50);
  assert.equal(field.valueAsNumber, 1);
  field.value = '-0.5';
  field.dispatchEvent(new Event('input'));
  clock.advance(50);
  assert.equal(await move, false);
  assert.equal(x.value, -.5);
  assert.equal(field.valueAsNumber, -.5);
});

test('Escape restores an unfinished numeric edit even when the slider never moved', t => {
  const { s, host } = testScene(t, () => {});
  const x = s.slider('Length', { value: .5 });
  const [field] = x.element.children[2].children;
  field.select = () => {};
  field.blur = () => field.dispatchEvent(new Event('blur'));
  let events = 0;
  host.addEventListener('input', () => events++);
  field.dispatchEvent(new Event('focus'));
  field.value = '';
  field.dispatchEvent(new Event('input'));
  field.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  assert.equal(field.valueAsNumber, .5);
  assert.equal(events, 0);
});

test('a slider disabled through its input also disables the number editor and steppers', t => {
  const { s, clock, host } = testScene(t, () => {});
  let sync, watching;
  clock.MutationObserver = class {
    constructor(callback) { sync = callback; }
    observe(input, options) {
      assert.deepEqual(options.attributeFilter, ['disabled']);
      watching = input;
    }
    disconnect() { watching = null; }
  };
  const x = s.slider('Length', { stepper: true, value: .5 });
  const editors = x.element.children[2].children;
  assert.equal(watching, x.input);
  x.input.disabled = true;
  sync();
  assert.ok(editors.every(el => el.disabled));
  host.disconnectedCallback();
  assert.equal(watching, null);
  x.input.disabled = false;
  host.connectedCallback();
  assert.ok(editors.every(el => !el.disabled));
});

test('stepper buttons and arrow keys follow the slider increment and bounds', t => {
  const { s } = testScene(t, () => {});
  const x = s.slider('Position', { min: 0, max: .5, step: .25, value: .25, stepper: true });
  const [less, field, more] = x.element.children[2].children;
  assert.equal(less.localName, 'button');
  assert.equal(field.type, 'number');
  assert.equal(more.localName, 'button');
  more.dispatchEvent(new Event('click'));
  assert.equal(x.value, .5);
  assert.equal(field.valueAsNumber, .5);
  assert.ok(!more.disabled, 'Reaching the upper bound keeps keyboard focus');
  assert.equal(more.getAttribute('aria-disabled'), 'true');
  more.dispatchEvent(new Event('click'));
  assert.equal(x.value, .5);
  field.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowDown' }));
  assert.equal(x.value, .25);
  assert.equal(more.getAttribute('aria-disabled'), null);
  less.dispatchEvent(new Event('click'));
  assert.equal(x.value, 0);
  assert.equal(less.getAttribute('aria-disabled'), 'true');

  const continuous = s.slider('Length', { value: .25, stepper: true });
  continuous.element.children[2].children[2].dispatchEvent(new Event('click'));
  assert.equal(continuous.value, .26);
  assert.equal(continuous.input.step, 'any');
});

test('sliders with labels, dials and playback retain their formatted text', t => {
  const { s } = testScene(t, () => {});
  for (const [control, expected] of [
    [s.slider('Position', { format: n => 'x = ' + n }), 'x = 0.5'],
    [s.slider('Length', { unit: ' cm' }), '0.5 cm'],
    [s.slider('Angle', { dial: true }), '0.5'],
    [s.play('Time'), '0.5']
  ]) {
    control.value = .5;
    const row = control.element.getAttribute('part') === 'playback' ? control.element.children[0] : control.element;
    const value = row.children[2];
    assert.equal(value.textContent, expected);
    assert.equal(value.children.length, 0);
    assert.equal(control.input.getAttribute('aria-valuetext'), expected);
  }
});

test('a dial maps one counterclockwise turn to the native slider range', t => {
  let scale;
  testScene(t, s => {
    scale = s.slider('Scale', { min: -2, max: 6, value: 0, dial: true });
  });
  const face = scale.input.parentNode;
  assert.equal(face.getAttribute('part'), 'dial');
  assert.equal(face.style['--dial-angle'], '-0.25turn');
  face.getBoundingClientRect = () => ({ left: 10, top: 30, width: 60, height: 60 });
  face.setPointerCapture = id => { face.captured = id; };
  face.hasPointerCapture = id => face.captured === id;
  scale.input.focus = () => {};
  function pointer(type, clientX, clientY, pointerId = 1) {
    face.dispatchEvent(Object.assign(new Event(type), {
      button: 0, pointerId, isPrimary: true, clientX, clientY
    }));
  }
  pointer('pointerdown', 10, 60);
  assert.equal(scale.value, 2);
  scale.input.disabled = true;
  pointer('pointermove', 40, 30);
  assert.equal(scale.value, 2);
  scale.input.disabled = false;
  pointer('pointermove', 40, 30, 2);
  pointer('pointermove', 40, 60);
  assert.equal(scale.value, 2);
  pointer('pointermove', 40, 90);
  assert.equal(scale.value, 4);
  assert.equal(face.style['--dial-angle'], '-0.75turn');
  pointer('pointermove', 70, 60);
  assert.equal(scale.value, -2);
  scale.value = 6;
  assert.equal(face.style['--dial-angle'], '-1turn');
});

for (const dial of [false, true]) test((dial ? 'dial' : 'linear') + ' playback keeps the icon and accessible action in sync', t => {
  const { s, clock } = testScene(t, () => {});
  const angle = s.play('Angle', { dial, duration: 100 });
  const button = angle.element.children[1];
  const [icon] = button.children;
  const path = () => icon.children[0].getAttribute('d');
  const click = () => button.dispatchEvent(new Event('click'));
  const action = () => button.getAttribute('aria-label');
  assert.equal(button.getAttribute('part'), dial ? 'button play-button dial-button' : 'button play-button');
  assert.equal(button.textContent, '');
  assert.equal(icon.getAttribute('aria-hidden'), 'true');
  assert.equal(action(), 'Play Angle');
  const play = path();
  assert.ok(play);
  click();
  const pause = path();
  assert.ok(pause);
  assert.notEqual(pause, play);
  assert.equal(action(), 'Pause Angle');
  clock.advance(25);
  click();
  assert.equal(path(), play);
  assert.equal(action(), 'Play Angle');
  click();
  clock.advance(75);
  assert.equal(action(), 'Replay Angle');
  assert.ok(path() && path() !== play && path() !== pause);
  assert.equal(icon.children[0].getAttribute('fill'), 'none');
  click();
  assert.equal(path(), pause);
  assert.equal(icon.children[0].getAttribute('fill'), null);
  angle.input.dispatchEvent(new Event('input'));
  assert.equal(action(), 'Play Angle');
  assert.equal(path(), play);
});

test('looping wraps across missed frames and respects Pause, manual input and disconnect', t => {
  const { s, clock, host } = testScene(t, () => {});
  const time = s.play('Time', { min: -2, max: 6, value: 4, duration: 800, loop: true });
  const button = time.element.children[1];
  const click = () => button.dispatchEvent(new Event('click'));
  click();
  clock.advance(200);
  assert.equal(time.value, -2);
  clock.advance(1700);
  assert.equal(time.value, -1);
  assert.equal(button.getAttribute('aria-label'), 'Pause Time');
  click();
  clock.advance(100);
  assert.equal(time.value, -1);
  click();
  clock.advance(200);
  assert.equal(time.value, 1);
  time.input.dispatchEvent(new Event('input'));
  assert.equal(time.playing, false);
  click();
  host.disconnectedCallback();
  clock.advance(100);
  assert.equal(time.playing, false);
  assert.equal(time.value, 1);
});

test('playback pauses and a discrete move finishes when its slide or tab is hidden', async t => {
  const { s, host, clock } = testScene(t, () => {});
  const deck = new EventTarget();
  let present = true;
  const slide = { closest: () => deck, classList: { contains: name => name === 'present' && present } };
  host.closest = selector => selector === '.reveal section' ? slide : selector === '.reveal' ? deck : null;
  const player = s.play('Time', { duration: 1000, loop: true });
  const x = s.state(0);
  const click = () => player.element.children[1].dispatchEvent(new Event('click'));
  for (const target of [deck, document]) {
    click();
    const moving = s.play(x.by(1), { duration: 200 });
    clock.advance(50);
    assert.ok(s.playing && player.playing);
    const at = player.value;
    if (target === deck) present = false;
    else document.hidden = true;
    target.dispatchEvent(new Event(target === deck ? 'slidechanged' : 'visibilitychange'));
    assert.equal(await moving, false);
    assert.equal(x.value, target === deck ? 1 : 2);
    assert.equal(player.playing, false);
    click();
    clock.advance(100);
    assert.equal(player.value, at);
    present = true;
    document.hidden = false;
  }
  host.disconnectedCallback();
});

test('arrow opacity covers shafts and heads without styling the rest of a field diagram', t => {
  const { s } = testScene(t, s => s.bounds(-1, 1, -1, 1));
  const label = s.label('Bottom', [0, -1]);
  for (const opacity of [0, .35]) {
    const single = s.attach(mw.arrow([0, 0], [1, 0]), { opacity }).element;
    const field = s.attach(mw.vectorField(() => [1, 0]), { opacity }).elements;
    for (const arrow of [single, ...field]) {
      assert.equal(segmentPart(arrow, 'shaft').getAttribute('opacity'), String(opacity));
      assert.equal(segmentPart(arrow, 'arrowhead').getAttribute('opacity'), String(opacity));
    }
  }
  const svg = s.views.children[0];
  assert.equal(svg.getAttribute('data-vector-field'), null);
  assert.equal(svg.getAttribute('mask'), null);
  assert.equal(label.getAttribute('opacity'), null);
});

test('the field dial loops through both vortices about its draggable center', t => {
  const source = readFileSync(new URL('../widgets/examples/field-lab.js', import.meta.url), 'utf8');
  let angle, center, field;
  const { s, clock } = testScene(t, api => {
    runInNewContext(source, { MathWidgets: {
      ...mw,
      point(...args) { return center = mw.point(...args); },
      vectorField(...args) { return field = mw.vectorField(...args); },
      scene(tag, setup) {
        assert.equal(tag, 'field-lab');
        setup({
          ...api,
          play(...args) { return angle = api.play(...args); }
        });
      }
    } });
  });
  assert.equal(s.viewOf(field).elements.length, 23 * 25);
  assert.equal(angle.input.parentNode.getAttribute('part'), 'dial');
  const button = angle.element.children[1];
  button.dispatchEvent(new Event('click'));
  clock.advance(12000);
  assert.equal(angle.value, 0);
  assert.equal(button.getAttribute('aria-label'), 'Pause Angle');
  clock.advance(20000);
  assert.equal(angle.value, 90);
  assert.equal(angle.input.getAttribute('aria-valuetext'), '90° · Vortex');
  button.dispatchEvent(new Event('click'));
  assert.equal(angle.playing, false);
  for (const [degrees, dx, dy] of [[0, 1, 0], [90, 0, 1], [180, -1, 0], [270, 0, -1], [360, 1, 0]]) {
    angle.value = degrees;
    assert.deepEqual(Array.from(field.evaluate(0, 0)), [0, 0]);
    assert.deepEqual(Array.from(field.evaluate(1, 0)), [dx, dy]);
  }
  angle.value = 180;
  s.play(s.viewOf(center).moveTo([1, 0]));
  clock.advance(1000);
  assert.deepEqual(Array.from(field.evaluate(1, 0)), [0, 0]);
  assert.ok(field.evaluate(0, 0)[0] > 0);
});

test('the Calgary example matches the site palette and finds the maximum area', t => {
  const clock = frameClock();
  const types = installHost(t, clock);
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const site = new URL('../assets/css/site.css', import.meta.url);
  runInNewContext(read('widgets/examples/theme-lab.js'), { MathWidgets: mw });
  const host = new (types.get('theme-lab'))();
  host.connectedCallback();
  assert.equal(host.getAttribute('data-mw-theme'), 'calgary');
  assert.equal(themeLinks(host).length, 0);
  const [sheet, frame] = host.shadowRoot.children;
  if (existsSync(site)) {
    const palette = readFileSync(site, 'utf8');
    for (const name of ['paper', 'ink', 'green', 'muted', 'line', 'tint']) {
      const value = palette.match(new RegExp('--' + name + ': (#[a-f0-9]+);'))[1];
      assert.ok(sheet.textContent.includes(value), 'site color ' + name);
    }
  }
  assert.match(sheet.textContent, /::-moz-range-thumb/);
  assert.match(sheet.textContent, /::-webkit-slider-thumb/);
  const [, results, controls] = frame.children;
  const [, maximum, reset] = controls.children;
  const area = results.children[2].children[1];
  assert.equal(maximum.getAttribute('part'), 'button primary');
  assert.equal(reset.getAttribute('part'), 'button reset');
  assert.equal(reset.textContent, 'Reset');
  assert.equal(results.getAttribute('data-changing'), null);
  assert.equal(area.value, '2.58');
  maximum.dispatchEvent(new Event('click'));
  clock.advance(1000);
  assert.equal(area.value, (16 / (3 * Math.sqrt(3))).toFixed(2));
  assert.equal(results.getAttribute('data-changing'), '');
  reset.dispatchEvent(new Event('click'));
  assert.equal(area.value, '2.58');
  host.disconnectedCallback();
  assert.equal(results.getAttribute('data-changing'), null);
});
