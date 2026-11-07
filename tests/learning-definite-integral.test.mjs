import test from 'node:test';
import assert from 'node:assert/strict';
import { definiteJourney } from '../assets/js/lib/learning-definite-integral.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} differs from ${expected}`);

test('every elapsed time agrees with independently accumulated trapezoid areas', () => {
  let displacement = 0, distance = 0;
  for (let k = 0; k <= 50; k++) {
    if (k) {
      const leftVelocity = 2-(k-1)/10, rightVelocity = 2-k/10;
      displacement += (leftVelocity+rightVelocity)*.05;
      distance += (Math.abs(leftVelocity)+Math.abs(rightVelocity))*.05;
    }
    const state = definiteJourney(k/10);
    near(state.displacement, displacement); near(state.distance, distance);
    near(state.positive+state.negative, displacement);
    near(state.positive-state.negative, distance);
    assert.ok(state.distance >= Math.abs(state.displacement));
  }
});

test('the first return after setting off retains two nonzero regions and four metres of travel', () => {
  const state = definiteJourney(4);
  assert.equal(state.displacement, 0); assert.equal(state.distance, 4);
  assert.equal(state.positive, 2); assert.equal(state.negative, -2);
  assert.notEqual(state.positivePath, ''); assert.notEqual(state.negativePath, '');
  for (let k=1; k<40; k++) assert.ok(definiteJourney(k/10).displacement > 0);
});

test('turning around is distinct from returning to the start', () => {
  const turn = definiteJourney(2), later = definiteJourney(3), end = definiteJourney(5);
  assert.equal(turn.displacement, 2); assert.equal(turn.distance, 2); assert.equal(turn.negativePath, '');
  assert.equal(later.displacement, 1.5); assert.equal(later.distance, 2.5);
  assert.ok(later.displacement < turn.displacement && later.distance > turn.distance);
  assert.equal(end.displacement, -2.5); assert.equal(end.distance, 6.5);
});

test('zero elapsed time has no motion or shaded region', () => {
  const state = definiteJourney(0);
  assert.equal(state.displacement, 0); assert.equal(state.distance, 0);
  assert.equal(state.positivePath, ''); assert.equal(state.negativePath, '');
  assert.equal(state.boundaryX, 80);
  assert.equal(definiteJourney(5).boundaryX, 560);
});

test('elapsed times remain finite, within the model interval, and synchronized with the control', () => {
  assert.equal(definiteJourney().time, 1);
  assert.equal(definiteJourney(NaN).time, 1);
  assert.equal(definiteJourney(Infinity).time, 1);
  assert.equal(definiteJourney(-5).time, 0);
  assert.equal(definiteJourney(9).time, 5);
  assert.equal(definiteJourney('0.7').time, .7);
  assert.equal(definiteJourney(.34).time, .3);
  assert.equal(Object.is(definiteJourney(-.01).time, -0), false);
});
