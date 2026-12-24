MathWidgets.scene('shortest-path', s => {
  const mw = MathWidgets;
  // 1. Draw a path with one movable point.
  s.bounds(-3, 3, -2.1, 2.1, {
    label: 'A path from A to B via P', maxHeight: 300
  });
  const A = mw.point(-2, 2);
  const B = mw.point(2, 1);
  const bank = mw.segment([-3, 0], [3, 0]);
  const P = bank.point(0.25);
  const pathColor = 'var(--widget-curve)';
  s.attach(A, { label: 'A' });
  s.attach(B, { label: 'B' });
  s.attach(bank);
  s.attach(P, { label: 'P', dy: 16 }).draggable();
  s.attach(mw.path([A, P, B]), { color: pathColor, width: 'var(--widget-curve-width)' });

  // 2. Measure the path as P moves.
  const length = () => A.distanceTo(P) + P.distanceTo(B);
  s.math`AP + PB \approx ${() => length().toFixed(3)}`;

  // 3. Reflect A so the two legs can line up.
  const image = mw.reflect(A, bank);
  const guide = mw.segment(image, B);
  s.attach(image, { label: 'A′', dx: -14 });
  s.attach(mw.segment(image, P), { color: pathColor });
  s.attach(guide, { color: 'var(--geometry-highlight)', dash: true });

  // 4. Move P to the crossing.
  const best = mw.intersection(bank, guide);
  s.button('Find minimum', () => s.play(s.viewOf(P).moveTo(best)));
  s.history();
});
