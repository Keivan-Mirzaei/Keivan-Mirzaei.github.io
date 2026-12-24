import assert from 'node:assert/strict';
import test from 'node:test';
import * as mw from '../widgets/src/index.mjs';
import { diagram } from './math-host.mjs';

test('vectors retain their displacement, length and dot product when their tail moves', async t => {
  const s = diagram(t, 400);
  const A = mw.point(1, 2), B = mw.point(3, 4);
  s.attach(A, B);
  const v = mw.vector(B);
  const shaft = s.attach(v, { from: A }).element.children[0];
  const start = shaft.getAttribute('x1');
  await s.play(s.viewOf(A).moveBy([1, 0]));
  assert.notEqual(shaft.getAttribute('x1'), start);
  assert.deepEqual([v.x, v.y, v.length], [3, 4, 5]);
  assert.equal(v.dot([4, -3]), 0);
  assert.equal(v.dot(v), 25);
  await s.play(s.viewOf(B).moveTo([0, -2]));
  assert.equal(v.length, 2);
  assert.equal(v.dot([3, 1]), -2);
});

test('a vector field samples the bounds, rotates live arrows and accepts a shared style', t => {
  const s = diagram(t, 400);
  s.bounds(-1, 1, -1, 1);
  const angle = s.state(0);
  const model = mw.vectorField((x, y) => [x, y], { angle });
  const field = s.attach(model).class('flow').elements;
  assert.equal(field.length, 9);
  assert.deepEqual(model.evaluate(0, 0), [0, 0]);
  assert.deepEqual(model.evaluate(1, 0), [1, 0]);
  const line = field[5].children[0];
  assert.ok(+line.getAttribute('x2') > +line.getAttribute('x1'));
  s.act(() => { angle.value = 90; });
  assert.deepEqual(model.evaluate(1, 0), [0, 1]);
  assert.equal(line.getAttribute('x2'), line.getAttribute('x1'));
  assert.ok(+line.getAttribute('y2') < +line.getAttribute('y1'));
  for (const arrow of field) {
    assert.deepEqual(arrow.children.map(el => el.getAttribute('part')), ['shaft flow', 'arrowhead flow']);
  }
  const whirl = (x, y) => [-y, x];
  assert.equal(s.attach(mw.vectorField(whirl), { step: .5, x: [0, 1] }).elements.length, 15);
  assert.equal(s.attach(mw.vectorField(whirl), { step: .1, x: [0, .3], y: [0, .1] }).elements.length, 8);
  assert.throws(() => s.attach(mw.vectorField(whirl), { step: 0 }), RangeError);
  assert.throws(() => s.attach(mw.vectorField(whirl), { step: .001 }), RangeError);
  assert.throws(() => s.attach(mw.vectorField(whirl), { y: [1, -1] }), RangeError);
});

test('styling a group adds a shared part to every dot and leaves transforms usable', async t => {
  const s = diagram(t, 400);
  const A = mw.point(0, 1), B = mw.point(1, 2);
  s.attach(A).class('start');
  s.attach(B);
  const group = s.group(A, B).class('vertices');
  const vector = mw.vector(B);
  const arrow = s.attach(vector, { from: A }).class('offset').element;
  assert.ok(Object.isFrozen(group));
  await s.play(group.moveBy([1, 1]));
  assert.deepEqual([A.x, A.y, B.x, B.y], [1, 2, 2, 3]);
  assert.deepEqual(group.map(p => s.viewOf(p).element.children[0].getAttribute('part')),
    ['dot start vertices', 'dot vertices']);
  assert.deepEqual(arrow.children.map(el => el.getAttribute('part')), ['shaft offset', 'arrowhead offset']);
  assert.equal(vector.dot([1, 2]), 8);
});

