MathWidgets.scene('integral-lab', s => {
  const mw = MathWidgets;
  const range = [-3.2, 3.2];
  s.axes(range, [-1.4, 1.8], {
    label: 'Signed area under a parabola',
    x: { ticks: [-3, -2, -1, 0, 1, 2, 3] }
  });
  const f = mw.graph(x => x ** 2 / 4 - 1, range);
  const b = s.play('Upper limit $b$', {
    min: -3, max: 3, value: 1, step: 0.01, duration: 6000
  });

  const area = f.integral(-3, b);
  const P = f.point(b);
  s.attach(f, area);
  s.attach(P, { label: 'P' }).draggable();
  s.attach(mw.segment([b, 0], P), { color: 'var(--geometry-highlight)', dash: true });

  const total = () => Number(area.value.toFixed(3));
  s.math`\int_{-3}^{${b}} (\frac{x^2}{4} - 1)\, dx \approx ${total}`;
});
