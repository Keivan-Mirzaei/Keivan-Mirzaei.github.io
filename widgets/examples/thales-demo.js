MathWidgets.scene('thales-demo', s => {
  const mw = MathWidgets;
  s.bounds(-1.16, 1.16, -0.15, 1.1);
  const A = mw.point(-1, 0), B = mw.point(1, 0);
  const arc = mw.semicircle(A, B);
  const θ = s.play('Arc BC', {
    min: 20, max: 160, value: 55, step: 1, unit: '°'
  });

  const C = arc.point(θ);
  s.attach(A, { label: 'A', dx: 0, dy: 16 });
  s.attach(B, { label: 'B', dx: 0, dy: 16 });
  s.attach(arc);
  s.attach(C, { label: 'C' }).draggable();
  s.attach(mw.triangle(A, C, B), mw.angle(A, C, B));
});
