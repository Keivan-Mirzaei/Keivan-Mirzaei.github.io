MathWidgets.scene('tangent-lab', s => {
  const mw = MathWidgets;
  const range = [-4, 4];
  s.axes(range, [-1.8, 1.8], {
    label: 'Sine curve and tangent at P'
  });
  const f = mw.graph(Math.sin, range);
  const P = f.point(0.4);
  const line = f.tangent(P);
  s.attach(f);
  s.attach(P, { label: 'P' }).draggable();
  s.attach(line);

  const slope = () => Number(line.slope.toFixed(3));
  const formula = s.math`f′(x) = \cos x \approx ${slope}`;

  s.step('Curve', () => s.draw(f));
  s.step('Tangent', () => [
    s.fadeIn(line), s.fadeIn(formula)
  ]);
  s.step('Crest', () =>
    s.viewOf(P).moveTo(Math.PI / 2, { duration: 950 })
  );
});
