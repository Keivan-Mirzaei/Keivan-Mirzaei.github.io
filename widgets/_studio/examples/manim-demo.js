MathWidgets.scene('manim-demo', s => {
  const mw = MathWidgets;
  const angle = s.slider('Angle of Q', { min: 0, max: 180, value: 35, step: 1, unit: '°', history: true });
  const circle = mw.circle();
  const P = mw.point(-1, 0);
  const Q = circle.point(angle);

  s.bounds(-1.16, 1.16, -1.16, 1.16);
  s.attach(circle);
  s.attach(P, { label: 'P' }).draggable();
  s.attach(Q, { label: 'Q', color: 'var(--widget-secondary, #be5126)', radius: 6, dx: -12 });
  s.attach(mw.segment(P, Q), { color: 'var(--widget-curve, #116b59)' });
  s.readout('Distance PQ', () => P.distanceTo(Q).toFixed(2));

  s.button('Move both', () => {
    const right = P.x < 0;
    s.play(s.viewOf(P).moveTo([right ? 1 : -1, 0]), angle.to(right ? 180 : 0), { duration: 2000 });
  });
  s.history();
});
