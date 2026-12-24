MathWidgets.scene('bezier-lab', s => {
  const mw = MathWidgets;
  s.bounds(-3.5, 3.5, -1.9, 1.9, { label: 'Cubic Bézier curve and construction lines' });
  const t = s.play('Parameter $t$', { min: 0, max: 1, value: 0.36, duration: 6000 });
  const guides = s.toggle('Construction lines', true);
  const controls = [
    mw.point(-3, -1.3), mw.point(-2.1, 1.6),
    mw.point(1.4, -1.5), mw.point(3, 1.25)
  ];
  controls.forEach((p, i) => s.attach(p, { label: 'ABCD'[i] }).draggable());

  // De Casteljau’s construction interpolates between neighbors three times.
  function construction(u) {
    const [A, B, C, D] = controls;
    const E = mw.lerp(A, B, u), F = mw.lerp(B, C, u), G = mw.lerp(C, D, u);
    const H = mw.lerp(E, F, u), I = mw.lerp(F, G, u);
    return { first: [E, F, G], second: [H, I], tip: mw.lerp(H, I, u) };
  }

  const { first, second, tip: P } = construction(t);
  const curve = mw.path(Array.from({ length: 101 }, (_, i) => construction(i / 100).tip));
  const highlight = 'var(--geometry-highlight)';
  s.attach(mw.path(() => guides.value ? controls : []),
    { color: 'var(--geometry-guide)', width: 1.4, dash: true });
  s.attach(mw.path(() => guides.value ? first : []), { color: 'var(--widget-secondary)' });
  s.attach(mw.path(() => guides.value ? second : []), { color: highlight });
  s.attach(curve, { color: 'var(--widget-curve)', width: 'var(--widget-curve-width)' });
  s.attach(P, { color: highlight, radius: 6 });

  // Animate the handles together. The construction follows their positions.
  s.button('Morph curve', () => {
    const sign = controls[1].y > 0 ? -1 : 1;
    s.play(
      s.viewOf(controls[1]).moveTo([-2, sign * 1.6]),
      s.viewOf(controls[2]).moveTo([1.7, sign * 1.6]),
      { duration: 950 }
    );
  }).enabledWhen(() => !s.playing);
  s.history();
  s.readout('Point on curve', () => '(' + P.x.toFixed(2) + ', ' + P.y.toFixed(2) + ')');
  s.expose(() => ({ x: P.x, y: P.y }));
});