test('a single slider changes the matrix display and its image, with no duplicate state', async t => {
  const s = diagram(t, 400);
  const k = s.state(.5);
  const M = mw.matrix([[1, k], [0, 1]]);
  const box = s.attach(M, { label: 'M' }).element;
  assert.equal(box.localName, 'math-widgets-formula');
  assert.equal(box.getAttribute('part'), 'formula');
  const [math] = box.children;
  assert.equal(math.localName, 'math');
  assert.equal(math.getAttribute('part'), 'matrix');
  const table = math.children[0].children.find(el => el.localName === 'mtable');
  const number = table.children[0].children[1].children[0];
  const image = M.apply(mw.vector([2, 4]));
  s.attach(image);
  assert.equal(number.textContent, '0.5');
  assert.equal(image.x, 4);
  await s.play(k.to(-1));
  assert.equal(number.textContent, '−1');
  assert.deepEqual([image.x, image.y], [-2, 4]);
  assert.equal(M.det, 1);
});

test('point and group transforms snapshot a live matrix at the start of each move', async t => {
  const s = diagram(t, 400);
  const A = mw.point(1, 2), B = mw.point(2, -3);
  s.attach(A, B);
  const k = s.state(.5);
  const M = mw.matrix([[1, k], [0, 1]]);
  assert.equal(s.viewOf(M), undefined);
  const shear = s.group(A, B).transform(M);
  await s.play(shear);
  assert.deepEqual([A.x, A.y, B.x, B.y], [2, 2, .5, -3]);
  await s.play(k.to(-.5));
  await s.play(shear);
  assert.deepEqual([A.x, A.y, B.x, B.y], [1, 2, 2, -3]);
  const reflection = mw.matrix([[0, 1], [1, 0]]);
  assert.equal(reflection.det, -1);
  await s.play(s.viewOf(A).transform(reflection, { about: B }));
  assert.deepEqual([A.x, A.y], [7, -4]);
});

test('invalid matrices and dimensions are rejected before a group moves', t => {
  const s = diagram(t, 400);
  const A = mw.point(1, 2), B = mw.point(2, -3);
  s.attach(A, B);
  for (const matrix of [[[2]], [[], []], [[0, 1], [1, NaN]], [[0, 1], [1, Infinity]]]) {
    assert.throws(() => mw.matrix(matrix), /matrix|Matrix/);
    assert.throws(() => s.play(s.group(A, B).transform(matrix)), /matrix|Matrix/);
  }
  assert.deepEqual([A.x, A.y, B.x, B.y], [1, 2, 2, -3]);
  assert.throws(() => mw.vector([1, 2, 3]), /coordinates/);
});

test('3D axes use plain lines with optional labels, independently of named points', t => {
  const s = diagram(t, 400);
  const guides = options => s.space(options).element.children[1].children;
  assert.deepEqual(guides({ axes: false }), []);
  for (const axis of guides({})) {
    assert.equal(axis.children.length, 2);
    assert.match(axis.children[0].getAttribute('d'), /^M[^L]+L[^L]+$/);
  }
  const labels = guides({ axisLabels: true }).map(axis => axis.children.at(-1));
  assert.deepEqual(labels.map(label => label.textContent), ['x', 'y', 'z']);
  assert.ok(labels.every(label => !label.getAttribute('font-size')));
});

test('orbiting changes the projected point and vector, keyboard and Home restore the view', async t => {
  const s = diagram(t, 400);
  const view = s.space({ azimuth: -90, elevation: 90, radius: 2, maxHeight: 248 });
  const P = s.attach(mw.point3d([1, 1, -.5]), { space: view, label: 'P' }).element;
  const line = s.attach(mw.vector3d([0, 0, 1]), { space: view }).element;
  assert.equal(P.getAttribute('transform'), 'translate(250.00 74.00)');
  assert.equal(line.getAttribute('d'), '');
  await s.play(view.orbit(-90, 0));
  assert.equal(P.getAttribute('transform'), 'translate(250.00 149.00)');
  assert.match(line.getAttribute('d'), /^M200.00 124.00L200.00 74.00/);
  const svg = view.element;
  const key = key => svg.dispatchEvent(Object.assign(new Event('keydown'), { key }));
  key('ArrowRight');
  key('ArrowDown');
  assert.deepEqual([view.azimuth, view.elevation], [-85, -5]);
  key('Home');
  assert.deepEqual([view.azimuth, view.elevation], [-90, 90]);
  assert.equal(P.getAttribute('transform'), 'translate(250.00 74.00)');
});

