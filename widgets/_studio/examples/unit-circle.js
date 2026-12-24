MathWidgets.scene('unit-circle', s => {
  const mw = MathWidgets;
  const θ = s.play('Rotation', { min: 0, max: 360, value: 40, step: 1, unit: '°' });
  const circle = mw.circle();
  const O = circle.center;
  const P = circle.point(θ);
  const foot = mw.point(() => [P.x, 0]);

  s.bounds(-1.25, 1.25, -1.25, 1.25, 'Sine and cosine on the unit circle');
  s.attach(circle);
  s.attach(P, { label: 'P' }).draggable();
  s.attach(mw.segment([-1.12, 0], [1.12, 0]), { color: '#9ca9a2', width: 1 });
  s.attach(mw.segment([0, -1.12], [0, 1.12]), { color: '#9ca9a2', width: 1 });
  s.label('x', [1.12, 0], { dx: 6, dy: 14 });
  s.label('y', [0, 1.12], { dx: -14, dy: -3 });
  s.attach(mw.triangle(O, foot, P), { color: 'none' });
  s.attach(mw.segment(O, foot), { color: 'var(--widget-curve, #116b59)', width: 4 });
  s.attach(mw.segment(foot, P), { color: 'var(--geometry-highlight, #be5126)', width: 3, dash: '5 4' });
  s.attach(mw.arrow(O, P), { width: 2 });
  s.readout('Horizontal (cos θ)', () => Number(P.x.toFixed(3)));
  s.readout('Vertical (sin θ)', () => Number(P.y.toFixed(3)));
});