test('3D styles stay on their original marks when the camera orbits', async t => {
  const s = diagram(t, 400);
  const view = s.space().class('diagram');
  const point = s.attach(mw.point3d([1, 1, 1]), { space: view, label: 'P' }).class('vertex').element;
  const vector = s.attach(mw.vector3d([0, 1, 1]), { space: view }).class('axis-vector').element;
  const mesh = s.attach(mw.surface((x, y) => [x, y, 0], [-1, 1], [-1, 1]), { space: view, steps: 2 }).class('plane').element;
  const curve = s.attach(mw.parametric3d(t => [t, t, t], [-1, 1]), { space: view }).class('diagonal').element;
  await s.play(view.orbit(30, 45));
  assert.deepEqual([view.element, ...point.children, vector, mesh, curve].map(el => el.getAttribute('part')),
    ['space diagram', 'dot vertex', 'space-label', 'space-vector axis-vector', 'space-surface plane', 'space-curve diagonal']);
  for (const shape of [mesh, curve]) {
    assert.ok(shape.getAttribute('stroke'));
    assert.ok(shape.children.every(el => !el.getAttribute('stroke')));
  }
});

test('surface light follows the camera, independent of parameter order and flat cells', async t => {
  const s = diagram(t, 400), view = s.space({ azimuth: 0, elevation: 45 });
  const tile = fn => s.attach(mw.surface(fn, [-1, 1], [-1, 1]), { space: view, steps: 1, color: 'teal' }).element;
  const plane = tile((u, v) => [u, v, 0]);
  const reversed = tile((u, v) => [v, u, 0]);
  const collapsed = tile(() => [0, 0, 0]);
  const tint = mesh => mesh.children[0].getAttribute('color');
  const original = tint(plane);
  assert.equal(plane.getAttribute('stroke'), 'teal');
  assert.match(original, /teal/);
  assert.equal(original, tint(reversed));
  assert.doesNotMatch(tint(collapsed), /NaN|Infinity/);
  await s.play(view.orbit(0, -45));
  assert.notEqual(tint(plane), original);
  assert.equal(tint(plane), tint(reversed));
});

test('dragging the 3D scene captures one pointer, clamps elevation and releases on cancellation', t => {
  const s = diagram(t, 400);
  const view = s.space({ azimuth: 0, elevation: 0 });
  const svg = view.element;
  const pointer = (type, x, y, id = 1) => svg.dispatchEvent(Object.assign(new Event(type), {
    button: 0, pointerId: id, clientX: x, clientY: y
  }));
  pointer('pointerdown', 0, 0);
  assert.equal(svg.hasPointerCapture(1), true);
  pointer('pointermove', 100, 200, 2);
  assert.equal(view.azimuth, 0);
  pointer('pointermove', 100, 200);
  assert.deepEqual([view.azimuth, view.elevation], [-60, 90]);
  pointer('pointercancel', 100, 200);
  assert.equal(svg.hasPointerCapture(1), false);
  pointer('pointermove', 0, 0);
  assert.equal(view.azimuth, -60);
});

test('a spatial mesh and winding curve follow live values, skipping gaps and rejecting excess samples', async t => {
  const s = diagram(t, 400);
  const view = s.space();
  const h = s.state(1);
  const mesh = s.attach(mw.surface((x, y) => [x, y, h.value * x], [-1, 1], [-1, 1]), { space: view, steps: 4 }).element;
  const curve = s.attach(mw.parametric3d(t => [t, h.value * t, 1 / t], [-1, 1]), { space: view, samples: 40 }).element;
  const paths = mark => mark.children.map(node => node.getAttribute('d')).join('');
  const original = [paths(mesh), paths(curve)];
  assert.equal(mesh.children.length, 16);
  assert.doesNotMatch(original.join(''), /NaN|Infinity/);
  await s.play(h.to(-1));
  assert.notEqual(paths(mesh), original[0]);
  assert.notEqual(paths(curve), original[1]);
  assert.throws(() => s.attach(mw.surface(() => [0, 0, 0], [0, 1], [0, 1]), { space: view, steps: 500 }), RangeError);
  assert.throws(() => mw.parametric3d(() => [0, 0, 0], [1, 1]), RangeError);
  assert.throws(() => s.space({ radius: 0 }), RangeError);
});
